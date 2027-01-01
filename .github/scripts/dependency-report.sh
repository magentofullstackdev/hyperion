#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# Prints a Markdown list of the dependencies that have a newer version: the
# npm packages of the frontend workspace, pnpm itself, the actions the
# workflows use and the Satis image of build-satis.sh. It reports and changes nothing. The workflow
# dependencies.yml runs it once a week and keeps one issue up to date with the
# output.
#
# Needs the frontend dependencies installed (pnpm compares the installed
# versions), npm, jq and a gh that can read public repositories. Prints
# nothing when everything is current; the versions held back on purpose (the
# table below) go to the standard error.
#
# Usage: .github/scripts/dependency-report.sh
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)

# Major versions turned down on purpose, one per line: package|version|reason.
# The version is the part of it whose change may break: "31" for every 31.x,
# "0.3" for every 0.3.x, so the package is listed again as soon as another one
# comes out; "*" stands for every newer major version. An update inside the
# major version in use is always listed. Remove a line when its reason ends.
held='
@lit-labs/signals|0.3|49 B over the boot budget of the checkout, and nothing in it for the one mixin the checkout uses
@types/node|*|the types follow the Node version of frontend/.nvmrc
glob|15|nothing in it for the build, and a new release every one or two days so far
jsdom|31|needs Node 22.22.2, and its new focus handling fails two tests of the coupon form
pnpm|*|pnpm 11 ignores the "pnpm" field of package.json: the overrides and the allowed build scripts have to move first
tailwindcss|*|Tailwind CSS 3.4 serves the whole 1.x line (docs/child-themes.md, "Toolchain")
typescript|7|typescript-eslint supports TypeScript below 6.1
vite|*|every child theme builds with the same Vite and has a configuration of its own
'

# {"<package>": {"current", "latest"}} of the packages with a newer version;
# --compatible looks only inside the ranges of the package.json files. pnpm
# outdated exits 1 when it lists a package.
outdated() {
    (cd "$root/frontend" && pnpm outdated -r --format json "$@") || [ $? -eq 1 ]
}
newest=$(outdated)
in_range=$(outdated --compatible)
# pnpm itself, pinned by the packageManager field of frontend/package.json.
pnpm_version=$(jq -r '.packageManager | capture("^pnpm@(?<version>[0-9.]+)").version' "$root/frontend/package.json")
pnpm_tags=$(npm view pnpm dist-tags --json)

# One line per package: "row <Markdown row>" or "held <package version: reason>".
npm_lines=$(jq -rn --arg held "$held" --arg pnpm "$pnpm_version" \
    --argjson newest "$newest" --argjson in_range "$in_range" --argjson tags "$pnpm_tags" '
    def breaking: split(".") | if .[0] == "0" then .[0:2] else .[0:1] end | join(".");
    ($held | split("\n") | map(select(. != "") | split("|") | {key: .[0], value: {version: .[1], reason: .[2]}}) | from_entries) as $turned_down
    | ($newest | to_entries | map({name: .key, current: (.value.current // .value.wanted), latest: .value.latest, in_range: $in_range[.key].latest}))
        + [{name: "pnpm", current: $pnpm, latest: $tags.latest, in_range: $tags["latest-" + ($pnpm | breaking)]}]
    | sort_by(.name)[]
    | $turned_down[.name] as $no
    | ($no != null and (.latest | breaking) != (.current | breaking) and ($no.version == "*" or $no.version == (.latest | breaking))) as $is_held
    | (if $is_held then "held \(.name) \(.latest): \($no.reason)" else empty end),
      ((if $is_held then .in_range // .current else .latest end) as $offer
        | select($offer != .current)
        | "row | `\(.name)` | \(.current) | \($offer) | \(if (.current | breaking) != ($offer | breaking) then "major" else "minor or patch" end) |")
')
npm_rows=$(sed -n 's/^row //p' <<< "$npm_lines")
sed -n 's/^held /held back: /p' <<< "$npm_lines" >&2

# One line per action and reference: "owner/repository reference [version]",
# the version being the comment that follows a reference pinned by commit.
actions=$(grep -rhoE 'uses: +[A-Za-z0-9_-][A-Za-z0-9_.-]*/[^ @]+@[^ ]+( +# +v?[0-9][0-9.]*)?' "$root/.github/workflows" \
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

# The image build-satis.sh runs, pinned by digest: listed when `latest` is another
# one. Without Docker, or when the registry does not answer, nothing is listed.
image_rows=''
pinned=$(sed -n 's/^SATIS_IMAGE=//p' "$root/.github/scripts/build-satis.sh")
if [ -n "$pinned" ] && command -v docker > /dev/null 2>&1; then
    image=${pinned%@*}
    latest=$(docker buildx imagetools inspect "$image:latest" --format '{{json .Manifest}}' 2> /dev/null | jq -r '.digest // empty' || true)
    if [[ $latest == sha256:* ]] && [ "$latest" != "${pinned#*@}" ]; then
        image_rows="| \`$image\` | ${pinned#*@sha256:} | ${latest#sha256:} | pinned by digest |"$'\n'
    fi
fi

[ -n "$npm_rows" ] || [ -n "$action_rows" ] || [ -n "$image_rows" ] || exit 0

# The backticks below are Markdown, not command substitutions.
# shellcheck disable=SC2016
{
    echo 'Dependencies that have a newer version, listed by `.github/scripts/dependency-report.sh`.'
    echo 'Nothing is updated automatically: the versions are reviewed before a release'
    echo '("Release procedure" in `docs/development.md`). A major version held back on'
    echo 'purpose is not listed: the table at the top of the script names it with the reason.'
    echo 'This issue is rewritten once a week and closes when the list is empty.'
    if [ -n "$npm_rows" ]; then
        printf '\n### npm packages and pnpm (`frontend/`)\n\n| Package | In use | Latest | Change |\n|---|---|---|---|\n%s\n' "$npm_rows"
    fi
    if [ -n "$action_rows" ]; then
        printf '\n### Actions (`.github/workflows/`)\n\n| Action | In use | Latest | Change |\n|---|---|---|---|\n%s' "$action_rows"
    fi
    if [ -n "$image_rows" ]; then
        printf '\n### Images (`.github/scripts/build-satis.sh`)\n\n| Image | In use | Latest | Change |\n|---|---|---|---|\n%s' "$image_rows"
    fi
}
