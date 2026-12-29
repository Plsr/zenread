# Block zenread from reaching internal networks

zenread fetches any feed URL a signed-in user gives it. The app itself refuses private addresses, but it cannot recognise the server's own public address, and a second barrier helps if that check ever fails. These host firewall rules let its containers reach the public internet and their own database, and nothing internal. Do this before removing `ALLOWED_EMAILS`.

**Status: not yet tested on a server.** Run the checks in step 4.

Run everything on the Coolify host over SSH, as root, after the first deploy.

## 1. Check the network

Coolify names the network after the application's UUID (the last part of the app's page URL).

```bash
APP=<application uuid>
docker ps --filter "name=$APP" --format '{{.Names}}'   # the app and db containers
docker network inspect "$APP" -f '{{range .Containers}}{{.Name}} {{.IPv4Address}}{{println}}{{end}}'
docker inspect <app container> -f '{{range $n, $_ := .NetworkSettings.Networks}}{{$n}} {{end}}'
```

Expect the app, the db and `coolify-proxy` on this network, and the app on **no other network**. If it is on another one, stop: the script would leave that path open.

## 2. Install the script

Save as `/usr/local/sbin/zenread-firewall`, set `APP`, then `chmod 755` it.

```bash
#!/bin/bash
set -euo pipefail
APP=<application uuid>

SUBNET=$(docker network inspect "$APP" -f '{{(index .IPAM.Config 0).Subnet}}')
PROXY=$(docker inspect coolify-proxy -f "{{(index .NetworkSettings.Networks \"$APP\").IPAddress}}")
[ -n "$SUBNET" ] && [ -n "$PROXY" ]

# Traffic to other containers and other machines
iptables -N ZENREAD 2>/dev/null || iptables -F ZENREAD
iptables -A ZENREAD ! -s "$SUBNET" -j RETURN
iptables -A ZENREAD -s "$PROXY" -j RETURN
iptables -A ZENREAD -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
iptables -A ZENREAD -d "$SUBNET" -p tcp --dport 5432 -j RETURN
for net in 0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 192.168.0.0/16; do
  iptables -A ZENREAD -d "$net" -j DROP
done
iptables -C DOCKER-USER -j ZENREAD 2>/dev/null || iptables -I DOCKER-USER -j ZENREAD

# Traffic to the host itself, on any of its addresses
iptables -N ZENREAD-HOST 2>/dev/null || iptables -F ZENREAD-HOST
iptables -A ZENREAD-HOST ! -s "$SUBNET" -j RETURN
iptables -A ZENREAD-HOST -s "$PROXY" -j RETURN
iptables -A ZENREAD-HOST -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
iptables -A ZENREAD-HOST -j DROP
iptables -C INPUT -j ZENREAD-HOST 2>/dev/null || iptables -I INPUT -j ZENREAD-HOST
```

## 3. Keep it applied

The rules are lost on reboot, and the addresses can change on redeploy. A timer reapplies them every minute.

```bash
cat > /etc/systemd/system/zenread-firewall.service <<'EOF'
[Unit]
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/zenread-firewall
EOF

cat > /etc/systemd/system/zenread-firewall.timer <<'EOF'
[Timer]
OnBootSec=30
OnUnitActiveSec=60

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
/usr/local/sbin/zenread-firewall && systemctl enable --now zenread-firewall.timer
```

For up to a minute after a reboot or an address change, the rules may be missing or out of date.

## 4. Check it

```bash
C=<app container>
try() { docker exec "$C" wget -q -T 5 -O /dev/null "$1" 2>&1 && echo "REACHED $1" || echo "failed  $1"; }
```

These must **fail**. An HTTP error such as `404` or `401` means the request got through, so read the message: only timeouts count.

```bash
try http://169.254.169.254/          # cloud metadata
try http://host.docker.internal:8000 # Coolify on the host (name may not resolve; then use the next one)
try http://<server public IP>:8000   # Coolify via the public address
try http://coolify-proxy:8080        # the proxy
```

These must still work:

```bash
try https://example.com                                   # public internet
docker exec "$C" nc -zw5 db 5432 && echo "db ok"          # database
docker exec "$C" nc -zw5 smtp.resend.com 465 && echo "smtp ok"
```

Then open the site and sign in. Redeploy once, wait a minute, and run the checks again.

Public websites on the same server (ports 80 and 443) may still be reachable. They are already open to anyone.

IPv6 is not covered. `docker network inspect "$APP" -f '{{.EnableIPv6}}'` must print `false`.

## Undo

```bash
systemctl disable --now zenread-firewall.timer
iptables -D DOCKER-USER -j ZENREAD; iptables -F ZENREAD; iptables -X ZENREAD
iptables -D INPUT -j ZENREAD-HOST; iptables -F ZENREAD-HOST; iptables -X ZENREAD-HOST
```
