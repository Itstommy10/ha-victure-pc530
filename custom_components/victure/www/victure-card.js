/* victure-card v2 — scheda unica per la telecamera Victure PC530
 * Config:
 *   type: custom:victure-card
 *   camera: camera.victure             (unico obbligatorio)
 *   title: "Victure"                   (facoltativo)
 *   collapsible: true                  (sezioni apribili/chiudibili)
 *   collapsed: [impostazioni, posizioni]   (sezioni chiuse all'avvio)
 *   hide: [grafico]                    (sezioni nascoste: interruttori|impostazioni|posizioni|grafico|parla)
 *   frigate_camera: camera.soggiorno   (facoltativo: il video usa la camera di Frigate, con eventi,
 *                                       clip, registrazioni, timeline e scritte sul video)
 *   alert_entity: input_text.xxx       (facoltativo, con frigate_camera: scritta "ultimo avviso")
 *   description_entity: input_text.yyy (facoltativo, con frigate_camera: scritta "descrizione AI")
 */
const SUF = {
  led: "_spia_led", record: "_registrazione_audio", track: "_inseguimento_movimento", cam_on: "_telecamera_accesa",
  ir: "_visione_notturna", flip: "_immagine", motion: "_rilevamento_movimento", sound: "_rilevamento_suono",
  zone: "_zona_di_rilevamento", schedule: "_orari_di_rilevamento",
  up: "_ptz_su", down: "_ptz_giu", left: "_ptz_sinistra", right: "_ptz_destra",
  sync: "_sincronizza_ora", connected: "_connessione", kbps: "_velocita_connessione",
};
const SEL_ORDER = [
  ["ir", "mdi:theme-light-dark"], ["flip", "mdi:flip-vertical"],
  ["motion", "mdi:motion-sensor"], ["sound", "mdi:ear-hearing"],
];
const SW_ORDER = [
  ["led", "mdi:led-on", "mdi:led-off"], ["record", "mdi:microphone", "mdi:microphone-off"],
  ["track", "mdi:motion-sensor", "mdi:motion-sensor-off"], ["cam_on", "mdi:cctv", "mdi:cctv-off"],
];
const SECTIONS = [
  ["interruttori", "Interruttori", "mdi:toggle-switch"],
  ["impostazioni", "Impostazioni", "mdi:tune"],
  ["zona", "Zona di rilevamento", "mdi:select-drag"],
  ["orari", "Orari di rilevamento", "mdi:calendar-clock"],
  ["posizioni", "Posizioni", "mdi:map-marker"],
  ["grafico", "Connessione", "mdi:chart-line"],
  ["parla", "Parla", "mdi:bullhorn"],
];

class VictureCard extends HTMLElement {
  setConfig(config) {
    if (!config || !config.camera) throw new Error("victure-card: specifica 'camera: camera.xxx'");
    this._config = Object.assign({
      collapsible: true,
      collapsed: ["impostazioni", "zona", "orari", "posizioni", "grafico", "parla"],
      hide: [], columns: 1, camera_height: "", max_width: "none",
      switch_style: "chip", select_style: "dropdown", position_style: "buttons", graph_style: "timeline",
    }, config);
    this._built = false;
  }
  getCardSize() { return 11; }
  static getStubConfig(hass) {
    const cam = Object.keys(hass.states).find((e) => e.startsWith("camera.victure"));
    return { camera: cam || "camera.victure" };
  }
  static getConfigElement() { return document.createElement("victure-card-editor"); }
  _hidden(k) { return (this._config.hide || []).includes(k); }

