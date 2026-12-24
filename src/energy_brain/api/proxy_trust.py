"""Which peer uvicorn may believe about the client's address (``X-Forwarded-For``), from ``EB_TRUSTED_PROXY``.

* ``gateway``: the container's default gateway. On the VPS that is the docker-proxy peer that carries
  nginx's connections (``127.0.0.1:7860`` on the host -> ``172.20.0.1`` -> the container), so only nginx's
  single, overwritten ``X-Forwarded-For`` is trusted. Read at startup, so it follows the network if Docker
  renumbers it.
* ``none``: ignore forwarding headers; the TCP peer is the client.
* ``*``: trust everyone. uvicorn then takes the **leftmost** ``X-Forwarded-For`` entry, which the client
  controls, so this is only for hosts that cannot do better (the Hugging Face Space), never the VPS.
* A comma-separated list of IP addresses or networks.

Unset or empty is an error: the server must not start with an accidental trust setting.
"""

from __future__ import annotations

import ipaddress
import socket
import struct
from pathlib import Path

ENV_VAR = "EB_TRUSTED_PROXY"
ROUTE_FILE = Path("/proc/net/route")

_RTF_UP = 0x1
_RTF_GATEWAY = 0x2
_RTF_REJECT = 0x200
#: Shortest prefixes accepted in an explicit list; anything broader trusts large parts of the internet.
_MIN_PREFIX = {4: 8, 6: 32}


def default_gateway(route_file: Path = ROUTE_FILE) -> str:
    """IPv4 gateway of the default route (destination and mask 0, flags UP and GATEWAY, not REJECT; lowest
    metric wins). ``/proc/net/route`` writes addresses in host byte order."""
    try:
        lines = route_file.read_text(encoding="ascii").splitlines()[1:]
    except (OSError, UnicodeDecodeError) as exc:
        raise ValueError(f"cannot read the default gateway from {route_file}: {exc}") from None
    best: tuple[int, str] | None = None
    wanted = _RTF_UP | _RTF_GATEWAY
    for line in lines:
        fields = line.split()
        if len(fields) < 8:
            continue
        try:
            destination, gateway, flags, mask = (int(fields[i], 16) for i in (1, 2, 3, 7))
            metric = int(fields[6])
        except ValueError:
            continue
        if destination != 0 or mask != 0 or gateway == 0:
            continue
        if flags & wanted != wanted or flags & _RTF_REJECT:
            continue
        address = socket.inet_ntoa(struct.pack("=L", gateway))
        if best is None or metric < best[0]:
            best = (metric, address)
    if best is None:
        raise ValueError(
            f"no IPv4 default gateway found in {route_file} (IPv6-only container, or no default route); "
            f"set {ENV_VAR} to the proxy address instead"
        )
    return best[1]


def _validated_list(setting: str) -> str:
    out = []
    for item in (part.strip() for part in setting.split(",")):
        if not item:
            raise ValueError(f"{ENV_VAR}: empty entry in {setting!r}")
        try:
            network = ipaddress.ip_network(item, strict=True)
        except ValueError:
            raise ValueError(f"{ENV_VAR}: {item!r} is not an IP address or network") from None
        if network.network_address.is_unspecified or network.prefixlen < _MIN_PREFIX[network.version]:
            raise ValueError(
                f"{ENV_VAR}: {item!r} is too broad (shortest allowed: /{_MIN_PREFIX[network.version]}); "
                "use '*' only where trusting everyone is intended"
            )
        out.append(item)
    return ",".join(out)


def resolve_trusted_proxies(setting: str | None, route_file: Path = ROUTE_FILE) -> str | None:
    """The value for uvicorn's ``forwarded_allow_ips``, or ``None`` to disable proxy headers.

    Raises ``ValueError`` (with a message naming ``EB_TRUSTED_PROXY``) for an unset, empty or invalid setting.
    """
    value = (setting or "").strip()
    if not value:
        raise ValueError(f"{ENV_VAR} is not set; use 'gateway', 'none', '*' or a list of proxy addresses")
    keyword = value.lower()
    if keyword == "none":
        return None
    if keyword == "gateway":
        return default_gateway(route_file)
    if value == "*":
        return "*"
    return _validated_list(value)
