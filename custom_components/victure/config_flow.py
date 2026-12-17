"""Config flow for Victure PC530."""
from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import VictureApiError, VictureBridge
from .const import (
    CONF_HOST, CONF_NAME, CONF_PORT, CONF_STREAM, CONF_TOKEN,
    DEFAULT_NAME, DEFAULT_PORT, DEFAULT_STREAM, DOMAIN,
)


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
        schema = vol.Schema({
            vol.Required(CONF_NAME, default=DEFAULT_NAME): str,
            vol.Required(CONF_HOST): str,
            vol.Required(CONF_PORT, default=DEFAULT_PORT): int,
            vol.Required(CONF_TOKEN): str,
            vol.Required(CONF_STREAM, default=DEFAULT_STREAM): str,
        })
        return self.async_show_form(step_id="user", data_schema=schema, errors=errors)