  _derive() {
    const hass = this._hass, cam = this._config.camera;
    const ent = hass.entities && hass.entities[cam];
    const dev = ent && ent.device_id;
    const pool = dev ? Object.values(hass.entities).filter((e) => e.device_id === dev).map((e) => e.entity_id)
                     : Object.keys(hass.states);
    const find = (dom, suf) => pool.find((id) => id.startsWith(dom + ".") && id.endsWith(suf));
    const ids = { camera: cam };
    for (const [k, suf] of Object.entries(SUF)) {
      const dom = (k === "connected") ? "binary_sensor"
        : (k === "kbps") ? "sensor"
        : ["led", "record", "track", "cam_on"].includes(k) ? "switch"
        : ["ir", "flip", "motion", "sound", "zone", "schedule"].includes(k) ? "select" : "button";
      ids[k] = find(dom, suf);
    }
    for (const n of [1, 2, 3]) {
      ids["go" + n] = find("button", "_vai_a_posizione_" + n);
      ids["save" + n] = find("button", "_salva_posizione_" + n);
    }
    this._ids = ids;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) { this._derive(); this._build(); }
    this._update();
    if (this._graphEl) this._graphEl.hass = hass;
    if (this._childCards) this._childCards.forEach((c) => { try { c.hass = hass; } catch (e) {} });
  }

  _toggle(id) { if (id) this._hass.callService("switch", "toggle", { entity_id: id }); }
  _press(id) { if (id) this._hass.callService("button", "press", { entity_id: id }); }
  _selOpt(id, opt) { if (id) this._hass.callService("select", "select_option", { entity_id: id, option: opt }); }

  _shortName(id) {
    const h = this._hass, cam = h.states[this._ids.camera];
    const pre = (cam && cam.attributes.friendly_name) || "";
    const st = id && h.states[id];
    let fn = st && st.attributes.friendly_name;
    if (!fn) {
      fn = (id || "").split(".").pop().replace(/_/g, " ").replace(new RegExp("^" + pre.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ") + "\\s*", "i"), "");
      fn = fn.trim();
      return fn ? fn.charAt(0).toUpperCase() + fn.slice(1) : (id || "");
    }
    return (pre && fn.indexOf(pre) === 0) ? (fn.slice(pre.length).trim() || fn) : fn;
  }
  _switchConf(style, entity, name) {
    if (style === "mushroom") return { type: "custom:mushroom-entity-card", entity, name, icon_color: "blue", tap_action: { action: "toggle" } };
    if (style === "button") return { type: "custom:button-card", entity, name };
    if (style === "tile") return { type: "tile", entity, name, features: [{ type: "toggle" }] };
    return { type: "tile", entity, name };
  }
  _selConf(style, entity, name) {
    if (style === "features") {
      const st = this._hass.states[entity];
      const opts = (st && st.attributes.options) || [];
      return { type: "tile", entity, name, vertical: false, features: [{
        type: "custom:service-call",
        entries: [{
          type: "dropdown",
          entity_id: entity,
          options: opts.map((o) => ({ option: o, label: o, tap_action: { action: "perform-action", perform_action: "select.select_option", target: { entity_id: entity }, data: { option: o } } })),
        }],
      }] };
    }
    return { type: "tile", entity, name, features: [{ type: "select-options" }] };
  }
  _posConf(style, entity, name) {
    const press = { action: "call-service", service: "button.press", target: { entity_id: entity } };
    if (style === "features") return { type: "tile", entity, features: [{ type: "custom:service-call", entries: [{ type: "button", entity_id: entity, label: name, icon: "mdi:map-marker", tap_action: { action: "perform-action", perform_action: "button.press", target: { entity_id: entity } } }] }] };
    if (style === "button") return { type: "custom:button-card", entity, name, tap_action: press };
    return { type: "custom:mushroom-entity-card", entity, name, icon: "mdi:map-marker", tap_action: press };
  }

  async _snapshot() {
    try {
      const findVideo = (root, d = 0) => {
        if (!root || d > 8) return null;
        const v = root.querySelector && root.querySelector("video");
        if (v) return v;
        const ks = root.querySelectorAll ? root.querySelectorAll("*") : [];
        for (const k of ks) { if (k.shadowRoot) { const f = findVideo(k.shadowRoot, d + 1); if (f) return f; } }
        return null;
      };
      const camRoot = (this._camCard && (this._camCard.shadowRoot || this._camCard)) || this._root;
      const v = findVideo(camRoot);
      if (!v || !v.videoWidth) return null;
      const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.6);
    } catch (e) { return null; }
  }
  async _embed(container, configs) {
    try {
      const helpers = await window.loadCardHelpers();
      for (const cfg of configs) {
        const el = helpers.createCardElement(cfg);
        el.hass = this._hass;
        container.appendChild(el);
        this._childCards.push(el);
      }
    } catch (e) { container.textContent = "stile non disponibile"; }
  }

  _section(key, title, icon) {
    const collapsible = this._config.collapsible;
    const open = !(this._config.collapsed || []).includes(key);
    const sec = document.createElement("div");
    sec.className = "section" + (collapsible && !open ? " collapsed" : "") + (collapsible ? " collapsible" : "");
    sec.dataset.sec = key;
    const head = document.createElement("div");
    head.className = "sect";
    head.innerHTML = `<ha-icon icon="${icon}"></ha-icon><span>${title}</span>` + (collapsible ? `<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>` : "");
    const body = document.createElement("div");
    body.className = "body";
    const inner = document.createElement("div");
    inner.className = "bodyinner";
    body.appendChild(inner);
    if (collapsible) head.addEventListener("click", () => sec.classList.toggle("collapsed"));
    sec.appendChild(head); sec.appendChild(body);
    return { sec, body: inner };
  }

  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    // Telefono: schermo stretto -> layout compatto (video libero, comandi raccolti, scritte sotto il video)
    const mob = this._mobile = !!(window.matchMedia && window.matchMedia("(max-width: 600px)").matches);
    this.style.setProperty("--vc-max-w", this._config.max_width || "520px");
    if (this._config.camera_height) this.style.setProperty("--vc-cam-max", this._config.camera_height);
    else this.style.removeProperty("--vc-cam-max");
    root.innerHTML = `
      <style>
        :host{display:block}
        ha-card{overflow:visible;--v-pad:12px;max-width:var(--vc-max-w,520px);margin-left:auto;margin-right:auto;container-type:inline-size;container-name:vc}
        .seccol{container-type:inline-size;container-name:sec}
        .secgrid{columns:1;column-gap:16px}
        .secgrid > .section{break-inside:avoid;-webkit-column-break-inside:avoid}
        /* comandi: masonry in base alla larghezza del lato destro (riempie + impacchetta) */
        @container sec (min-width:560px){.secgrid{columns:2}}
        @container sec (min-width:1100px){.secgrid{columns:3}}
        /* schermi medi/larghi: tutto un po' piu grande */
        @container vc (min-width:900px){
          ha-card{--v-pad:16px}
          .sect{font-size:1.14rem}
          .hdr .t{font-size:1.18rem}
        }
        /* schermi larghi: video a sinistra a filo (con alcune sezioni sotto), resto a destra (compatto) */
        @container vc (min-width:1000px){
          #stack{display:grid;grid-template-columns:minmax(0,48%) minmax(0,1fr);gap:16px;align-items:start}
          .camwrap{margin:0 0 8px 0!important;max-width:none!important}
        }
        .hdr{display:flex;align-items:center;gap:8px;padding:10px 14px 6px}
        .hdr .t{font-weight:600;font-size:1.05rem;flex:1}
        .dot{width:9px;height:9px;border-radius:50%;background:var(--error-color)}
        .dot.on{background:var(--success-color,#4caf50)}
        .camwrap{position:relative;margin:4px var(--v-pad) 8px;border-radius:12px;overflow:hidden;background:#000;max-height:var(--vc-cam-max,none);--ha-card-border-width:0px;--ha-card-box-shadow:none}
        .camwrap > *{max-height:var(--vc-cam-max,none)}
        .camwrap.notlive .camtxt,.camwrap.notlive .camzoom,.camwrap.notlive .camkbps{display:none}
        .camtxt{position:absolute;left:10px;bottom:60px;z-index:12;display:flex;flex-direction:column;align-items:flex-start;gap:4px;max-width:min(62%,calc(100% - 150px));pointer-events:none}
        .camov{color:#fff;font-size:12px;line-height:1.35;background:rgba(0,0,0,.6);box-sizing:border-box;display:none;max-width:100%}
        .camalert{padding:3px 10px;border-radius:999px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .camdesc{padding:6px 10px;border-radius:10px;white-space:normal;overflow-wrap:anywhere;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
        .camdesc.show{display:-webkit-box}
        .camperson{padding:3px 10px;border-radius:999px;font-weight:600;background:rgba(220,38,38,.85)}
        .camov.show:not(.camdesc){display:block}
        .camkbps{position:absolute;top:10px;right:10px;z-index:10;background:rgba(0,0,0,.6);color:#fff;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;pointer-events:none}
        .camzoom{position:absolute;right:14px;top:14px;margin-top:40px;z-index:40;display:flex;flex-direction:column;gap:8px;pointer-events:auto}
        .camzoom .zbtn{width:38px;height:38px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}
        .camzoom .zbtn ha-icon{--mdc-icon-size:22px}
        .camzoom .zbtn:active{background:rgba(0,0,0,.8)}
        .camzoom .zbtn.rec{background:var(--error-color,#e74c3c);animation:vpulse 1.2s infinite}
        .camrec{top:auto;bottom:16px;left:50%;right:auto;transform:translateX(-50%)}
        ha-camera-stream{display:block;width:100%}
        .ptz{position:absolute;right:10px;bottom:10px;display:grid;grid-template-columns:repeat(3,34px);grid-template-rows:repeat(3,34px);gap:2px}
        .ptz ha-icon{--mdc-icon-size:22px;color:#fff;background:rgba(0,0,0,.45);border-radius:8px;display:flex;align-items:center;justify-content:center;cursor:pointer}
        .ptz ha-icon:active{background:rgba(255,255,255,.3)}
        .u{grid-area:1/2}.l{grid-area:2/1}.c{grid-area:2/2}.r{grid-area:2/3}.d{grid-area:3/2}
        .section{border:1px solid var(--divider-color);border-radius:14px;margin:8px var(--v-pad);overflow:hidden;background:var(--ha-card-background,var(--card-background-color))}
        .sect{display:flex;align-items:center;gap:10px;padding:13px 14px;font-size:.92rem;font-weight:600;letter-spacing:.2px;color:var(--primary-text-color)}
        .sect ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color)}
        .sect span{flex:1}
        .collapsible .sect{cursor:pointer;transition:background .15s}
        .collapsible .sect:hover{background:color-mix(in srgb,var(--primary-color) 7%,transparent)}
        .chev{transition:transform .25s cubic-bezier(.4,0,.2,1);color:var(--secondary-text-color)}
        .collapsed .chev{transform:rotate(-90deg)}
        .body{display:grid;grid-template-rows:1fr;transition:grid-template-rows .28s cubic-bezier(.4,0,.2,1)}
        .collapsed .body{grid-template-rows:0fr}
        .bodyinner{overflow:hidden;min-height:0}
        .bodyinner > :last-child{padding-bottom:12px}
        .chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 var(--v-pad)}
        .childgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:8px;padding:0 var(--v-pad)}
        .childgrid.swgrid,.childgrid.selgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
        @container vc (min-width:620px){.childgrid.swgrid,.childgrid.selgrid{grid-template-columns:1fr}}
        .childgrid > *{position:relative;min-width:0}
        .childgrid > *:hover,.childgrid > *:focus-within{z-index:6}
        .childgrid > *{--ha-card-border-width:0px}
        .chip{display:flex;align-items:center;gap:6px;padding:7px 12px;border-radius:999px;background:var(--ha-card-background,var(--card-background-color));border:1px solid var(--divider-color);cursor:pointer;font-size:.9rem;user-select:none;transition:all .15s}
        .chip ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color)}
        .chip.on{background:color-mix(in srgb,var(--primary-color) 18%,transparent);border-color:var(--primary-color)}
        .chip.on ha-icon{color:var(--primary-color)}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:0 var(--v-pad)}
        .row{display:flex;align-items:center;gap:8px;background:var(--ha-card-background,var(--card-background-color));border:1px solid var(--divider-color);border-radius:12px;padding:8px 10px}
        .row ha-icon{--mdc-icon-size:20px;color:var(--secondary-text-color)}
        .row label{font-size:.72rem;color:var(--secondary-text-color);display:block}
        .row .wrap{flex:1;min-width:0}
        select{width:100%;border:none;background:transparent;color:var(--primary-text-color);font-size:.92rem;outline:none}
        .btns{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:0 var(--v-pad) 4px}
        .b{display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 4px;border-radius:12px;background:var(--ha-card-background,var(--card-background-color));border:1px solid var(--divider-color);cursor:pointer;font-size:.82rem}
        .b ha-icon{--mdc-icon-size:22px;color:var(--primary-color)}
        .b.save ha-icon{color:var(--secondary-text-color)}
        .b:active{background:color-mix(in srgb,var(--primary-color) 12%,transparent)}
        .pos3{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;padding:0 var(--v-pad)}
        .poscard{position:relative;overflow:hidden;border:1px solid var(--divider-color);border-radius:14px;background:var(--ha-card-background,var(--card-background-color))}
        .posbg{position:absolute;inset:0;background-size:cover;background-position:center;opacity:.5}
        .posbg::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,var(--ha-card-background,rgba(0,0,0,.65)) 18%,transparent 75%)}
        .poscontent{position:relative;display:flex;flex-direction:column;justify-content:space-between;align-items:center;gap:8px;padding:3px 8px 6px;min-height:116px;box-sizing:border-box}
        .posname{font-size:.8rem;font-weight:600;display:flex;align-items:center;gap:4px;line-height:1.1;text-shadow:0 1px 3px rgba(0,0,0,.45)}
        .posname ha-icon{--mdc-icon-size:18px;color:var(--primary-color)}
        .posacts{display:flex;gap:6px;width:100%}
        .posacts button{flex:1;display:flex;align-items:center;justify-content:center;gap:3px;padding:7px 0;border:none;border-radius:9px;cursor:pointer;font-size:.76rem}
        .posacts button ha-icon{--mdc-icon-size:16px}
        .posacts .pgo{background:var(--primary-color);color:#fff}
        .posacts .psave{background:color-mix(in srgb,var(--primary-color) 14%,transparent);color:var(--primary-text-color)}
        .tpick{display:inline-flex;align-items:center;gap:2px;border:1px solid var(--divider-color);border-radius:12px;padding:3px 6px;background:color-mix(in srgb,var(--primary-color) 7%,transparent)}
        .tnum{position:relative;min-width:30px;padding:5px 7px;border-radius:8px;cursor:pointer;font-size:1.1rem;font-weight:600;font-variant-numeric:tabular-nums;text-align:center;user-select:none}
        .tnum:hover{background:color-mix(in srgb,var(--primary-color) 12%,transparent)}
        .tnum.open{background:color-mix(in srgb,var(--primary-color) 20%,transparent)}
        .tmenu{display:none;position:absolute;top:calc(100% + 5px);left:50%;transform:translateX(-50%);z-index:30;max-height:170px;overflow-y:auto;background:var(--card-background-color,var(--ha-card-background,#fff));border:1px solid var(--divider-color);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.28);padding:4px}
        .tnum.open .tmenu{display:block}
        .topt{padding:6px 16px;border-radius:7px;cursor:pointer;font-size:.95rem;font-weight:500;text-align:center}
        .topt:hover{background:color-mix(in srgb,var(--primary-color) 12%,transparent)}
        .topt.on{background:var(--primary-color);color:#fff}
        .tsep{color:var(--secondary-text-color);font-weight:600}
        .tarrow{color:var(--secondary-text-color);margin:0 4px}
        .childgrid.swgrid > *,.childgrid.selgrid > *{--ha-card-border-width:1px;--ha-card-border-color:var(--divider-color);--ha-card-border-radius:14px;border-radius:14px}
        .zsave,.posacts .pgo,.mic{border-radius:10px}
        .posacts button,.saddslot{border-radius:10px}
        .zsens span,.sdays span{transition:all .12s}
        .graph{padding:0 var(--v-pad);--ha-card-border-width:0px;--ha-card-box-shadow:none}
        .ghdr{display:flex;align-items:center;gap:10px;padding:8px 2px 6px}
        .ghdr .gicon{--mdc-icon-size:26px;color:#45C669}
        .ghdr.off .gicon{color:var(--disabled-text-color,#9e9e9e)}
        .gtxt{flex:1;min-width:0}
        .gtitle{font-weight:600;font-size:1.05rem;letter-spacing:.1px;color:#45C669;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .ghdr.off .gtitle{color:var(--primary-text-color)}
        .gstatus{font-size:.85rem;color:#45C669;margin-top:1px}
        .ghdr.off .gstatus{color:var(--secondary-text-color)}
        .ghdr .vheart{--mdc-icon-size:27px;color:#ff6b6b;animation:vbeat 1.25s ease-in-out infinite;flex-shrink:0}
        .ghdr.off .vheart{color:var(--disabled-text-color,#9e9e9e);animation:none;opacity:.6}
        @keyframes vbeat{0%,100%{transform:scale(1)}12%{transform:scale(1.3)}24%{transform:scale(1)}36%{transform:scale(1.18)}48%{transform:scale(1)}}
        .talk{display:flex;gap:8px;padding:0 var(--v-pad);position:relative}
        .talk input{flex:1;border:1px solid var(--divider-color);border-radius:10px;padding:9px 12px;background:var(--ha-card-background,var(--card-background-color));color:var(--primary-text-color);font-size:.92rem}
        .tbtn{display:flex;align-items:center;justify-content:center;width:44px;border-radius:10px;cursor:pointer;flex-shrink:0;user-select:none}
        .tbtn ha-icon{--mdc-icon-size:22px}
        .tbtn.send{background:var(--primary-color);color:#fff}
        .tbtn.micbtn,.tbtn.sndbtn{background:color-mix(in srgb,var(--primary-color) 14%,transparent);color:var(--primary-color)}
        .tbtn.micbtn.rec{background:var(--error-color,#e74c3c);color:#fff;animation:vpulse 1.2s infinite}
        @keyframes vpulse{0%{box-shadow:0 0 0 0 rgba(231,76,60,.5)}70%{box-shadow:0 0 0 9px rgba(231,76,60,0)}100%{box-shadow:0 0 0 0 rgba(231,76,60,0)}}
        .recpop{position:absolute;bottom:calc(100% + 8px);right:var(--v-pad);display:none;align-items:center;gap:8px;background:var(--card-background-color,#222);border:1px solid var(--divider-color);border-radius:12px;padding:8px 14px;box-shadow:0 8px 24px rgba(0,0,0,.3);z-index:30;white-space:nowrap}
        .recpop.on,.recpop.sending{display:flex}
        .recdot{width:10px;height:10px;border-radius:50%;background:var(--error-color,#e74c3c);animation:vblink 1s infinite}
        .recpop.sending .recdot{background:var(--primary-color);animation:none}
        @keyframes vblink{0%,100%{opacity:1}50%{opacity:.25}}
        .rectxt{font-size:.82rem;color:var(--primary-text-color)}
        .mic{margin:8px var(--v-pad) 0;padding:12px;border:none;border-radius:12px;background:var(--primary-color);color:#fff;width:calc(100% - 2*var(--v-pad));font-size:1rem;font-weight:600;cursor:pointer;touch-action:none;user-select:none}
        .mic.rec{background:var(--error-color,#c0392b)}
        .micmsg{padding:4px var(--v-pad) 0;font-size:.78rem;color:var(--secondary-text-color)}
        .mic ha-icon,.snd ha-icon{--mdc-icon-size:20px;vertical-align:middle}
        .playsnd{padding:8px var(--v-pad) 0}
        .playsnd .snd{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:11px;border:1px solid var(--divider-color);border-radius:12px;background:color-mix(in srgb,var(--primary-color) 8%,transparent);color:var(--primary-text-color);cursor:pointer;font-size:.95rem;font-weight:500}
        .playsnd .snd ha-icon{color:var(--primary-color)}
        .footer{display:flex;justify-content:flex-end;padding:8px var(--v-pad) 12px}
        .link{font-size:.82rem;color:var(--secondary-text-color);cursor:pointer;display:flex;align-items:center;gap:4px}
        .link:active{color:var(--primary-color)}
        .zed{padding:0 var(--v-pad)}
        .zedimg{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:10px;overflow:hidden;touch-action:none;user-select:none}
        .zedimg img{width:100%;height:100%;object-fit:cover;display:block;opacity:.85;pointer-events:none}
        .zedimg .zbg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:.9}
        .zbox{position:absolute;border:2px solid var(--primary-color);background:color-mix(in srgb,var(--primary-color) 16%,transparent);box-sizing:border-box;cursor:move;touch-action:none}
        .zh{position:absolute;width:16px;height:16px;background:var(--primary-color);border:2px solid #fff;border-radius:50%;box-sizing:border-box;touch-action:none}
        .zh.tl{left:-9px;top:-9px;cursor:nwse-resize}.zh.tr{right:-9px;top:-9px;cursor:nesw-resize}
        .zh.bl{left:-9px;bottom:-9px;cursor:nesw-resize}.zh.br{right:-9px;bottom:-9px;cursor:nwse-resize}
        .zctrl{display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap}
        .zsens{font-size:.82rem;color:var(--secondary-text-color);display:flex;gap:6px;align-items:center}
        .zsens span{padding:4px 10px;border:1px solid var(--divider-color);border-radius:999px;cursor:pointer}
        .zsens span.on{background:color-mix(in srgb,var(--primary-color) 18%,transparent);color:var(--primary-color);border-color:var(--primary-color)}
        .zsave{margin-left:auto;padding:9px 16px;border:none;border-radius:10px;background:var(--primary-color);color:#fff;cursor:pointer;font-weight:600}
        .zmsg{font-size:.78rem;color:var(--secondary-text-color);padding:6px 0 2px}
        .sed{padding:0 var(--v-pad)}
        .slot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px;border:1px solid var(--divider-color);border-radius:12px;margin-bottom:8px}
        .stimes{display:flex;align-items:center;gap:6px}
        .stimes input{border:1px solid var(--divider-color);border-radius:8px;padding:5px 7px;background:var(--ha-card-background,var(--card-background-color));color:var(--primary-text-color)}
        .sdays{display:flex;gap:4px;flex-wrap:wrap}
        .sdays span{min-width:30px;height:28px;padding:0 4px;display:flex;align-items:center;justify-content:center;border:1px solid var(--divider-color);border-radius:14px;font-size:.76rem;cursor:pointer}
        .sdays span.on{background:color-mix(in srgb,var(--primary-color) 18%,transparent);color:var(--primary-color);border-color:var(--primary-color)}
        .sdel{--mdc-icon-size:20px;color:var(--secondary-text-color);cursor:pointer;margin-left:auto}
        .sbar{display:flex;gap:8px;align-items:center;margin-top:4px}
        .saddslot{padding:8px 14px;border:1px dashed var(--divider-color);border-radius:10px;background:transparent;color:var(--primary-text-color);cursor:pointer}
        .sbar .zsave{margin-left:auto}
        #stack > *,.leftcol{min-width:0}
        .childgrid{box-sizing:border-box}
        .childgrid > *{overflow:hidden}
        .hkb{display:none;font-size:.75rem;font-weight:600;color:var(--secondary-text-color);white-space:nowrap}
        /* telefono */
        ha-card.mob{--v-pad:8px}
        .mob .hdr{padding:8px 12px 4px}
        .mob .hkb{display:inline}
        .mob .camwrap{margin:2px 6px 6px;border-radius:10px}
        .mob .camkbps{display:none}
        .mob .camzoom{top:auto;bottom:10px;left:10px;right:auto;margin-top:0}
        .mob .camzoom .zin,.mob .camzoom .zout{display:none}
        .mob .camzoom .zbtn{width:32px;height:32px}
        .mob .camzoom .zbtn ha-icon{--mdc-icon-size:18px}
        .mob .childgrid.swgrid,.mob .childgrid.selgrid{grid-template-columns:repeat(2,minmax(0,1fr))}
        .mob .section{margin:6px var(--v-pad)}
        .mob .sect{padding:11px 12px}
        .camtxt.mob{position:static;max-width:none;margin:0 8px 6px;pointer-events:auto;gap:6px}
        .camtxt.mob.notlive{display:none}
        .camtxt.mob .camov{color:var(--primary-text-color);background:color-mix(in srgb,var(--primary-color) 9%,transparent);font-size:13px}
        .camtxt.mob .camperson{color:#fff;background:rgba(220,38,38,.9)}
        .camtxt.mob .camalert{white-space:normal;border-radius:10px}
        .camtxt.mob .camdesc{-webkit-line-clamp:unset;cursor:pointer}
        .camtxt.mob .camdesc.show{display:block}
        .camtxt.mob .camdesc span{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
        .camtxt.mob .camdesc.open span{display:block}
      </style>
      <ha-card class="${mob ? "mob" : ""}">
        <div class="hdr"><span class="t" id="title"></span><span class="hkb" id="hkb"></span><span class="dot" id="dot"></span></div>
        <div id="stack"></div>
        <div class="footer"><span class="link" id="synclink"><ha-icon icon="mdi:clock-check-outline" style="--mdc-icon-size:18px"></ha-icon> Sincronizza ora</span></div>
      </ha-card>`;
    this._root = root;
    this._childCards = [];
    const ids = this._ids, stack = root.getElementById("stack");

    // colonna sinistra = video + alcune sezioni sotto; colonna destra = il resto (masonry)
    const UNDER_CAM = ["interruttori"];
    const leftcol = document.createElement("div"); leftcol.className = "leftcol";
    const seccol = document.createElement("div"); seccol.className = "seccol";
    const secgrid = document.createElement("div"); secgrid.className = "secgrid";
    seccol.appendChild(secgrid);
    stack.appendChild(leftcol); stack.appendChild(seccol);

    // camera: advanced-camera-card (come le altre camere)
    if (!this._hidden("camera")) {
      const cw = document.createElement("div"); cw.className = "camwrap";
      leftcol.appendChild(cw);
      this._mountCamera(cw);
      const kbl = document.createElement("div"); kbl.className = "camkbps"; cw.appendChild(kbl); this._camkbps = kbl;
      if (this._config.frigate_camera) {
        const box = document.createElement("div"); box.className = "camtxt" + (mob ? " mob" : "");
        (mob ? leftcol : cw).appendChild(box);
        const mk = (cls) => { const d = document.createElement("div"); d.className = "camov " + cls; box.appendChild(d); return d; };
        this._ovPerson = mk("camperson"); this._ovAlert = mk("camalert"); this._ovDesc = mk("camdesc");
        if (mob) this._ovDesc.addEventListener("click", () => this._ovDesc.classList.toggle("open"));
        // Fuori dalla diretta (clip, registrazioni, galleria) scritte e pulsanti della card si nascondono.
        if (this._viewTimer) clearInterval(this._viewTimer);
        this._viewTimer = setInterval(() => {
          if (!cw.isConnected) { clearInterval(this._viewTimer); this._viewTimer = null; return; }
          let v = "live";
          try { v = this._camCard._controller.getViewManager().getView().view || "live"; } catch (e) {}
          cw.classList.toggle("notlive", v !== "live");
          if (mob) box.classList.toggle("notlive", v !== "live");
        }, 500);
      }
      const zc = document.createElement("div"); zc.className = "camzoom";
      zc.innerHTML = `<div class="zbtn zin" title="Zoom avanti"><ha-icon icon="mdi:magnify-plus-outline"></ha-icon></div><div class="zbtn zout" title="Zoom indietro"><ha-icon icon="mdi:magnify-minus-outline"></ha-icon></div>`;
      cw.appendChild(zc);
      if (this._zoom == null) this._zoom = 1;
      const applyZoom = () => { const v = this._camVideo(); if (v) { v.style.transformOrigin = "center center"; v.style.transition = "transform .15s ease"; v.style.transform = "scale(" + this._zoom + ")"; } };
      zc.querySelector(".zin").addEventListener("click", () => { this._zoom = Math.min(5, Math.round(this._zoom * 1.3 * 100) / 100); applyZoom(); });
      zc.querySelector(".zout").addEventListener("click", () => { this._zoom = Math.max(1, Math.round(this._zoom / 1.3 * 100) / 100); if (this._zoom < 1.05) this._zoom = 1; applyZoom(); });
      const mb = document.createElement("div"); mb.className = "zbtn cmic"; mb.title = "Tieni premuto per parlare"; mb.innerHTML = `<ha-icon icon="mdi:microphone"></ha-icon>`;
      zc.appendChild(mb);
      const cpop = document.createElement("div"); cpop.className = "recpop camrec"; cpop.innerHTML = `<span class="recdot"></span><span class="rectxt">Registrando… rilascia per inviare</span>`; cw.appendChild(cpop);
      this._wireMic(mb, cpop);
    }


    // sezioni
    this._chipEls = {}; this._selEls = {};
    for (const [key, title, icon] of SECTIONS) {
      if (this._hidden(key)) continue;
      const { sec, body } = this._section(key, title, icon);

      if (key === "interruttori") {
        const sstyle = this._config.switch_style || "chip";
        if (sstyle === "chip") {
          const chips = document.createElement("div"); chips.className = "chips";
          for (const [k, onI, offI] of SW_ORDER) {
            const c = document.createElement("div"); c.className = "chip";
            c.innerHTML = `<ha-icon></ha-icon><span></span>`;
            c.addEventListener("click", () => this._toggle(ids[k]));
            chips.appendChild(c); this._chipEls[k] = { el: c, on: onI, off: offI };
          }
          body.appendChild(chips);
        } else {
          const g = document.createElement("div"); g.className = "childgrid swgrid";
          body.appendChild(g);
          const SHORT = { led: "Spia LED", record: "Audio", track: "Inseguimento", cam_on: "Telecamera" };
          this._embed(g, SW_ORDER.map(([k]) => this._switchConf(sstyle, ids[k], mob ? SHORT[k] : this._shortName(ids[k]))));
        }

      } else if (key === "impostazioni") {
        if ((this._config.select_style || "dropdown") === "dropdown") {
          const g = document.createElement("div"); g.className = "grid";
          for (const [k, icon2] of SEL_ORDER) {
            const r = document.createElement("div"); r.className = "row";
            r.innerHTML = `<ha-icon icon="${icon2}"></ha-icon><div class="wrap"><label></label><select></select></div>`;
            const sel = r.querySelector("select");
            sel.addEventListener("change", () => this._selOpt(ids[k], sel.value));
            g.appendChild(r); this._selEls[k] = { label: r.querySelector("label"), sel };
          }
          body.appendChild(g);
        } else {
          const g = document.createElement("div"); g.className = "childgrid selgrid"; body.appendChild(g);
          const ss = this._config.select_style;
          this._embed(g, SEL_ORDER.map(([k]) => this._selConf(ss, ids[k], this._shortName(ids[k]))));
        }

      } else if (key === "posizioni") {
        if ((this._config.position_style || "buttons") === "buttons") {
          const grid = document.createElement("div"); grid.className = "pos3";
          const camId = this._ids.camera;
          for (const n of [1, 2, 3]) {
            const card = document.createElement("div"); card.className = "poscard";
            const key = `victure_pos_${camId}_${n}`;
            let saved = null; try { saved = localStorage.getItem(key); } catch (e) {}
            const bg = document.createElement("div"); bg.className = "posbg";
            if (saved) bg.style.backgroundImage = `url(${saved})`;
            const content = document.createElement("div"); content.className = "poscontent";
            content.innerHTML = `<div class="posname"><ha-icon icon="mdi:map-marker-radius"></ha-icon>Posizione ${n}</div><div class="posacts"><button class="pgo"><ha-icon icon="mdi:crosshairs-gps"></ha-icon>Vai</button><button class="psave"><ha-icon icon="mdi:content-save"></ha-icon>Salva</button></div>`;
            card.appendChild(bg); card.appendChild(content);
            content.querySelector(".pgo").addEventListener("click", () => this._press(ids["go" + n]));
            content.querySelector(".psave").addEventListener("click", () => {
              this._press(ids["save" + n]);
              this._snapshot().then((url) => { if (url) { try { localStorage.setItem(key, url); } catch (e) {} bg.style.backgroundImage = `url(${url})`; } });
            });
            grid.appendChild(card);
          }
          body.appendChild(grid);
        } else {
          const posL = [["go1","Vai a 1"],["go2","Vai a 2"],["go3","Vai a 3"],["save1","Salva 1"],["save2","Salva 2"],["save3","Salva 3"]];
          const g = document.createElement("div"); g.className = "childgrid"; g.style.gridTemplateColumns = "1fr 1fr 1fr"; body.appendChild(g);
          this._embed(g, posL.map(([k, nm]) => this._posConf(this._config.position_style, ids[k], nm)));
        }

      } else if (key === "grafico") {
        if (!ids.connected) continue;
        const gc = document.createElement("div"); gc.className = "graph";
        body.appendChild(gc);
        this._mountGraph(gc, ids.connected);

      } else if (key === "parla") {
        const talk = document.createElement("div"); talk.className = "talk";
        talk.innerHTML = `<input placeholder="Scrivi una frase…" /><div class="tbtn send" title="Invia testo"><ha-icon icon="mdi:send"></ha-icon></div><div class="tbtn micbtn" title="Tieni premuto per parlare"><ha-icon icon="mdi:microphone"></ha-icon></div><div class="tbtn sndbtn" title="Riproduci un suono"><ha-icon icon="mdi:music-note"></ha-icon></div><input type="file" accept="audio/*" class="sndfile" style="display:none"><div class="recpop"><span class="recdot"></span><span class="rectxt">Registrando… rilascia per inviare</span></div>`;
        const inp = talk.querySelector("input");
        const send = () => { const t = inp.value.trim(); if (t) { this._hass.callService("victure", "say", { text: t }); inp.value = ""; } };
        talk.querySelector(".send").addEventListener("click", send);
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
        this._wireMic(talk.querySelector(".micbtn"), talk.querySelector(".recpop"));
        const sndfile = talk.querySelector(".sndfile");
        talk.querySelector(".sndbtn").addEventListener("click", () => sndfile.click());
        sndfile.addEventListener("change", async () => {
          const f = sndfile.files && sndfile.files[0]; if (!f) return;
          try { const b64 = await this._blobB64(f); await this._hass.callService("victure", "say_audio", { audio: b64, content_type: f.type || "audio/mpeg" }); } catch (e) {}
          sndfile.value = "";
        });
        body.appendChild(talk);
      } else if (key === "zona") {
        this._buildZone(body);
      } else if (key === "orari") {
        this._buildSched(body);
      }
      (UNDER_CAM.includes(key) ? leftcol : secgrid).appendChild(sec);
    }

    root.getElementById("synclink").addEventListener("click", () => this._press(ids.sync));
    this._built = true;
  }

  _camVideo() {
    if (this._camVid && this._camVid.isConnected) return this._camVid;
    const find = (root, d = 0) => { if (!root || d > 10) return null; const v = root.querySelector && root.querySelector("video"); if (v) return v; const ks = root.querySelectorAll ? root.querySelectorAll("*") : []; for (const k of ks) { if (k.shadowRoot) { const f = find(k.shadowRoot, d + 1); if (f) return f; } } return null; };
    const root = (this._camCard && (this._camCard.shadowRoot || this._camCard)) || this._root;
    this._camVid = find(root);
    return this._camVid;
  }
  async _mountCamera(container) {
    const ids = this._ids;
    const press = (eid) => ({ action: "perform-action", perform_action: "button.press", target: { entity_id: eid }, data: {} });
    const cam = this._hass.states[ids.camera];
    const title = this._config.title || (cam && cam.attributes.friendly_name) || "Camera";
    const fcam = this._config.frigate_camera;
    const cfg = {
      type: "custom:advanced-camera-card",
      cameras: [{
        camera_entity: ids.camera, title, live_provider: "auto",
        ptz: {
          c2r_delay_between_calls_seconds: 0.3, r2c_delay_between_calls_seconds: 0.6,
          actions_up: press(ids.up), actions_down: press(ids.down), actions_left: press(ids.left), actions_right: press(ids.right),
        },
      }],
      live: { display: { mode: "single" }, controls: { ptz: { mode: "on", type: "buttons", position: "bottom-right", hide_pan_tilt: false, hide_zoom: false }, thumbnails: { mode: "none" } }, zoomable: false, preload: true },
      menu: { style: "hover", buttons: { ptz_controls: { enabled: true, permanent: true }, ptz_home: { enabled: true }, expand: { enabled: true }, fullscreen: { enabled: true }, mute: { enabled: true }, screenshot: { enabled: true }, play: { enabled: true }, image: { enabled: true }, microphone: { enabled: false } } },
      status_bar: { position: "bottom", style: "overlay", items: { title: { enabled: true } } },
      dimensions: { aspect_ratio_mode: "dynamic", aspect_ratio: "16:9" },
    };
    if (this._mobile) {
      // telefono: niente barra del titolo sul video (il nome e' gia' sopra), zoom con due dita, PTZ piu' piccolo
      cfg.status_bar.items.title.enabled = false;
      cfg.live.zoomable = true;
      cfg.menu.style = "hidden";
      cfg.menu.buttons.expand.enabled = false;
      cfg.menu.buttons.image.enabled = false;
    }
    if (fcam) this._frigatize(cfg, fcam);
    if (this._mobile) {
      cfg.live.controls.ptz.style = Object.assign({}, cfg.live.controls.ptz.style || {}, { transform: "scale(0.78)", "transform-origin": "bottom right" });
    }
    try {
      const helpers = await window.loadCardHelpers();
      const el = helpers.createCardElement(cfg);
      el.hass = this._hass;
      container.appendChild(el);
      this._childCards.push(el);
      this._camCard = el;
    } catch (e) { container.textContent = "camera non disponibile"; }
  }
  // Con frigate_camera il video passa dalla camera di Frigate: eventi, clip, registrazioni,
  // timeline (dal menu), miniature in un cassetto sopra il video e scritte sul video.
  _frigatize(cfg, fcam) {
    // Il video resta quello della camera Victure (stesso collegamento della card originale: con il
    // live provider go2rtc di Frigate advanced-camera-card non segnala il video caricato e nasconde il PTZ);
    // eventi, clip, registrazioni e timeline arrivano da Frigate tramite il motore "frigate".
    const c = cfg.cameras[0];
    const fst = this._hass.states[fcam];
    c.engine = "frigate";
    c.frigate = { camera_name: fcam.split(".")[1], client_id: (fst && fst.attributes.client_id) || "frigate" };
    c.triggers = { occupancy: true, motion: true };
    cfg.view = { triggers: { show_trigger_status: true, filter_selected_camera: true, untrigger_delay_seconds: 15,
      actions: { trigger: "media", untrigger: "default", interaction_mode: "all" } } };
    cfg.cameras_global = { media: { type: "events", events_type: "snapshots" } };
    const mob = this._mobile;
    cfg.live.controls.thumbnails = mob ? { mode: "none" } : { mode: "right", size: 100 };
    cfg.menu.style = mob ? "hidden" : "hover-card";
    Object.assign(cfg.menu.buttons, {
      live: { enabled: true }, clips: { enabled: true }, snapshots: { enabled: true },
      recordings: { enabled: true }, timeline: { enabled: true },
    });
    cfg.live.controls.ptz = { mode: "on", hide_pan_tilt: false, hide_zoom: false, style: mob ? { bottom: "8px", right: "6px" } : { bottom: "56px", right: "5%" } };
    // Visualizzatore clip come le card telecamere della montagna: frecce ai lati per scorrere le clip,
    // scorrimento a slide, riproduzione automatica; dal menu "Live" si torna alla diretta.
    cfg.media_viewer = {
      auto_play: ["selected", "visible"], auto_pause: ["unselected"], transition_effect: "slide",
      controls: { next_previous: { style: "chevrons", size: 32 }, thumbnails: mob ? { mode: "below", size: 75 } : { mode: "right", size: 100 }, timeline: { mode: "none" } },
    };
    // Pulsanti sul video come le card telecamere della montagna: in diretta una freccia a sinistra apre le
    // clip; nelle clip/registrazioni un pulsante rosso in alto a destra riporta alla diretta.
    const btn = (extra) => Object.assign({
      left: "2%", top: "50%", color: "white", "z-index": "10", position: "absolute",
      transform: "translate(0, -50%)", display: "flex", "align-items": "center", "justify-content": "center",
      "line-height": "0", padding: "0", "box-sizing": "border-box",
    }, extra);
    cfg.elements = [
      { type: "custom:advanced-camera-card-conditional", conditions: [{ condition: "view", views: ["live"] }],
        elements: [{ type: "icon", icon: "mdi:chevron-left", title: "Clip precedenti",
          style: btn({ opacity: "0.85", "--mdc-icon-size": "clamp(18px, 1.8vw, 34px)", background: "rgba(0,0,0,0.35)",
            "border-radius": "50%", width: "clamp(24px, 2.4vw, 44px)", height: "clamp(24px, 2.4vw, 44px)" }),
          tap_action: { action: "fire-dom-event", advanced_camera_card_action: "clips" } }] },
      { type: "custom:advanced-camera-card-conditional",
        conditions: [{ condition: "view", views: ["media", "clip", "clips", "recording", "recordings", "snapshot", "snapshots", "timeline"] }],
        elements: [{ type: "icon", icon: "mdi:cctv", title: "Torna alla diretta",
          style: btn({ left: "auto", right: "2%", top: "28%", transform: "none", opacity: "0.9", "--mdc-icon-size": "clamp(14px, 1.2vw, 24px)", background: "rgba(200,0,0,0.6)",
            "border-radius": "999px", width: "clamp(30px, 2.6vw, 50px)", height: "clamp(22px, 1.9vw, 36px)" }),
          tap_action: { action: "fire-dom-event", advanced_camera_card_action: "live" } }] },
    ];
  }
  async _mountGraph(container, entity) {
    try {
      const helpers = await window.loadCardHelpers();
      const gs = this._config.graph_style || "timeline";
      let cfg;
      if (gs === "uptime") {
        cfg = { type: "custom:uptime-card", entity,
          alias: { ok: "Connesso", ko: "Disconnesso" },
          duration: { quantity: 24, unit: "hour" },
          bar: { height: 40, round: 3, spacing: 3, amount: 40 },
          color: { ok: "#45C669", ko: "#C66445", half: "#C6B145", none: "#C9C9C9" },
          show: { header: false, title: false, icon: false, status: false, timeline: true, average: false, footer: true } };
      } else if (gs === "mini") {
        cfg = { type: "custom:mini-graph-card", entities: [{ entity, name: "Connessione" }], hours_to_show: 24, points_per_hour: 4, line_color: "var(--success-color)", show: { labels: false, name: false } };
      } else if (gs === "apex") {
        cfg = { type: "custom:apexcharts-card", graph_span: "24h", header: { show: false }, yaxis: [{ min: 0, max: 1, decimals: 0 }], series: [{ entity, name: "Connessione", type: "area", curve: "stepline", color: "var(--success-color)", transform: "return x === 'on' ? 1 : 0;" }] };
      } else {
        cfg = { type: "history-graph", entities: [{ entity, name: "Connessione" }], hours_to_show: 24, show_names: false };
      }
      const el = helpers.createCardElement(cfg);
      el.hass = this._hass;
      container.appendChild(el);
      this._graphEl = el;
      if (gs === "uptime") {
        const hdr = document.createElement("div"); hdr.className = "ghdr";
        hdr.innerHTML = `<ha-icon class="gicon" icon="mdi:cctv"></ha-icon><div class="gtxt"><div class="gtitle"></div><div class="gstatus"></div></div><ha-icon class="vheart" icon="mdi:heart"></ha-icon>`;
        container.insertBefore(hdr, container.firstChild);
        this._ghdr = hdr;
        this._updateGraphHeader();
      }
    } catch (e) { container.textContent = "grafico non disponibile"; }
  }

  _updateGraphHeader() {
    if (!this._ghdr) return;
    const hass = this._hass, ids = this._ids;
    const cam = hass.states[ids.camera];
    const camName = this._config.title || (cam && cam.attributes.friendly_name) || "Camera";
    const c = ids.connected && hass.states[ids.connected];
    const on = c && c.state === "on";
    this._ghdr.classList.toggle("off", !on);
    this._ghdr.querySelector(".gtitle").textContent = camName;
    let status = "Disconnesso";
    if (on && c.last_changed) {
      const s = Math.max(0, Math.floor((Date.now() - new Date(c.last_changed).getTime()) / 1000));
      const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
      status = "Connesso da " + (d > 0 ? d + "g " : "") + h + "h " + m + "m";
    }
    const kb = ids.kbps && hass.states[ids.kbps];
    const kbok = kb && kb.state && kb.state !== "unknown" && kb.state !== "unavailable" && !isNaN(+kb.state);
    if (on && kbok) status += " · " + Math.round(+kb.state) + " kbit/s";
    this._ghdr.querySelector(".gstatus").textContent = status;
  }

  _blobB64(blob) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(new Error("read")); r.readAsDataURL(blob); });
  }
  _wireMic(btn, pop) {
    const txt = pop.querySelector(".rectxt");
    let mr = null, chunks = [];
    const start = async () => {
      if (mr && mr.state === "recording") return;
      try {
        const st = await navigator.mediaDevices.getUserMedia({ audio: true });
        mr = new MediaRecorder(st); chunks = [];
        mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
        mr.onstop = async () => {
          st.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: mr.mimeType || "audio/webm" });
          pop.classList.remove("on"); pop.classList.add("sending"); txt.textContent = "invio…";
          try { const b64 = await this._blobB64(blob); await this._hass.callService("victure", "say_audio", { audio: b64, content_type: blob.type || "audio/webm" }); txt.textContent = "inviato"; }
          catch (e) { txt.textContent = "errore"; }
          setTimeout(() => pop.classList.remove("sending"), 800);
        };
        mr.start(); btn.classList.add("rec"); txt.textContent = "Registrando… rilascia per inviare"; pop.classList.remove("sending"); pop.classList.add("on");
      } catch (e) { txt.textContent = "microfono negato"; pop.classList.add("on"); setTimeout(() => pop.classList.remove("on"), 1600); }
    };
    const stop = () => { try { if (mr && mr.state === "recording") mr.stop(); } catch (e) {} btn.classList.remove("rec"); pop.classList.remove("on"); };
    btn.addEventListener("mousedown", start); btn.addEventListener("mouseup", stop); btn.addEventListener("mouseleave", stop);
    btn.addEventListener("touchstart", (e) => { e.preventDefault(); start(); }, { passive: false });
    btn.addEventListener("touchend", (e) => { e.preventDefault(); stop(); }, { passive: false });
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  _buildPlaySound(body) {
    const wrap = document.createElement("div"); wrap.className = "playsnd";
    const btn = document.createElement("button"); btn.className = "snd"; btn.innerHTML = `<ha-icon icon="mdi:music-note"></ha-icon> Riproduci un suono`;
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "audio/*"; inp.style.display = "none";
    const msg = document.createElement("div"); msg.className = "micmsg";
    btn.addEventListener("click", () => inp.click());
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      msg.textContent = "invio " + f.name + "…";
      try {
        const b64 = await this._blobB64(f);
        await this._hass.callService("victure", "say_audio", { audio: b64, content_type: f.type || "audio/mpeg" });
        msg.textContent = "riprodotto: " + f.name;
      } catch (e) { msg.textContent = "errore: " + (e.message || e); }
      inp.value = "";
    });
    wrap.appendChild(btn); wrap.appendChild(inp);
    body.appendChild(wrap); body.appendChild(msg);
  }

  _buildZone(body) {
    const cam = this._hass.states[this._ids.camera];
    const wrap = document.createElement("div"); wrap.className = "zed";
    wrap.innerHTML = `
      <div class="zedimg">
        <div class="zbox"><span class="zh tl"></span><span class="zh tr"></span><span class="zh bl"></span><span class="zh br"></span></div>
      </div>
      <div class="zctrl">
        <div class="zsens">Sensibilità
          <span data-s="1">Bassa</span><span data-s="2">Media</span><span data-s="3" class="on">Alta</span>
        </div>
        <button class="zsave">Salva zona</button>
      </div>
      <div class="zmsg"></div>`;
    body.appendChild(wrap);
    const imgBox = wrap.querySelector(".zedimg"), box = wrap.querySelector(".zbox"), msg = wrap.querySelector(".zmsg");
    if (cam) { const cs = document.createElement("ha-camera-stream"); cs.hass = this._hass; cs.stateObj = cam; cs.className = "zbg"; imgBox.insertBefore(cs, imgBox.firstChild); this._childCards.push(cs); }
    let sens = 3;
    let st = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
    const apply = () => { box.style.left = (st.x*100)+"%"; box.style.top = (st.y*100)+"%"; box.style.width = (st.w*100)+"%"; box.style.height = (st.h*100)+"%"; };
    apply();
    const rect = () => imgBox.getBoundingClientRect();
    let drag = null;
    const onMove = (e) => {
      if (!drag) return; const r = rect(); const dx = (e.clientX-drag.sx)/r.width, dy = (e.clientY-drag.sy)/r.height; const s0 = drag.st;
      if (drag.mode === "move") { st.x = Math.max(0, Math.min(1-s0.w, s0.x+dx)); st.y = Math.max(0, Math.min(1-s0.h, s0.y+dy)); }
      else { let x0 = s0.x, y0 = s0.y, x1 = s0.x+s0.w, y1 = s0.y+s0.h;
        if (drag.mode.includes("l")) x0 = Math.min(x1-0.06, Math.max(0, s0.x+dx));
        if (drag.mode.includes("r")) x1 = Math.max(x0+0.06, Math.min(1, s0.x+s0.w+dx));
        if (drag.mode.includes("t")) y0 = Math.min(y1-0.06, Math.max(0, s0.y+dy));
        if (drag.mode.includes("b")) y1 = Math.max(y0+0.06, Math.min(1, s0.y+s0.h+dy));
        st = { x: x0, y: y0, w: x1-x0, h: y1-y0 }; }
      apply();
    };
    const onUp = () => { drag = null; window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
    const onDown = (e, mode) => { e.preventDefault(); e.stopPropagation(); drag = { mode, sx: e.clientX, sy: e.clientY, st: { ...st } }; window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); };
    box.addEventListener("pointerdown", (e) => { if (e.target.classList.contains("zh")) return; onDown(e, "move"); });
    wrap.querySelector(".tl").addEventListener("pointerdown", (e) => onDown(e, "tl"));
    wrap.querySelector(".tr").addEventListener("pointerdown", (e) => onDown(e, "tr"));
    wrap.querySelector(".bl").addEventListener("pointerdown", (e) => onDown(e, "bl"));
    wrap.querySelector(".br").addEventListener("pointerdown", (e) => onDown(e, "br"));
    wrap.querySelectorAll(".zsens span").forEach((sp) => sp.addEventListener("click", () => { sens = +sp.dataset.s; wrap.querySelectorAll(".zsens span").forEach((x) => x.classList.toggle("on", x === sp)); }));
    wrap.querySelector(".zsave").addEventListener("click", () => {
      const x0 = Math.round(st.x*31), y0 = Math.round(st.y*23), x1 = Math.round((st.x+st.w)*31), y1 = Math.round((st.y+st.h)*23);
      msg.textContent = "invio…";
      this._hass.callService("victure", "set_zone", { x0, y0, x1, y1, sensitivity: sens }).then(
        () => { msg.textContent = `zona inviata (${x0},${y0})-(${x1},${y1}) · sens ${sens}`; },
        (e) => { msg.textContent = "errore: " + (e.message || e); });
    });
  }

  _buildSched(body) {
    const DAYS = ["Lu","Ma","Me","Gi","Ve","Sa","Do"];
    const wrap = document.createElement("div"); wrap.className = "sed";
    const list = document.createElement("div"); list.className = "slots"; wrap.appendChild(list);
    const addBtn = document.createElement("button"); addBtn.className = "saddslot"; addBtn.textContent = "+ Aggiungi fascia";
    const saveBtn = document.createElement("button"); saveBtn.className = "zsave"; saveBtn.textContent = "Salva orari";
    const msg = document.createElement("div"); msg.className = "zmsg";
    const bar = document.createElement("div"); bar.className = "sbar"; bar.appendChild(addBtn); bar.appendChild(saveBtn);
    wrap.appendChild(bar); wrap.appendChild(msg); body.appendChild(wrap);
    const mkTime = (mins) => {
      const w = document.createElement("div"); w.className = "tpick";
      const state = { h: Math.floor(mins / 60), m: mins % 60 };
      const mkNum = (key, max) => {
        const b = document.createElement("div"); b.className = "tnum";
        const lab = document.createElement("span"); lab.className = "tlab"; lab.textContent = String(state[key]).padStart(2, "0"); b.appendChild(lab);
        const menu = document.createElement("div"); menu.className = "tmenu";
        const mark = () => menu.querySelectorAll(".topt").forEach((o) => o.classList.toggle("on", +o.dataset.v === state[key]));
        for (let i = 0; i < max; i++) { const o = document.createElement("div"); o.className = "topt"; o.dataset.v = i; o.textContent = String(i).padStart(2, "0"); o.addEventListener("click", (e) => { e.stopPropagation(); state[key] = i; lab.textContent = String(i).padStart(2, "0"); b.classList.remove("open"); mark(); }); menu.appendChild(o); }
        mark(); b.appendChild(menu);
        b.addEventListener("click", (e) => { e.stopPropagation(); const wasOpen = b.classList.contains("open"); w.querySelectorAll(".tnum.open").forEach((x) => x.classList.remove("open")); if (!wasOpen) { b.classList.add("open"); const cur = menu.querySelector(".topt.on"); if (cur) cur.scrollIntoView({ block: "center" }); } });
        return b;
      };
      const hb = mkNum("h", 24), mb = mkNum("m", 60);
      const sep = document.createElement("span"); sep.className = "tsep"; sep.textContent = ":";
      w.appendChild(hb); w.appendChild(sep); w.appendChild(mb);
      w._val = () => state.h * 60 + state.m;
      return w;
    };
    document.addEventListener("click", () => wrap.querySelectorAll(".tnum.open").forEach((x) => x.classList.remove("open")));
    const mkSlot = (start = 480, end = 1200, days = [0,1,2,3,4,5,6]) => {
      if (list.children.length >= 3) return;
      const row = document.createElement("div"); row.className = "slot";
      const times = document.createElement("div"); times.className = "stimes";
      const t0 = mkTime(start), t1 = mkTime(end);
      const arrow = document.createElement("span"); arrow.className = "tarrow"; arrow.textContent = "→";
      times.appendChild(t0); times.appendChild(arrow); times.appendChild(t1);
      const dwrap = document.createElement("div"); dwrap.className = "sdays";
      dwrap.innerHTML = DAYS.map((d, i) => `<span data-d="${i}"${days.includes(i) ? ' class="on"' : ''}>${d}</span>`).join("");
      dwrap.querySelectorAll("span").forEach((sp) => sp.addEventListener("click", () => sp.classList.toggle("on")));
      const del = document.createElement("ha-icon"); del.className = "sdel"; del.setAttribute("icon", "mdi:delete");
      del.addEventListener("click", () => row.remove());
      row.appendChild(times); row.appendChild(dwrap); row.appendChild(del);
      row._t0 = t0; row._t1 = t1;
      list.appendChild(row);
    };
    mkSlot();
    addBtn.addEventListener("click", () => mkSlot());
    saveBtn.addEventListener("click", () => {
      const slots = [];
      list.querySelectorAll(".slot").forEach((row) => {
        let start = row._t0._val(), end = row._t1._val();
        if (end <= start) end = Math.min(1439, start + 1);
        const days = [...row.querySelectorAll(".sdays span.on")].map((s2) => +s2.dataset.d);
        if (days.length) slots.push({ start, end, days, enabled: true });
      });
      msg.textContent = "invio…";
      this._hass.callService("victure", "set_schedule", { slots }).then(
        () => { msg.textContent = `orari inviati · ${slots.length} fasce`; },
        (e) => { msg.textContent = "errore: " + (e.message || e); });
    });
  }

  _update() {
    const hass = this._hass, r = this._root, ids = this._ids;
    const _pre = (hass.states[ids.camera] && hass.states[ids.camera].attributes.friendly_name) || "";
    const short = (fn) => (fn && _pre && fn.indexOf(_pre) === 0) ? (fn.slice(_pre.length).trim() || fn) : (fn || "");
    r.getElementById("title").textContent = this._config.title || _pre || "Victure";
    const conn = ids.connected && hass.states[ids.connected];
    r.getElementById("dot").className = "dot" + (conn && conn.state === "on" ? " on" : "");
    this._updateGraphHeader();
    if (this._ovAlert) {
      const h = this._hass, cfg = this._config;
      const val = (e, extra = []) => { const st = e && h.states[e]; const v = st && st.state; return v && !["unknown", "unavailable", "", ...extra].includes(v) ? v : ""; };
      const a = val(cfg.alert_entity), d = val(cfg.description_entity, ["Nessuna descrizione"]);
      const pe = "binary_sensor." + cfg.frigate_camera.split(".")[1] + "_person_occupancy";
      this._ovAlert.textContent = a ? "🔔 " + a : ""; this._ovAlert.classList.toggle("show", !!a);
      const dt = d ? "🤖 " + d : "";
      if (this._mobile) { let sp = this._ovDesc.firstElementChild; if (!sp) { this._ovDesc.textContent = ""; sp = document.createElement("span"); this._ovDesc.appendChild(sp); } sp.textContent = dt; }
      else this._ovDesc.textContent = dt; this._ovDesc.classList.toggle("show", !!d);
      const p = h.states[pe] && h.states[pe].state === "on";
      this._ovPerson.textContent = p ? "🧍 Persona" : ""; this._ovPerson.classList.toggle("show", p);
    }
    if (this._camkbps) {
      const kb = ids.kbps && hass.states[ids.kbps];
      const kok = kb && kb.state && kb.state !== "unavailable" && !isNaN(+kb.state);
      this._camkbps.textContent = kok ? ("⚡ " + Math.round(+kb.state) + " kbit/s") : "";
      this._camkbps.style.display = kok ? "" : "none";
      const hk = r.getElementById("hkb"); if (hk) hk.textContent = kok ? ("⚡ " + Math.round(+kb.state) + " kbit/s") : "";
    }
    { const v = this._camVideo(); const want = "scale(" + (this._zoom || 1) + ")"; if (v && v.style.transform !== want) { v.style.transformOrigin = "center center"; v.style.transform = want; } }
    const cs = hass.states[ids.camera];
    if (cs && this._cam) { this._cam.hass = hass; this._cam.stateObj = cs; }
    for (const [k, o] of Object.entries(this._chipEls)) {
      const st = ids[k] && hass.states[ids[k]];
      const on = st && st.state === "on";
      o.el.classList.toggle("on", !!on);
      o.el.querySelector("ha-icon").setAttribute("icon", on ? o.on : o.off);
      o.el.querySelector("span").textContent = st ? short(st.attributes.friendly_name) : k;
    }
    for (const [k, o] of Object.entries(this._selEls)) {
      const st = ids[k] && hass.states[ids[k]];
      if (!st) { o.sel.innerHTML = ""; continue; }
      o.label.textContent = short(st.attributes.friendly_name);
      const opts = st.attributes.options || [];
      if (o.sel.dataset.sig !== opts.join("|")) {
        o.sel.innerHTML = opts.map((op) => `<option value="${op}">${op}</option>`).join("");
        o.sel.dataset.sig = opts.join("|");
      }
      o.sel.value = st.state;
    }
  }
}
customElements.define("victure-card", VictureCard);

