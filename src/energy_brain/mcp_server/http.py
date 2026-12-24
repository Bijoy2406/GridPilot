"""Streamable HTTP transport for the MCP server: ``POST /mcp``, open or behind a bearer token, rate limited.

Run one process only: the plan cache, the solver lock and every limit live in memory.

* Each request counts against a per-client and a global limit (HTTP 429); wrong tokens have their own.
* Solving a plan that is not cached counts against a tighter pair of limits (a tool error); cached plans and
  callers waiting on a running solve are free.
* At most ``in_flight`` tool calls run at once; more are answered "busy" instead of queueing.
* ``GET /healthz`` answers only to loopback (the container's health check).

The client address comes from ``X-Forwarded-For`` only for the proxy named in ``EB_TRUSTED_PROXY``
(``api/proxy_trust.py``); unset means forwarding headers are ignored.
"""

from __future__ import annotations

import contextlib
import hmac
import logging
import math
import os
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from functools import partial
from typing import Any

import anyio
import uvicorn
from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
from mcp.server.transport_security import TransportSecuritySettings
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from energy_brain.api.deps import client_key
from energy_brain.api.proxy_trust import ENV_VAR, ROUTE_FILE, resolve_trusted_proxies
from energy_brain.api.service import RateLimited, RateLimiter
from energy_brain.mcp_server.server import DAY_TOOL_NAMES, GridPilotMCP, ToolRefused, build_server

logger = logging.getLogger(__name__)
access_log = logging.getLogger("energy_brain.mcp_server.access")

LOCAL_HOSTS = ("127.0.0.1", "127.0.0.1:*", "localhost", "localhost:*")
MAX_BODY_BYTES = 64 * 1024


@dataclass(frozen=True)
class Limits:
    """Per minute, except ``in_flight``."""

    requests_per_ip: int = 30
    requests_total: int = 600
    solves_per_ip: int = 6
    solves_total: int = 60
    in_flight: int = 8


class ToolGuard:
    """Runs one tool call in a worker thread under the solve limit and the in-flight cap, and logs it."""

    def __init__(self, app: GridPilotMCP, limits: Limits, clock: Callable[[], float]) -> None:
        self.app = app
        self.solves = RateLimiter(limits.solves_per_ip, limits.solves_total, clock=clock)
        self._free = limits.in_flight  # only touched on the event loop, so no lock

    async def __call__(self, request: Request, name: str, arguments: dict[str, Any] | None) -> dict[str, Any]:
        client = client_key(request)
        state, started, solved = "error", time.perf_counter(), False

        def on_miss() -> None:
            nonlocal solved
            self.solves.hit(client)
            solved = True

        try:
            if not self._free:
                state = "busy"
                raise ToolRefused(error="busy", retry_after_s=1)
            self._free -= 1
            try:
                result = await anyio.to_thread.run_sync(
                    partial(self.app.call, name, arguments, on_miss=on_miss)
                )
            finally:
                self._free += 1
            state = "uncached" if solved else "cached"
            return result
        except RateLimited as exc:
            state = "rate_limited"
            raise ToolRefused(
                error="rate_limited", scope=exc.scope, retry_after_s=round(exc.retry_after_s, 1)
            ) from None
        finally:
            # The tool name is the client's text: log only names we know.
            tool = name if name == "list_days" or name in DAY_TOOL_NAMES else "unknown"
            elapsed = (time.perf_counter() - started) * 1000
            access_log.info("client=%s tool=%s %s %.0f ms", client, tool, state, elapsed)


def _authorized(header: str, token: str) -> bool:
    scheme, _, given = header.partition(" ")
    return scheme.lower() == "bearer" and hmac.compare_digest(given.encode("latin-1"), token.encode())


def create_http_app(
    mcp: GridPilotMCP,
    *,
    allowed_hosts: Sequence[str],
    token: str = "",
    limits: Limits = Limits(),  # noqa: B008 (frozen)
    clock: Callable[[], float] = time.monotonic,
) -> Starlette:
    """The ASGI app. An empty ``token`` means open access; browser requests (``Origin``) are refused."""
    manager = StreamableHTTPSessionManager(
        build_server(mcp, run_tool=ToolGuard(mcp, limits, clock)),
        json_response=True,
        stateless=True,
        security_settings=TransportSecuritySettings(
            enable_dns_rebinding_protection=True, allowed_hosts=list(allowed_hosts), allowed_origins=[]
        ),
        max_request_body_size=MAX_BODY_BYTES,
    )
    requests = RateLimiter(limits.requests_per_ip, limits.requests_total, clock=clock)
    failures = RateLimiter(limits.requests_per_ip, limits.requests_total, clock=clock)

    class Endpoint:
        """An ASGI app, so the transport writes the response itself."""

        async def __call__(self, scope, receive, send) -> None:
            request = Request(scope)
            client = client_key(request)
            allowed = not token or _authorized(request.headers.get("authorization", ""), token)
            try:
                # Wrong tokens have their own limit, so they cannot use up the token holders' quota.
                (requests if allowed else failures).hit(client)
            except RateLimited as exc:
                retry = max(1, math.ceil(exc.retry_after_s))
                body = {"error": "rate_limited", "scope": exc.scope, "retry_after_s": retry}
                await JSONResponse(body, 429, {"Retry-After": str(retry)})(scope, receive, send)
                return
            if not allowed:
                response = JSONResponse({"error": "unauthorized"}, 401, {"WWW-Authenticate": "Bearer"})
                await response(scope, receive, send)
                return
            await manager.handle_request(scope, receive, send)

    async def healthz(request: Request) -> JSONResponse:
        if request.client is None or request.client.host not in ("127.0.0.1", "::1"):
            return JSONResponse({"error": "not_found"}, 404)
        return JSONResponse({"status": "ok"})

    @contextlib.asynccontextmanager
    async def lifespan(_app: Starlette):
        async with manager.run():
            yield

    app = Starlette(
        routes=[Route("/healthz", healthz), Route("/mcp", Endpoint(), methods=["POST"])],
        lifespan=lifespan,
    )
    app.router.redirect_slashes = False  # only the exact path
    return app


def run_http(mcp: GridPilotMCP, host: str, port: int) -> int:
    """Serve until stopped; configured by ``EB_TRUSTED_PROXY``, ``EB_MCP_ALLOWED_HOSTS``, ``EB_MCP_TOKEN``."""
    try:
        trusted = resolve_trusted_proxies(os.environ.get(ENV_VAR) or "none", ROUTE_FILE)
    except ValueError as exc:
        logger.error("refusing to start: %s", exc)
        return 2
    # Solver and library INFO lines would bury the access log and repeat tool arguments.
    logging.getLogger().setLevel(logging.WARNING)
    for ours in (logger, access_log):
        ours.setLevel(logging.INFO)
    extra = os.environ.get("EB_MCP_ALLOWED_HOSTS", "").split(",")
    hosts = [*LOCAL_HOSTS, *(h.strip() for h in extra if h.strip())]
    token = os.environ.get("EB_MCP_TOKEN", "").strip()
    logger.info(
        "trusted proxy: %s; allowed hosts: %s; token: %s",
        trusted or "none", ", ".join(hosts), "required" if token else "off (open access)",
    )
    uvicorn.run(
        create_http_app(mcp, allowed_hosts=hosts, token=token),
        host=host,
        port=port,
        proxy_headers=trusted is not None,
        forwarded_allow_ips=trusted or "127.0.0.1",
        access_log=False,
        log_config=None,
    )
    return 0
