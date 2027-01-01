#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# One read-only repository per Composer package, for Packagist: it reads one
# composer.json per repository, this repository holds one per package
# directory. Each package directory is split with its history (git subtree, the
# same commits on every run) into <owner>/<package name without the vendor>.
#
# Usage: .github/scripts/split-packages.sh <command>
#   list         name, directory and repository of every package, read from the
#                manifests: the repositories to create
#   check        split every package of HEAD and check what Packagist and
#                Composer would read: composer.json, LICENSE and registration.php
#                at the root, `composer validate`
#   push <tag>   check, then push the split of the tag to every repository: the
#                branch main (only forward) and the tag. A tag that is already
#                there is never moved: the same commit is skipped, another one
#                stops the run before anything is pushed, and so does a
#                repository that is missing or that the token cannot write to.
#
# Environment: SPLIT_TOKEN (push: a token that may write the contents of the
# repositories), SPLIT_REMOTE (default https://github.com/%s.git, %s is the
# repository; a local path for a rehearsal), GITHUB_REPOSITORY_OWNER (default
# magentofullstackdev).
# Requires: git with git-subtree, jq, Composer and the whole history (a shallow
# clone splits into other commits).
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
cd "$ROOT"
OWNER=${GITHUB_REPOSITORY_OWNER:-magentofullstackdev}
REMOTE=${SPLIT_REMOTE:-https://github.com/%s.git}

# name <tab> directory <tab> repository, the theme last: it requires the modules.
packages() {
    local manifest name
    for manifest in app/code/Magentofullstackdev/*/composer.json app/design/frontend/Magentofullstackdev/*/composer.json; do
        name=$(jq -er .name "$manifest")
        printf '%s\t%s\t%s\n' "$name" "$(dirname "$manifest")" "$OWNER/${name#*/}"
    done
}

remote_of() {
    # shellcheck disable=SC2059 # the format is the setting
    printf "$REMOTE" "$1"
}

# check_all <commit> <file>: writes repository <tab> split commit into the file.
check_all() {
    local commit=$1 out=$2 work failed=0 name dir repository split tree file
    if [ "$(git rev-parse --is-shallow-repository)" = true ]; then
        echo "split: this clone is shallow, fetch the whole history first" >&2
        return 1
    fi
    work=$(mktemp -d)
    : > "$out"
    # A split reads the whole history: four at a time.
    while IFS=$'\t' read -r name dir repository; do
        while [ "$(jobs -rp | wc -l)" -ge 4 ]; do wait -n || true; done
        git subtree split -q --prefix="$dir" "$commit" > "$work/${repository##*/}.split" &
    done < <(packages)
    wait
    while IFS=$'\t' read -r name dir repository; do
        split=$(cat "$work/${repository##*/}.split")
        [ -n "$split" ] || { echo "split: $name was not split" >&2; failed=1; continue; }
        tree=$work/${repository##*/}
        mkdir "$tree"
        git archive "$split" | tar -x -C "$tree"
        for file in composer.json LICENSE registration.php; do
            [ -s "$tree/$file" ] || { echo "split: $name has no $file at its root" >&2; failed=1; }
        done
        # The warnings about the version field and the open Magento constraints are expected: errors only.
        if ! composer validate --no-interaction --quiet "$tree/composer.json"; then
            composer validate --no-interaction "$tree/composer.json" >&2 || true
            failed=1
        fi
        printf '%s\t%s\n' "$repository" "$split" >> "$out"
        echo "$name ${split:0:12} $(find "$tree" -type f | wc -l) files"
    done < <(packages)
    rm -rf "$work"
    return "$failed"
}

push_all() {
    local tag=$1 version splits plan repository split remote refs found head move
    git rev-parse -q --verify "refs/tags/$tag^{commit}" > /dev/null || { echo "split: no tag $tag" >&2; return 1; }
    if [ "$(git rev-parse "refs/tags/$tag^{commit}")" != "$(git rev-parse HEAD)" ]; then
        echo "split: check out $tag first (the packages are listed from the working tree)" >&2
        return 1
    fi
    for version in $(packages | cut -f2 | sed 's#$#/composer.json#' | xargs jq -r .version | sort -u); do
        [ "v$version" = "$tag" ] || { echo "split: a manifest carries $version, not the version of $tag" >&2; return 1; }
    done
    splits=$(mktemp); plan=$(mktemp)
    check_all "$tag^{commit}" "$splits"

    # The token travels in the environment of git: never in an address, an argument or a file.
    if [ -n "${SPLIT_TOKEN:-}" ]; then
        export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=http.https://github.com/.extraheader
        GIT_CONFIG_VALUE_0="Authorization: Basic $(printf 'x-access-token:%s' "$SPLIT_TOKEN" | base64 -w0)"
        export GIT_CONFIG_VALUE_0
    fi
    export GIT_TERMINAL_PROMPT=0

    # Every repository is asked before the first push, for the right to write as well: no half published version.
    while IFS=$'\t' read -r repository split; do
        remote=$(remote_of "$repository")
        refs=$(git ls-remote "$remote" "refs/tags/$tag" refs/heads/main) || { echo "split: $repository cannot be read" >&2; return 1; }
        found=$(awk -v ref="refs/tags/$tag" '$2 == ref { print $1 }' <<< "$refs")
        if [ -n "$found" ] && [ "$found" != "$split" ]; then
            echo "split: $repository has another $tag ($found, not $split)" >&2
            return 1
        fi
        git push -q --dry-run "$remote" "$split:refs/tags/$tag" || { echo "split: $repository cannot be written" >&2; return 1; }
        head=$(awk '$2 == "refs/heads/main" { print $1 }' <<< "$refs")
        move=yes
        if [ -n "$head" ] && ! git merge-base --is-ancestor "$head" "$split" 2> /dev/null; then move=no; fi
        printf '%s\t%s\t%s\n' "$repository" "$split" "$move" >> "$plan"
    done < "$splits"

    while IFS=$'\t' read -r repository split move; do
        remote=$(remote_of "$repository")
        if [ "$move" = yes ]; then
            git push -q --atomic "$remote" "$split:refs/heads/main" "$split:refs/tags/$tag"
        else
            # A tag on an older line: the branch stays at the newer commit.
            echo "::warning title=Package split::main of $repository is not behind $tag and stays where it is"
            git push -q "$remote" "$split:refs/tags/$tag"
        fi
        echo "$repository $tag ${split:0:12}"
    done < "$plan"
    rm -f "$splits" "$plan"
}

case ${1:-} in
    list) packages ;;
    check)
        splits=$(mktemp)
        trap 'rm -f "$splits"' EXIT
        check_all HEAD "$splits"
        ;;
    push) push_all "${2:?tag}" ;;
    *) sed -n '2,/^set -euo/p' "$0" | sed '$d; s/^# \{0,1\}//'; exit 2 ;;
esac
