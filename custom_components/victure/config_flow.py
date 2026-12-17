"""Config flow for Victure PC530."""
from __future__ import annotations

import os
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import VictureApiError, VictureBridge
from .const import (
    CONF_HOST, CONF_NAME, CONF_PORT, CONF_STREAM, CONF_TOKEN,
    DEFAULT_NAME, DEFAULT_PORT, DEFAULT_STREAM, DOMAIN,
)

SUPERVISOR = "http://supervisor"


async def _addon_defaults(hass) -> dict[str, Any]:
    """Precompila i campi leggendo le opzioni dell'add-on bridge, se installato.

    Funziona su Home Assistant OS/Supervised: interroga l'API del Supervisor,
    trova l'add-on 'victure_bridge' e usa le sue opzioni come valori predefiniti.
    Se l'add-on non c'è (o non siamo su Supervisor) restituisce un dizionario vuoto
    e l'utente compila i campi a mano.
    """
    token = os.environ.get("SUPERVISOR_TOKEN")
    if not token:
        return {}
    session = async_get_clientsession(hass)
    headers = {"Authorization": f"Bearer {token}"}
    try:
        async with session.get(f"{SUPERVISOR}/addons", headers=headers) as resp:
            addons = (await resp.json()).get("data", {}).get("addons", [])
        slug = next(
            (a["slug"] for a in addons if str(a.get("slug", "")).endswith("victure_bridge")),
            None,
        )
        if not slug:
            return {}
        async with session.get(f"{SUPERVISOR}/addons/{slug}/info", headers=headers) as resp:
            info = (await resp.json()).get("data", {})
        opts = info.get("options", {}) or {}
        return {
            CONF_HOST: opts.get("local_ip") or info.get("ip_address") or "",
            CONF_PORT: opts.get("api_port", DEFAULT_PORT),
            CONF_TOKEN: opts.get("api_token", ""),
            CONF_STREAM: opts.get("rtsp_url", DEFAULT_STREAM),
        }
    except Exception:  # noqa: BLE001
        return {}


class VictureConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            session = async_get_clientsession(self.hass)
            bridge = VictureBridge(
                session, user_input[CONF_HOST], user_input[CONF_PORT], user_input[CONF_TOKEN]
            )
            try:
                await bridge.health()
            except VictureApiError:
                errors["base"] = "cannot_connect"
            else:
                await self.async_set_unique_id(f"{user_input[CONF_HOST]}:{user_input[CONF_PORT]}")
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=user_input.get(CONF_NAME, DEFAULT_NAME), data=user_input
                )
            defaults = user_input
        else:
            # Precompila dai dati dell'add-on bridge, se presente.
            defaults = await _addon_defaults(self.hass)

        schema = vol.Schema({
            vol.Required(CONF_NAME, default=defaults.get(CONF_NAME, DEFAULT_NAME)): str,
            vol.Required(CONF_HOST, default=defaults.get(CONF_HOST, "")): str,
            vol.Required(CONF_PORT, default=defaults.get(CONF_PORT, DEFAULT_PORT)): int,
            vol.Required(CONF_TOKEN, default=defaults.get(CONF_TOKEN, "")): str,
            vol.Required(CONF_STREAM, default=defaults.get(CONF_STREAM, DEFAULT_STREAM)): str,
        })
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)
