"""Victure sensor: velocità connessione video (kbit/s)."""
from __future__ import annotations

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.const import UnitOfDataRate
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from . import VictureConfigEntry
from .entity import VictureEntity


async def async_setup_entry(hass: HomeAssistant, entry: VictureConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    coordinator = entry.runtime_data
    async_add_entities([VictureKbps(coordinator)])


class VictureKbps(VictureEntity, SensorEntity):
    _attr_name = "Velocità connessione"
    _attr_native_unit_of_measurement = UnitOfDataRate.KILOBITS_PER_SECOND
    _attr_device_class = SensorDeviceClass.DATA_RATE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:speedometer"
    _attr_suggested_display_precision = 0

    def __init__(self, coordinator) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry.entry_id}_kbps"

    @property
    def native_value(self):
        return (self.coordinator.data or {}).get("video_kbps")
