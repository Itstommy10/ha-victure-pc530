"""DataUpdateCoordinator for Victure: polls /health and the real state (0x45)."""
from __future__ import annotations

from datetime import timedelta
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .api import VictureBridge, VictureApiError
from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)


class VictureCoordinator(DataUpdateCoordinator[dict]):
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, bridge: VictureBridge) -> None:
        super().__init__(hass, _LOGGER, name=DOMAIN, update_interval=timedelta(seconds=30))
        self.entry = entry
        self.bridge = bridge

    async def _async_update_data(self) -> dict:
        try:
            health = await self.bridge.health()
        except VictureApiError as err:
            raise UpdateFailed(str(err)) from err
        state = None
        try:
            state = await self.bridge.get_status()
        except VictureApiError:
            state = None
        return {**(health or {}), "state": state}

    @property
    def connected(self) -> bool:
        return bool((self.data or {}).get("session_connected"))

    @property
    def video_healthy(self) -> bool:
        return bool(((self.data or {}).get("video") or {}).get("healthy"))

    @property
    def real_state(self) -> dict | None:
        return (self.data or {}).get("state")
