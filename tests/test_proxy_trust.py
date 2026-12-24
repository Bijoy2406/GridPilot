"""Explicit proxy trust for uvicorn (PR2 Task 2).

``EB_TRUSTED_PROXY`` decides whose ``X-Forwarded-For`` uvicorn believes: ``gateway`` (the container's
default gateway, i.e. the docker-proxy peer on the VPS), ``none``, ``*`` (Hugging Face only) or an explicit
list. Unset is a startup error. The identity tests run the real ``uvicorn`` ``ProxyHeadersMiddleware`` in
front of the real ``client_key`` and drive it with a chosen TCP peer.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from uvicorn import Config
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from energy_brain.api import __main__ as cli
from energy_brain.api.deps import client_key
from energy_brain.api.proxy_trust import ENV_VAR, resolve_trusted_proxies

HEADER = "Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT\n"


def route_file(tmp_path: Path, *rows: str) -> Path:
    path = tmp_path / "route"
    path.write_text(HEADER + "".join(r + "\n" for r in rows), encoding="utf-8")
    return path


# ``eth0 00000000 010014AC 0003``: default route (destination 0), gateway 172.20.0.1, flags UP|GATEWAY.
DOCKER_DEFAULT = "eth0\t00000000\t010014AC\t0003\t0\t0\t0\t00000000\t0\t0\t0"
DOCKER_SUBNET = "eth0\t000014AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0"


# ---------------------------------------------------------------------------------------------- resolve


@pytest.mark.parametrize("setting", [None, "", "   "])
def test_unset_is_an_error(setting, tmp_path):
    with pytest.raises(ValueError, match=ENV_VAR):
        resolve_trusted_proxies(setting, route_file(tmp_path, DOCKER_DEFAULT))


def test_none_means_no_trust(tmp_path):
    assert resolve_trusted_proxies("none", route_file(tmp_path, DOCKER_DEFAULT)) is None
    assert resolve_trusted_proxies(" NONE ", route_file(tmp_path, DOCKER_DEFAULT)) is None


def test_wildcard_is_passed_through():
    assert resolve_trusted_proxies("*") == "*"


def test_gateway_trust_reads_default_route(tmp_path):
    path = route_file(tmp_path, DOCKER_SUBNET, DOCKER_DEFAULT)
    assert resolve_trusted_proxies("gateway", path) == "172.20.0.1"
    home = "wlo1\t00000000\t0100A8C0\t0003\t0\t0\t600\t00000000\t0\t0\t0"  # a real host table row
    assert resolve_trusted_proxies("gateway", route_file(tmp_path, home)) == "192.168.0.1"


def test_gateway_ignores_masked_and_reject_routes(tmp_path):
    half_internet = "eth0\t00000000\t010014AC\t0003\t0\t0\t0\t00000080\t0\t0\t0"  # 0.0.0.0/1, not default
    rejected = "eth1\t00000000\t010015AC\t0203\t0\t0\t0\t00000000\t0\t0\t0"  # RTF_REJECT set
    real = "eth2\t00000000\t010016AC\t0003\t0\t0\t50\t00000000\t0\t0\t0"
    path = route_file(tmp_path, half_internet, rejected, real)
    assert resolve_trusted_proxies("gateway", path) == "172.22.0.1"


def test_gateway_ignores_non_gateway_routes(tmp_path):
    no_gateway_flag = "eth0\t00000000\t010014AC\t0001\t0\t0\t0\t00000000\t0\t0\t0"  # UP only
    down = "eth1\t00000000\t010015AC\t0002\t0\t0\t0\t00000000\t0\t0\t0"  # GATEWAY but not UP
    high_metric = "eth2\t00000000\t010016AC\t0003\t0\t0\t900\t00000000\t0\t0\t0"
    low_metric = "eth3\t00000000\t010017AC\t0003\t0\t0\t100\t00000000\t0\t0\t0"
    path = route_file(tmp_path, no_gateway_flag, down, high_metric, low_metric)
    assert resolve_trusted_proxies("gateway", path) == "172.23.0.1"


@pytest.mark.parametrize(
    "rows",
    [
        (),
        (DOCKER_SUBNET,),
        ("eth0\t00000000\t00000000\t0003\t0\t0\t0\t00000000\t0\t0\t0",),  # gateway 0.0.0.0
        ("eth0\tzzzzzzzz\t010014AC\t0003\t0\t0\t0\t00000000\t0\t0\t0",),  # malformed row
        ("short row",),
    ],
)
def test_missing_default_route_raises(rows, tmp_path):
    with pytest.raises(ValueError, match="default gateway"):
        resolve_trusted_proxies("gateway", route_file(tmp_path, *rows))


def test_ipv6_only_container_gets_a_hint(tmp_path):
    with pytest.raises(ValueError, match="IPv6-only"):
        resolve_trusted_proxies("gateway", route_file(tmp_path))


def test_unreadable_route_file_raises(tmp_path):
    with pytest.raises(ValueError, match="default gateway"):
        resolve_trusted_proxies("gateway", tmp_path / "does-not-exist")


@pytest.mark.parametrize(
    "setting, expected",
    [
        ("172.20.0.1", "172.20.0.1"),
        ("172.16.0.0/12", "172.16.0.0/12"),  # a Docker address pool is narrow enough
        ("10.0.0.0/8", "10.0.0.0/8"),
        ("2001:db8::/32", "2001:db8::/32"),
        (" 172.20.0.1 , 10.0.0.0/8 ", "172.20.0.1,10.0.0.0/8"),
        ("2001:db8::1", "2001:db8::1"),
    ],
)
def test_explicit_list_validated(setting, expected):
    assert resolve_trusted_proxies(setting) == expected


@pytest.mark.parametrize(
    "setting",
    [
        "1.2.3.4,evil",
        "1.2.3.4,,5.6.7.8",
        "10.0.0.1/8",  # host bits set
        "*,1.2.3.4",
        "gateway,1.2.3.4",
        "999.1.1.1",
        "0.0.0.0/0",  # a disguised wildcard
        "::/0",
        "0.0.0.0/1",  # half the internet
        "128.0.0.0/1",
        "1.0.0.0/7",  # broader than /8
        "::/1",
        "2000::/3",
        "2001:db8::/31",
        "0.0.0.0",  # unspecified
        "::",
        "::ffff:0.0.0.0/96",
        "gridpilot.xven.app",
        "unix:/tmp/sock",
    ],
)
def test_bad_explicit_list_rejected(setting):
    with pytest.raises(ValueError):
        resolve_trusted_proxies(setting)


# ---------------------------------------------------------------------------------------------- identity


def identity_app(trusted: str | None):
    """The real client_key behind the real uvicorn proxy middleware, configured the way `serve` does."""
    app = FastAPI()

    @app.get("/who")
    def who(request: Request) -> dict:
        return {"key": client_key(request)}

    return app if trusted is None else ProxyHeadersMiddleware(app, trusted_hosts=trusted)


def key_seen(trusted: str | None, peer: str, headers: dict[str, str] | None = None) -> str:
    with TestClient(identity_app(trusted), client=(peer, 50000)) as c:
        return c.get("/who", headers=headers or {}).json()["key"]


FORGED = {"X-Forwarded-For": "6.6.6.6", "X-Real-IP": "6.6.6.6", "CF-Connecting-IP": "6.6.6.6"}


def test_trusted_peer_uses_forwarded_ip():
    assert key_seen("172.20.0.1", "172.20.0.1", {"X-Forwarded-For": "203.0.113.9"}) == "203.0.113.9"


def test_trusted_peer_takes_rightmost_untrusted_entry():
    # If a forged entry were ever appended in front (nginx overwrites the header, so it should not be),
    # uvicorn still keys on the entry the trusted proxy added, not the client-controlled leftmost one.
    headers = {"X-Forwarded-For": "6.6.6.6, 203.0.113.9"}
    assert key_seen("172.20.0.1", "172.20.0.1", headers) == "203.0.113.9"


def test_untrusted_peer_ignores_forged_headers():
    assert key_seen("172.20.0.1", "172.20.0.9", FORGED) == "172.20.0.9"
    assert key_seen("172.20.0.1", "198.51.100.4", FORGED) == "198.51.100.4"


def test_no_trust_ignores_xff():
    assert key_seen(None, "172.20.0.1", FORGED) == "172.20.0.1"


def test_repeated_xff_headers_are_joined_and_rightmost_wins():
    app = identity_app("172.20.0.1")
    with TestClient(app, client=("172.20.0.1", 50000)) as c:
        r = c.get("/who", headers=[("X-Forwarded-For", "6.6.6.6"), ("X-Forwarded-For", "203.0.113.9")])
    assert r.json()["key"] == "203.0.113.9"


def test_ipv6_proxy_and_client():
    headers = {"X-Forwarded-For": "2001:db8:aa:bb::7"}
    assert key_seen("2001:db8::1", "2001:db8::1", headers) == "2001:db8:aa:bb::/64"
    assert key_seen("2001:db8::1", "2001:db8::9", headers) == "2001:db8::/64"  # untrusted peer


def test_x_real_ip_and_cf_header_are_never_used():
    headers = {"X-Real-IP": "6.6.6.6", "CF-Connecting-IP": "6.6.6.6"}
    assert key_seen("172.20.0.1", "172.20.0.1", headers) == "172.20.0.1"


def test_wildcard_trust_is_spoofable_by_design():
    """Documents why `*` is only acceptable on Hugging Face: uvicorn then trusts the leftmost entry."""
    assert key_seen("*", "198.51.100.4", {"X-Forwarded-For": "6.6.6.6, 203.0.113.9"}) == "6.6.6.6"


# ---------------------------------------------------------------------------------------------- serve


@pytest.fixture
def fake_run(monkeypatch):
    calls: list[dict] = []
    monkeypatch.setattr(cli, "run_uvicorn", lambda **kwargs: calls.append(kwargs))
    return calls


def test_serve_refuses_to_start_without_setting(monkeypatch, fake_run, capsys):
    monkeypatch.delenv(ENV_VAR, raising=False)
    assert cli.main(["serve"]) == 2
    assert fake_run == []
    assert ENV_VAR in capsys.readouterr().err


def test_serve_with_gateway_trusts_only_the_gateway(monkeypatch, fake_run, tmp_path, capsys):
    monkeypatch.setenv(ENV_VAR, "gateway")
    monkeypatch.setenv("PORT", "7860")
    monkeypatch.setattr(cli, "ROUTE_FILE", route_file(tmp_path, DOCKER_DEFAULT))
    assert cli.main(["serve"]) == 0
    assert fake_run == [
        {
            "app": "energy_brain.api.app:app",
            "host": "0.0.0.0",
            "port": 7860,
            "proxy_headers": True,
            "forwarded_allow_ips": "172.20.0.1",
        }
    ]
    assert "trusted proxy: 172.20.0.1" in capsys.readouterr().err


def test_forwarded_allow_ips_env_cannot_widen_trust(monkeypatch, fake_run, tmp_path):
    """uvicorn falls back to FORWARDED_ALLOW_IPS only when no value is passed; serve always passes one."""
    monkeypatch.setenv("FORWARDED_ALLOW_IPS", "*")
    monkeypatch.setenv(ENV_VAR, "gateway")
    monkeypatch.setattr(cli, "ROUTE_FILE", route_file(tmp_path, DOCKER_DEFAULT))
    assert cli.main(["serve"]) == 0
    config = Config(**fake_run[0])  # the real uvicorn configuration built from serve's arguments
    assert config.forwarded_allow_ips == "172.20.0.1" and config.proxy_headers is True
    monkeypatch.setenv(ENV_VAR, "none")
    assert cli.main(["serve"]) == 0
    assert Config(**fake_run[1]).proxy_headers is False


def test_serve_does_not_configure_root_logging(monkeypatch, fake_run):
    import logging

    monkeypatch.setenv(ENV_VAR, "none")
    before = list(logging.getLogger().handlers)
    assert cli.main(["serve"]) == 0
    assert logging.getLogger().handlers == before


def test_serve_with_none_disables_proxy_headers(monkeypatch, fake_run):
    monkeypatch.setenv(ENV_VAR, "none")
    monkeypatch.delenv("PORT", raising=False)
    assert cli.main(["serve", "--host", "127.0.0.1", "--port", "9000"]) == 0
    assert fake_run[0]["proxy_headers"] is False and fake_run[0]["port"] == 9000
    assert fake_run[0]["host"] == "127.0.0.1"


def test_serve_with_bad_value_refuses_to_start(monkeypatch, fake_run, capsys):
    monkeypatch.setenv(ENV_VAR, "1.2.3.4,evil")
    assert cli.main(["serve"]) == 2
    assert fake_run == [] and "evil" in capsys.readouterr().err


@pytest.mark.parametrize("port", ["not-a-port", "0", "70000", "-1"])
def test_serve_rejects_bad_port(port, monkeypatch, fake_run, capsys):
    monkeypatch.setenv(ENV_VAR, "none")
    monkeypatch.setenv("PORT", port)
    assert cli.main(["serve"]) == 2
    assert fake_run == [] and "PORT=" in capsys.readouterr().err


def test_real_process_exits_2_without_the_setting():
    env = {k: v for k, v in os.environ.items() if k != ENV_VAR}
    proc = subprocess.run(
        [sys.executable, "-m", "energy_brain.api", "serve", "--port", "8799"],
        env=env, capture_output=True, text=True, timeout=60,
    )
    assert proc.returncode == 2 and ENV_VAR in proc.stderr


def test_other_subcommands_do_not_need_the_setting(monkeypatch, tmp_path):
    monkeypatch.delenv(ENV_VAR, raising=False)
    out = tmp_path / "openapi.json"
    assert cli.main(["export-openapi", "--out", str(out)]) == 0
    assert out.read_text(encoding="utf-8").startswith("{")
