#!/usr/bin/with-contenv bashio
set -e

mkdir -p /data/private

export X_UID="$(bashio::config 'uid')"
export X_UUID="$(bashio::config 'uuid')"
export X_SECRET="$(bashio::config 'secret')"
export X_TOKEN="$(bashio::config 'api_token')"

# Costruisce camera.json dalle opzioni (senza problemi di virgolette)
python3 - <<'PY'
import json, os
cfg = {
    "uid": os.environ.get("X_UID", ""),
    "uuid": os.environ.get("X_UUID", ""),
    "secret": os.environ.get("X_SECRET", ""),
    "api_token": os.environ.get("X_TOKEN", ""),
}
with open("/data/private/camera.json", "w") as f:
    json.dump(cfg, f)
PY

# rpc-suffix.bin (fornito come base64 nelle opzioni)
RPC="$(bashio::config 'rpc_suffix_b64')"
if bashio::var.has_value "${RPC}"; then
    echo "${RPC}" | base64 -d > /data/private/rpc-suffix.bin
    bashio::log.info "rpc-suffix.bin scritto ($(stat -c%s /data/private/rpc-suffix.bin) byte)"
else
    bashio::log.warning "rpc_suffix_b64 non impostato: il bridge potrebbe non connettersi"
fi

export VICTURE_CONFIG=/data/private/camera.json
export VICTURE_RPC_SUFFIX_FILE=/data/private/rpc-suffix.bin
export VICTURE_CAMERA_IP="$(bashio::config 'camera_ip')"
export VICTURE_LOCAL_IP="$(bashio::config 'local_ip')"
export API_BIND="0.0.0.0"
export API_PORT="$(bashio::config 'api_port')"
export VICTURE_DISCOVERY_PORT="$(bashio::config 'discovery_port')"
export VICTURE_REQUIRE_AUDIO="$(bashio::config 'require_audio')"
export RTSP_URL="$(bashio::config 'rtsp_url')"
export TZ="$(bashio::config 'tz')"

bashio::log.info "Avvio bridge Victure su :${API_PORT} (camera ${VICTURE_CAMERA_IP})"
cd /app
exec python3 -u victure_stream_local.py
