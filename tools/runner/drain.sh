#!/usr/bin/env bash
# Runs ticks with the night settings until the queue is empty or blocked. For a run that Bruno starts by day.
#   tools/runner/drain.sh [max hours, default 8]
# Start two of them for two slots. Each tick still applies the disk gate, the token cap and queue/PAUSE.
set -uo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$REPO"
export BU_SLOTS_DAY=2 BU_RUNNER_MIN_RAM_GB=3
end=$(( $(date +%s) + ${1:-8} * 3600 ))
count() { ls "$REPO/queue/$1/"*.md 2>/dev/null | wc -l; }
while (( $(date +%s) < end )); do
  out="$("$REPO/tools/runner/run-next.sh" 2>&1)"
  echo "$out"
  [[ -f "$REPO/queue/PAUSE" ]] && { echo "[$(date -Is)] drain: paused"; exit 0; }
  if (( $(count todo) == 0 && $(count doing) == 0 )); then echo "[$(date -Is)] drain: the queue is empty"; exit 0; fi
  if grep -q "no ready task" <<<"$out" && (( $(count doing) == 0 )); then
    echo "[$(date -Is)] drain: tasks wait in todo/, but none is ready (a failed depend?)"; exit 0
  fi
  if grep -q "cap is" <<<"$out"; then echo "[$(date -Is)] drain: token cap reached"; exit 0; fi
  grep -q "starts:" <<<"$out" || sleep 30
done
echo "[$(date -Is)] drain: time limit"
