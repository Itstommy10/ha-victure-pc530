"""The Victure PC530 integration."""
from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import VictureBridge
from .const import CONF_HOST, CONF_PORT, CONF_TOKEN, DEFAULT_PORT, DOMAIN
from .coordinator import VictureCoordinator
from .services import async_register_services

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [
    Platform.CAMERA,
    Platform.BINARY_SENSOR,
    Platform.SENSOR,
    Platform.SWITCH,
    Platform.SELECT,
    Platform.BUTTON,
]

type VictureConfigEntry = ConfigEntry[VictureCoordinator]

_CARD_URL = "/victure_card/victure-card.js"


async def _async_register_card(hass: HomeAssistant) -> None:
    if hass.data.get(f"{DOMAIN}_card"):
        return
    hass.data[f"{DOMAIN}_card"] = True
    from homeassistant.components.http import StaticPathConfig

    card = Path(__file__).parent / "www" / "victure-card.js"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(_CARD_URL, str(card), False)]
    )
    from homeassistant.components.frontend import add_extra_js_url

    # ?v=<mtime>: forza il frontend a riscaricare la card dopo un aggiornamento
    try:
        ver = int(card.stat().st_mtime)
    except OSError:
        ver = 0
    add_extra_js_url(hass, f"{_CARD_URL}?v={ver}")


async def async_setup_entry(hass: HomeAssistant, entry: VictureConfigEntry) -> bool:
    session = async_get_clientsession(hass)
    bridge = VictureBridge(
        session,
        entry.data[CONF_HOST],
        entry.data.get(CONF_PORT, DEFAULT_PORT),
        entry.data[CONF_TOKEN],
    )
    coordinator = VictureCoordinator(hass, entry, bridge)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    async_register_services(hass)
    await _async_register_card(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: VictureConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
