"""Base entity for Victure."""
from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN
from .coordinator import VictureCoordinator


class VictureEntity(CoordinatorEntity[VictureCoordinator]):
    _attr_has_entity_name = True

    def __init__(self, coordinator: VictureCoordinator) -> None:
        super().__init__(coordinator)
        self.bridge = coordinator.bridge
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, coordinator.entry.entry_id)},
            name=coordinator.entry.title,
            manufacturer="Victure",
            model="PC530",
        )

    @property
    def available(self) -> bool:
        return super().available and self.coordinator.connected
