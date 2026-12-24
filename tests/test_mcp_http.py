"""The hosted MCP endpoint (``python -m energy_brain.mcp_server --transport http``) over real HTTP.

uvicorn trusts ``X-Forwarded-For`` from 127.0.0.1 here, standing in for nginx, so a test picks its client
address with that header. Plans come from the sample data, like ``test_mcp_server.py``.
"""

from __future__ import annotations

import contextlib
import importlib
import json
import logging
import os
import socket
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

pytest.importorskip("mcp")

import httpx  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import uvicorn  # noqa: E402
import yaml  # noqa: E402
from mcp.client.client import Client  # noqa: E402
from test_api import DEMO_DAY, SAMPLE_DIR  # noqa: E402
from test_mcp_server import WEIGHT, dirs, reference, settings_for  # noqa: E402,F401

from energy_brain.api.service import PlanService, RateLimited  # noqa: E402
from energy_brain.explainer.tools import TOOL_NAMES  # noqa: E402
from energy_brain.mcp_server.http import LOCAL_HOSTS, Limits, create_http_app  # noqa: E402
from energy_brain.mcp_server.server import GridPilotMCP  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
HOST = "gridpilot.example"
MODERN = {"MCP-Protocol-Version": "2026-07-28"}


@pytest.fixture
def anyio_backend():
    return "asyncio"


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@contextlib.contextmanager
def serve(mcp: GridPilotMCP, **options):
    app = create_http_app(mcp, allowed_hosts=[*LOCAL_HOSTS, HOST], **options)
    port = free_port()
    server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=port, proxy_headers=True,
                       forwarded_allow_ips="127.0.0.1", log_config=None)
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.monotonic() + 20
    while not server.started:
        assert thread.is_alive() and time.monotonic() < deadline, "server did not start"
        time.sleep(0.01)
    try:
        yield f"http://127.0.0.1:{port}"
    finally:
        server.should_exit = True
        thread.join(timeout=20)


@pytest.fixture
def mcp(dirs) -> GridPilotMCP:  # noqa: F811
    return GridPilotMCP(PlanService(settings_for(dirs)))


def rpc(url: str, method: str = "tools/list", params: dict | None = None, *, ip: str = "203.0.113.1",
        headers: dict | None = None) -> httpx.Response:
    return httpx.post(
        f"{url}/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}},
        headers={"Accept": "application/json, text/event-stream", "X-Forwarded-For": ip, **(headers or {})},
        timeout=60,
    )


def call(url: str, weight: float = WEIGHT, *, ip: str = "203.0.113.1", tool: str = "get_plan_summary"):
    """``(is_error, decoded result)`` of one tool call."""
    res = rpc(url, "tools/call", {"name": tool, "arguments": {"date": DEMO_DAY, "weight": weight}}, ip=ip)
    assert res.status_code == 200, res.text
    result = res.json()["result"]
    text = result["content"][0]["text"]
    return result["isError"], json.loads(text) if text.startswith("{") else text


# ------------------------------------------------------------------------------------------------ protocol


def test_agreed_limits():
    assert Limits() == Limits(requests_per_ip=30, requests_total=600, solves_per_ip=6, solves_total=60,
                              in_flight=8)


@pytest.mark.anyio
async def test_official_client_gets_the_explainer_results(mcp):
    with serve(mcp) as url:
        async with Client(f"{url}/mcp") as client:
            tools = await client.list_tools()
            assert [t.name for t in tools.tools] == ["list_days", *TOOL_NAMES]
            res = await client.call_tool("find_slots", {"date": DEMO_DAY, "condition": "outage"})
            resources = await client.list_resources()
            prompts = await client.list_prompts()
    assert res.is_error is False
    assert res.structured_content == reference(mcp.service, "find_slots", {"condition": "outage"})
    assert len(resources.resources) == 3 and len(prompts.prompts) == 3


def test_healthz_is_for_the_container_only(mcp):
    with serve(mcp) as url:
        assert httpx.get(f"{url}/healthz").json() == {"status": "ok"}
        assert httpx.get(f"{url}/healthz", headers={"X-Forwarded-For": "203.0.113.9"}).status_code == 404


def test_only_post_on_the_exact_path(mcp):
    with serve(mcp) as url:
        assert httpx.get(f"{url}/mcp").status_code == 405
        assert httpx.delete(f"{url}/mcp").status_code == 405
        for path in ("/mcp/", "/", "/plan"):
            assert httpx.post(f"{url}{path}", json={}).status_code == 404, path


