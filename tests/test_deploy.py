"""VPS deployment files (deploy/vps): the Cloudflare range updater, the nginx config and the deploy guide.

The updater runs against stub ``nginx`` / ``systemctl`` commands. The last tests start a **real nginx** with
the committed config and are skipped where nginx is not installed (CI installs it).
"""

from __future__ import annotations

import http.server
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pytest

VPS = Path(__file__).resolve().parents[1] / "deploy" / "vps"
SCRIPT = VPS / "update-cloudflare-ips.sh"
SNIPPET = VPS / "cloudflare-realip.conf"
SITES = ["nginx-energybrain.conf", "nginx-gridpilot.conf"]
INSTALLED_SNIPPET = "/etc/nginx/snippets/gridpilot-cloudflare.conf"

linux_only = pytest.mark.skipif(
    sys.platform != "linux" or not shutil.which("bash") or not shutil.which("curl"),
    reason="server script: needs Linux, bash and curl",
)
needs_nginx = pytest.mark.skipif(not shutil.which("nginx"), reason="nginx is not installed")


def text_of(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""


def ranges(text: str) -> tuple[list[str], list[str]]:
    found = re.findall(r"^set_real_ip_from (\S+);$", text, re.M)
    return [r for r in found if ":" not in r], [r for r in found if ":" in r]


V4, V6 = ranges(text_of(SNIPPET))


# ------------------------------------------------------------------------------------------------ updater


class Updater:
    """Runs the script with file:// sources and stub nginx/systemctl that record their calls."""

    def __init__(self, tmp: Path) -> None:
        self.tmp = tmp
        self.target = tmp / "snippets" / "gridpilot-cloudflare.conf"
        self.target.parent.mkdir()
        self.calls = tmp / "calls.log"
        self.stubs = tmp / "bin"
        self.stubs.mkdir()
        self.nginx_exit = self.reload_exit = 0

    def run(self, v4: str | None = None, v6: str | None = None, *, v4_url: str | None = None):
        for name, code in (("nginx", self.nginx_exit), ("systemctl", self.reload_exit)):
            stub = self.stubs / name
            stub.write_text(f'#!/bin/sh\necho "{name} $*" >> "{self.calls}"\nexit {code}\n')
            stub.chmod(0o755)
        (self.tmp / "v4").write_text("\n".join(V4) if v4 is None else v4)  # no final newline, like Cloudflare
        (self.tmp / "v6").write_text("\n".join(V6) if v6 is None else v6)
        env = {
            **os.environ,
            "PATH": f"{self.stubs}{os.pathsep}{os.environ['PATH']}",
            "CF_IPV4_URL": v4_url or (self.tmp / "v4").as_uri(),
            "CF_IPV6_URL": (self.tmp / "v6").as_uri(),
            "CF_SNIPPET": str(self.target),
        }
        return subprocess.run(["bash", str(SCRIPT)], env=env, capture_output=True, text=True, timeout=60)

    def log(self) -> list[str]:
        return self.calls.read_text().splitlines() if self.calls.exists() else []

    def leftovers(self) -> list[str]:
        return sorted(p.name for p in self.target.parent.iterdir() if p != self.target)


@pytest.fixture
def updater(tmp_path) -> Updater:
    return Updater(tmp_path)


@linux_only
def test_update_writes_the_committed_snippet_then_tests_and_reloads(updater):
    res = updater.run()
    assert res.returncode == 0, res.stderr
    assert updater.target.read_text() == text_of(SNIPPET)
    assert updater.log() == ["nginx -t", "systemctl reload nginx"]
    assert updater.leftovers() == []


@linux_only
def test_update_does_nothing_when_the_ranges_are_unchanged(updater):
    updater.target.write_text(text_of(SNIPPET))
    res = updater.run()
    assert res.returncode == 0, res.stderr
    assert updater.log() == []


@linux_only
@pytest.mark.parametrize(
    "bad",
    [
        {"v4": ""},
        {"v6": ""},
        {"v4": "<html><body>503 Service Unavailable</body></html>"},
        {"v4": "\n".join([*V4, "0.0.0.0/0"])},
        {"v4": "\n".join([*V4, "10.0.0.0/8"])},
        {"v4": "\n".join([*V4, "8.8.8.8"])},  # an address without a prefix length
        {"v4": "\n".join([*V4, "104.24.0.0/1"])},  # cut off in the middle of "/14"
        {"v4": "\n".join(V4[:2])},  # truncated list
        {"v4": "\n".join(V6)},  # wrong address family
        {"v6": "\n".join([*V6, "::/0"])},
        {"v4_url": "http://127.0.0.1:1/ips-v4"},
        {"v4_url": "file:///no/such/file"},
    ],
    ids=["empty-v4", "empty-v6", "html", "everything", "private", "no-prefix", "cut-off", "too-few",
         "wrong-family", "everything-v6", "unreachable", "missing"],
)
def test_update_keeps_the_old_file_on_a_bad_response(updater, bad):
    updater.target.write_text("# previous\n")
    res = updater.run(**bad)
    assert res.returncode != 0
    assert updater.target.read_text() == "# previous\n"
    assert updater.log() == []
    assert updater.leftovers() == []


@linux_only
@pytest.mark.parametrize("failing", ["nginx_exit", "reload_exit"])
def test_update_restores_the_old_file_when_nginx_refuses(updater, failing):
    updater.target.write_text("# previous\n")
    setattr(updater, failing, 1)
    res = updater.run()
    assert res.returncode != 0
    assert "previous" in updater.target.read_text()
    assert updater.leftovers() == []


@linux_only
def test_update_leaves_no_file_behind_when_the_first_install_is_refused(updater):
    updater.nginx_exit = 1
    assert updater.run().returncode != 0
    assert not updater.target.exists()


# ------------------------------------------------------------------------------------- committed files


def test_committed_snippet_lists_cloudflare_and_reads_its_header():
    text = text_of(SNIPPET)
    assert len(V4) >= 5 and len(V6) >= 3
    assert text.count("real_ip_header CF-Connecting-IP;") == 1


@pytest.mark.parametrize("name", SITES)
def test_site_overwrites_the_client_address_headers(name):
    text = text_of(VPS / name)
    assert f"include {INSTALLED_SNIPPET};" in text
    assert "$proxy_add_x_forwarded_for" not in text
    assert "proxy_set_header X-Forwarded-For $remote_addr;" in text
    assert "proxy_set_header X-Real-IP $remote_addr;" in text


def test_every_documented_upload_keeps_the_server_env_file():
    lines = [line for line in text_of(VPS / "README.md").splitlines() if line.lstrip().startswith("rsync ")]
    assert lines and all("--exclude '.env'" in line for line in lines), lines


# ------------------------------------------------------------------------------------------- real nginx


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Echo(http.server.BaseHTTPRequestHandler):
    """Upstream that answers with the client-address headers it was given."""

    def do_GET(self):  # noqa: N802
        body = json.dumps(
            {"xff": self.headers.get("X-Forwarded-For"), "real": self.headers.get("X-Real-IP")}
        ).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_POST = do_GET  # noqa: N815

    def log_message(self, *args):
        pass


@pytest.fixture
def upstream():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Echo)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield server.server_address[1]
    server.shutdown()


