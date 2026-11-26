#!/usr/bin/env bash
# Build locally, ship one file, restart, health-check.   usage: deploy/deploy.sh [ssh-host]
set -euo pipefail
HOST=${1:-OCI_AMD_1}
cd "$(dirname "$0")/.."
(cd server && npx tsc --noEmit -p . && npx vitest run --reporter=dot >/dev/null && npm run -s bundle)
scp -q server/dist/walkaway.mjs deploy/walkaway.service deploy/walkaway-tunnel.service deploy/backup.sh "$HOST":/tmp/
ssh "$HOST" 'set -e
sudo install -o root -g root -m 644 /tmp/walkaway.mjs /opt/walkaway/walkaway.mjs
sudo install -m 644 /tmp/walkaway.service /tmp/walkaway-tunnel.service /etc/systemd/system/
sudo install -m 755 /tmp/backup.sh /etc/cron.daily/walkaway-backup
rm -f /tmp/walkaway.mjs /tmp/walkaway.service /tmp/walkaway-tunnel.service /tmp/backup.sh
[ -f /etc/walkaway/telegram.token ] || sudo install -m 600 /dev/null /etc/walkaway/telegram.token
sudo systemctl daemon-reload
sudo systemctl enable -q walkaway
sudo systemctl restart walkaway
if [ -s /etc/walkaway/cloudflared.token ]; then sudo systemctl enable -q walkaway-tunnel; sudo systemctl restart walkaway-tunnel; fi
for i in $(seq 1 20); do curl -fsS 127.0.0.1:8790/healthz && exit 0; sleep 1; done
sudo journalctl -u walkaway -n 30 --no-pager; exit 1'
echo
echo "deployed to $HOST"
