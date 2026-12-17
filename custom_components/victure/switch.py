"""Victure switches (LED, audio recording, motion tracking, camera on/privacy)."""
from __future__ import annotations

from homeassistant.components.switch import SwitchEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import RestoreEntity

from . import VictureConfigEntry
from .entity import VictureEntity

# key, name, icon, on_cmd, off_cmd, default_on, state_key, invert
_SWITCHES = [
    ("led", "Spia LED", "mdi:led-on", ("led", 1), ("led", 0), True, "led", False),
    ("record_audio", "Registrazione audio", "mdi:microphone", ("record_audio", 1), ("record_audio", 0), True, "record_audio", False),
    ("motion_track", "Inseguimento movimento", "mdi:motion-sensor", ("motion", 1), ("motion", 0), False, "tracking", False),
    ("camera_on", "Telecamera accesa", "mdi:cctv", ("privacy", 0), ("privacy", 1), True, "privacy", True),
]


async def async_setup_entry(hass: HomeAssistant, entry: VictureConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    coordinator = entry.runtime_data
    async_add_entities(VictureSwitch(coordinator, *spec) for spec in _SWITCHES)


class VictureSwitch(VictureEntity, SwitchEntity, RestoreEntity):
    def __init__(self, coordinator, key, name, icon, on_cmd, off_cmd, default_on, state_key, invert) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry.entry_id}_{key}"
        self._attr_name = name
        self._attr_icon = icon
        self._on = on_cmd
        self._off = off_cmd
        self._state_key = state_key
        self._invert = invert
        self._optimistic = default_on

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        if (last := await self.async_get_last_state()) is not None:
            self._optimistic = last.state == "on"

    def _real(self):
        st = self.coordinator.real_state
        if st is not None and self._state_key in st:
            return bool(st[self._state_key])
        return None

    @property
    def assumed_state(self) -> bool:
        return self._real() is None

    @property
    def is_on(self) -> bool:
        val = self._real()
        if val is None:
            return self._optimistic
        return (not val) if self._invert else val

    async def async_turn_on(self, **kwargs) -> None:
        await self.bridge.setting(*self._on)
        self._optimistic = True
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs) -> None:
        await self.bridge.setting(*self._off)
        self._optimistic = False
        self.async_write_ha_state()
