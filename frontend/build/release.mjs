#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * release.mjs: version alignment of the Hyperion manifests, the version
 * markers of the documentation and the CHANGELOG section of a release.
 *
 * It never runs git and never publishes: it edits files in the working tree
 * (or, with --check, only reads them) and prints what is left to do by hand.
 * Run `node build/release.mjs --help` for the options.
 *
 * Every refusal is decided before the first write: a bump either writes all
 * of its changes or none of them.
 */
import { execFileSync } from 'node:child_process';
import { accessSync, appendFileSync, constants, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

/**
 * Manifest groups, each a directory pattern with one `*` level. The packaged
 * groups are what Composer and npm consumers receive; the dev group is
 * versioned with them and never published.
 */
const GROUPS = [
    { id: 'composer', packaged: true, base: 'app/code/Magentofullstackdev', file: 'composer.json' },
    { id: 'composer', packaged: true, base: 'app/design/frontend/Magentofullstackdev', file: 'composer.json' },
    { id: 'npm', packaged: true, base: 'frontend/packages', file: 'package.json' },
    { id: 'dev', packaged: false, base: 'dev/modules/Magentofullstackdev', file: 'composer.json' },
];

/** Documentation files whose version mentions sit between the markers below. */
export const MARKED_DOCS = [
    'README.md',
    'CLAUDE.md',
    'llms.txt',
    'docs/install.md',
    'docs/development.md',
    'docs/child-themes.md',
];

const MARKER_OPEN = '<!-- hyperion-version -->';
const MARKER_CLOSE = '<!-- /hyperion-version -->';

/** Summary lines every `### Upgrade notes` of a release starts with, in this order. */
export const UPGRADE_SUMMARY_LABELS = [
    'VCL or nginx change',
    'Schema or data patch',
    'Configuration default change',
    'Child theme contract change',
];

/** Package whose `latest` dist-tag decides where a prerelease is published. */
const DIST_TAG_PACKAGE = '@magentofullstackdev/hyperion-theme';

/** Dependency sections where a manifest may name a sibling package with a version. */
const DEPENDENCY_SECTIONS = ['require', 'require-dev', 'dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

const HELP = `Usage:
  node build/release.mjs <version> [--dry-run] [--date YYYY-MM-DD] [--root <dir>] [--dist-tag-strict]
  node build/release.mjs --check [<version>] [--packaged-only | --composer-only] [--root <dir>]
  node build/release.mjs --dist-tag [<version>] [--root <dir>] [--dist-tag-strict]

Bump mode (a <version>, no --check):
  Sets <version> in every manifest, replaces the previous version inside the
  version markers of the documentation (${MARKER_OPEN} ... ${MARKER_CLOSE}
  in ${MARKED_DOCS.join(', ')}), turns "## [Unreleased]" of CHANGELOG.md into
  "## [<version>] - <date>" under a fresh empty "## [Unreleased]" and updates
  the compare links. Refuses, and writes nothing, when the version is not
  MAJOR.MINOR.PATCH[-PRERELEASE], is not above the current one, when the
  manifests disagree, when a marker is missing or unbalanced, when a marked
  region lacks the previous version, or when the Unreleased section has no
  "### Upgrade notes" starting with the four summary lines:
${UPGRADE_SUMMARY_LABELS.map((label) => `    - **${label}:** <value, "none" allowed>`).join('\n')}
  Then prints the npm dist-tag and the remaining manual steps.

Check mode (--check):
  Every manifest carries one and the same version. With a <version> it must
  equal it; without one, when GITHUB_REF_TYPE=tag, it must equal
  GITHUB_REF_NAME without its leading "v" (an explicit <version> always wins
  over the tag variables). Exit 1 with the list of the lagging files.
    --packaged-only   only the packaged manifests (Composer and npm)
    --composer-only   only the packaged Composer manifests

Dist-tag mode (--dist-tag):
  Prints the npm dist-tag of <version> (default: the version the packaged
  manifests carry) on its own line of standard output and writes nothing
  but GITHUB_OUTPUT (see below).

Manifests (found by pattern, relative to --root, default: this repository):
  packaged  app/code/Magentofullstackdev/*/composer.json
            app/design/frontend/Magentofullstackdev/*/composer.json
            frontend/packages/*/package.json
  dev       dev/modules/Magentofullstackdev/*/composer.json
            (bumped and checked, never published, not counted among the
            packaged manifests)
  The reference payment adapters are separate packages outside this
  repository and are not bumped here.

Options:
  --dry-run          print every change (file, old, new) and write nothing
  --date YYYY-MM-DD  release date of the CHANGELOG heading (default: today, UTC)
  --root <dir>       repository root to work on
  --dist-tag-strict  exit 1 when the npm registry cannot be read

npm dist-tag:
  A stable version goes to "latest". A prerelease goes to "latest" while the
  registry has no stable version of ${DIST_TAG_PACKAGE} (its "latest" is a
  prerelease or absent) and to "next" afterwards. The registry is read with
  "npm view"; HYPERION_NPM_LATEST=<version|none> replaces that lookup. When
  the lookup fails the script warns and assumes no stable version exists,
  unless --dist-tag-strict is given. The tag is printed and, when
  GITHUB_OUTPUT is set, written there as "dist-tag=<tag>".
`;

export class ReleaseError extends Error {}

// ---------------------------------------------------------------- semver

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?$/;

/** Parse MAJOR.MINOR.PATCH[-PRERELEASE] (no build metadata), null when invalid. */
export function parseVersion(text) {
    const match = SEMVER.exec(text);
    if (!match) return null;
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: Number(match[3]),
        prerelease: match[4] ? match[4].split('.') : [],
    };
}

/** Semver precedence: negative when a < b, 0 when equal, positive when a > b. */
export function compareVersions(a, b) {
    const left = typeof a === 'string' ? parseVersion(a) : a;
    const right = typeof b === 'string' ? parseVersion(b) : b;
    for (const key of ['major', 'minor', 'patch']) {
        if (left[key] !== right[key]) return left[key] - right[key];
    }
    if (!left.prerelease.length || !right.prerelease.length) {
        // A version without a prerelease ranks above the same one with it.
        return right.prerelease.length - left.prerelease.length;
    }
    const length = Math.max(left.prerelease.length, right.prerelease.length);
    for (let i = 0; i < length; i++) {
        const x = left.prerelease[i];
        const y = right.prerelease[i];
        if (x === undefined) return -1;
        if (y === undefined) return 1;
        const xNumeric = /^\d+$/.test(x);
        const yNumeric = /^\d+$/.test(y);
        if (xNumeric && yNumeric) {
            if (Number(x) !== Number(y)) return Number(x) - Number(y);
        } else if (xNumeric !== yNumeric) {
            return xNumeric ? -1 : 1;
        } else if (x !== y) {
            return x < y ? -1 : 1;
        }
    }
    return 0;
}

export function isPrerelease(version) {
    const parsed = parseVersion(version);
    return parsed !== null && parsed.prerelease.length > 0;
}

// ---------------------------------------------------------------- arguments

export function parseArgs(argv) {
    const args = {
        version: null,
        check: false,
        dryRun: false,
        date: null,
        root: DEFAULT_ROOT,
        packagedOnly: false,
        composerOnly: false,
        distTag: false,
        distTagStrict: false,
        help: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        const value = () => {
            const next = argv[i + 1];
            if (next === undefined || next.startsWith('--')) throw new ReleaseError(`${arg} needs a value`);
            i++;
            return next;
        };
        switch (arg) {
            case '--help':
            case '-h':
                args.help = true;
                break;
            case '--check':
                args.check = true;
                break;
            case '--dry-run':
                args.dryRun = true;
                break;
            case '--date':
                args.date = value();
                break;
            case '--root':
                args.root = resolve(value());
                break;
            case '--packaged-only':
                args.packagedOnly = true;
                break;
            case '--composer-only':
                args.composerOnly = true;
                break;
            case '--dist-tag':
                args.distTag = true;
                break;
            case '--dist-tag-strict':
                args.distTagStrict = true;
                break;
            default:
                if (arg.startsWith('-')) throw new ReleaseError(`unknown option: ${arg}`);
                if (args.version !== null) throw new ReleaseError(`one version only (got ${args.version} and ${arg})`);
                args.version = arg;
        }
    }
    if (args.help) return args;
    if (args.check && args.distTag) throw new ReleaseError('--check and --dist-tag are separate runs');
    if (!args.check && !args.distTag && args.version === null) {
        throw new ReleaseError('a version to release is required (or --check, or --dist-tag)');
    }
    if (!args.check) {
        for (const [flag, set] of [['--packaged-only', args.packagedOnly], ['--composer-only', args.composerOnly]]) {
            if (set) throw new ReleaseError(`${flag} applies to --check only`);
        }
    }
    if (args.check || args.distTag) {
        if (args.dryRun) throw new ReleaseError('--dry-run applies to a bump only (this mode never writes)');
        if (args.date !== null) throw new ReleaseError('--date applies to a bump only');
    }
    if (args.packagedOnly && args.composerOnly) throw new ReleaseError('--packaged-only and --composer-only exclude each other');
    if (args.version !== null && !parseVersion(args.version)) {
        throw new ReleaseError(`"${args.version}" is not a version of the form MAJOR.MINOR.PATCH[-PRERELEASE] (no leading "v", no build metadata)`);
    }
    if (args.date !== null && !isValidDate(args.date)) throw new ReleaseError(`--date "${args.date}" is not a date of the form YYYY-MM-DD`);
    return args;
}

function isValidDate(text) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const date = new Date(`${text}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

// ---------------------------------------------------------------- manifests

/** Every manifest of the tree, sorted by path, with its group and version. */
export function discoverManifests(root) {
    const manifests = [];
    for (const group of GROUPS) {
        const base = join(root, group.base);
        if (!existsSync(base) || !statSync(base).isDirectory()) continue;
        for (const dir of readdirSync(base).sort()) {
            const path = join(base, dir, group.file);
            if (!existsSync(path)) continue;
            const text = readFileSync(path, 'utf8');
            let data;
            try {
                data = JSON.parse(text);
            } catch (error) {
                throw new ReleaseError(`${toRelative(root, path)}: not valid JSON (${error.message})`);
            }
            manifests.push({
                path,
                file: toRelative(root, path),
                group: group.id,
                packaged: group.packaged,
                text,
                data,
                version: typeof data.version === 'string' ? data.version : null,
            });
        }
    }
    return manifests;
}

function toRelative(root, path) {
    return relative(root, path).split(sep).join('/');
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replace the top-level `"version"` value in the text of a manifest, keeping
 * every other byte: the key order, the indentation and the final newline.
 */
function replaceManifestVersion(manifest, next) {
    const pattern = /^([ \t]*)"version"(\s*:\s*)"([^"]*)"/gm;
    const matches = [...manifest.text.matchAll(pattern)].filter((match) => match[3] === manifest.version);
    const shallowest = Math.min(...matches.map((match) => match[1].length));
    const top = matches.filter((match) => match[1].length === shallowest);
    if (top.length !== 1) throw new ReleaseError(`${manifest.file}: the top-level "version" field could not be located`);
    const [match] = top;
    const replacement = `${match[1]}"version"${match[2]}"${next}"`;
    return manifest.text.slice(0, match.index) + replacement + manifest.text.slice(match.index + match[0].length);
}

/**
 * Hard-coded references to the previous version of a sibling package inside
 * the dependency sections. `self.version` (Composer) and `workspace:^` (pnpm)
 * follow the version by themselves and are only counted.
 */
function crossReferences(manifest, ownNames, previous) {
    const found = [];
    let selfManaged = 0;
    for (const section of DEPENDENCY_SECTIONS) {
        const deps = manifest.data[section];
        if (!deps || typeof deps !== 'object') continue;
        for (const [name, constraint] of Object.entries(deps)) {
            if (!ownNames.has(name) || typeof constraint !== 'string') continue;
            if (constraint === 'self.version' || constraint.startsWith('workspace:')) {
                selfManaged++;
            } else if (constraint.includes(previous)) {
                found.push({ section, name, constraint });
            }
        }
    }
    return { found, selfManaged };
}

function applyCrossReferences(text, file, references, previous, next) {
    let out = text;
    for (const reference of references) {
        const pattern = new RegExp(`("${escapeRegExp(reference.name)}"\\s*:\\s*")${escapeRegExp(reference.constraint)}(")`, 'g');
        const updated = reference.constraint.split(previous).join(next);
        const before = out;
        out = out.replace(pattern, (_all, open, close) => `${open}${updated}${close}`);
        if (out === before) throw new ReleaseError(`${file}: the reference to ${reference.name} could not be rewritten`);
        reference.updated = updated;
    }
    return out;
}

/** Drop every key named `version` at any depth, to compare two manifests apart from versions. */
function withoutVersions(value) {
    if (Array.isArray(value)) return value.map(withoutVersions);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'version').map(([key, item]) => [key, withoutVersions(item)]));
    }
    return value;
}

/** Most common version of a list of manifests (ties: the highest). */
function dominantVersion(manifests) {
    const counts = new Map();
    for (const manifest of manifests) counts.set(manifest.version, (counts.get(manifest.version) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(b[0]).localeCompare(String(a[0])))[0][0];
}

function describeVersion(version) {
    return version === null ? '(no version field)' : version;
}

// ---------------------------------------------------------------- docs markers

/**
 * Regions of a document between the markers, as [start, end] offsets of
 * their content. Throws on a missing, nested or unclosed marker.
 */
export function markerRegions(text, file) {
    const tokens = [];
    const pattern = /<!-- (\/?)hyperion-version -->/g;
    let match;
    while ((match = pattern.exec(text)) !== null) {
        tokens.push({ close: match[1] === '/', index: match.index, end: match.index + match[0].length });
    }
    if (!tokens.length) throw new ReleaseError(`${file}: no ${MARKER_OPEN} marker`);
    const regions = [];
    let open = null;
    for (const token of tokens) {
        const line = text.slice(0, token.index).split('\n').length;
        if (!token.close) {
            if (open) throw new ReleaseError(`${file}:${line}: ${MARKER_OPEN} opened again before ${MARKER_CLOSE}`);
            open = token;
        } else {
            if (!open) throw new ReleaseError(`${file}:${line}: ${MARKER_CLOSE} without an opening marker`);
            regions.push([open.end, token.index]);
            open = null;
        }
    }
    if (open) {
        const line = text.slice(0, open.index).split('\n').length;
        throw new ReleaseError(`${file}:${line}: ${MARKER_OPEN} is never closed`);
    }
    return regions;
}

/** A version inside prose: not part of a longer number (`10.9.0`, `0.9.0-beta.80`). */
function versionPattern(version) {
    return new RegExp(`(?<![\\d.])${escapeRegExp(version)}(?![0-9A-Za-z-]|\\.[0-9A-Za-z])`, 'g');
}

/** Replace `previous` with `next` inside every marked region; returns the text and the changed lines. */
export function replaceInMarkers(text, file, previous, next) {
    const regions = markerRegions(text, file);
    const pattern = versionPattern(previous);
    const changes = [];
    let out = '';
    let cursor = 0;
    for (const [start, end] of regions) {
        const content = text.slice(start, end);
        if (!pattern.test(content)) {
            const line = text.slice(0, start).split('\n').length;
            throw new ReleaseError(`${file}:${line}: the marked region does not contain the previous version ${previous}`);
        }
        pattern.lastIndex = 0;
        out += text.slice(cursor, start) + content.replace(pattern, next);
        cursor = end;
    }
    out += text.slice(cursor);
    const before = text.split('\n');
    const after = out.split('\n');
    before.forEach((line, index) => {
        if (line !== after[index]) changes.push({ line: index + 1, old: line.trim(), new: after[index].trim() });
    });
    return { text: out, changes };
}

// ---------------------------------------------------------------- CHANGELOG

/**
 * Turn the Unreleased section into the section of `next` and update the
 * compare links. Refuses without an Unreleased section or without the four
 * summary lines at the top of its `### Upgrade notes`.
 */
export function releaseChangelog(text, previous, next, date) {
    const lines = text.split('\n');
    const headingIndex = lines.findIndex((line) => /^## \[Unreleased\]\s*$/.test(line));
    if (headingIndex === -1) throw new ReleaseError('CHANGELOG.md: no "## [Unreleased]" section to release');
    if (lines.some((line) => new RegExp(`^## \\[${escapeRegExp(next)}\\]`).test(line))) {
        throw new ReleaseError(`CHANGELOG.md: a "## [${next}]" section already exists`);
    }
    let sectionEnd = lines.length;
    for (let i = headingIndex + 1; i < lines.length; i++) {
        if (/^## /.test(lines[i]) || /^\[[^\]]+\]:\s/.test(lines[i])) {
            sectionEnd = i;
            break;
        }
    }
    const notesIndex = lines.slice(headingIndex + 1, sectionEnd).findIndex((line) => /^### Upgrade notes\s*$/.test(line));
    if (notesIndex === -1) throw new ReleaseError('CHANGELOG.md: the Unreleased section has no "### Upgrade notes" subsection');
    const notesStart = headingIndex + 1 + notesIndex + 1;
    let notesEnd = sectionEnd;
    for (let i = notesStart; i < sectionEnd; i++) {
        if (/^#{1,3} /.test(lines[i])) {
            notesEnd = i;
            break;
        }
    }
    const body = lines.slice(notesStart, notesEnd).filter((line) => line.trim() !== '');
    UPGRADE_SUMMARY_LABELS.forEach((label, index) => {
        const line = body[index];
        const expected = `- **${label}:** <value>`;
        if (line === undefined) {
            throw new ReleaseError(`CHANGELOG.md: "### Upgrade notes" must start with "${expected}" (line ${index + 1} of 4 is missing)`);
        }
        const match = new RegExp(`^- \\*\\*${escapeRegExp(label)}:\\*\\*(.*)$`).exec(line);
        if (!match) {
            throw new ReleaseError(`CHANGELOG.md: line ${index + 1} of "### Upgrade notes" must be "${expected}", found "${line.trim()}"`);
        }
        if (match[1].trim() === '') {
            throw new ReleaseError(`CHANGELOG.md: "${label}" of "### Upgrade notes" has no value (write "none" when nothing changed)`);
        }
    });

    const unreleasedLink = lines.findIndex((line) => /^\[Unreleased\]:\s/.test(line));
    if (unreleasedLink === -1) throw new ReleaseError('CHANGELOG.md: no "[Unreleased]: <url>" compare link at the bottom');
    const base = /^\[Unreleased\]:\s+(\S+?)\/compare\/\S+$/.exec(lines[unreleasedLink]);
    if (!base) throw new ReleaseError(`CHANGELOG.md: the "[Unreleased]" link is not a compare link: ${lines[unreleasedLink]}`);
    const repository = base[1];

    const out = [...lines];
    const newLinks = [
        `[Unreleased]: ${repository}/compare/v${next}...HEAD`,
        `[${next}]: ${repository}/compare/v${previous}...v${next}`,
    ];
    const changes = [
        { line: headingIndex + 1, old: lines[headingIndex], new: `## [Unreleased]  +  ## [${next}] - ${date}` },
        { line: unreleasedLink + 1, old: lines[unreleasedLink], new: newLinks.join('  +  ') },
    ];
    out.splice(unreleasedLink, 1, ...newLinks);
    out.splice(headingIndex, 1, '## [Unreleased]', '', `## [${next}] - ${date}`);
    return { text: out.join('\n'), changes };
}

// ---------------------------------------------------------------- dist-tag

/** The `latest` dist-tag on the registry: a version, null when absent, undefined when unreadable. */
function registryLatest(env) {
    const override = env.HYPERION_NPM_LATEST;
    if (override !== undefined && override !== '') {
        return { latest: override === 'none' ? null : override, source: 'HYPERION_NPM_LATEST' };
    }
    try {
        const out = execFileSync('npm', ['view', DIST_TAG_PACKAGE, 'dist-tags.latest'], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 30000,
        }).trim();
        return { latest: out === '' ? null : out, source: 'npm view' };
    } catch (error) {
        // npm answers E404 for a package that was never published: no stable version then.
        if (/E404|404 Not Found/.test(String(error.stderr ?? ''))) return { latest: null, source: 'npm view' };
        return { latest: undefined, source: 'npm view', error: String(error.stderr || error.message).trim().split('\n')[0] };
    }
}

/** Resolve the npm dist-tag of `version` (see the help text for the rule). */
export function resolveDistTag(version, env, strict, log) {
    if (!isPrerelease(version)) return { tag: 'latest', reason: `${version} is a stable version` };
    const lookup = registryLatest(env);
    if (lookup.latest === undefined) {
        if (strict) throw new ReleaseError(`the npm registry could not be read (${lookup.error})`);
        log.warn(`warning: the npm registry could not be read (${lookup.error}); assuming no stable version is published`);
        return { tag: 'latest', reason: 'registry unreadable, no stable version assumed' };
    }
    const latest = lookup.latest;
    if (latest !== null && !parseVersion(latest)) {
        throw new ReleaseError(`${lookup.source} gave "${latest}", which is not a version`);
    }
    if (latest === null || isPrerelease(latest)) {
        return { tag: 'latest', reason: `prerelease while no stable version is published (latest: ${latest ?? 'none'}, ${lookup.source})` };
    }
    return { tag: 'next', reason: `prerelease after the stable ${latest} (${lookup.source})` };
}

function emitDistTag(result, env, log, write = true) {
    log.info(`npm dist-tag: ${result.tag} (${result.reason})`);
    if (write && env.GITHUB_OUTPUT) {
        appendFileSync(env.GITHUB_OUTPUT, `dist-tag=${result.tag}\n`);
        log.info(`wrote dist-tag=${result.tag} to GITHUB_OUTPUT`);
    }
}

// ---------------------------------------------------------------- modes

function printManifestCounts(manifests, log) {
    const packaged = manifests.filter((manifest) => manifest.packaged);
    const dev = manifests.filter((manifest) => !manifest.packaged);
    const composer = packaged.filter((manifest) => manifest.group === 'composer').length;
    const npm = packaged.filter((manifest) => manifest.group === 'npm').length;
    log.info(`packaged manifests: ${packaged.length} (${composer} Composer, ${npm} npm)`);
    if (dev.length) {
        log.info(`dev manifests: bumped, never published, not counted among the packaged manifests: ${dev.length}`);
    }
}

/**
 * Writes every planned file or none: write access is checked for all of them
 * first, and a write that still fails puts back the files already written.
 */
function writeAll(writes) {
    for (const write of writes) {
        try {
            accessSync(write.path, constants.W_OK);
        } catch {
            throw new ReleaseError(`${write.path} is not writable`);
        }
    }
    const done = [];
    try {
        for (const write of writes) {
            const original = readFileSync(write.path, 'utf8');
            writeFileSync(write.path, write.text);
            done.push({ path: write.path, original });
        }
    } catch (error) {
        for (const { path, original } of done.reverse()) writeFileSync(path, original);
        throw new ReleaseError(`writing failed (${error.message}); the ${done.length} file(s) already written were restored`);
    }
}

function runCheck(args, env, log) {
    let manifests = discoverManifests(args.root);
    if (args.composerOnly) manifests = manifests.filter((manifest) => manifest.packaged && manifest.group === 'composer');
    else if (args.packagedOnly) manifests = manifests.filter((manifest) => manifest.packaged);
    if (!manifests.length) throw new ReleaseError(`no manifest found under ${args.root}`);

    let expected = args.version;
    let source = 'the version argument';
    if (expected === null && env.GITHUB_REF_TYPE === 'tag') {
        if (!String(env.GITHUB_REF_NAME ?? '').startsWith('v')) {
            throw new ReleaseError(`the tag "${env.GITHUB_REF_NAME}" does not start with "v" (release tags are v<version>)`);
        }
        expected = String(env.GITHUB_REF_NAME ?? '').replace(/^v/, '');
        source = `the tag ${env.GITHUB_REF_NAME}`;
        if (!parseVersion(expected)) throw new ReleaseError(`the tag "${env.GITHUB_REF_NAME}" does not name a version`);
    }
    const reference = expected ?? dominantVersion(manifests);
    if (typeof reference !== 'string' || !parseVersion(reference)) {
        throw new ReleaseError(`no valid version in the manifests (found ${describeVersion(reference)})`);
    }
    const lagging = manifests.filter((manifest) => manifest.version !== reference);

    log.info(`checked ${manifests.length} manifests under ${args.root}`);
    if (lagging.length) {
        const why = expected !== null ? `${reference} (${source})` : `${reference} (the version most manifests carry)`;
        log.error(`version mismatch: expected ${why}; lagging manifests:`);
        for (const manifest of lagging) log.error(`  ${manifest.file}: ${describeVersion(manifest.version)}`);
        return 1;
    }
    printManifestCounts(manifests, log);
    log.info(`every manifest is at ${reference}${expected !== null ? ` (${source})` : ''}`);
    return 0;
}

/** Dist-tag mode: the tag alone on standard output, the reason on standard error. */
function runDistTag(args, env, log) {
    let version = args.version;
    if (version === null) {
        const packaged = discoverManifests(args.root).filter((manifest) => manifest.packaged);
        if (!packaged.length) throw new ReleaseError(`no manifest found under ${args.root}`);
        const lagging = packaged.filter((manifest) => manifest.version !== packaged[0].version);
        if (lagging.length) {
            throw new ReleaseError(
                `the packaged manifests disagree (${packaged[0].file} carries ${describeVersion(packaged[0].version)}); `
                + `pass the version or align them first:\n${lagging.map((manifest) => `  ${manifest.file}: ${describeVersion(manifest.version)}`).join('\n')}`
            );
        }
        version = packaged[0].version;
        if (version === null || !parseVersion(version)) throw new ReleaseError(`the packaged manifests carry "${version}", which is not a version`);
    }
    const result = resolveDistTag(version, env, args.distTagStrict, log);
    log.info(result.tag);
    log.error(`npm dist-tag of ${version}: ${result.tag} (${result.reason})`);
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `dist-tag=${result.tag}\n`);
    return 0;
}

function todayUtc() {
    return new Date().toISOString().slice(0, 10);
}

/** Every change of a bump, computed without writing anything. */
export function planBump(root, next, date) {
    const manifests = discoverManifests(root);
    if (!manifests.length) throw new ReleaseError(`no manifest found under ${root}`);
    const missing = manifests.filter((manifest) => manifest.version === null);
    if (missing.length) {
        throw new ReleaseError(`manifests without a "version" field:\n${missing.map((manifest) => `  ${manifest.file}`).join('\n')}`);
    }
    const previous = dominantVersion(manifests);
    const lagging = manifests.filter((manifest) => manifest.version !== previous);
    if (lagging.length) {
        throw new ReleaseError(
            `the manifests disagree (most carry ${previous}); align them first:\n`
            + lagging.map((manifest) => `  ${manifest.file}: ${manifest.version}`).join('\n')
        );
    }
    if (!parseVersion(previous)) throw new ReleaseError(`the current version "${previous}" is not a valid version`);
    const order = compareVersions(next, previous);
    if (order === 0) throw new ReleaseError(`${next} is the current version`);
    if (order < 0) throw new ReleaseError(`${next} is below the current version ${previous}`);

    const ownNames = new Set(manifests.map((manifest) => manifest.data.name).filter(Boolean));
    const writes = [];
    const report = { manifests: [], references: [], selfManaged: 0, docs: [], changelog: [] };
    for (const manifest of manifests) {
        let text = replaceManifestVersion(manifest, next);
        const { found, selfManaged } = crossReferences(manifest, ownNames, previous);
        report.selfManaged += selfManaged;
        text = applyCrossReferences(text, manifest.file, found, previous, next);
        for (const reference of found) {
            report.references.push({ file: manifest.file, ...reference });
        }
        const parsed = JSON.parse(text);
        if (parsed.version !== next) throw new ReleaseError(`${manifest.file}: the version field was not rewritten`);
        if (!found.length && JSON.stringify(withoutVersions(parsed)) !== JSON.stringify(withoutVersions(manifest.data))) {
            throw new ReleaseError(`${manifest.file}: the rewrite changed more than the version`);
        }
        writes.push({ path: manifest.path, text });
        report.manifests.push({ file: manifest.file, packaged: manifest.packaged, group: manifest.group, old: previous, new: next });
    }

    for (const file of MARKED_DOCS) {
        const path = join(root, file);
        if (!existsSync(path)) throw new ReleaseError(`${file}: missing (it must carry the version markers)`);
        const result = replaceInMarkers(readFileSync(path, 'utf8'), file, previous, next);
        writes.push({ path, text: result.text });
        for (const change of result.changes) report.docs.push({ file, ...change });
    }

    const changelogPath = join(root, 'CHANGELOG.md');
    if (!existsSync(changelogPath)) throw new ReleaseError('CHANGELOG.md: missing');
    const changelog = releaseChangelog(readFileSync(changelogPath, 'utf8'), previous, next, date);
    writes.push({ path: changelogPath, text: changelog.text });
    report.changelog = changelog.changes;

    return { previous, next, manifests, writes, report };
}

function runBump(args, env, log) {
    const date = args.date ?? todayUtc();
    const plan = planBump(args.root, args.version, date);
    const { report } = plan;
    const verb = args.dryRun ? 'would change' : 'changed';
    log.info(`${args.dryRun ? 'dry run: ' : ''}${plan.previous} -> ${plan.next} under ${args.root}`);
    log.info('');
    log.info(`packaged manifests (${verb}):`);
    for (const entry of report.manifests.filter((item) => item.packaged)) log.info(`  ${entry.file}: ${entry.old} -> ${entry.new}`);
    const dev = report.manifests.filter((item) => !item.packaged);
    if (dev.length) {
        log.info('dev manifests: bumped, never published, not counted among the packaged manifests:');
        for (const entry of dev) log.info(`  ${entry.file}: ${entry.old} -> ${entry.new}`);
    }
    log.info(`cross references: ${report.references.length} hard-coded, ${report.selfManaged} self.version / workspace: (follow the version by themselves)`);
    for (const reference of report.references) {
        log.info(`  ${reference.file} ${reference.section}.${reference.name}: ${reference.constraint} -> ${reference.updated}`);
    }
    log.info(`documentation markers (${verb}):`);
    for (const change of report.docs) log.info(`  ${change.file}:${change.line}: ${change.old}\n    -> ${change.new}`);
    log.info(`CHANGELOG.md (${verb}):`);
    for (const change of report.changelog) log.info(`  line ${change.line}: ${change.old}\n    -> ${change.new}`);
    log.info('');
    printManifestCounts(plan.manifests, log);

    const distTag = resolveDistTag(plan.next, env, args.distTagStrict, log);
    if (!args.dryRun) writeAll(plan.writes);
    emitDistTag(distTag, env, log, !args.dryRun);
    if (args.dryRun) {
        log.info('dry run: nothing was written');
        return 0;
    }
    log.info('');
    log.info('Remaining steps, by hand:');
    log.info('  1. pnpm -r build (from frontend/): the build writes the version into BUILD_INFO.json, so the committed assets change with every bump');
    log.info('  2. review the diff (manifests, docs, CHANGELOG.md, build output)');
    log.info(`  3. commit, then create the annotated signed tag: git tag -s v${plan.next} -m "v${plan.next}, <a few words>" (the first line of the message is the title of the GitHub Release)`);
    log.info(`  4. push the commit and the tag v${plan.next}`);
    log.info('  5. follow the release workflow started by the tag (npm publish with the dist-tag above, the Composer repository)');
    return 0;
}

/** Entry point; returns the exit code. */
export function main(argv, env = process.env, log = console) {
    try {
        const args = parseArgs(argv);
        if (args.help) {
            log.info(HELP);
            return 0;
        }
        if (args.check) return runCheck(args, env, log);
        if (args.distTag) return runDistTag(args, env, log);
        return runBump(args, env, log);
    } catch (error) {
        if (error instanceof ReleaseError) {
            log.error(`release: ${error.message}`);
            log.error('nothing was written');
            return 1;
        }
        throw error;
    }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