@pytest.fixture
def nginx(tmp_path):
    """``start(site_text, snippet_text) -> port``: a throwaway nginx running that site file."""
    running = []

    def start(site: str, snippet: str, extra_http: str = "") -> int:
        port = free_port()
        (tmp_path / "realip.conf").write_text(snippet)
        site = site.replace(INSTALLED_SNIPPET, str(tmp_path / "realip.conf"))
        site = re.sub(r"listen \[::\]:80;", "", site).replace("listen 80;", f"listen 127.0.0.1:{port};")
        (tmp_path / "site.conf").write_text(site)
        temps = "".join(
            f"{kind}_temp_path {tmp_path}/{kind};\n"
            for kind in ("client_body", "proxy", "fastcgi", "uwsgi", "scgi")
        )
        conf = tmp_path / "nginx.conf"
        conf.write_text(
            f"daemon off;\npid {tmp_path}/nginx.pid;\nerror_log {tmp_path}/error.log;\nevents {{}}\n"
            f"http {{\naccess_log off;\n{temps}{extra_http}\ninclude {tmp_path}/site.conf;\n}}\n"
        )
        cmd = ["nginx", "-p", str(tmp_path), "-c", str(conf)]
        check = subprocess.run([*cmd, "-t"], capture_output=True, text=True, timeout=30)
        assert check.returncode == 0, check.stderr
        running.append(subprocess.Popen(cmd, stderr=subprocess.DEVNULL))
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", port), timeout=1).close()
                return port
            except OSError:
                time.sleep(0.05)
        pytest.fail((tmp_path / "error.log").read_text())

    yield start
    for process in running:
        process.terminate()
        process.wait(timeout=10)


