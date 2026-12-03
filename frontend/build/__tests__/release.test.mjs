// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Tests of build/release.mjs. Every case copies fixtures/release-tree into a
 * temporary directory and runs the script on it as a child process, with the
 * CI variables removed and the registry lookup replaced, so a run inside a
 * tag workflow neither reads the tag nor writes into its GITHUB_OUTPUT.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareVersions, parseVersion } from '../release.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, '..', 'release.mjs');
const FIXTURE = join(here, 'fixtures', 'release-tree');
const CURRENT = '1.4.0-beta.2';

const created = [];
after(() => {
    for (const dir of created) rmSync(dir, { recursive: true, force: true });
});

function tree() {
    const dir = mkdtempSync(join(tmpdir(), 'hyperion-release-'));
    created.push(dir);
    cpSync(FIXTURE, dir, { recursive: true });
    // Written here rather than kept in the fixture: a file of that name inside
    // the repository would be read as guidance for the directory it sits in.
    writeFileSync(join(dir, 'CLAUDE.md'), 'Fixture guide, version <!-- hyperion-version -->`1.4.0-beta.2`<!-- /hyperion-version -->.\n');
    return dir;
}

function run(args, extraEnv = {}) {
    // Without --root the script works on this repository: never in a test.
    if (!args.includes('--root')) throw new Error('every test run names its temporary tree with --root');
    const env = { ...process.env, HYPERION_NPM_LATEST: 'none', ...extraEnv };
    for (const name of ['GITHUB_REF_TYPE', 'GITHUB_REF_NAME', 'GITHUB_OUTPUT']) {
        if (!(name in extraEnv)) delete env[name];
    }
    const result = spawnSync(process.execPath, [SCRIPT, ...args], { env, encoding: 'utf8' });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
}

/** Every file of a tree with its content, to prove that nothing was written. */
function snapshot(dir) {
    const files = {};
    const walk = (current) => {
        for (const name of readdirSync(current)) {
            const path = join(current, name);
            if (statSync(path).isDirectory()) walk(path);
            else files[relative(dir, path)] = readFileSync(path, 'utf8');
        }
    };
    walk(dir);
    return files;
}

const read = (dir, file) => readFileSync(join(dir, file), 'utf8');
const versionOf = (dir, file) => JSON.parse(read(dir, file)).version;

const CORE = 'app/code/Magentofullstackdev/HyperionCore/composer.json';
const CHECKOUT = 'app/code/Magentofullstackdev/HyperionCheckout/composer.json';
const THEME = 'app/design/frontend/Magentofullstackdev/hyperion/composer.json';
const SHARED = 'frontend/packages/shared/package.json';
const THEME_NPM = 'frontend/packages/theme-default/package.json';
const DEV = 'dev/modules/Magentofullstackdev/HyperionSamplePsp/composer.json';
const ALL = [CORE, CHECKOUT, THEME, SHARED, THEME_NPM, DEV];

function setVersion(dir, file, version) {
    const path = join(dir, file);
    writeFileSync(path, readFileSync(path, 'utf8').replace(`"version": "${CURRENT}"`, `"version": "${version}"`));
}

