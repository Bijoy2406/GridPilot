"""FastAPI dependencies and error helpers shared by the routers (#21).

Tests and later issues override these with ``app.dependency_overrides`` (e.g. a ``FakeLLMClient`` explainer).
"""

from __future__ import annotations

import ipaddress
from typing import Annotated

from fastapi import Depends, HTTPException, Request

from energy_brain.api.service import PlanService, RateLimited
from energy_brain.api.transcribe import GroqTranscriber
from energy_brain.explainer import ExplainerAgent


def get_service(request: Request) -> PlanService:
    return request.app.state.service


def get_explainer() -> ExplainerAgent:
    """The live Explainer (Groq; the key is read by ``GroqClient`` at call time)."""
    return ExplainerAgent()


def get_transcriber() -> GroqTranscriber:
    """The live speech-to-text client (Groq Whisper; the key is read at call time)."""
    return GroqTranscriber()


ServiceDep = Annotated[PlanService, Depends(get_service)]
TranscriberDep = Annotated[GroqTranscriber, Depends(get_transcriber)]
ExplainerDep = Annotated[ExplainerAgent, Depends(get_explainer)]


def client_key(request: Request) -> str:
    """Rate-limit key: the client's IP as seen by the server. Behind a proxy, ``python -m energy_brain.api
    serve`` decides whose ``X-Forwarded-For`` uvicorn trusts (``EB_TRUSTED_PROXY``, ``api/proxy_trust.py``).

    IPv4 is used as is; an IPv4-mapped IPv6 address shares its IPv4 key; any other IPv6 address is grouped by
    its /64, because one host usually controls a whole /64 and could otherwise rotate addresses to reset its
    quota. Anything that is not a bare IP address (no client, a forged or test host name) is ``"unknown"``.
    """
    host = request.client.host if request.client else ""
    if not isinstance(host, str):
        return "unknown"
    try:
        addr = ipaddress.ip_address(host)
    except ValueError:
        return "unknown"
    if isinstance(addr, ipaddress.IPv6Address):
        if addr.ipv4_mapped is not None:
            return str(addr.ipv4_mapped)
        return str(ipaddress.IPv6Network((int(addr) >> 64 << 64, 64)))
    return str(addr)


def api_error(status: int, code: str, message: str, retry_after_s: float | None = None) -> HTTPException:
    detail = {"code": code, "message": message, "retry_after_s": retry_after_s}
    headers = {"Retry-After": str(max(1, round(retry_after_s)))} if retry_after_s is not None else None
    return HTTPException(status_code=status, detail=detail, headers=headers)


def whatif_rate_error(exc: RateLimited) -> HTTPException:
    return api_error(
        429,
        "rate_limited",
        "Too many what-if computations; please wait and try again.",
        retry_after_s=round(exc.retry_after_s, 1),
    )
