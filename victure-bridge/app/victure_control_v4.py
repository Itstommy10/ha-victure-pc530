from victure_config import api_bind, api_port
import hmac
import json
import time
import threading

from queue import Queue, Empty, Full
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from contextlib import contextmanager


DIRECTIONS = {
    "up":    0x67,
    "down":  0x65,
    "left":  0x69,
    "right": 0x6B,
    "stop":  0x64,
}

IR_MODES = {
    "night": 0x00,
    "day":   0x01,
    "auto":  0x02,
}

# nome -> (comando, byte di zeri prima del valore uint32 little-endian)
SETTINGS = {
    "record_audio": (0x1c, 0),
    "flip":         (0x19, 4),
    "motion":       (0x3a, 0),
    "privacy":      (0x20, 0),
    "led":          (0x1a, 0),
}

# nome -> (comando, payload fisso) per comandi non a valore semplice
def zone(x0, y0, x1, y1, sens=3, enabled=1):
    vals = [x0, y0, x1, y1] + [0] * 16 + [32, 24, sens, enabled]
    return b"".join(v.to_bytes(4, "little") for v in vals)


def parse_state(u0):
    """Decodifica lo stato dai primi 4 byte del dump 0x45 (uint32 LE)."""
    low = u0 & 0xFF
    b1 = (u0 >> 8) & 0xFF
    ir = "auto" if (b1 & 0x10) else ("day" if (b1 & 0x08) else "night")
    return {
        "led": bool(low & 0x08),
        "record_audio": bool(low & 0x02),
        "flip": 3 if (low & 0x01) else 0,
        "privacy": bool(low & 0x20),
        "sound_detect": bool(low & 0x40),
        "tracking": bool(b1 & 0x04),
        "motion_detect_level": b1 & 0x03,
        "ir_mode": ir,
    }


def sched(slots):
    mask = 0
    vals = []
    for si in range(3):
        slot = slots[si] if si < len(slots) else None
        if slot:
            start, end, days = slot
        else:
            start, end, days = 0, 1439, []
        for d in range(7):
            vals.append(start)
            vals.append(end)
            if d in days:
                mask |= (1 << (si * 7 + d))
    out = [0, mask] + vals
    return b"".join(v.to_bytes(4, "little") for v in out)


RAW_SETTINGS = {
    # Sincronizza ora: fuso UTC+1 (3600 s), come inviato dall'app Victure
    "synctime": (0x47, bytes.fromhex("000000000000803f100e0000")),
    "ptz_go1":   (0x4c, b""),
    "ptz_go2":   (0x4d, b""),
    "ptz_go3":   (0x4e, b""),
    "ptz_save1": (0x50, b""),
    "ptz_save2": (0x51, b""),
    "ptz_save3": (0x52, b""),
    "sched_day": (0x3f, bytes.fromhex("000000007f000000e0010000b0040000e0010000b0040000e0010000b0040000e0010000b0040000e0010000b0040000e0010000b0040000e0010000b0040000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000")),
    "sched_night": (0x3f, bytes.fromhex("00000000ff3f0000b00400009f050000b00400009f050000b00400009f050000b00400009f050000b00400009f050000b00400009f050000b00400009f05000000000000e001000000000000e001000000000000e001000000000000e001000000000000e001000000000000e001000000000000e0010000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000")),
    "zone_mine": (0x55, bytes.fromhex("000000000a00000016000000170000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000200000001000000")),
    "zone_full": (0x55, bytes.fromhex("00000000000000001f000000170000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000300000001000000")),
    "zone_left": (0x55, bytes.fromhex("00000000000000000f000000170000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000300000001000000")),
    "zone_right": (0x55, bytes.fromhex("10000000000000001f000000170000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000300000001000000")),
    "zone_top": (0x55, bytes.fromhex("00000000000000001f0000000b0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000300000001000000")),
    "zone_bottom": (0x55, bytes.fromhex("000000000c0000001f000000170000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000300000001000000")),
    "zone_center": (0x55, bytes.fromhex("080000000600000017000000110000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000020000000180000000300000001000000")),
    "sched_always": (0x3f, bytes.fromhex("00000000ff3f0000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000000000009f050000")),
}

