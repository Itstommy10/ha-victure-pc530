"""Constants for the Victure PC530 integration."""
from __future__ import annotations

DOMAIN = "victure"

CONF_HOST = "host"
CONF_PORT = "port"
CONF_TOKEN = "token"
CONF_STREAM = "stream_url"
CONF_NAME = "name"

DEFAULT_PORT = 8765
DEFAULT_NAME = "Victure"
DEFAULT_STREAM = "rtsp://127.0.0.1:8554/victure"

SWITCHES = {
    "led": (1, 0),
    "record_audio": (1, 0),
    "motion": (1, 0),
}

IR_OPTIONS = {"Auto": "auto", "Giorno": "day", "Notte": "night"}
FLIP_OPTIONS = {"Dritta": 0, "Capovolta": 3}
DETECT_LEVELS = {"Spento": 0, "Bassa": 1, "Media": 2, "Alta": 3}
ZONE_OPTIONS = {
    "Tutta": "zone_full",
    "Metà sinistra": "zone_left",
    "Metà destra": "zone_right",
    "Metà alta": "zone_top",
    "Metà bassa": "zone_bottom",
    "Centro": "zone_center",
}
SCHEDULE_OPTIONS = {
    "Sempre (24h)": "sched_always",
    "Solo giorno (08–20)": "sched_day",
    "Solo notte (20–08)": "sched_night",
}
PTZ_DIRECTIONS = {
    "up": "mdi:arrow-up-bold",
    "down": "mdi:arrow-down-bold",
    "left": "mdi:arrow-left-bold",
    "right": "mdi:arrow-right-bold",
    "stop": "mdi:stop",
}
SERVICE_SAY = "say"
SERVICE_SET_ZONE = "set_zone"
SERVICE_SET_SCHEDULE = "set_schedule"
SERVICE_SAY_AUDIO = "say_audio"
