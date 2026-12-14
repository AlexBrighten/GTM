import asyncio
import ipaddress
import re
from collections import defaultdict
from typing import Any
from urllib.parse import urlparse
import httpx

from app.config import get_settings


EXCLUDED_DOMAINS = {
    "github.com",
    "linkedin.com",
    "twitter.com",
    "x.com",
    "ycombinator.com",
    "news.ycombinator.com",
    "jobs.ashbyhq.com",
    "boards.greenhouse.io",
    "jobs.lever.co",
    "notion.so",
    "notion.site",
    "docs.google.com",
    "forms.gle",
    "youtube.com",
    "youtu.be",
}


def normalize_url(raw_url: str) -> str:
    """Ensure a URL includes a valid http(s) scheme."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return ""
    if not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"
    return cleaned


def extract_domain(raw_url: str) -> str:
    """Extract canonical domain name without 'www.' or port."""
    normalized = normalize_url(raw_url)
    if not normalized:
        return ""
    parsed = urlparse(normalized)
    host = (parsed.hostname or "").lower().strip(".")
    if host.startswith("www."):
        host = host[4:]
    if not host or "." not in host:
        return ""
    # Guard against local / private IP literals from untrusted inputs
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local:
            return ""
    except ValueError:
        pass
    if host in {"localhost", "127.0.0.1"} or host in EXCLUDED_DOMAINS:
        return ""
    if not re.match(r"^[a-z0-9.-]+\.[a-z]{2,}$", host):
        return ""
    return host


class PoliteAsyncHTTP:
    """Shared async HTTP client with per-domain throttling and safe text/JSON helpers."""

    def __init__(self, timeout_seconds: float | None = None):
        settings = get_settings()
        self._timeout = timeout_seconds or settings.http_timeout_seconds
        self._headers = {
            "User-Agent": settings.user_agent,
            "Accept": "text/html,application/json;q=0.9,*/*;q=0.8",
        }
        self._domain_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
        self._client: httpx.AsyncClient | None = None

    async def __aenter__(self) -> "PoliteAsyncHTTP":
        self._client = httpx.AsyncClient(
            timeout=httpx.Timeout(self._timeout),
            follow_redirects=True,
            headers=self._headers,
            limits=httpx.Limits(max_connections=24, max_keepalive_connections=12),
        )
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        if self._client is not None:
            await self._client.aclose()
            self._client = None

    async def get(
        self,
        url: str,
        extra_headers: dict[str, str] | None = None,
        throttle_domain: bool = True,
    ) -> httpx.Response | None:
        """Perform GET request safely, returning None on network/HTTP errors."""
        if self._client is None:
            raise RuntimeError("PoliteAsyncHTTP must be used inside 'async with'.")
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower()
        if not host:
            return None

        async def _do_fetch() -> httpx.Response | None:
            try:
                resp = await self._client.get(url, headers=extra_headers)
                if resp.status_code >= 400:
                    return None
                return resp
            except (httpx.HTTPError, ValueError):
                return None

        if throttle_domain:
            async with self._domain_locks[host]:
                resp = await _do_fetch()
                await asyncio.sleep(0.15)
                return resp
        return await _do_fetch()

    async def get_json(
        self,
        url: str,
        extra_headers: dict[str, str] | None = None,
        throttle_domain: bool = False,
    ) -> Any | None:
        """Fetch and parse JSON safely, returning None on failure."""
        resp = await self.get(url, extra_headers=extra_headers, throttle_domain=throttle_domain)
        if resp is None:
            return None
        try:
            return resp.json()
        except ValueError:
            return None