# nome -> comando; payload = [1 se acceso][livello] (due uint32 LE).
# value 0 = spento; 1/2/3 = acceso a sensibilita bassa/media/alta.
DETECT_SETTINGS = {
    "motion_detect": 0x2e,
    "sound_detect":  0x30,
}


TALK_PAGE = """<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta charset="utf-8"><title>Victure - Parla</title>
<style>
body{font-family:sans-serif;text-align:center;padding:1.5em;background:#111;color:#eee}
h2{font-weight:500}
#b{font-size:1.4em;padding:1.4em 1em;border-radius:1em;border:none;background:#2a8a55;color:#fff;width:100%;max-width:420px;touch-action:none;user-select:none}
#b.rec{background:#c0392b}
#s{margin-top:1.2em;min-height:1.4em;color:#9ab}
</style></head><body>
<h2>Victure Soggiorno</h2>
<button id="b">PREMI E TIENI PER PARLARE</button>
<div id="s">pronto</div>
<script>
var TOKEN="__TOKEN__";
var mr=null,chunks=[],b=document.getElementById("b"),s=document.getElementById("s");
async function start(){
 if(mr&&mr.state==="recording")return;
 try{
  var st=await navigator.mediaDevices.getUserMedia({audio:true});
  mr=new MediaRecorder(st);chunks=[];
  mr.ondataavailable=function(e){if(e.data.size>0)chunks.push(e.data);};
  mr.onstop=async function(){
   st.getTracks().forEach(function(t){t.stop();});
   var blob=new Blob(chunks,{type:mr.mimeType||"audio/webm"});
   s.textContent="invio...";
   try{
    var r=await fetch("/speak",{method:"POST",headers:{"Authorization":"Bearer "+TOKEN,"Content-Type":"application/octet-stream"},body:blob});
    var j=await r.json();
    s.textContent=r.ok?("detto ("+(j.seconds||"?")+" s)"):("errore: "+(j.error||r.status));
   }catch(e){s.textContent="errore invio";}
  };
  mr.start();b.classList.add("rec");s.textContent="REGISTRO... parla";
 }catch(e){s.textContent="microfono negato: "+e.message;}
}
function stop(){try{if(mr&&mr.state==="recording")mr.stop();}catch(e){}b.classList.remove("rec");}
b.addEventListener("mousedown",start);
b.addEventListener("mouseup",stop);
b.addEventListener("mouseleave",stop);
b.addEventListener("touchstart",function(e){e.preventDefault();start();},{passive:false});
b.addEventListener("touchend",function(e){e.preventDefault();stop();},{passive:false});
</script></body></html>"""


