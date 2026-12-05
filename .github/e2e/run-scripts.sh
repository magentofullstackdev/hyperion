#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# Runs the end-to-end scripts against the stack of compose.yaml, one after the
# other, each with its own log and screenshot directory, and prints the
# duration of each. Exit 1 when any script failed (every script still runs).
#
# Usage: .github/e2e/run-scripts.sh <outDir> [script ...]
#   script: a name of frontend/e2e without the .mjs suffix (pw-suite, pw-a11y,
#   ...); without names the nightly list below runs, in its order.
#
# Environment: HYPERION_CI_BASE_URL (default https://hyperion-ci.test/),
# HYPERION_CI_WARN_MINUTES (default 35: a longer run writes a warning
# annotation on GitHub Actions). On GitHub Actions the table also goes to the
# job summary. PW_HOST_RESOLVER is passed through to the scripts.
set -uo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
E2E=$(cd "$HERE/../../frontend/e2e" && pwd)
OUT=${1:?output directory}
shift
BASE=${HYPERION_CI_BASE_URL:-https://hyperion-ci.test/}
WARN_MINUTES=${HYPERION_CI_WARN_MINUTES:-35}

# The nightly list. pw-search-shield spends the rate limit budget of the
# client, so it closes the storefront group; the mega menu, admin and catalog
# mode scripts change settings and restore them.
DEFAULT=(pw-suite pw-a11y pw-keyboard pw-reflow pw-cls pw-ui-polish pw-listing-state pw-search-shield pw-megamenu pw-megamenu-admin pw-catalogmode)
if [ $# -gt 0 ]; then SCRIPTS=("$@"); else SCRIPTS=("${DEFAULT[@]}"); fi

# The arguments of each script after the base URL ($OUT/<name>/shots is its
# screenshot directory).
args_for() {
    local shots=$OUT/$1/shots
    case $1 in
        pw-suite) printf '%s\n' --shots "$shots" ;;
        # no order from the accessibility gates: the journeys of pw-suite place the orders of a nightly run
        pw-a11y) printf '%s\n' "--shots=$shots" --skip-order ;;
        pw-keyboard) printf '%s\n' --skip-order ;;
        pw-reflow) ;;
        pw-listing-state | pw-megamenu | pw-megamenu-admin | pw-sidebars | pw-infinite-scroll) printf '%s\n' "$HERE" "$shots" ;;
        pw-perf | pw-critical | pw-check) ;;
        *) printf '%s\n' "$HERE" ;;
    esac
}

mkdir -p "$OUT"
summary="$OUT/summary.md"
{
    echo '| Script | Result | Duration |'
    echo '|---|---|---|'
} > "$summary"

failed=0
started=$(date +%s)
for name in "${SCRIPTS[@]}"; do
    if [ ! -f "$E2E/$name.mjs" ]; then
        echo "run-scripts: no script $E2E/$name.mjs" >&2
        echo "| $name | missing | - |" >> "$summary"
        failed=1
        continue
    fi
    mkdir -p "$OUT/$name/shots"
    mapfile -t extra < <(args_for "$name")
    echo "== $name"
    t0=$(date +%s)
    node "$E2E/$name.mjs" "$BASE" "${extra[@]}" > "$OUT/$name/output.log" 2>&1 < /dev/null
    rc=$?
    t=$(( $(date +%s) - t0 ))
    duration=$(printf '%dm %02ds' $((t / 60)) $((t % 60)))
    if [ "$rc" -eq 0 ]; then result=pass; else result="FAIL (exit $rc)"; failed=1; fi
    echo "   $result in $duration"
    if [ "$rc" -ne 0 ]; then tail -n 40 "$OUT/$name/output.log"; fi
    echo "| $name | $result | $duration |" >> "$summary"
done

total=$(( $(date +%s) - started ))
printf '| total | | %dm %02ds |\n' $((total / 60)) $((total % 60)) >> "$summary"
cat "$summary"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
    cat "$summary" >> "$GITHUB_STEP_SUMMARY"
fi
if [ "$total" -gt $((WARN_MINUTES * 60)) ] && [ -n "${GITHUB_ACTIONS:-}" ]; then
    echo "::warning title=End-to-end runtime::the scripts ran $((total / 60)) minutes, over the $WARN_MINUTES minute target"
fi
exit "$failed"
