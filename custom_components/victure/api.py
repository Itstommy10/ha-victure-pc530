"""Thin async client for the victure-local bridge HTTP API."""
from __future__ import annotations

import asyncio
import logging

import aiohttp

_LOGGER = logging.getLogger(__name__)


class VictureApiError(Exception):
    """Raised when the bridge returns an error or is unreachable."""


class VictureBridge:
    """Talks to the victure-local bridge (POST /setting, /ptz, /ir, /speak, GET /health)."""

    def __init__(self, session: aiohttp.ClientSession, host: str, port: int, token: str) -> None:
        self._session = session
        self._base = f"http://{host}:{port}"
        self._headers = {"Authorization": f"Bearer {token}"}

    async def _post(self, path: str, payload: dict | None = None) -> dict:
        headers = dict(self._headers)
        headers["Content-Type"] = "application/json"
        try:
            async with asyncio.timeout(10):
                async with self._session.post(
                    f"{self._base}{path}", json=payload, headers=headers
                ) as resp:
                    body = await resp.json(content_type=None)
                    if resp.status >= 400:
                        raise VictureApiError(f"{path} -> {resp.status}: {body}")
                    return body
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise VictureApiError(f"{path}: {err}") from err

    async def health(self) -> dict:
        try:
            async with asyncio.timeout(10):
                async with self._session.get(
                    f"{self._base}/health", headers=self._headers
                ) as resp:
                    return await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise VictureApiError(f"/health: {err}") from err

    async def setting(self, name: str, value: int = 0) -> dict:
        return await self._post("/setting", {"name": name, "value": value})

    async def ptz(self, direction: str, duration: float = 0.6) -> dict:
        return await self._post("/ptz", {"direction": direction, "duration": duration})

    async def ir(self, mode: str) -> dict:
        return await self._post("/ir", {"mode": mode})

    async def say(self, text: str, volume: float = 1.0, lang: str = "it") -> dict:
        return await self._post("/speak", {"text": text, "lang": lang, "volume": volume})

    async def state_dump(self) -> dict:
        return await self._post("/state", {})

    async def set_zone(self, x0, y0, x1, y1, sensitivity=3, enabled=1):
        return await self._post(
            "/zone",
            {"x0": x0, "y0": y0, "x1": x1, "y1": y1, "sensitivity": sensitivity, "enabled": enabled},
        )

    async def set_schedule(self, slots):
        return await self._post("/schedule", {"slots": slots})

    async def say_audio(self, data: bytes, content_type: str = "application/octet-stream") -> dict:
        headers = dict(self._headers)
        headers["Content-Type"] = content_type
        try:
            async with asyncio.timeout(25):
                async with self._session.post(f"{self._base}/speak", data=data, headers=headers) as resp:
                    body = await resp.json(content_type=None)
                    if resp.status >= 400:
                        raise VictureApiError(f"/speak -> {resp.status}: {body}")
                    return body
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise VictureApiError(f"/speak: {err}") from err

    async def get_status(self) -> dict | None:
        body = await self._post("/state", {})
        return body.get("parsed")
