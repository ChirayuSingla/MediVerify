"""Supplementary terminology/label lookup. Never used as proof of Indian product identity."""

import asyncio
import time
from collections import OrderedDict
from typing import Protocol
import httpx
from pydantic import BaseModel
from ..config import settings


class LookupResult(BaseModel):
    provider: str
    available: bool
    items: list[dict]
    limitation: str


class DrugProvider(Protocol):
    async def lookup(self, term: str) -> LookupResult: ...


class CachedTransport:
    def __init__(self):
        self.cache = OrderedDict()
        self.lock = asyncio.Lock()
        self.last_request = 0.0

    async def get(self, url, params, auth=None):
        key = (url, tuple(sorted(params.items())))
        cached = self.cache.get(key)
        if cached and cached[0] > time.monotonic():
            return cached[1]
        async with self.lock:
            # At most two requests/sec per process across both sources.
            await asyncio.sleep(max(0, 0.5 - (time.monotonic() - self.last_request)))
            async with httpx.AsyncClient(timeout=5, follow_redirects=False) as client:
                for attempt in range(2):
                    self.last_request = time.monotonic()
                    try:
                        response = await client.get(url, params=params, auth=auth)
                        if response.status_code == 429 or response.status_code >= 500:
                            if attempt == 0:
                                await asyncio.sleep(0.5)
                                continue
                        response.raise_for_status()
                        payload = response.json()
                        if not isinstance(payload, dict):
                            return None
                        self.cache[key] = (time.monotonic() + 43200, payload)
                        while len(self.cache) > 128:
                            self.cache.popitem(last=False)
                        return payload
                    except (httpx.HTTPError, ValueError):
                        if attempt == 0:
                            await asyncio.sleep(0.5)
            return None


transport = CachedTransport()


class RxNormProvider:
    async def lookup(self, term):
        limitation = "US terminology only; not Indian authorization, equivalence or interaction evidence."
        if not settings().external_apis_enabled:
            return LookupResult(
                provider="RxNorm", available=False, items=[], limitation="External lookups disabled. " + limitation
            )
        data = await transport.get("https://rxnav.nlm.nih.gov/REST/drugs.json", {"name": term})
        items = []
        if data:
            group = data.get("drugGroup") or {}
            for g in group.get("conceptGroup", []) or []:
                for c in g.get("conceptProperties", []) or []:
                    if c.get("rxcui") and c.get("name"):
                        items.append({"id": c["rxcui"], "name": c["name"]})
        return LookupResult(provider="RxNorm", available=data is not None, items=items[:10], limitation=limitation)


class OpenFDAProvider:
    async def lookup(self, term):
        limitation = "Supplementary US label references only. Do not rely on openFDA to make medical-care decisions."
        if not settings().external_apis_enabled or not settings().openfda_api_key:
            return LookupResult(
                provider="openFDA",
                available=False,
                items=[],
                limitation="Enable lookups and configure a free openFDA API key. " + limitation,
            )
        # Reject query operators; terms cannot become arbitrary FDA query syntax.
        safe = "".join(c for c in term if c.isalnum() or c in " -")[:120]
        data = await transport.get(
            "https://api.fda.gov/drug/label.json",
            {"search": f'openfda.generic_name:"{safe}"', "limit": 3},
            auth=httpx.BasicAuth(settings().openfda_api_key, ""),
        )
        items = [
            {
                "id": r.get("id"),
                "name": (r.get("openfda", {}).get("generic_name") or ["Unknown"])[0],
                "effective_time": r.get("effective_time"),
                "url": "https://dailymed.nlm.nih.gov/dailymed/search.cfm?query="
                + httpx.QueryParams({"q": safe})["q"].replace(" ", "%20"),
            }
            for r in (data or {}).get("results", [])
        ][:3]
        return LookupResult(provider="openFDA", available=data is not None, items=items, limitation=limitation)


class IndianCatalogueProvider:
    async def lookup(self, term):
        return LookupResult(
            provider="Indian catalogue",
            available=False,
            items=[],
            limitation="No licensed comprehensive Indian catalogue is configured. CDSCO public approval lists are not a complete retail brand database; developer access and reuse terms require confirmation.",
        )