# ------------------------------------------------------------------------------------------- request checks


@pytest.mark.parametrize("protocol", [{}, MODERN], ids=["handshake", "modern"])
def test_host_and_origin_are_checked(mcp, protocol):
    with serve(mcp) as url:
        assert rpc(url, headers={**protocol, "Host": "evil.example"}).status_code == 421
        assert rpc(url, headers={**protocol, "Origin": "https://evil.example"}).status_code == 403
        assert rpc(url, headers={**protocol, "Origin": f"https://{HOST}"}).status_code == 403
    with serve(mcp) as url:
        assert rpc(url, headers={"Host": HOST}).status_code == 200


@pytest.mark.parametrize("protocol", [{}, MODERN], ids=["handshake", "modern"])
def test_large_bodies_are_refused(mcp, protocol):
    with serve(mcp) as url:
        res = rpc(url, params={"padding": "x" * (70 * 1024)}, headers=protocol)
    assert res.status_code == 413


# ----------------------------------------------------------------------------------------------- rate limits


def test_requests_are_limited_per_client(mcp):
    with serve(mcp) as url:
        codes = [rpc(url).status_code for _ in range(31)]
        refused = rpc(url)
        other = rpc(url, ip="203.0.113.2")
    assert codes == [200] * 30 + [429]
    assert refused.status_code == 429 and 1 <= int(refused.headers["retry-after"]) <= 60
    assert refused.json()["scope"] == "client"
    assert other.status_code == 200


def test_requests_are_limited_overall(mcp):
    with serve(mcp, limits=Limits(requests_total=3)) as url:
        codes = [rpc(url, ip=f"203.0.113.{i}").status_code for i in range(4)]
    assert codes == [200, 200, 200, 429]


def test_parallel_requests_cannot_pass_the_limit(mcp):
    with serve(mcp) as url, ThreadPoolExecutor(20) as pool:
        codes = list(pool.map(lambda _: rpc(url).status_code, range(60)))
    assert sorted(codes) == [200] * 30 + [429] * 30


def test_new_plans_are_limited_per_client_and_cached_ones_are_not(mcp):
    with serve(mcp) as url:
        for i in range(6):
            assert call(url, i / 100)[0] is False
        is_error, body = call(url, 0.07)
        assert is_error and body["error"] == "rate_limited" and body["scope"] == "client"
        assert 0 < body["retry_after_s"] <= 60
        assert call(url, 0.0)[0] is False  # cached: free
        assert call(url, 0.07, ip="203.0.113.2")[0] is False
        assert call(url, 0.07)[0] is False  # now cached
    assert mcp.service.misses == 7


def test_new_plans_are_limited_overall(mcp):
    with serve(mcp, limits=Limits(solves_total=2)) as url:
        assert [call(url, i / 100, ip=f"203.0.113.{i}")[0] for i in range(2)] == [False, False]
        is_error, body = call(url, 0.02, ip="203.0.113.9")
    assert is_error and body["scope"] == "total"


def test_parallel_new_plans_cannot_pass_the_limit(mcp):
    with serve(mcp, limits=Limits(in_flight=100)) as url, ThreadPoolExecutor(12) as pool:
        errors = list(pool.map(lambda i: call(url, i / 100)[0], range(12)))
    assert errors.count(False) == 6
    assert mcp.service.misses == 6


def test_a_full_server_answers_busy_at_once(mcp, monkeypatch):
    entered, release = threading.Event(), threading.Event()

    def slow(*args, **kwargs):
        entered.set()
        assert release.wait(20)
        return {}

    monkeypatch.setattr(mcp, "call", slow)
    with serve(mcp, limits=Limits(in_flight=1)) as url, ThreadPoolExecutor(1) as pool:
        first = pool.submit(call, url)
        assert entered.wait(20)
        is_error, body = call(url)
        release.set()
        assert first.result(20) == (False, {})
        assert call(url) == (False, {})  # the slot was given back
    assert is_error and body == {"error": "busy", "retry_after_s": 1}


# ------------------------------------------------------------------------------------- the plan cache hook


def test_refused_solve_leaves_nothing_behind(mcp):
    service, day = mcp.service, date.fromisoformat(DEMO_DAY)

    def refuse():
        raise RateLimited(5.0, "client")

    with pytest.raises(RateLimited):
        service.get_plan(day, 0.5, on_miss=refuse)
    assert service.misses == 0 and not service._inflight
    assert service.get_plan(day, 0.5)[1] is False  # still solvable, nothing stuck


