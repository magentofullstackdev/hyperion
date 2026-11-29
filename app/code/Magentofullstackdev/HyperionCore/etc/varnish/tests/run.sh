#!/bin/sh
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# Compiles the reference VCL and runs its varnishtest suite.
#
# Usage: sh tests/run.sh [varnishtest options] [test.vtc ...]
#   Run on a machine (or in a container) that has varnishd and varnishtest,
#   for instance with the official images, from the repository root:
#
#     docker run --rm --pull never -v "$PWD/app/code/Magentofullstackdev/HyperionCore/etc/varnish:/vcl:ro" \
#         --entrypoint sh varnish:7.7 /vcl/tests/run.sh
#
#   Without .vtc arguments every tests/*.vtc runs. Every other argument goes
#   to varnishtest (-v for the full log, -j 4 to parallelize, -t 30 for the
#   time limit of a case). The exit code is varnishtest's.
#   Paths of the case files do not contain spaces.
#
# The tests never carry a copy of the VCL. Two renderings of default.vcl are
# written into a temporary directory:
#   * compile.vcl: the file with the example backend host replaced by
#     127.0.0.1, checked with `varnishd -C` (probe and ACLs included);
#   * hyperion.vcl: the file without its `backend default` block. Each case
#     declares its test servers with `varnish v1 -vcl+backend` and includes
#     this rendering through the ${hyperion_vcl} macro, so the first test
#     server is the default backend.
# The ACLs stay as shipped: the cases that need a client outside them talk
# to Varnish through the PROXY protocol and declare their source address.
set -eu

HERE=$(cd "$(dirname "$0")" && pwd)
SRC="$HERE/../default.vcl"
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT INT TERM

sed 's/^\(    \.host = \)"web";$/\1"127.0.0.1";/' "$SRC" > "$WORK/compile.vcl"
sed '/^backend default {$/,/^}$/d' "$SRC" > "$WORK/hyperion.vcl"
if cmp -s "$SRC" "$WORK/compile.vcl" || cmp -s "$SRC" "$WORK/hyperion.vcl" \
    || grep -q '^backend ' "$WORK/hyperion.vcl"; then
    echo "run.sh: the backend block of default.vcl has changed shape, update the rendering" >&2
    exit 1
fi

varnishd -V 2>&1 | head -n 1
# -C prints the generated C source; keep it only to show a compile error.
if ! varnishd -C -f "$WORK/compile.vcl" > "$WORK/compile.log" 2>&1; then
    cat "$WORK/compile.log" >&2
    exit 1
fi
echo "varnishd -C: default.vcl compiles"

# Arguments ending in .vtc are cases, every other one goes to varnishtest.
options=''
files=''
for arg in "$@"; do
    case $arg in
        *.vtc) files="$files $arg" ;;
        *) options="$options $arg" ;;
    esac
done
[ -n "$files" ] || files=$(ls "$HERE"/*.vtc)
# shellcheck disable=SC2086
varnishtest -D hyperion_vcl="$WORK/hyperion.vcl" $options $files
