#!/usr/bin/env bash
# Installs and starts the systemd user timer of the runner.
#   tools/runner/install-timer.sh            install and start
#   tools/runner/install-timer.sh --remove   stop and remove
set -euo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DEST="$HOME/.config/systemd/user"
if [[ "${1:-}" == --remove ]]; then
  systemctl --user disable --now bu-runner.timer 2>/dev/null || true
  rm -f "$DEST/bu-runner.service" "$DEST/bu-runner.timer"
  systemctl --user daemon-reload
  echo "The runner timer is removed."
  exit 0
fi
mkdir -p "$DEST"
sed "s|@REPO@|$REPO|g" "$REPO/tools/runner/systemd/bu-runner.service" > "$DEST/bu-runner.service"
cp "$REPO/tools/runner/systemd/bu-runner.timer" "$DEST/bu-runner.timer"
systemctl --user daemon-reload
systemctl --user enable --now bu-runner.timer
systemctl --user list-timers bu-runner.timer --no-pager
echo "The runner timer is on. Pause it with: touch $REPO/queue/PAUSE"
