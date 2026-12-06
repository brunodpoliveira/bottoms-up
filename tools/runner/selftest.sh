#!/usr/bin/env bash
# Runner self-test on a throwaway copy of the repo. The real queue and main stay untouched.
#   tools/runner/selftest.sh fake   the fake claude: queue rules, owns check, kill and resume (about 2 min)
#   tools/runner/selftest.sh real   the real claude -p: 3 dummy tasks and 1 question (costs tokens)
set -euo pipefail
MODE="${1:-fake}"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# Keep it on the home disk: pnpm hard-links from the store there (/tmp is a RAM disk with its own store).
mkdir -p "$HOME/worktrees"
T="${BU_SELFTEST_DIR:-$(mktemp -d "$HOME/worktrees/bu-selftest-XXXX")}"
R="$T/repo"
echo "self-test ($MODE) in $T"

# 1. A copy of the working tree as a new repo with one commit on main.
mkdir -p "$R"
(cd "$SRC" && git ls-files -co --exclude-standard -z | xargs -0 cp --parents -t "$R")
cd "$R"
git init -q -b main && git add -A && git -c user.name=selftest -c user.email=selftest@localhost commit -q -m "self-test base"
git config user.name selftest && git config user.email selftest@localhost
pnpm install --offline --frozen-lockfile > "$T/install.log" 2>&1 || { echo "pnpm install failed, see $T/install.log"; exit 1; }

task() { # task <id> <owns> <depends> <proof> <body>
  cat > "queue/todo/$1.md" <<TASK
---
id: $1
title: Self-test task $1
owns: [$2]
depends: [$3]
timeout_min: ${TIMEOUT:-10}
proof:
  - $4
---

## Goal

$5

## Acceptance

- The proof command passes.

## Open questions

- Leave empty if none. If a question is open, the runner does not start this task.
${QUESTION:-}
TASK
}

export BU_REPO="$R" BU_WORKTREES="$T/wt" BU_RUNNER_MIN_RAM_GB="${BU_RUNNER_MIN_RAM_GB:-1}"
if [[ "$MODE" == fake ]]; then
  export BU_CLAUDE="$R/tools/runner/fake-claude.mjs"
  F='```'
  task 0001-alpha "notes/alpha.md" "" "test -f notes/alpha.md" "$(printf '%sfake\nwrite notes/alpha.md alpha\n%s' "$F" "$F")"
  task 0002-beta "notes/beta.md" "0001-alpha" "grep -q beta notes/beta.md && test -f notes/alpha.md" "$(printf '%sfake\nwrite notes/beta.md beta\n%s' "$F" "$F")"
  task 0003-gamma "notes/gamma.md" "" "test -f notes/gamma.md" "$(printf '%sfake\nwrite notes/gamma.md gamma\n%s' "$F" "$F")"
  QUESTION="- Should the martini use a coupe or a cocktail glass?" task 0004-question "notes/q.md" "" "true" "Needs a ruling."
  task 0005-rogue "notes/rogue.md" "" "true" "$(printf '%sfake\nwrite src/core/rogue.ts export {}\n%s' "$F" "$F")"
  task 0006-asks "notes/asks.md" "" "true" "$(printf '%sfake\nstatus question\nquestion Oz or ml for the default?\n%s' "$F" "$F")"
  task 0007-badproof "notes/bad.md" "" "test -f notes/missing.md" "$(printf '%sfake\nwrite notes/bad.md bad\n%s' "$F" "$F")"
  task 0008-critic "notes/critic.md" "" "true" "$(printf 'critic-fail\n%sfake\nwrite notes/critic.md c\n%s' "$F" "$F")"
  task 0009-sleepy "notes/sleepy.md" "" "test -f notes/sleepy.md" "$(printf '%sfake\nsleep-once 40 %s/slept\nwrite notes/sleepy.md zzz\n%s' "$F" "$T" "$F")"
else
  unset BU_CLAUDE
  TIMEOUT=20 task 0001-dummy-a "notes/dummy-a.md" "" "grep -q 'Dummy A' notes/dummy-a.md && pnpm verify" \
    "Create notes/dummy-a.md with one heading line: '# Dummy A', and one sentence that says this file tests the runner. Commit it."
  TIMEOUT=20 task 0002-dummy-b "notes/dummy-b.md" "0001-dummy-a" "grep -q 'Dummy B' notes/dummy-b.md && pnpm verify" \
    "Create notes/dummy-b.md with one heading line: '# Dummy B', and one sentence that names the file notes/dummy-a.md. Commit it."
  TIMEOUT=20 task 0003-dummy-c "notes/dummy-c.md" "" "grep -q 'Dummy C' notes/dummy-c.md && pnpm verify" \
    "Create notes/dummy-c.md with one heading line: '# Dummy C', and the number of scenarios that 'pnpm bu scenarios' lists. Commit it."
  QUESTION="- Which language should notes use?" task 0004-question "notes/q.md" "" "true" "Needs a ruling."
