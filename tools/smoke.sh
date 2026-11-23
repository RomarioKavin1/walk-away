#!/usr/bin/env bash
# Usage: tools/smoke.sh <app-dir> [out-dir] [actions...]
# Boots Vite + Even Hub simulator (automation API), waits for the app,
# screenshots the glasses after each input, dumps console + simulator log.
set -u
APP=$(cd "$1" && pwd); OUT=${2:-$APP/.smoke}; mkdir -p "$OUT"; OUT=$(cd "$OUT" && pwd); shift 2 2>/dev/null || shift
ACTIONS=("$@"); [ ${#ACTIONS[@]} -eq 0 ] && ACTIONS=(click down down up click double_click)
B=http://127.0.0.1:9898; mkdir -p "$OUT"; rm -f "$OUT"/*.png
pkill -f "evenhub-simulator http" 2>/dev/null; lsof -ti tcp:5173 | xargs kill 2>/dev/null; sleep 1
(cd "$APP" && npx vite --port 5173 --strictPort > "$OUT/vite.log" 2>&1) & VP=$!
for i in $(seq 1 40); do curl -s localhost:5173 >/dev/null && break; sleep 0.5; done
(cd "$OUT" && RUST_LOG=info evenhub-simulator http://localhost:5173 --automation-port 9898 > sim.log 2>&1) & SP=$!
for i in $(seq 1 40); do curl -s $B/api/ping 2>/dev/null | grep -q pong && break; sleep 0.5; done
sleep 5
curl -s -o "$OUT/00-boot.png" $B/api/screenshot/glasses
n=1; for a in "${ACTIONS[@]}"; do
  curl -s -X POST $B/api/input -H 'Content-Type: application/json' -d "{\"action\":\"$a\"}" >/dev/null; sleep 1
  curl -s -o "$OUT/$(printf %02d $n)-$a.png" $B/api/screenshot/glasses; n=$((n+1))
done
curl -s $B/api/console > "$OUT/console.json"
python3 -I -c "import json,sys;d=json.load(open(sys.argv[1]));errs=[e for e in d['entries'] if e['level'] in('error','warn')];print('console entries:',d['total'],'errors/warnings:',len(errs));[print(' ',e['level'],e['message'][:160]) for e in errs]" "$OUT/console.json"
[ "${KEEP:-0}" = 1 ] || { kill $SP $VP 2>/dev/null; pkill -f "evenhub-simulator http"; lsof -ti tcp:5173 | xargs kill 2>/dev/null; }
echo "artifacts in $OUT"