class CameraControl:

    def __init__(self, send, require_audio=True, live_payload=None):
        self.require_audio = require_audio
        self.send = send
        self.live_payload = live_payload
        self.privacy = False
        self.last_dump = None
        self.queue = Queue(maxsize=4)
        self.stop_at = None
        self.started = time.monotonic()
        self.stats_lock = threading.Lock()

        self.stats = {
            "video": {"packets": 0, "last": None, "bytes": 0},
            "audio": {"packets": 0, "last": None, "bytes": 0},
            "heartbeat": {"packets": 0, "last": None, "bytes": 0},
        }
        self._rate_t = None
        self._rate_b = 0

    def observe(self, frame):
        if frame.get("command") == "0x45":
            raw = frame.get("raw")
            if raw and len(raw) > 20:
                self.last_dump = raw[20:]

        key = None

        if frame["type"] == "media":
            if frame["codec"] == "H265":
                key = "video"
            elif frame["codec"] == "G711_ALAW":
                key = "audio"

        elif frame.get("command") == "0xe":
            key = "heartbeat"

        if key:
            with self.stats_lock:
                self.stats[key]["packets"] += 1
                self.stats[key]["last"] = time.monotonic()
                self.stats[key]["bytes"] = self.stats[key].get("bytes", 0) + int(frame.get("size", 0) or 0)

    def check_video_timeout(self, timeout=20):
        if self.privacy:
            # In privacy la telecamera non invia video di proposito:
            # teniamo viva la sessione (solo heartbeat), niente riconnessione.
            return

        with self.stats_lock:
            last = self.stats["video"]["last"]

        if last is None:
            last = self.started

        if time.monotonic() - last > timeout:
            raise ConnectionError(
                f"No video received for {timeout} seconds"
            )

    def health(self):
        with self.stats_lock:
            now = time.monotonic()
            result = {
                "uptime_seconds": round(now - self.started, 1)
            }

            for key, stat in self.stats.items():
                age = (
                    None if stat["last"] is None
                    else round(now - stat["last"], 2)
                )

                result[key] = {
                    "packets": stat["packets"],
                    "last_seen_seconds": age,
                    "healthy": age is not None and age < 15,
                }

            vb = self.stats["video"].get("bytes", 0)
            if self._rate_t is not None and now > self._rate_t:
                kbps = round((vb - self._rate_b) * 8 / 1000.0 / (now - self._rate_t), 1)
            else:
                kbps = 0.0
            self._rate_t = now
            self._rate_b = vb
            kbps = max(0.0, kbps)
            result["video"]["kbps"] = kbps
            result["video_kbps"] = kbps

        required = ["video", "heartbeat"]

        if self.require_audio:
            required.append("audio")

        result["audio_required"] = self.require_audio

        result["status"] = (
            "healthy"
            if all(result[k]["healthy"] for k in required)
            else "degraded"
        )

        return result

    def ptz(self, direction):
        payload = bytearray(16)
        payload[4] = DIRECTIONS[direction]

        self.send(0x14, bytes(payload))
        print(f"PTZ: {direction}")

    def ir(self, mode):
        payload = bytes([IR_MODES[mode], 0, 0, 0])

        self.send(0x3D, payload)
        print(f"IR mode: {mode}")

    def setting(self, name, value):
        if name in RAW_SETTINGS:
            cmd, payload = RAW_SETTINGS[name]
            self.send(cmd, payload)
            print(f"setting {name} (raw) cmd=0x{cmd:02x}")
            return

        if name in DETECT_SETTINGS:
            cmd = DETECT_SETTINGS[name]
            v = int(value) & 0xffffffff
            enabled = 1 if int(value) > 0 else 0
            payload = enabled.to_bytes(4, "little") + v.to_bytes(4, "little")
            self.send(cmd, payload)
            print(f"setting {name}={value} cmd=0x{cmd:02x}")
            return

        cmd, prefix = SETTINGS[name]
        payload = bytes(prefix) + (int(value) & 0xffffffff).to_bytes(4, "little")
        self.send(cmd, payload)
        print(f"setting {name}={value} cmd=0x{cmd:02x}")

        if name == "privacy":
            self.privacy = bool(int(value))
            if not self.privacy and self.live_payload:
                # Uscita dalla privacy: ripristina il video sulla stessa
                # sessione, senza riconnettere (come fa l'app originale).
                with self.stats_lock:
                    self.stats["video"]["last"] = time.monotonic()
                self.send(0x3E, self.live_payload)
                print("privacy OFF: StartLiveAV re-sent")

    def speak(self, alaw):
        chunk = 1024
        start = time.monotonic()
        frames = 0
        for i in range(0, len(alaw), chunk):
            part = alaw[i:i + chunk]
            if len(part) < chunk:
                part = part + b"\xd5" * (chunk - len(part))
            self.send(0x15, b"\x02" + part)
            frames += 1
            target = start + frames * (chunk / 8000.0)
            delay = target - time.monotonic()
            if delay > 0:
                time.sleep(delay)
        return frames

    def stop(self):
        if self.stop_at is not None:
            self.ptz("stop")
            self.stop_at = None

    def tick(self):
        now = time.monotonic()

        if self.stop_at is not None:
            if now >= self.stop_at:
                self.stop()

        try:
            action, value, duration, expires = (
                self.queue.get_nowait()
            )
        except Empty:
            return

        if now > expires:
            return

        if action == "ptz":
            self.stop()
            self.ptz(value)

            if value != "stop":
                self.stop_at = time.monotonic() + duration

        elif action == "ir":
            self.ir(value)