def test_waiting_for_a_solve_is_not_charged(mcp, monkeypatch):
    service, day = mcp.service, date.fromisoformat(DEMO_DAY)
    real, release, charged = service._solve, threading.Event(), []
    monkeypatch.setattr(service, "_solve", lambda *key: release.wait(20) and real(*key))
    with ThreadPoolExecutor(2) as pool:
        futures = [pool.submit(service.get_plan, day, 0.5, lambda: charged.append(1)) for _ in range(2)]
        time.sleep(0.2)
        release.set()
        assert sorted(f.result(20)[1] for f in futures) == [False, True]
    assert charged == [1]


# ---------------------------------------------------------------------------------------------------- token


def test_token_is_required_when_set(mcp):
    with serve(mcp, token="first-token") as url:
        missing = rpc(url)
        assert missing.status_code == 401 and missing.headers["www-authenticate"] == "Bearer"
        for wrong in ("Bearer nope", "Bearer first-token-x", "Basic first-token", "first-token", "Bearer é"):
            assert rpc(url, headers={"Authorization": wrong.encode("latin-1")}).status_code == 401, wrong
        assert rpc(url, headers={"Authorization": "Bearer first-token"}).status_code == 200
        assert rpc(url, headers={"Authorization": "bearer first-token"}).status_code == 200


def test_rotating_the_token_locks_the_old_one_out(mcp):
    with serve(mcp, token="second-token") as url:
        assert rpc(url, headers={"Authorization": "Bearer first-token"}).status_code == 401
        assert rpc(url, headers={"Authorization": "Bearer second-token"}).status_code == 200


def test_token_guessing_is_rate_limited(mcp):
    with serve(mcp, token="secret") as url:
        codes = [rpc(url, headers={"Authorization": f"Bearer {i}"}).status_code for i in range(31)]
    assert codes == [401] * 30 + [429]


# -------------------------------------------------------------------------------------------------- logging


def test_access_log_has_client_tool_and_cache_state_only(mcp, caplog):
    with caplog.at_level(logging.INFO, logger="energy_brain.mcp_server.access"), serve(mcp) as url:
        call(url, ip="203.0.113.5")
        call(url, ip="203.0.113.5")
        call(url, tool="x\nclient=forged", ip="203.0.113.5")
    lines = [r.getMessage() for r in caplog.records if r.name == "energy_brain.mcp_server.access"]
    assert [line.rsplit(" ", 2)[0] for line in lines] == [
        "client=203.0.113.5 tool=get_plan_summary uncached",
        "client=203.0.113.5 tool=get_plan_summary cached",
        "client=203.0.113.5 tool=unknown error",
    ]
    assert not any(DEMO_DAY in line or "forged" in line for line in lines)


# ------------------------------------------------------------------------------------------ command, deploy