def seen_by_upstream(port: int, path: str = "/") -> dict:
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        headers={"CF-Connecting-IP": "198.51.100.9", "X-Forwarded-For": "203.0.113.9"},
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.load(response)


def site_for(name: str, upstream_port: int) -> str:
    return text_of(VPS / name).replace("127.0.0.1:7860", f"127.0.0.1:{upstream_port}")


@needs_nginx
@pytest.mark.parametrize("name", SITES)
def test_direct_request_cannot_fake_its_address(nginx, upstream, name):
    port = nginx(site_for(name, upstream), text_of(SNIPPET))
    assert seen_by_upstream(port) == {"xff": "127.0.0.1", "real": "127.0.0.1"}


@needs_nginx
@pytest.mark.parametrize("name", SITES)
def test_request_from_cloudflare_is_keyed_by_the_visitor(nginx, upstream, name):
    pretend = text_of(SNIPPET) + "set_real_ip_from 127.0.0.1;\n"  # loopback stands in for a Cloudflare edge
    port = nginx(site_for(name, upstream), pretend)
    assert seen_by_upstream(port) == {"xff": "198.51.100.9", "real": "198.51.100.9"}


# ------------------------------------------------------------------------------------------- MCP location

MCP_ZONES = VPS / "nginx-mcp-zones.conf"
MCP_LOCATION = VPS / "nginx-mcp-location.conf"
MCP_INCLUDE = "include /etc/nginx/snippets/gridpilot-mcp.conf;"


def test_mcp_location_is_exact_limited_and_overwrites_the_client_address():
    text = text_of(MCP_LOCATION)
    for line in (
        "location = /mcp {",
        "proxy_pass http://127.0.0.1:7861;",
        "client_max_body_size 64k;",
        "proxy_read_timeout 60s;",
        "limit_req_status 429;",
        "limit_conn_status 429;",
        "proxy_set_header X-Forwarded-For $remote_addr;",
        "proxy_set_header Host $host;",
    ):
        assert line in text, line
    assert "$proxy_add_x_forwarded_for" not in text


@needs_nginx
def test_nginx_sends_mcp_to_its_own_server_and_holds_back_bursts(nginx, upstream, tmp_path):
    other = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Echo)
    threading.Thread(target=other.serve_forever, daemon=True).start()
    location = text_of(MCP_LOCATION).replace("127.0.0.1:7861", f"127.0.0.1:{upstream}")
    (tmp_path / "mcp.conf").write_text(location)
    site = site_for("nginx-gridpilot.conf", other.server_address[1])  # the website is `other`
    site = site.replace("    location / {", f"    include {tmp_path}/mcp.conf;\n\n    location / {{", 1)
    port = nginx(site, text_of(SNIPPET), extra_http=text_of(MCP_ZONES))
    try:
        assert seen_by_upstream(port, "/mcp") == {"xff": "127.0.0.1", "real": "127.0.0.1"}
        codes = []
        for _ in range(60):
            try:
                seen_by_upstream(port, "/mcp")
                codes.append(200)
            except urllib.error.HTTPError as exc:
                codes.append(exc.code)
        assert 429 in codes and set(codes) <= {200, 429}
        assert seen_by_upstream(port, "/")["real"] == "127.0.0.1"  # the website is not limited
    finally:
        other.shutdown()
