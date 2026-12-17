"""Victure camera (live stream from the go2rtc RTSP republished by the bridge)."""
from __future__ import annotations

from homeassistant.components.camera import Camera, CameraEntityFeature
from homeassistant.core import HomeAssistant
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from . import VictureConfigEntry
from .const import CONF_STREAM, DEFAULT_STREAM, DOMAIN


async def async_setup_entry(hass: HomeAssistant, entry: VictureConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([VictureCamera(entry.runtime_data)])


class VictureCamera(Camera):
    _attr_has_entity_name = True
    _attr_name = None
    _attr_supported_features = CameraEntityFeature.STREAM

    def __init__(self, coordinator) -> None:
        super().__init__()
        self._coordinator = coordinator
        entry = coordinator.entry
        self._url = entry.data.get(CONF_STREAM, DEFAULT_STREAM)
        self._attr_unique_id = f"{entry.entry_id}_camera"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=entry.title, manufacturer="Victure", model="PC530",
        )

    async def stream_source(self) -> str | None:
        return self._url

    @property
    def available(self) -> bool:
        return self._coordinator.last_update_success and self._coordinator.connected
