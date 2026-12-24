# Deploy Gridpilot AI on a VPS (Docker + nginx)

The app runs in Docker on `127.0.0.1:7860`; the server's existing nginx forwards your hostname to it and
certbot adds free HTTPS. The app must run as a **single process** (the solver lock and the caches live in
memory), which is how the Dockerfile starts it.

| File | Where it goes on the server |
|---|---|
| `docker-compose.yml` | `~/energy-brain/` |
| `nginx-energybrain.conf`, `nginx-gridpilot.conf` | `/etc/nginx/sites-available/<hostname>` (new server only) |
| `cloudflare-realip.conf` | `/etc/nginx/snippets/gridpilot-cloudflare.conf` |
| `update-cloudflare-ips.sh` | `/etc/cron.weekly/gridpilot-cloudflare-ips` |
| `nginx-mcp-zones.conf` | `/etc/nginx/conf.d/gridpilot-mcp.conf` |
| `nginx-mcp-location.conf` | `/etc/nginx/snippets/gridpilot-mcp.conf` |

## 0. Before you start
- DNS: an **A record** for each hostname (e.g. `gridpilot.xven.app`) pointing at the server's IPv4 address.
- Server: Ubuntu/Debian, about 2 GB RAM, ports 80 and 443 open in the provider firewall.
- Prefer a normal user with SSH keys over root with a password.

## 1. Build the upload folder (on your own computer, in the repo root)
The export script refuses to write into an existing folder, so set old ones aside first. Skipping this uploads
the **old** build.
```bash
for d in vps vps-app; do [ -e "build/$d" ] && mv "build/$d" "build/old-$d-$(date +%F-%H%M%S)"; done
bash scripts/make_hf_space.sh build/vps-app && mkdir -p build/vps && cp -r deploy/vps/. build/vps/ && mv build/vps-app build/vps/app
diff -r -q web/src build/vps/app/web/src     # prints nothing when the export is current
```
(`build/vps/app` contains the `Dockerfile` and your trained data and models.)

## 2. Install Docker on the server (once)
```bash
curl -fsSL https://get.docker.com | sh
```

## 3. Upload and start

> **Never leave out `--exclude '.env'`.** With `--delete` and without it, rsync removes the server's `.env`,
> including your API key.

```bash
rsync -az --delete --exclude '.env' build/vps/ USER@SERVER:~/energy-brain/
ssh USER@SERVER
cd ~/energy-brain
[ -f .env ] || { cp .env.example .env && nano .env; }     # first time only: set LLM_API_KEY
docker compose up -d --build
docker compose logs -f                                    # first build takes a few minutes
curl -s http://127.0.0.1:7860/health
```

## 4. New server: nginx and HTTPS
Replace `gridpilot` with `energybrain` for the second hostname.
```bash
install -D -m 644 cloudflare-realip.conf /etc/nginx/snippets/gridpilot-cloudflare.conf
cp nginx-gridpilot.conf /etc/nginx/sites-available/gridpilot.xven.app
ln -s /etc/nginx/sites-available/gridpilot.xven.app /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d gridpilot.xven.app
```
Open `https://YOUR-HOSTNAME/health`: it should show `"status":"ok"`, `"models":true`, `"processed_data":true`.

## 5. Update an existing server
certbot has already edited the live site files, so **edit them; do not copy the templates over them**.
Run this **before** restarting the app with new code (the old app also works with the new nginx settings).
First run step 1 and only the `rsync` from step 3 (not its `docker compose up`), so the new files are there.

Find the files that proxy to Gridpilot, and check that each holds only Gridpilot `server` blocks (the edit must
not touch other websites on the server):
```bash
cd ~/energy-brain
grep -l "127.0.0.1:7860" /etc/nginx/sites-enabled/*
```
Back them up (outside `sites-enabled`), then make the two changes:
```bash
install -D -m 644 cloudflare-realip.conf /etc/nginx/snippets/gridpilot-cloudflare.conf && mkdir -p ~/nginx-backup && : > ~/nginx-backup/restore.sh &&
for f in $(grep -l "127.0.0.1:7860" /etc/nginx/sites-enabled/*); do
  f=$(readlink -f "$f")
  copy=~/nginx-backup/"$(basename "$f").$(date +%F-%H%M%S)"
  cp -p "$f" "$copy" && echo "cp -p '$copy' '$f'" >> ~/nginx-backup/restore.sh
  grep -q gridpilot-cloudflare.conf "$f" || sed -i '/^\s*server_name /a\    include /etc/nginx/snippets/gridpilot-cloudflare.conf;' "$f"
  sed -i 's/\$proxy_add_x_forwarded_for/$remote_addr/g' "$f"
done
grep -H "X-Forwarded-For" /etc/nginx/sites-enabled/*
nginx -t && systemctl reload nginx || { echo "FAILED: restoring"; sh ~/nginx-backup/restore.sh; nginx -t; }
```
Every Gridpilot file in the `grep` output must show `proxy_set_header X-Forwarded-For $remote_addr;`. If a file
has no such line, add it next to `proxy_pass`: otherwise a visitor's own header reaches the app. If `nginx -t`
fails, the last command puts the old files back. Never leave a failing config on disk: every site on the server
would fail at the next nginx restart.

## 6. Cloudflare and the visitor's real address
Behind Cloudflare, nginx sees Cloudflare's address, not the visitor's. The snippet tells nginx to take the
visitor from `CF-Connecting-IP`, **only** when the connection really comes from Cloudflare, and nginx then
overwrites `X-Forwarded-For` for the app. In Cloudflare use SSL mode **Full (strict)**.