fi
git add queue && git commit -q -m "self-test tasks"
TICK="$R/tools/runner/run-next.sh"
procs_in() { # the number of processes whose working folder is under $1
  local n=0 p
  for p in /proc/[0-9]*; do
    if [[ "$(readlink "$p/cwd" 2>/dev/null || true)" == "$1"* ]]; then n=$((n + 1)); fi
  done
  echo "$n"
}

if [[ "$MODE" == fake ]]; then
  # 2. Kill and resume: start the sleepy task alone, kill its runner, and let the next tick recover it.
  mkdir -p "$T/hold" && mv queue/todo/000[1-8]*.md "$T/hold/"
  setsid "$TICK" > "$T/kill-tick.log" 2>&1 &
  # Wait until the fake builder sleeps, so the kill leaves an orphan builder in the worktree.
  for _ in $(seq 120); do [[ -f "$T/slept" ]] && break; sleep 0.5; done
  [[ -f "$T/slept" ]] || { echo "FAIL  the sleepy builder never started"; exit 1; }
  pkill -KILL -f "$R/tools/runner/run-next" || true
  sleep 1
  orphans=$(procs_in "$T/wt/")
  echo "killed the runner while the 0009-sleepy builder slept. Orphan processes in the worktree: $orphans"
  mv "$T/hold/"*.md queue/todo/
fi

# 3. Ticks until the queue is empty.
for i in $(seq 1 14); do
  "$TICK" >> "$T/ticks.log" 2>&1 || true
  [[ -z "$(ls queue/todo queue/doing 2>/dev/null | grep '\.md$' || true)" ]] && break
done

echo; "$TICK" status | tail -n +2; echo
fail=0
expect() { # expect <state> <id>
  if [[ -f "queue/$1/$2.md" ]]; then echo "ok    $2 is in $1/"; else echo "FAIL  $2 is not in $1/"; fail=1; fi
}
if [[ "$MODE" == fake ]]; then
  for id in 0001-alpha 0002-beta 0003-gamma 0009-sleepy; do expect done $id; done
  for id in 0004-question 0005-rogue 0006-asks 0007-badproof 0008-critic; do expect failed $id; done
  grep -q "requeued: 1" queue/done/0009-sleepy.md && echo "ok    0009-sleepy was requeued once after the kill" || { echo "FAIL  0009-sleepy shows no requeue"; fail=1; }
  grep -q "coupe or a cocktail" queue/failed/0004-question.md && echo "ok    the question is in the failed task" || { echo "FAIL  question text missing"; fail=1; }
  grep -q "outside \"owns\"" queue/failed/0005-rogue.md && echo "ok    the owns check caught the rogue change" || { echo "FAIL  owns check"; fail=1; }
  grep -q "Oz or ml" queue/failed/0006-asks.md && echo "ok    the builder question is in the failed task" || { echo "FAIL  builder question"; fail=1; }
  [[ "$(git log --merges --oneline main | wc -l)" == 4 ]] && echo "ok    main has 4 merges" || { echo "FAIL  main merges: $(git log --merges --oneline main | wc -l)"; fail=1; }
  [[ -z "$(ls "$T/wt" 2>/dev/null)" ]] && echo "ok    no worktree left"
  left=$(procs_in "$T/wt/")
  [[ "$orphans" -gt 0 && "$left" == 0 ]] && echo "ok    the runner killed the $orphans orphan process(es) of the killed run" || { echo "FAIL  orphans before: $orphans, left now: $left"; fail=1; } || { echo "FAIL  worktrees left: $(ls "$T/wt")"; fail=1; }
else
  for id in 0001-dummy-a 0002-dummy-b 0003-dummy-c; do expect done $id; done
  expect failed 0004-question
fi
echo; cat runs/NIGHT-REPORT.md | tail -n +5
echo; [[ $fail == 0 ]] && echo "SELF-TEST CLEAN ($T)" || echo "SELF-TEST DIRTY ($T)"
exit $fail
