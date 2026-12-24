#!/usr/bin/env bash
# Refresh the nginx snippet that lists Cloudflare's addresses. Run as root (weekly cron, see README.md).
# Any failure (download, validation, nginx -t, reload) keeps the previous file and exits non-zero.
set -euo pipefail
export PATH="$PATH:/usr/sbin:/sbin"   # cron's PATH has no nginx

v4_url=${CF_IPV4_URL:-https://www.cloudflare.com/ips-v4}
v6_url=${CF_IPV6_URL:-https://www.cloudflare.com/ips-v6}
target=${CF_SNIPPET:-/etc/nginx/snippets/gridpilot-cloudflare.conf}

work=$(mktemp -d)
new=
old=
trap 'rm -rf -- "$work"; rm -f -- ${new:+"$new"} ${old:+"$old"}' EXIT

curl -fsS --max-time 30 -o "$work/v4" "$v4_url"
curl -fsS --max-time 30 -o "$work/v6" "$v6_url"

# A range that is too broad or not public would let strangers fake their address, so check every line.
new=$(mktemp "$target.XXXXXX")
python3 -I - "$work/v4" "$work/v6" > "$new" <<'PYTHON'
import ipaddress
import sys

ranges = []
for path, version, shortest, fewest in ((sys.argv[1], 4, 8, 5), (sys.argv[2], 6, 16, 3)):
    with open(path, encoding="ascii") as handle:
        lines = [line.strip() for line in handle.read().split("\n") if line.strip()]
    if len(lines) < fewest:
        sys.exit(f"IPv{version}: {len(lines)} range(s), expected at least {fewest}")
    for line in lines:
        try:
            net = ipaddress.ip_network(line, strict=True)
        except ValueError:
            sys.exit(f"IPv{version}: not an address range: {line[:60]!r}")
        if "/" not in line or net.version != version or net.prefixlen < shortest or not net.is_global:
            sys.exit(f"IPv{version}: refusing range {line!r}")
        ranges.append(f"set_real_ip_from {net};")

print("# Cloudflare's addresses (https://www.cloudflare.com/ips). Only these peers may say who the visitor is.")
print("# Include inside GridPilot server blocks only. Kept current by update-cloudflare-ips.sh.")
print("\n".join(ranges))
print("real_ip_header CF-Connecting-IP;")
PYTHON

if [[ -f "$target" ]] && cmp -s -- "$new" "$target"; then
    echo "Cloudflare ranges unchanged"
    exit 0
fi

if [[ -f "$target" ]]; then
    old=$(mktemp "$target.old.XXXXXX")
    cp -p -- "$target" "$old"
fi
restore() {
    if [[ -n "$old" ]]; then mv -f -- "$old" "$target"; else rm -f -- "$target"; fi
    echo "nginx refused the new ranges; the previous file is back" >&2
    exit 1
}

chmod 644 "$new"
mv -f -- "$new" "$target"
nginx -t || restore
systemctl reload nginx || restore
echo "Cloudflare ranges updated"