class ControlSessions:
    def __init__(self, config):
        self.config = config
        self.lock = threading.Lock()
        self.current = None
        self.started = time.monotonic()

    def health(self):
        with self.lock:
            if self.current is not None:
                result = self.current.health()
                result["session_connected"] = True
            else:
                result = {
                    "status": "offline",
                    "uptime_seconds": 0,
                    "session_connected": False,
                    "audio_required": self.config.get(
                        "require_audio", True
                    ),
                }

                for key in ("video", "audio", "heartbeat"):
                    result[key] = {
                        "packets": 0,
                        "last_seen_seconds": None,
                        "healthy": False,
                    }

            result["bridge_uptime_seconds"] = round(
                time.monotonic() - self.started, 1
            )

            return result

    def enqueue(self, command):
        with self.lock:
            if self.current is None:
                return False

            self.current.queue.put_nowait(command)
            return True

    @contextmanager
    def session(self, sock, packet_builder, sequence):
        send_lock = threading.Lock()

        def send(command, payload):
            with send_lock:
                sock.sendall(
                    packet_builder(command, next(sequence), payload)
                )

        controls = CameraControl(
            send,
            require_audio=self.config.get("require_audio", True),
            live_payload=bytes.fromhex(
                self.config.get("live_payload", "")
            ) or None,
        )

        with self.lock:
            if self.current is not None:
                raise RuntimeError("Camera session already active")

            self.current = controls

        try:
            yield controls
        finally:
            with self.lock:
                self.current = None

            try:
                controls.stop()
            except OSError:
                pass