describe('semver', () => {
    it('orders prerelease identifiers numerically and below the release', () => {
        const ordered = ['0.9.0-beta.8', '0.9.0-beta.9', '0.9.0-beta.10', '0.9.0-rc.1', '0.9.0', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-beta', '1.0.0'];
        for (let i = 1; i < ordered.length; i++) {
            assert.ok(compareVersions(ordered[i - 1], ordered[i]) < 0, `${ordered[i - 1]} < ${ordered[i]}`);
        }
        assert.equal(compareVersions('1.0.0-rc.1', '1.0.0-rc.1'), 0);
    });

    it('rejects build metadata, a leading v and leading zeros', () => {
        for (const text of ['1.0.0+build', 'v1.0.0', '01.0.0', '1.0', '1.0.0-beta.01']) {
            assert.equal(parseVersion(text), null, text);
        }
    });
});

describe('bump', () => {
    it('writes every manifest, keeps their formatting and lists the dev module apart', () => {
        const dir = tree();
        const before = read(dir, CHECKOUT);
        const result = run(['1.4.0-beta.3', '--root', dir, '--date', '2026-12-10']);
        assert.equal(result.code, 0, result.output);
        for (const file of ALL) assert.equal(versionOf(dir, file), '1.4.0-beta.3', file);
        assert.equal(read(dir, CHECKOUT), before.replace(`"version": "${CURRENT}"`, '"version": "1.4.0-beta.3"'));
        assert.match(read(dir, CHECKOUT), /"version": "unrelated"/);
        assert.ok(read(dir, CORE).endsWith('}\n'));
        assert.match(result.stdout, /packaged manifests: 5 \(3 Composer, 2 npm\)/);
        assert.match(result.stdout, /dev manifests: bumped, never published, not counted among the packaged manifests: 1/);
        const packagedList = result.stdout.split('dev manifests:')[0];
        assert.ok(!packagedList.includes('dev/modules'), 'the dev module is not in the packaged list');
        assert.match(result.stdout, /cross references: 0 hard-coded, 5 self\.version \/ workspace:/);
        assert.match(result.stdout, /git tag -s v1\.4\.0-beta\.3/);
        assert.match(result.stdout, /pnpm -r build/);
    });

    it('moves Unreleased to the new section and updates the compare links', () => {
        const dir = tree();
        assert.equal(run(['1.4.0', '--root', dir, '--date', '2026-12-10']).code, 0);
        const changelog = read(dir, 'CHANGELOG.md');
        assert.match(changelog, /## \[Unreleased\]\n\n## \[1\.4\.0\] - 2026-12-10\n\nA fixture release\./);
        assert.equal(changelog.match(/^## \[Unreleased\]/gm).length, 1);
        assert.match(
            changelog,
            /\[Unreleased\]: https:\/\/github\.com\/magentofullstackdev\/hyperion\/compare\/v1\.4\.0\.\.\.HEAD\n\[1\.4\.0\]: https:\/\/github\.com\/magentofullstackdev\/hyperion\/compare\/v1\.4\.0-beta\.2\.\.\.v1\.4\.0\n\[1\.4\.0-beta\.2\]:/
        );
    });

    it('replaces the previous version inside the markers only', () => {
        const dir = tree();
        assert.equal(run(['1.4.0-beta.3', '--root', dir]).code, 0);
        const readme = read(dir, 'README.md');
        assert.match(readme, /<!-- hyperion-version -->1\.4\.0-beta\.3<!-- \/hyperion-version -->, public beta/);
        assert.match(readme, /theme-hyperion:\^1\.4\.0-beta\.3/);
        assert.match(readme, /The first release was 1\.4\.0-beta\.2 too/);
        assert.match(readme, /History: 1\.4\.0-beta\.2 was verified/);
        assert.match(readme, /\^11\.4\.0-beta\.2 1\.4\.0-beta\.20/, 'longer versions are not touched');
        const install = read(dir, 'docs/install.md');
        assert.match(install, /exact version `1\.4\.0-beta\.3`/);
        assert.match(install, /An older note about `1\.4\.0-beta\.2` stays/);
        assert.match(read(dir, 'docs/development.md'), /`v1\.4\.0-beta\.3`/);
        assert.match(read(dir, 'docs/child-themes.md'), /`1\.4\.0-beta\.3`/);
        assert.match(read(dir, 'llms.txt'), /Version <!-- hyperion-version -->1\.4\.0-beta\.3/);
        assert.match(read(dir, 'CLAUDE.md'), /`1\.4\.0-beta\.3`/);
    });

    it('prints every change and writes nothing with --dry-run', () => {
        const dir = tree();
        const output = join(dir, 'github-output');
        writeFileSync(output, '');
        const before = snapshot(dir);
        const result = run(['1.4.0-beta.3', '--root', dir, '--dry-run', '--date', '2026-12-10'], { GITHUB_OUTPUT: output });
        assert.equal(result.code, 0, result.output);
        assert.deepEqual(snapshot(dir), before, 'not even GITHUB_OUTPUT is written');
        assert.match(result.stdout, /would change/);
        assert.match(result.stdout, new RegExp(`${CORE}: 1\\.4\\.0-beta\\.2 -> 1\\.4\\.0-beta\\.3`));
        assert.match(result.stdout, /README\.md:5:/);
        assert.match(result.stdout, /## \[1\.4\.0-beta\.3\] - 2026-12-10/);
        assert.match(result.stdout, /nothing was written/);
    });

    const refusals = [
        ['an equal version', () => [CURRENT], /is the current version/],
        ['a lower version', () => ['1.4.0-beta.1'], /is below the current version/],
        ['a release below its prerelease', () => ['1.3.9'], /is below the current version/],
        ['an invalid version', () => ['1.4'], /is not a version/],
        ['a version with a leading v', () => ['v1.4.0'], /is not a version/],
        ['an invalid date', () => ['1.4.0', '--date', '2026-02-30'], /is not a date/],
        [
            'a lagging manifest',
            (dir) => {
                setVersion(dir, SHARED, '1.4.0-beta.1');
                return ['1.4.0'];
            },
            /manifests disagree[\s\S]*frontend\/packages\/shared\/package\.json: 1\.4\.0-beta\.1/,
        ],
        [
            'a CHANGELOG without Unreleased',
            (dir) => {
                const path = join(dir, 'CHANGELOG.md');
                writeFileSync(path, readFileSync(path, 'utf8').replace('## [Unreleased]', '## [Next]'));
                return ['1.4.0'];
            },
            /no "## \[Unreleased\]" section/,
        ],
        [
            'Unreleased without Upgrade notes',
            (dir) => {
                const path = join(dir, 'CHANGELOG.md');
                writeFileSync(path, readFileSync(path, 'utf8').replace('### Upgrade notes', '### Notes'));
                return ['1.4.0'];
            },
            /no "### Upgrade notes" subsection/,
        ],
        [
            'a missing summary line',
            (dir) => {
                const path = join(dir, 'CHANGELOG.md');
                writeFileSync(path, readFileSync(path, 'utf8').replace('- **Schema or data patch:** none\n', ''));
                return ['1.4.0'];
            },
            /line 2 of "### Upgrade notes" must be "- \*\*Schema or data patch:\*\* <value>"/,
        ],
        [
            'an empty summary value',
            (dir) => {
                const path = join(dir, 'CHANGELOG.md');
                writeFileSync(path, readFileSync(path, 'utf8').replace('- **Child theme contract change:** none', '- **Child theme contract change:**   '));
                return ['1.4.0'];
            },
            /"Child theme contract change" of "### Upgrade notes" has no value/,
        ],
        [
            'summary lines out of order',
            (dir) => {
                const path = join(dir, 'CHANGELOG.md');
                const text = readFileSync(path, 'utf8')
                    .replace('- **VCL or nginx change:** none\n- **Schema or data patch:** none', '- **Schema or data patch:** none\n- **VCL or nginx change:** none');
                writeFileSync(path, text);
                return ['1.4.0'];
            },
            /line 1 of "### Upgrade notes" must be "- \*\*VCL or nginx change:\*\* <value>"/,
        ],
        [
            'an unbalanced marker',
            (dir) => {
                const path = join(dir, 'docs/install.md');
                writeFileSync(path, readFileSync(path, 'utf8').replace('<!-- /hyperion-version -->', ''));
                return ['1.4.0'];
            },
            /docs\/install\.md:3: <!-- hyperion-version --> is never closed/,
        ],
        [
            'a document without a marker',
            (dir) => {
                writeFileSync(join(dir, 'docs/child-themes.md'), '# Child themes\n\nVersion 1.4.0-beta.2.\n');
                return ['1.4.0'];
            },
            /docs\/child-themes\.md: no <!-- hyperion-version --> marker/,
        ],
        [
            'a marked region without the previous version',
            (dir) => {
                writeFileSync(join(dir, 'llms.txt'), 'Version <!-- hyperion-version -->1.3.0<!-- /hyperion-version -->.\n');
                return ['1.4.0'];
            },
            /llms\.txt:1: the marked region does not contain the previous version 1\.4\.0-beta\.2/,
        ],
    ];
    it('refuses a manifest it cannot write before the first write', () => {
        const dir = tree();
        chmodSync(join(dir, THEME), 0o444);
        const before = snapshot(dir);
        const result = run(['1.4.0-beta.3', '--root', dir]);
        chmodSync(join(dir, THEME), 0o644);
        assert.equal(result.code, 1, result.output);
        assert.match(result.stderr, /hyperion\/composer\.json is not writable/);
        assert.deepEqual(snapshot(dir), before);
    });

    for (const [name, prepare, message] of refusals) {
        it(`refuses ${name} and writes nothing`, () => {
            const dir = tree();
            const args = prepare(dir);
            const before = snapshot(dir);
            const result = run([...args, '--root', dir]);
            assert.equal(result.code, 1, result.output);
            assert.match(result.stderr, message);
            assert.match(result.stderr, /nothing was written/);
            assert.deepEqual(snapshot(dir), before);
        });
    }
});

describe('--check', () => {
    it('passes on an aligned tree and counts the two groups apart', () => {
        const dir = tree();
        const result = run(['--check', '--root', dir]);
        assert.equal(result.code, 0, result.output);
        assert.match(result.stdout, /packaged manifests: 5 \(3 Composer, 2 npm\)/);
        assert.match(result.stdout, /dev manifests: bumped, never published, not counted among the packaged manifests: 1/);
        assert.equal(run(['--check', CURRENT, '--root', dir]).code, 0);
    });

    it('fails with the list of a lagging packaged manifest', () => {
        const dir = tree();
        setVersion(dir, THEME_NPM, '1.4.0-beta.1');
        const result = run(['--check', '--root', dir]);
        assert.equal(result.code, 1);
        assert.match(result.stderr, /expected 1\.4\.0-beta\.2 \(the version most manifests carry\)/);
        assert.match(result.stderr, /frontend\/packages\/theme-default\/package\.json: 1\.4\.0-beta\.1/);
        assert.equal(run(['--check', '--packaged-only', '--root', dir]).code, 1);
    });

    it('fails on a lagging dev manifest, which --packaged-only leaves out', () => {
        const dir = tree();
        setVersion(dir, DEV, '1.4.0-beta.1');
        const result = run(['--check', '--root', dir]);
        assert.equal(result.code, 1);
        assert.match(result.stderr, /dev\/modules\/Magentofullstackdev\/HyperionSamplePsp\/composer\.json: 1\.4\.0-beta\.1/);
        assert.equal(run(['--check', '--packaged-only', '--root', dir]).code, 0);
    });

    it('checks only the packaged Composer manifests with --composer-only', () => {
        const dir = tree();
        setVersion(dir, SHARED, '0.1.0');
        setVersion(dir, DEV, '0.1.0');
        const result = run(['--check', '--composer-only', '--root', dir, CURRENT]);
        assert.equal(result.code, 0, result.output);
        assert.match(result.stdout, /checked 3 manifests/);
        setVersion(dir, CORE, '0.1.0');
        assert.equal(run(['--check', '--composer-only', '--root', dir, CURRENT]).code, 1);
    });

    it('fails when the version argument differs', () => {
        const dir = tree();
        const result = run(['--check', '1.4.0', '--root', dir]);
        assert.equal(result.code, 1);
        assert.match(result.stderr, /expected 1\.4\.0 \(the version argument\)/);
    });

    it('compares with the tag of a tag run', () => {
        const dir = tree();
        assert.equal(run(['--check', '--root', dir], { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: `v${CURRENT}` }).code, 0);
        const lagging = run(['--check', '--root', dir], { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v1.4.0' });
        assert.equal(lagging.code, 1);
        assert.match(lagging.stderr, /expected 1\.4\.0 \(the tag v1\.4\.0\)/);
        assert.equal(run(['--check', '--root', dir], { GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main' }).code, 0);
    });

    it('lets an explicit version win over the tag of the run, as the per-tag Composer check needs', () => {
        const dir = tree();
        const output = join(dir, 'github-output');
        writeFileSync(output, '');
        const env = { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v9.0.0', GITHUB_OUTPUT: output, HYPERION_NPM_LATEST: 'not-a-version' };
        const result = run(['--check', '--composer-only', '--root', dir, CURRENT], env);
        assert.equal(result.code, 0, result.output);
        assert.equal(run(['--check', '--packaged-only', '--root', dir, CURRENT], env).code, 0);
        assert.equal(readFileSync(output, 'utf8'), '', 'a check never writes GITHUB_OUTPUT');
    });

    it('refuses a tag run whose tag does not start with v', () => {
        const dir = tree();
        const result = run(['--check', '--root', dir], { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: CURRENT });
        assert.equal(result.code, 1, result.output);
        assert.match(result.stderr, /does not start with "v"/);
    });

    it('fails when the manifests carry no version at all', () => {
        const dir = tree();
        for (const file of ALL) {
            const path = join(dir, file);
            const manifest = JSON.parse(readFileSync(path, 'utf8'));
            delete manifest.version;
            writeFileSync(path, JSON.stringify(manifest, null, 4) + '\n');
        }
        const result = run(['--check', '--root', dir]);
        assert.equal(result.code, 1, result.output);
        assert.match(result.stderr, /no valid version in the manifests/);
    });

    it('fails when no manifest is found', () => {
        const dir = mkdtempSync(join(tmpdir(), 'hyperion-release-empty-'));
        created.push(dir);
        const result = run(['--check', '--composer-only', '--root', dir, CURRENT]);
        assert.equal(result.code, 1);
        assert.match(result.stderr, /no manifest found/);
    });
});

describe('dist-tag', () => {
    function distTag(dir, version, latest, extra = {}) {
        const output = join(dir, 'github-output');
        writeFileSync(output, '');
        const args = ['--dist-tag', '--root', dir];
        if (version) args.push(version);
        const result = run(args, { HYPERION_NPM_LATEST: latest, GITHUB_OUTPUT: output, ...extra });
        return { ...result, written: readFileSync(output, 'utf8') };
    }

    it('sends a prerelease to latest while no stable version is published', () => {
        const dir = tree();
        for (const latest of ['none', '0.9.0-beta.8']) {
            const result = distTag(dir, null, latest);
            assert.equal(result.code, 0, result.output);
            assert.equal(result.stdout, 'latest\n', `latest: ${latest}`);
            assert.equal(result.written, 'dist-tag=latest\n');
        }
    });

    it('sends a prerelease to next after a stable release, and a stable version to latest', () => {
        const dir = tree();
        const before = snapshot(dir);
        const prerelease = distTag(dir, '1.1.0-rc.1', '1.0.0');
        assert.equal(prerelease.stdout, 'next\n');
        assert.equal(prerelease.written, 'dist-tag=next\n');
        const stable = distTag(dir, '1.1.0', '1.0.0');
        assert.equal(stable.stdout, 'latest\n');
        assert.equal(stable.written, 'dist-tag=latest\n');
        const after = snapshot(dir);
        delete after['github-output'];
        assert.deepEqual(after, before, 'the dist-tag mode writes no file of the tree');
    });

    it('assumes no stable version when the registry cannot be read, unless strict', () => {
        const dir = tree();
        // An empty PATH: the npm lookup cannot start.
        const offline = { HYPERION_NPM_LATEST: '', PATH: join(dir, 'no-bin') };
        const lenient = run(['--dist-tag', '--root', dir], offline);
        assert.equal(lenient.code, 0, lenient.output);
        assert.equal(lenient.stdout, 'latest\n');
        assert.match(lenient.stderr, /warning: the npm registry could not be read/);
        const strict = run(['--dist-tag', '--dist-tag-strict', '--root', dir], offline);
        assert.equal(strict.code, 1);
        assert.match(strict.stderr, /the npm registry could not be read/);
    });

    it('prints the dist-tag of a bump', () => {
        const dir = tree();
        const result = run(['2.0.0-beta.1', '--root', dir, '--dry-run'], { HYPERION_NPM_LATEST: '1.9.0' });
        assert.equal(result.code, 0, result.output);
        assert.match(result.stdout, /npm dist-tag: next \(prerelease after the stable 1\.9\.0/);
    });
});
