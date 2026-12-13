#!/usr/bin/env bash
# Model-checks the offline write queue.
#   check.sh            every scenario against its expected result
#   check.sh mutants    proves each rule can fail on a broken baseline
#   check.sh trace <scenario> <rule>   prints TLC's counterexample
set -uo pipefail

SKILL="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$SKILL/../../.." && pwd)"
SPEC="$SKILL/model/OfflineQueue.tla"
TOOLS="$ROOT/tmp/formal"
JAR="$TOOLS/tla2tools-1.7.4.jar"
JAR_URL=https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar
JAR_SHA=936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88
WORK="$TOOLS/work"

RULES="NoDuplicate NoLoss InOrder"

# scenario | Tabs | Allowed | rules expected to BREAK (the reported findings)
SCENARIOS='
baseline|{"t1"}|{}|
lostResponse|{"t1"}|{"lostResponse"}|
closeMidDrain|{"t1"}|{"closeMidDrain"}|
earlyWrite|{"t1"}|{"earlyWrite"}|NoLoss InOrder
overtake|{"t1"}|{"overtake"}|InOrder
twoTabs|{"t1","t2"}|{}|NoLoss InOrder
'

ensure_jar() {
  [ -f "$JAR" ] && return
  mkdir -p "$TOOLS"
  curl -fsSL -o "$JAR.part" "$JAR_URL" || { echo "cannot download $JAR_URL" >&2; exit 2; }
  if [ "$(shasum -a 256 "$JAR.part" | cut -d' ' -f1)" != "$JAR_SHA" ]; then
    rm -f "$JAR.part"; echo "tla2tools.jar checksum mismatch" >&2; exit 2
  fi
  mv "$JAR.part" "$JAR"
}

# Runs TLC on $WORK/<name>/OfflineQueue.{tla,cfg}; output in tlc.out.
tlc() { # <dir>
  if command -v java >/dev/null 2>&1 && java -version >/dev/null 2>&1; then
    (cd "$1" && java -XX:+UseParallelGC -cp "$JAR" tlc2.TLC -workers 1 -config OfflineQueue.cfg OfflineQueue.tla >tlc.out 2>&1)
  else
    docker run --rm -v "$1":/w -v "$JAR":/tla2tools.jar:ro -w /w eclipse-temurin:21-jre \
      java -XX:+UseParallelGC -cp /tla2tools.jar tlc2.TLC -workers 1 -config OfflineQueue.cfg OfflineQueue.tla >"$1/tlc.out" 2>&1
  fi
}

# Prints "holds", "breaks" or "error" for one rule in one scenario.
verdict() { # <spec> <tabs> <allowed> <rule> <dir>
  rm -rf "$5" && mkdir -p "$5" && cp "$1" "$5/OfflineQueue.tla"
  cat >"$5/OfflineQueue.cfg" <<CFG
SPECIFICATION Spec
CONSTANTS
  Tabs = $2
  Writes = {"w1", "w2", "w3"}
  Drains = {"d1", "d2"}
  Allowed = $3
  MaxOpens = 3
  MaxServer = 4
CONSTRAINT Bound
INVARIANT $4
CHECK_DEADLOCK FALSE
CFG
  tlc "$5"
  if grep -q "Invariant $4 is violated" "$5/tlc.out"; then echo breaks
  elif grep -q "Model checking completed. No error has been found" "$5/tlc.out"; then echo holds
  else echo error; fi
}

scenario_row() { echo "$SCENARIOS" | grep "^$1|"; }

check_all() {
  local failed=0
  printf '%-14s %-12s %-8s %s\n' scenario rule result expected
  while IFS='|' read -r name tabs allowed breaks; do
    [ -z "$name" ] && continue
    for rule in $RULES; do
      local want=holds; case " $breaks " in *" $rule "*) want=breaks ;; esac
      local got; got=$(verdict "$SPEC" "$tabs" "$allowed" "$rule" "$WORK/$name-$rule")
      local mark=ok; [ "$got" = "$want" ] || { mark=CHANGED; failed=1; }
      printf '%-14s %-12s %-8s %-8s %s\n' "$name" "$rule" "$got" "$want" "$mark"
    done
  done <<<"$SCENARIOS"
  stale
  if [ $failed -eq 0 ]; then echo "RESULT: as recorded"; else echo "RESULT: CHANGED - read SKILL.md 'Reading a result'"; fi
  return $failed
}

# name | rule that must break | Allowed | sed expression applied to the spec
MUTANTS='
noWriteId|NoDuplicate|{"lostResponse"}|s/^Insert(w) == .*/Insert(w) == Append(server, w)/
snapshotOverwrite|NoLoss|{}|s/kept == Without(mem\[t\], settled) .*/kept == drain[d].rem/
rotateOnFailure|InOrder|{}|s/!\[d\].phase = "stopped"\]           \\\* break/![d].rem = Append(Tail(@), Head(@))]/
'

mutants() {
  local failed=0
  while IFS='|' read -r name rule allowed expr; do
    [ -z "$name" ] && continue
    local dir="$WORK/mutant-$name"; mkdir -p "$dir"
    sed "$expr" "$SPEC" >"$dir/mutant.tla"
    if cmp -s "$SPEC" "$dir/mutant.tla"; then echo "$name: sed matched nothing - the spec line moved"; failed=1; continue; fi
    local got; got=$(verdict "$dir/mutant.tla" '{"t1"}' "$allowed" "$rule" "$dir/run")
    if [ "$got" = breaks ]; then echo "ok    $name breaks $rule"; else echo "FAIL  $name: $rule $got (see $dir/run/tlc.out)"; failed=1; fi
  done <<<"$MUTANTS"
  return $failed
}

# Warns when covered code changed after the commit the model was last confirmed against.
stale() {
  local sync; sync=$(sed -n 's/^Sync commit: `\([0-9a-f]*\)`.*/\1/p' "$SKILL/SKILL.md")
  local changed; changed=$(git -C "$ROOT" diff --name-only "$sync" -- \
    frontend/src/shared/offline frontend/src/features/workout-logs/offline.ts \
    frontend/src/features/daily-log/offline.ts backend/src/workout-logs/workout-logs.service.ts 2>/dev/null)
  if [ -n "$changed" ]; then
    echo "STALE: covered files changed since sync commit $sync:"; echo "$changed" | sed 's/^/  /'
  else
    echo "in sync with $sync"
  fi
}

ensure_jar
case "${1:-all}" in
  all) check_all ;;
  mutants) mutants ;;
  trace)
    row=$(scenario_row "${2:?scenario}"); IFS='|' read -r name tabs allowed _ <<<"$row"
    verdict "$SPEC" "$tabs" "$allowed" "${3:?rule}" "$WORK/trace" >/dev/null
    cat "$WORK/trace/tlc.out" ;;
  *) echo "usage: check.sh [all|mutants|trace <scenario> <rule>]" >&2; exit 2 ;;
esac
