#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# Prints a Markdown list of the dependencies that have a newer version: the
# npm packages of the frontend workspace and the actions the workflows use.
# It reports and changes nothing. The workflow dependencies.yml runs it once a
# week and keeps one issue up to date with the output.
#
# Needs the frontend dependencies installed (pnpm compares the installed
# versions), jq and a gh that can read public repositories. Prints nothing
# when everything is current.
#
# Usage: .github/scripts/dependency-report.sh
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)

# pnpm outdated exits 1 when it lists a package.
npm_json=$(cd "$root/frontend" && pnpm outdated -r --format json) || [ $? -eq 1 ]
npm_rows=$(jq -r '
    # The part of a version whose change may break: the first number, and the
    # second one of a 0.x version.
    def breaking: split(".") | if .[0] == "0" then .[0:2] else .[0:1] end;
    to_entries | sort_by(.key)[]
    | (.value.current // .value.wanted) as $current
    | select($current != .value.latest)
    | "| `\(.key)` | \($current) | \(.value.latest) | \(if ($current | breaking) != (.value.latest | breaking) then "major" else "minor or patch" end) |"
' <<< "$npm_json")

# One line per action and reference: "owner/repository reference [version]",
# the version being the comment that follows a reference pinned by commit.
actions=$(grep -rhoE 'uses: +[A-Za-z0-9_-][A-Za-z0-9_.-]*/[^ @]+@[^ ]+( +# +v[0-9][0-9.]*)?' "$root/.github/workflows" \
    | sed -E 's/^uses: +//; s/ +# +/ /; s/@/ /' \
    | awk '{ split($1, p, "/"); print p[1] "/" p[2], $2, $3 }' \
    | sort -u || true)

action_rows=''
while read -r repository reference version; do
    [ -n "$repository" ] || continue
    # The highest version among the recent releases: a repository may publish
    # other kinds of releases too, and may maintain two major versions.
    latest=$(gh api "repos/$repository/releases?per_page=30" \
        --jq '.[] | select((.prerelease or .draft) | not) | .tag_name | select(test("^v?[0-9]+(\\.[0-9]+)*$"))' \
        | sort -V | tail -n 1)
    [ -n "$latest" ] || continue
    if [[ $reference =~ ^[0-9a-f]{40}$ ]]; then
        # Pinned by commit: current when the latest release is that commit.
        [ "$(gh api "repos/$repository/commits/$latest" --jq .sha)" != "$reference" ] || continue
        used=${version:-commit ${reference:0:7}}
    else
        # A tag: current when it is the latest release or its major version.
        [ "$reference" != "$latest" ] && [ "$reference" != "${latest%%.*}" ] || continue
        used=$reference
    fi
    change='minor or patch'
    if [ -z "$version" ] && [[ $reference =~ ^[0-9a-f]{40}$ ]]; then
        change='pinned by commit'
    elif [ "${used%%.*}" != "${latest%%.*}" ]; then
        change='major'
    fi
    action_rows+="| \`$repository\` | $used | $latest | $change |"$'\n'
done <<< "$actions"

[ -n "$npm_rows" ] || [ -n "$action_rows" ] || exit 0

# The backticks below are Markdown, not command substitutions.
# shellcheck disable=SC2016
{
    echo 'Dependencies that have a newer version, listed by `.github/scripts/dependency-report.sh`.'
    echo 'Nothing is updated automatically: the versions are reviewed before a release'
    echo '("Release procedure" in `docs/development.md`). This issue is rewritten once a'
    echo 'week and closes when the list is empty.'
    if [ -n "$npm_rows" ]; then
        printf '\n### npm packages (`frontend/`)\n\n| Package | In use | Latest | Change |\n|---|---|---|---|\n%s\n' "$npm_rows"
    fi
    if [ -n "$action_rows" ]; then
        printf '\n### Actions (`.github/workflows/`)\n\n| Action | In use | Latest | Change |\n|---|---|---|---|\n%s' "$action_rows"
    fi
}
