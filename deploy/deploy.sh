#!/usr/bin/env bash
# Build locally, ship one file, restart, health-check.   usage: deploy/deploy.sh [ssh-host]
set -euo pipefail
HOST=${1:-OCI_AMD_1}
cd "$(dirname "$0")/.."
(cd server && npx tsc --noEmit -p . && npx vitest run --reporter=dot >/dev/null && npm run -s bundle)
STAGE=$(ssh "$HOST" 'mktemp -d')
scp -q server/dist/walkaway.mjs deploy/walkaway.service deploy/Caddyfile deploy/backup.sh "$HOST:$STAGE/"
ssh "$HOST" "STAGE=$STAGE bash -s" <<'REMOTE'
set -e
id walkaway >/dev/null 2>&1 || sudo useradd --system --home /var/lib/walkaway --shell /usr/sbin/nologin walkaway
sudo install -d -o root -g root -m 755 /opt/walkaway
sudo install -d -o root -g root -m 700 /etc/walkaway
sudo install -o root -g root -m 644 "$STAGE/walkaway.mjs" /opt/walkaway/walkaway.mjs
sudo install -m 644 "$STAGE/walkaway.service" /etc/systemd/system/
# HTTPS front (Caddy + sslip.io): validate before swapping in, then reload.
sudo caddy validate --config "$STAGE/Caddyfile" >/dev/null 2>&1 || { echo "Caddyfile invalid"; exit 1; }
sudo install -m 644 "$STAGE/Caddyfile" /etc/caddy/Caddyfile && sudo systemctl restart caddy  # admin API is off, so no reload
sudo install -m 755 "$STAGE/backup.sh" /etc/cron.daily/walkaway-backup
rm -rf "$STAGE"
# Secrets: root-only files, handed to the services as credentials.
sudo test -s /etc/walkaway/master.key || { openssl rand -hex 32 | sudo install -m 600 /dev/stdin /etc/walkaway/master.key; echo "generated a new master key"; }
sudo test -f /etc/walkaway/telegram.token || sudo install -m 600 /dev/null /etc/walkaway/telegram.token
sudo sh -c 'chmod 600 /etc/walkaway/*'
sudo systemctl daemon-reload
sudo systemctl enable -q walkaway
sudo systemctl restart walkaway
for i in $(seq 1 20); do curl -fsS 127.0.0.1:8790/healthz && exit 0; sleep 1; done
sudo journalctl -u walkaway -n 30 --no-pager; exit 1
REMOTE
echo
echo "deployed to $HOST"