@contextmanager
def persistent_control_api(config):
    sessions = ControlSessions(config)

    class Handler(BaseHTTPRequestHandler):
        timeout = 10

        def reply(self, status, data):
            body = json.dumps(data).encode()

            self.send_response(status)
            self.send_header(
                "Content-Type", "application/json"
            )
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def authorized(self):
            expected = ("Bearer " + config["api_token"]).encode()
            supplied = self.headers.get("Authorization", "").encode()

            return hmac.compare_digest(supplied, expected)

        def handle_speak(self):
            import subprocess
            import json as _json
            import urllib.parse
            import urllib.request
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 8 * 1024 * 1024:
                return self.reply(400, {"error": "Invalid audio size"})
            body = self.rfile.read(size)
            gain = 1.0
            if self.headers.get_content_type() == "application/json":
                try:
                    d = _json.loads(body)
                except Exception:
                    return self.reply(400, {"error": "bad json"})
                try:
                    gain = max(0.1, min(8.0, float(d.get("volume", 1.0))))
                except Exception:
                    gain = 1.0
                text = d.get("text")
                url = d.get("url")
                if text:
                    tl = str(d.get("lang", "it"))
                    t = str(text)
                    chunks = [t[i:i + 190] for i in range(0, len(t), 190)][:12]
                    source = b""
                    try:
                        for part in chunks:
                            u2 = ("https://translate.google.com/translate_tts"
                                  "?ie=UTF-8&client=tw-ob&tl="
                                  + urllib.parse.quote(tl) + "&q="
                                  + urllib.parse.quote(part))
                            req = urllib.request.Request(
                                u2, headers={"User-Agent": "Mozilla/5.0"})
                            source += urllib.request.urlopen(
                                req, timeout=20).read()
                    except Exception:
                        return self.reply(502, {"error": "tts failed"})
                elif url:
                    try:
                        req = urllib.request.Request(
                            url, headers={"User-Agent": "Mozilla/5.0"})
                        source = urllib.request.urlopen(req, timeout=20).read()
                    except Exception:
                        return self.reply(502, {"error": "fetch failed"})
                else:
                    return self.reply(400, {"error": "need text or url"})
            else:
                source = body
            try:
                import tempfile
                import os as _os
                tmpname = None
                try:
                    with tempfile.NamedTemporaryFile(
                            suffix=".bin", dir="/tmp", delete=False) as tf:
                        tf.write(source)
                        tmpname = tf.name
                    args = ["ffmpeg", "-hide_banner", "-loglevel", "error",
                            "-i", tmpname, "-ar", "8000", "-ac", "1"]
                    if gain != 1.0:
                        args += ["-af", "volume=%.2f" % gain]
                    args += ["-f", "alaw", "pipe:1"]
                    alaw = subprocess.run(
                        args, capture_output=True, timeout=60,
                    ).stdout
                finally:
                    if tmpname:
                        try:
                            _os.unlink(tmpname)
                        except Exception:
                            pass
            except Exception:
                return self.reply(500, {"error": "conversion failed"})
            if not alaw:
                return self.reply(400, {"error": "empty audio"})
            with sessions.lock:
                controls = sessions.current
            if controls is None:
                return self.reply(503, {"error": "Camera offline"})
            frames = controls.speak(alaw)
            return self.reply(200, {"status": "spoken", "frames": frames,
                                    "seconds": round(len(alaw) / 8000.0, 2)})

        def do_OPTIONS(self):
            self.send_response(200)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_GET(self):
            if self.path.startswith("/talk"):
                from urllib.parse import urlparse, parse_qs
                q = parse_qs(urlparse(self.path).query)
                if q.get("t", [""])[0] != config["api_token"]:
                    return self.reply(401, {"error": "bad token"})
                page = TALK_PAGE.replace("__TOKEN__", config["api_token"])
                body = page.encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if not self.authorized():
                return self.reply(401, {"error": "Unauthorized"})

            if self.path == "/live":
                return self.reply(200, {"status": "alive"})

            if self.path == "/status":
                return self.reply(200, sessions.health())

            if self.path == "/health":
                status = sessions.health()

                code = (
                    200 if status["status"] == "healthy"
                    else 503
                )

                return self.reply(code, status)

            return self.reply(404, {"error": "Not found"})

        def do_POST(self):
            if not self.authorized():
                return self.reply(401, {"error": "Unauthorized"})

            if self.path == "/speak":
                return self.handle_speak()

            if self.headers.get_content_type() != "application/json":
                return self.reply(415, {"error": "JSON required"})

            try:
                size = int(self.headers.get("Content-Length", 0))

                if not 0 < size <= 1024:
                    raise ValueError("Invalid request size")

                data = json.loads(self.rfile.read(size))

                if self.path == "/ptz":
                    value = data["direction"]
                    duration = float(data.get("duration", 0.35))

                    if value not in DIRECTIONS:
                        raise ValueError("Invalid direction")

                    if not 0.1 <= duration <= 1.0:
                        raise ValueError("Duration must be 0.1-1.0s")

                    action = "ptz"

                elif self.path == "/ir":
                    value = data["mode"]
                    duration = 0

                    if value not in IR_MODES:
                        raise ValueError("Invalid IR mode")

                    action = "ir"

                elif self.path == "/setting":
                    name = data.get("name")
                    value = int(data.get("value", 0))
                    if (name not in SETTINGS and name not in RAW_SETTINGS
                            and name not in DETECT_SETTINGS):
                        raise ValueError("Invalid setting")
                    with sessions.lock:
                        controls = sessions.current
                    if controls is None:
                        return self.reply(503, {"error": "Camera offline"})
                    controls.setting(name, value)
                    return self.reply(200, {"status": "set", "name": name, "value": value})

                elif self.path == "/zone":
                    x0 = max(0, min(31, int(data["x0"])))
                    x1 = max(0, min(31, int(data["x1"])))
                    y0 = max(0, min(23, int(data["y0"])))
                    y1 = max(0, min(23, int(data["y1"])))
                    if x1 < x0:
                        x0, x1 = x1, x0
                    if y1 < y0:
                        y0, y1 = y1, y0
                    sens = max(1, min(3, int(data.get("sensitivity", data.get("sens", 3)))))
                    enabled = 1 if int(data.get("enabled", 1)) else 0
                    with sessions.lock:
                        controls = sessions.current
                    if controls is None:
                        return self.reply(503, {"error": "Camera offline"})
                    controls.send(0x55, zone(x0, y0, x1, y1, sens, enabled))
                    return self.reply(200, {"status": "zone", "box": [x0, y0, x1, y1], "sensitivity": sens, "enabled": enabled})

                elif self.path == "/schedule":
                    slots_in = data.get("slots", [])
                    if not isinstance(slots_in, list):
                        raise ValueError("slots must be a list")
                    slots = []
                    for sl in slots_in[:3]:
                        if not sl or not sl.get("enabled", True):
                            slots.append(None)
                            continue
                        start = max(0, min(1439, int(sl["start"])))
                        end = max(1, min(1439, int(sl["end"])))
                        days = [int(d) for d in sl.get("days", [0, 1, 2, 3, 4, 5, 6]) if 0 <= int(d) <= 6]
                        slots.append((start, end, days))
                    with sessions.lock:
                        controls = sessions.current
                    if controls is None:
                        return self.reply(503, {"error": "Camera offline"})
                    controls.send(0x3F, sched(slots))
                    return self.reply(200, {"status": "schedule", "slots": sum(1 for x in slots if x)})

                elif self.path == "/state":
                    with sessions.lock:
                        controls = sessions.current
                    if controls is None:
                        return self.reply(503, {"error": "Camera offline"})
                    controls.last_dump = None
                    controls.send(0x45, b"")
                    for _ in range(40):
                        if controls.last_dump is not None:
                            break
                        time.sleep(0.05)
                    if controls.last_dump is None:
                        return self.reply(504, {"error": "no response"})
                    import struct as _struct
                    u0 = _struct.unpack("<I", controls.last_dump[:4])[0]
                    return self.reply(200, {"dump": controls.last_dump.hex(), "parsed": parse_state(u0)})

                else:
                    return self.reply(404, {"error": "Not found"})

                queued = sessions.enqueue(
                    (action, value, duration, time.monotonic() + 2)
                )

                if not queued:
                    return self.reply(
                        503, {"error": "Camera offline"}
                    )

                self.reply(202, {
                    "status": "queued",
                    "action": action,
                    "value": value
                })

            except Full:
                self.reply(503, {"error": "Control queue full"})

            except (ValueError, KeyError, TypeError):
                self.reply(400, {"error": "Invalid request"})

    server = ThreadingHTTPServer(
        (api_bind(), api_port()), Handler
    )

    thread = threading.Thread(
        target=server.serve_forever,
        kwargs={"poll_interval": 0.1},
        daemon=True
    )
    thread.start()

    print(f"Camera Control API: http://{api_bind()}:{api_port()}")

    import ssl as _ssl
    import os as _os2
    _cert = _os2.environ.get("VICTURE_TLS_CERT")
    _key = _os2.environ.get("VICTURE_TLS_KEY")
    if _cert and _key and _os2.path.exists(_cert):
        try:
            _ctx = _ssl.SSLContext(_ssl.PROTOCOL_TLS_SERVER)
            _ctx.load_cert_chain(_cert, _key)
            _https = ThreadingHTTPServer((api_bind(), 8766), Handler)
            _https.socket = _ctx.wrap_socket(
                _https.socket, server_side=True)
            threading.Thread(
                target=_https.serve_forever,
                kwargs={"poll_interval": 0.1}, daemon=True,
            ).start()
            print(f"Talk page: https://{api_bind()}:8766/talk")
        except Exception as _e:
            print(f"HTTPS talk disabled: {_e}")

    try:
        yield sessions
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


@contextmanager
def control_api(sock, packet_builder, sequence, config):
    # Compatibility wrapper for single-session callers.
    with persistent_control_api(config) as sessions:
        with sessions.session(
            sock, packet_builder, sequence
        ) as controls:
            yield controls
