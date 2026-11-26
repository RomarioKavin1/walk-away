#!/bin/sh
# /etc/cron.daily/walkaway-backup — nightly copy of user data (keys are encrypted; the master key in /etc/walkaway
# is deliberately NOT included). Same disk: protects against mistakes, not disk loss (testnet beta).
set -e
umask 077
d=/var/backups/walkaway
mkdir -p "$d" && chmod 700 "$d"
tar czf "$d/data-$(date +%F).tgz" -C /var/lib walkaway
find "$d" -name 'data-*.tgz' -mtime +7 -delete
