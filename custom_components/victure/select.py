"""Victure selects (IR mode, image flip, detection levels, zone, schedule)."""
from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.restore_state import RestoreEntity

from . import VictureConfigEntry
from .const import DETECT_LEVELS, FLIP_OPTIONS, IR_OPTIONS, SCHEDULE_OPTIONS, ZONE_OPTIONS
from .entity import VictureEntity

# key, name, icon, options, kind, default, state_key
_SELECTS = [
    ("ir_mode", "Visione notturna", "mdi:theme-light-dark", IR_OPTIONS, "ir", "Auto", "ir_mode"),
    ("image_flip", "Immagine", "mdi:flip-vertical", FLIP_OPTIONS, "setting:flip", "Dritta", "flip"),
    ("motion_detect", "Rilevamento movimento", "mdi:motion-sensor", DETECT_LEVELS, "setting:motion_detect", "Media", "motion_detect_level"),
    ("sound_detect", "Rilevamento suono", "mdi:ear-hearing", DETECT_LEVELS, "setting:sound_detect", "Spento", "sound_detect"),
    ("zone", "Zona di rilevamento", "mdi:select-drag", ZONE_OPTIONS, "name", "Tutta", None),
    ("schedule", "Orari di rilevamento", "mdi:calendar-clock", SCHEDULE_OPTIONS, "name", "Sempre (24h)", None),
]


async def async_setup_entry(hass: HomeAssistant, entry: VictureConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    coordinator = entry.runtime_data
    async_add_entities(VictureSelect(coordinator, *spec) for spec in _SELECTS)


class VictureSelect(VictureEntity, SelectEntity, RestoreEntity):
    def __init__(self, coordinator, key, name, icon, options, kind, default, state_key) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry.entry_id}_{key}"
        self._attr_name = name
        self._attr_icon = icon
        self._map = dict(options)
        self._rev = {v: k for k, v in options.items()}
        self._attr_options = list(options.keys())
        self._kind = kind
        self._state_key = state_key
        self._optimistic = default

    async def async_added_to_hass(self) -> None:
        await super().async_added_to_hass()
        if (last := await self.async_get_last_state()) is not None and last.state in self._map:
            self._optimistic = last.state

    def _real_option(self):
        st = self.coordinator.real_state
        if st is None or not self._state_key or self._state_key not in st:
            return None
        val = st[self._state_key]
        if isinstance(val, bool):  # sound_detect: solo on/off noto
            return "Spento" if not val else None
        return self._rev.get(val)

    @property
    def assumed_state(self) -> bool:
        return self._real_option() is None

    @property
    def current_option(self) -> str | None:
        return self._real_option() or self._optimistic

    async def async_select_option(self, option: str) -> None:
        payload = self._map[option]
        if self._kind == "ir":
            await self.bridge.ir(payload)
        elif self._kind == "name":
            await self.bridge.setting(payload, 0)
        elif self._kind.startswith("setting:"):
            await self.bridge.setting(self._kind.split(":", 1)[1], int(payload))
        self._optimistic = option
        self.async_write_ha_state()
