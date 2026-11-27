#!/usr/bin/env bash
# Build locally, ship one file, restart, health-check.   usage: deploy/deploy.sh [ssh-host]
set -euo pipefail
HOST=${1:-OCI_AMD_1}
cd "$(dirname "$0")/.."
(cd server && npx tsc --noEmit -p . && npx vitest run --reporter=dot >/dev/null && npm run -s bundle)
STAGE=$(ssh "$HOST" 'mktemp -d')
scp -q server/dist/walkaway.mjs deploy/walkaway.service deploy/Caddyfile deploy/caddy-override.conf deploy/backup.sh deploy/walkaway-backup.service deploy/walkaway-backup.timer "$HOST:$STAGE/"
ssh "$HOST" "STAGE=$STAGE bash -s" <<'REMOTE'
set -e
id walkaway >/dev/null 2>&1 || sudo useradd --system --home /var/lib/walkaway --shell /usr/sbin/nologin walkaway
sudo install -d -o root -g root -m 755 /opt/walkaway
sudo install -d -o root -g root -m 700 /etc/walkaway
# Keep the running bundle so a failed health check can roll back.
sudo test -f /opt/walkaway/walkaway.mjs && sudo cp -p /opt/walkaway/walkaway.mjs /opt/walkaway/walkaway.mjs.prev
sudo install -o root -g root -m 644 "$STAGE/walkaway.mjs" /opt/walkaway/walkaway.mjs
sudo install -m 644 "$STAGE/walkaway.service" /etc/systemd/system/
# HTTPS front (Caddy + sslip.io): validate before swapping in, then reload.
sudo caddy validate --config "$STAGE/Caddyfile" >/dev/null 2>&1 || { echo "Caddyfile invalid"; exit 1; }
sudo install -d -m 755 /etc/systemd/system/caddy.service.d
sudo install -m 644 "$STAGE/caddy-override.conf" /etc/systemd/system/caddy.service.d/limits.conf
CADDY_CHANGED=0
sudo cmp -s "$STAGE/Caddyfile" /etc/caddy/Caddyfile || { sudo install -m 644 "$STAGE/Caddyfile" /etc/caddy/Caddyfile; CADDY_CHANGED=1; }
sudo install -m 755 "$STAGE/backup.sh" /usr/local/sbin/walkaway-backup
sudo rm -f /etc/cron.daily/walkaway-backup
sudo install -m 644 "$STAGE/walkaway-backup.service" "$STAGE/walkaway-backup.timer" /etc/systemd/system/
rm -rf "$STAGE"
# Secrets: root-only files, handed to the services as credentials.
sudo test -s /etc/walkaway/master.key || { openssl rand -hex 32 | sudo install -m 600 /dev/stdin /etc/walkaway/master.key; echo "generated a new master key"; }
sudo test -f /etc/walkaway/telegram.token || sudo install -m 600 /dev/null /etc/walkaway/telegram.token
sudo sh -c 'chmod 600 /etc/walkaway/*'
sudo systemctl daemon-reload
sudo systemctl enable -q walkaway
sudo systemctl enable -q --now walkaway-backup.timer
sudo systemctl restart walkaway
# Caddy's admin API is off, so a config change needs a restart; skip it otherwise (keeps TLS sessions).
if [ "$CADDY_CHANGED" = 1 ]; then sudo systemctl restart caddy; fi
for i in $(seq 1 20); do curl -fsS 127.0.0.1:8790/healthz && exit 0; sleep 1; done
sudo journalctl -u walkaway -n 30 --no-pager
if sudo test -f /opt/walkaway/walkaway.mjs.prev; then
  echo "health check failed: rolling back to the previous bundle"
  sudo cp -p /opt/walkaway/walkaway.mjs.prev /opt/walkaway/walkaway.mjs && sudo systemctl restart walkaway
fi
exit 1
REMOTE
echo
echo "deployed to $HOST"