Keep the address list current (weekly; a failed run keeps the old file):
```bash
install -m 755 ~/energy-brain/update-cloudflare-ips.sh /etc/cron.weekly/gridpilot-cloudflare-ips
/etc/cron.weekly/gridpilot-cloudflare-ips
```
(No dot in the cron file name: `cron.weekly` skips such files.)

**Check that nobody can fake their address.** From your own computer, go straight to the server (skipping
Cloudflare) with invented headers that change every time:
```bash
for i in $(seq 1 14); do curl -s -o /dev/null -w '%{http_code} ' --resolve gridpilot.xven.app:443:SERVER_IP -H "CF-Connecting-IP: 198.51.100.$i" -H "X-Forwarded-For: 203.0.113.$i" https://gridpilot.xven.app/report; done; echo
```
Expected: twelve `200`, then `429`. All `200` means the faked headers are being believed.

## 7. Public MCP endpoint (`https://gridpilot.xven.app/mcp`)
A second container (`mcp`, at most 2 CPUs and 1.5 GiB) serves the read-only MCP tools on `127.0.0.1:7861`. It has
no LLM key, a read-only file system, and can be stopped without touching the website. Do sections 5 and 6 first:
the limits need the visitor's real address.

**a. Before.** The port must be free, and keep a way back:
```bash
ss -ltnp | grep -w 7861 || echo "7861 is free"
docker tag "$(docker compose -f ~/energy-brain/docker-compose.yml images -q app)" gridpilot-app:prev
```

**b. Start only the MCP container** (after the `rsync` in step 3; skip that step's own `up` command):
```bash
cd ~/energy-brain
docker compose up -d --build --no-deps mcp
docker compose ps mcp            # wait for "healthy"
```

**c. Check it copes, before exposing it.** Six new plans, then look at the container:
```bash
for i in 1 2 3 4 5 6; do curl -s -w "\n%{http_code} %{time_total}s\n" http://127.0.0.1:7861/mcp -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"get_plan_summary\",\"arguments\":{\"date\":\"2024-07-0$i\"}}}" | grep -oE '"isError":(true|false)|^[0-9]{3} [0-9.]+s' | tr '\n' ' '; echo; done
docker stats --no-stream
docker compose exec mcp sh -c 'grep Threads /proc/1/status; cat /sys/fs/cgroup/cpu.max'
docker compose logs --tail 20 mcp
```
Go on only if every line reads `"isError":false 200` in a few seconds (a failed call also returns `200`, so read
both), memory stays well under 1.5 GiB, there are no more than about 10 threads,
`cpu.max` reads `200000 100000` and the log shows no errors.

**d. Publish it in nginx.**
```bash
cd ~/energy-brain
install -m 644 nginx-mcp-zones.conf /etc/nginx/conf.d/gridpilot-mcp.conf
install -D -m 644 nginx-mcp-location.conf /etc/nginx/snippets/gridpilot-mcp.conf
f=$(readlink -f "$(grep -l 'server_name gridpilot.xven.app' /etc/nginx/sites-enabled/*)")
copy=~/nginx-backup/"$(basename "$f").mcp.$(date +%F-%H%M%S)"; cp -p "$f" "$copy"
grep -q gridpilot-mcp.conf "$f" || sed -i '/listen 443 ssl/i\    include /etc/nginx/snippets/gridpilot-mcp.conf;' "$f"
grep -nE 'server_name|listen 443|gridpilot-mcp' "$f"     # the include must sit in the gridpilot HTTPS block
nginx -t && systemctl reload nginx || { echo "FAILED: restoring"; cp -p "$copy" "$f"; rm -f /etc/nginx/conf.d/gridpilot-mcp.conf /etc/nginx/snippets/gridpilot-mcp.conf; nginx -t; }
```

**e. Check from your own computer.**
```bash
ask() { curl -s -o /dev/null -w '%{http_code} ' "$@" -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' https://gridpilot.xven.app/mcp; }
ask; echo                                              # 200
ask -H "Origin: https://example.com"; echo             # 403
for i in $(seq 1 35); do ask --resolve gridpilot.xven.app:443:SERVER_IP -H "X-Forwarded-For: 203.0.113.$i" -H "CF-Connecting-IP: 198.51.100.$i"; done; echo   # about 30 x 200, then 429
curl -s https://gridpilot.xven.app/health              # the website is still fine
claude mcp add --transport http --scope user gridpilot-live https://gridpilot.xven.app/mcp
```
If `ask` gets `403` without an `Origin` header and an HTML page, Cloudflare is challenging the client: add a WAF
rule that skips challenges for the path `/mcp`.

Then check that the server sees real visitors: `docker compose logs mcp` must show your own public address after
`client=` once you have made one tool call (not the Docker gateway's `172.x` address).

**f. Afterwards**, restart the website with the new code: `docker compose up -d --build app`.

**Token (optional).** Set `EB_MCP_TOKEN=<long random text>` in `~/energy-brain/.env`
(`openssl rand -hex 32`), then `docker compose up -d --no-deps mcp`. Change it the same way to rotate; empty it
to reopen.

**Roll back.** `docker compose stop mcp`, copy the nginx backup over the site file,
`rm -f /etc/nginx/conf.d/gridpilot-mcp.conf /etc/nginx/snippets/gridpilot-mcp.conf`, then
`nginx -t && systemctl reload nginx`. For the website, put back the image saved in step a:
```bash
cd ~/energy-brain && docker tag gridpilot-app:prev energy-brain-app && docker compose up -d --no-build app
```

## Update after code changes
Repeat the export (step 1) and the `rsync` (step 3), then `docker compose up -d --build` on the server.

## Notes
- Anyone with the link can use the app. The synthetic-data caveats in the UI stay visible.
- Rotate the Groq key by editing `.env` and running `docker compose up -d`.
- Logs: `docker compose logs app`. Restart: `docker compose restart app`.
