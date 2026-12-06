#!/usr/bin/env bash
# Starts one runner tick as its own transient systemd unit, then returns.
# Each tick gets its own unit, so a night tick can start while the first slot still works.
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
mkdir -p "$REPO/runs"
exec systemd-run --user --quiet --collect \
  --unit="bu-tick-$(date +%Y%m%d-%H%M%S)-$$" \
  -p Nice=10 -p IOSchedulingClass=best-effort -p IOSchedulingPriority=7 \
  -p TimeoutStartSec=6h -p OOMScoreAdjust=1000 \
  --working-directory="$REPO" \
  /bin/bash -c "'$REPO/tools/runner/run-next.sh' >> '$REPO/runs/runner.log' 2>&1"
