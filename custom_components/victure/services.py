"""Victure services: say, set_zone, set_schedule."""
from __future__ import annotations

import voluptuous as vol

from homeassistant.core import HomeAssistant, ServiceCall
import homeassistant.helpers.config_validation as cv

import base64

from .const import DOMAIN, SERVICE_SAY, SERVICE_SET_ZONE, SERVICE_SET_SCHEDULE, SERVICE_SAY_AUDIO

SAY_SCHEMA = vol.Schema({
    vol.Required("text"): cv.string,
    vol.Optional("volume", default=1.0): vol.Coerce(float),
    vol.Optional("lang", default="it"): cv.string,
})

ZONE_SCHEMA = vol.Schema({
    vol.Required("x0"): vol.All(vol.Coerce(int), vol.Range(min=0, max=31)),
    vol.Required("y0"): vol.All(vol.Coerce(int), vol.Range(min=0, max=23)),
    vol.Required("x1"): vol.All(vol.Coerce(int), vol.Range(min=0, max=31)),
    vol.Required("y1"): vol.All(vol.Coerce(int), vol.Range(min=0, max=23)),
    vol.Optional("sensitivity", default=3): vol.All(vol.Coerce(int), vol.Range(min=1, max=3)),
    vol.Optional("enabled", default=True): cv.boolean,
})

SLOT_SCHEMA = vol.Schema({
    vol.Required("start"): vol.All(vol.Coerce(int), vol.Range(min=0, max=1439)),
    vol.Required("end"): vol.All(vol.Coerce(int), vol.Range(min=1, max=1439)),
    vol.Optional("days", default=[0, 1, 2, 3, 4, 5, 6]): [vol.All(vol.Coerce(int), vol.Range(min=0, max=6))],
    vol.Optional("enabled", default=True): cv.boolean,
})

SCHEDULE_SCHEMA = vol.Schema({
    vol.Required("slots"): vol.All([SLOT_SCHEMA], vol.Length(min=0, max=3)),
})

SAY_AUDIO_SCHEMA = vol.Schema({
    vol.Required("audio"): cv.string,
    vol.Optional("content_type", default="application/octet-stream"): cv.string,
})


def _coordinators(hass: HomeAssistant):
    for entry in hass.config_entries.async_entries(DOMAIN):
        coordinator = getattr(entry, "runtime_data", None)
        if coordinator is not None:
            yield coordinator


def async_register_services(hass: HomeAssistant) -> None:
    if hass.services.has_service(DOMAIN, SERVICE_SAY):
        return

    async def _handle_say(call: ServiceCall) -> None:
        for coordinator in _coordinators(hass):
            await coordinator.bridge.say(
                call.data["text"], volume=call.data["volume"], lang=call.data["lang"]
            )

    async def _handle_zone(call: ServiceCall) -> None:
        d = call.data
        for coordinator in _coordinators(hass):
            await coordinator.bridge.set_zone(
                d["x0"], d["y0"], d["x1"], d["y1"],
                sensitivity=d["sensitivity"], enabled=1 if d["enabled"] else 0,
            )

    async def _handle_schedule(call: ServiceCall) -> None:
        slots = [dict(s) for s in call.data["slots"]]
        for coordinator in _coordinators(hass):
            await coordinator.bridge.set_schedule(slots)

    async def _handle_say_audio(call: ServiceCall) -> None:
        raw = call.data["audio"]
        if isinstance(raw, str) and raw.startswith("data:") and "," in raw:
            raw = raw.split(",", 1)[1]
        try:
            data = base64.b64decode(raw)
        except Exception as err:  # noqa: BLE001
            raise ValueError(f"audio base64 non valido: {err}") from err
        for coordinator in _coordinators(hass):
            await coordinator.bridge.say_audio(data, content_type=call.data["content_type"])

    hass.services.async_register(DOMAIN, SERVICE_SAY, _handle_say, schema=SAY_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_SAY_AUDIO, _handle_say_audio, schema=SAY_AUDIO_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_SET_ZONE, _handle_zone, schema=ZONE_SCHEMA)
    hass.services.async_register(DOMAIN, SERVICE_SET_SCHEDULE, _handle_schedule, schema=SCHEDULE_SCHEMA)
