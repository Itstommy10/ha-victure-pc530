"""Victure buttons (PTZ move, go/save positions, sync time)."""
from __future__ import annotations

from collections.abc import Awaitable, Callable

from homeassistant.components.button import ButtonEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from . import VictureConfigEntry
from .const import PTZ_DIRECTIONS
from .entity import VictureEntity


async def async_setup_entry(hass: HomeAssistant, entry: VictureConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    coordinator = entry.runtime_data
    b = coordinator.bridge
    entities: list[VictureButton] = []
    labels = {"up": "Su", "down": "Giù", "left": "Sinistra", "right": "Destra", "stop": "Stop"}
    for direction, icon in PTZ_DIRECTIONS.items():
        entities.append(VictureButton(coordinator, f"ptz_{direction}", f"PTZ {labels[direction]}", icon,
                                      lambda b=b, d=direction: b.ptz(d)))
    for n in (1, 2, 3):
        entities.append(VictureButton(coordinator, f"ptz_goto_{n}", f"Vai a posizione {n}", "mdi:map-marker",
                                      lambda b=b, n=n: b.setting(f"ptz_go{n}", 0)))
        entities.append(VictureButton(coordinator, f"ptz_save_{n}", f"Salva posizione {n}", "mdi:content-save-marker",
                                      lambda b=b, n=n: b.setting(f"ptz_save{n}", 0)))
    entities.append(VictureButton(coordinator, "sync_time", "Sincronizza ora", "mdi:clock-check-outline",
                                  lambda b=b: b.setting("synctime", 0)))
    async_add_entities(entities)


class VictureButton(VictureEntity, ButtonEntity):
    def __init__(self, coordinator, key, name, icon, action: Callable[[], Awaitable]) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{coordinator.entry.entry_id}_{key}"
        self._attr_name = name
        self._attr_icon = icon
        self._action = action

    async def async_press(self) -> None:
        await self._action()