@pytest.mark.anyio
async def test_command_serves_http_without_any_llm_key(dirs):  # noqa: F811
    port = free_port()
    env = {k: v for k, v in os.environ.items() if "KEY" not in k and not k.startswith(("LLM_", "EB_"))}
    env["PYTHONPATH"] = str(ROOT / "src") + os.pathsep + env.get("PYTHONPATH", "")
    paths = ["--data-dir", str(dirs["data"]), "--models-dir", str(dirs["models"]),
             "--backtest", str(dirs["backtest"]), "--demo-days", str(dirs["days"])]
    command = [sys.executable, "-m", "energy_brain.mcp_server", "--transport", "http", "--port", str(port)]
    process = subprocess.Popen([*command, *paths], env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        deadline = time.monotonic() + 60
        while True:
            assert process.poll() is None, process.stderr.read().decode()
            with contextlib.suppress(httpx.TransportError):
                if httpx.get(f"http://127.0.0.1:{port}/healthz", timeout=2).status_code == 200:
                    break
            assert time.monotonic() < deadline, "server did not start"
            time.sleep(0.2)
        async with Client(f"http://127.0.0.1:{port}/mcp") as client:
            res = await client.call_tool("get_plan_summary", {"date": DEMO_DAY, "weight": WEIGHT})
        assert res.is_error is False and res.structured_content["date"] == DEMO_DAY
    finally:
        process.terminate()
        log = process.communicate(timeout=20)[1].decode()
    # The access line is logged; the solver's and planner's own lines (dates, weights) are not.
    assert "tool=get_plan_summary uncached" in log and "token: off" in log
    assert "planned " not in log and "HiGHS" not in log and "Terminating session" not in log


def test_compose_runs_mcp_locked_down_and_without_the_app_secrets():
    compose = (ROOT / "deploy/vps/docker-compose.yml").read_text(encoding="utf-8")
    mcp = yaml.safe_load(compose)["services"]["mcp"]
    assert "env_file" not in mcp and "volumes" not in mcp
    assert not [name for name in mcp["environment"] if "LLM" in name or "KEY" in name]
    assert mcp["ports"] == ["127.0.0.1:7861:7861"]
    assert mcp["user"] == "1000:1000" and mcp["read_only"] is True
    assert mcp["cap_drop"] == ["ALL"] and mcp["security_opt"] == ["no-new-privileges:true"]
    assert (mcp["cpus"], mcp["mem_limit"], mcp["memswap_limit"], mcp["pids_limit"]) == (
        "2.0", "1536m", "1536m", 256)
    assert mcp["environment"]["EB_TRUSTED_PROXY"] == "gateway"
    assert mcp["logging"]["options"] == {"max-size": "10m", "max-file": "3"}
    assert 'pip install --no-cache-dir ".[mcp]"' in (ROOT / "Dockerfile").read_text(encoding="utf-8")


# ------------------------------------------------------------------------------------------ thread limits


@pytest.mark.parametrize("value, expected", [(None, {}), ("1", {"threads": 1})], ids=["default", "set"])
def test_highs_threads_come_from_the_environment(mcp, monkeypatch, value, expected):
    from energy_brain.planner import solve

    seen, real = [], solve.Highs.solve

    def record(solver, model, *args, **kwargs):
        seen.append(dict(solver.highs_options))
        return real(solver, model, *args, **kwargs)

    monkeypatch.setattr(solve.Highs, "solve", record)
    monkeypatch.delenv("EB_HIGHS_THREADS", raising=False)
    if value:
        monkeypatch.setenv("EB_HIGHS_THREADS", value)
    mcp.service.get_plan(date.fromisoformat(DEMO_DAY), 0.5)
    assert seen and all(options == expected for options in seen)


@pytest.mark.parametrize("kind", ["solar", "load"])
@pytest.mark.parametrize("value, expected", [(None, {}), ("2", {"num_threads": 2})], ids=["default", "set"])
def test_lightgbm_threads_come_from_the_environment(monkeypatch, kind, value, expected):
    seen = []

    class Booster:
        def predict(self, features, **kwargs):
            seen.append(kwargs)
            return np.zeros(len(features))

    module = importlib.import_module(f"energy_brain.forecast.{kind}")
    boosters = dict.fromkeys((0.1, 0.5, 0.9), Booster())
    monkeypatch.setattr(module, f"load_{kind}_boosters", lambda _dir: boosters)
    monkeypatch.delenv("EB_LGBM_THREADS", raising=False)
    if value:
        monkeypatch.setenv("EB_LGBM_THREADS", value)
    names = ("weather", "pv") if kind == "solar" else ("load", "weather")
    frames = [pd.read_parquet(SAMPLE_DIR / f"{name}_sample.parquet") for name in names]
    start = datetime(2024, 7, 2, tzinfo=ZoneInfo("Asia/Dhaka"))
    module.predict(start, *frames)
    assert seen == [expected] * 3


# ------------------------------------------------------------------------------------- hostile requests


@pytest.mark.parametrize(
    "method, params",
    [("resources/read", {"uri": "gridpilot://" + "z" * 60_000}), ("prompts/get", {"name": "z" * 60_000})],
    ids=["resource", "prompt"],
)
def test_a_bad_name_is_refused_without_logging_it(mcp, caplog, method, params):
    with caplog.at_level(logging.DEBUG), serve(mcp) as url:
        caplog.clear()
        res = rpc(url, method, params)
    assert res.json()["error"]["code"] == -32602
    assert len(res.text) < 1000
    server = [r for r in caplog.records if r.name.startswith(("energy_brain", "mcp.server", "mcp.shared"))]
    assert not [r for r in server if "zzzz" in r.getMessage() or r.exc_info]


def test_callers_without_the_token_cannot_use_up_everyones_quota(mcp):
    with serve(mcp, token="secret", limits=Limits(requests_total=3)) as url:
        codes = [rpc(url, ip=f"203.0.113.{i}").status_code for i in range(6)]
        holder = rpc(url, ip="203.0.113.99", headers={"Authorization": "Bearer secret"})
    assert 200 not in codes and holder.status_code == 200