// ---- Editor grafico per il visual editor di Lovelace ----
const VC_SECTIONS = [
  { value: "interruttori", label: "Interruttori" },
  { value: "impostazioni", label: "Impostazioni" },
  { value: "zona", label: "Zona di rilevamento" },
  { value: "orari", label: "Orari di rilevamento" },
  { value: "posizioni", label: "Posizioni" },
  { value: "grafico", label: "Connessione" },
  { value: "parla", label: "Parla" },
];
const VC_LABELS = {
  camera: "Telecamera", frigate_camera: "Camera Frigate (facoltativa: eventi, clip, timeline)",
  alert_entity: "Entità ultimo avviso (con Frigate)", description_entity: "Entità descrizione AI (con Frigate)",
  title: "Titolo", camera_height: "Altezza max camera (vuoto = 16:9 automatico)",
  max_width: "Larghezza massima card (es. 520px)",
  collapsible: "Sezioni richiudibili", hide: "Sezioni nascoste", collapsed: "Sezioni chiuse all'avvio",
  switch_style: "Stile interruttori", select_style: "Stile selettori",
  position_style: "Stile posizioni", graph_style: "Stile grafico",
};
const VC_OPTS = (vals) => vals.map((v) => ({ value: v, label: v }));

class VictureCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._render(); }
  set hass(h) { this._hass = h; this._render(); }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (e) => {
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: e.detail.value } }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = this._config;
    this._form.schema = [
      { name: "camera", required: true, selector: { entity: { domain: "camera" } } },
      { name: "frigate_camera", selector: { entity: { domain: "camera" } } },
      { name: "alert_entity", selector: { entity: {} } },
      { name: "description_entity", selector: { entity: {} } },
      { name: "title", selector: { text: {} } },
      { name: "camera_height", selector: { text: {} } },
      { name: "max_width", selector: { text: {} } },
      { name: "collapsible", selector: { boolean: {} } },
      { name: "hide", selector: { select: { multiple: true, mode: "list", options: VC_SECTIONS } } },
      { name: "collapsed", selector: { select: { multiple: true, mode: "list", options: VC_SECTIONS } } },
      { name: "switch_style", selector: { select: { mode: "dropdown", options: VC_OPTS(["chip", "mushroom", "button", "tile"]) } } },
      { name: "select_style", selector: { select: { mode: "dropdown", options: VC_OPTS(["dropdown", "tile", "features"]) } } },
      { name: "position_style", selector: { select: { mode: "dropdown", options: VC_OPTS(["buttons", "mushroom", "button", "features"]) } } },
      { name: "graph_style", selector: { select: { mode: "dropdown", options: VC_OPTS(["timeline", "uptime", "mini", "apex"]) } } },
    ];
    this._form.computeLabel = (s) => VC_LABELS[s.name] || s.name;
  }
}
if (!customElements.get("victure-card-editor")) customElements.define("victure-card-editor", VictureCardEditor);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "victure-card",
  name: "Victure PC530",
  description: "Scheda unica per la telecamera Victure PC530 (camera, PTZ, rilevamenti, posizioni, parla).",
  preview: true,
  documentationURL: "https://github.com/Itstommy10/ha-victure-pc530",
});
console.info("%c VICTURE-CARD v2 ", "background:#2a8a55;color:#fff", "caricata");
