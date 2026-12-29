// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
    buildSurface, createContext, diff, INTERNAL_TEMPLATES, internalViewModels, MODULES, RETIRED_NAMES, SNAPSHOT, SURFACES, THEME,
    undocumentedContainers,
} from '../api-surface.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = join(HERE, 'fixtures', 'api-surface');
const SCRIPT = join(HERE, '..', 'api-surface.mjs');
const CORE = `${MODULES}/HyperionCore`;
const CARD = `${CORE}/view/frontend/templates/card.phtml`;
const PHP = 'Magentofullstackdev\\HyperionCore';

function temporary(t) {
    const root = mkdtempSync(join(tmpdir(), 'api-surface-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    return root;
}

function copy(t) {
    const root = temporary(t);
    cpSync(FIXTURE, root, { recursive: true });
    return root;
}

function run(...args) {
    const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
    return { status, stdout, stderr };
}

/** A copy of the fixture tree with its snapshot written. */
function recorded(t) {
    const root = copy(t);
    const { status, stderr } = run('--write', '--root', root);
    assert.equal(status, 0, stderr);
    return root;
}

/** Replaces a text of a file that must hold it. */
function edit(root, path, from, to) {
    const before = readFileSync(join(root, path), 'utf8');
    assert.ok(before.includes(from), `${path} holds ${from}`);
    writeFileSync(join(root, path), before.replaceAll(from, to));
}

function entriesOf(name) {
    return SURFACES[name].extract(createContext(FIXTURE));
}

test('php_api lists the public members of a tagged type and only the tagged methods of any other', () => {
    assert.deepEqual(entriesOf('php_api'), [
        `${PHP}\\Model\\GreetingPool = class`,
        `${PHP}\\Model\\GreetingPool::DEFAULT_CODE = 'hello'`,
        `${PHP}\\Model\\GreetingPool::get = public function get(string $code, ?Phrase $fallback = null): ?Phrase`,
        `${PHP}\\Model\\Hidden::describe = public function describe(): string`,
        `${PHP}\\ViewModel\\Icon = class`,
        `${PHP}\\ViewModel\\Icon::render = public function render(string $name): string`,
        `${PHP}\\ViewModel\\Partial::isEnabled = public function isEnabled(): bool`,
    ]);
});

test('view_models lists the view models with a tagged class or method, the others are printed as internal', () => {
    assert.deepEqual(entriesOf('view_models'), [`${PHP}\\ViewModel\\Icon`, `${PHP}\\ViewModel\\Partial`]);
    assert.deepEqual(internalViewModels(createContext(FIXTURE)), [`${PHP}\\ViewModel\\Internal`]);
    const { status, stdout } = run('--list-internal-view-models', '--root', FIXTURE);
    assert.equal(status, 0);
    assert.equal(stdout, `${PHP}\\ViewModel\\Internal\n`);
});

test('di_pools lists the array arguments of a tagged type with their scopes and accepted keys', () => {
    assert.ok(entriesOf('di_pools').includes(`${PHP}\\Model\\GreetingPool::$greetings = scopes: etc/frontend/di.xml; keys: code, label`));
    assert.equal(entriesOf('di_pools').length, 2);
});

test('di_pools reports an array argument nothing presents as a pool, except the data of a block', () => {
    const notes = [];
    SURFACES.di_pools.extract(createContext(FIXTURE, (message) => notes.push(message)));
    assert.deepEqual(notes, [`${PHP}\\Model\\GreetingPool::$fallbacks is an array argument of a public type that nothing presents as a pool, it is not listed`]);
});

test('di_pools lists the argument of a tagged constructor while its class stays internal', () => {
    assert.ok(entriesOf('di_pools').includes(`${PHP}\\Model\\PublicRouteRegistry::$paths = scopes: etc/di.xml`));
    assert.ok(!entriesOf('php_api').some((entry) => entry.includes('PublicRouteRegistry')));
});

test('events lists the dispatched events of the suite, resolved through their constant', () => {
    assert.deepEqual(entriesOf('events'), ['hyperion_fixture_done']);
});

test('layout lists handles, declared names and promised core names, without the containers no document names', () => {
    assert.deepEqual(entriesOf('layout'), [
        'content.aside = core',
        'hyperion.fixture.after = container',
        'hyperion.fixture.card = block',
        'hyperion_fixture_index = handle',
    ]);
    assert.deepEqual(undocumentedContainers(createContext(FIXTURE)), ['hyperion.fixture.inner']);
});

test('templates lists the paths of the theme and module templates without the ones no layout renders', () => {
    assert.deepEqual(entriesOf('templates'), [CARD, `${THEME}/Magento_Theme/templates/html/header.phtml`]);
    const form = `${THEME}/Magento_Checkout/templates/cart/form.phtml`;
    const { status, stdout, stderr } = run('--list-internal-templates', '--root', FIXTURE);
    assert.equal(status, 0);
    assert.equal(stdout, `${form}\n`);
    for (const path of INTERNAL_TEMPLATES.filter((candidate) => candidate !== form)) {
        assert.ok(stderr.includes(`${path} is listed as an internal template and does not exist`), stderr);
    }
});

test('markup lists what scripts read, what a response replaces and what a document promises', () => {
    assert.deepEqual(entriesOf('markup'), [
        '#hyperion-status',
        'data-hyperion-card',
        'data-hyperion-card-open',
        'data-hyperion-guide-state',
        'data-hyperion-header',
        'data-hyperion-promised',
    ]);
});

test('markup leaves out an attribute a script reads and sets itself while nothing prints it', () => {
    const source = readFileSync(join(FIXTURE, 'frontend/packages/theme-default/src/js/components/card.js'), 'utf8');
    assert.ok(source.includes("hasAttribute('data-hyperion-own-state')"));
    assert.ok(!entriesOf('markup').includes('data-hyperion-own-state'));
});

test('a name a guide promises and nothing prints is reported, a retired one is not', () => {
    const notes = [];
    SURFACES.markup.extract(createContext(FIXTURE, (message) => notes.push(message)));
    assert.deepEqual(notes, ['data-hyperion-gone is named in the documentation and nothing shipped prints it']);
    assert.deepEqual([...RETIRED_NAMES], ['#hyperion-add-to-cart-indicator']);
});

test('custom_elements lists the tags with their documented members and the registration hook', () => {
    assert.deepEqual(entriesOf('custom_elements'), [
        '<hyperion-card>',
        '<hyperion-card> attribute heading = string',
        '<hyperion-card> css --hyperion-card-gap',
        '<hyperion-card> event hyperion:card-open',
        '<hyperion-card> method open()',
        '<hyperion-card> part panel',
        '<hyperion-card> slot (default)',
        'window.hyperion.define',
        'window.hyperionQueue',
    ]);
});

test('tokens lists the names of the custom properties without their values', () => {
    assert.deepEqual(entriesOf('tokens'), ['--color-primary', '--hyperion-card-gap']);
});

test('checkout lists the declarations, the events, the configuration keys and the contract version', () => {
    assert.deepEqual(entriesOf('checkout'), [
        'checkoutConfig.hyperion.baseUrl',
        'event hyperion-payment:ready',
        'extension-api FixtureContext = interface FixtureContext',
        'extension-api FixtureContext.apiVersion = readonly apiVersion: string',
        'extension-api FixtureContext.refresh = refresh(force?: boolean): Promise<void>',
        'extensionApi = 1.0',
        'testing createFixture = function createFixture(name: string): HTMLElement',
    ]);
});

test('configuration lists defaults, fields, permissions, columns, topics, attributes and widgets, without the rows that only inform', () => {
    assert.deepEqual(entriesOf('configuration'), [
        'acl Magentofullstackdev_HyperionCore::config',
        'attribute hyperion_level = Product::ENTITY',
        'column hyperion_fixture.entity_id = int not null',
        'column hyperion_fixture.note = varchar(64) null',
        'extension attribute Magento\\Sales\\Api\\Data\\OrderInterface.hyperion_note = string',
        'extension attribute Magento\\Sales\\Api\\Data\\OrderInterface.hyperion_tags = string[]',
        'field hyperion/fixture/enabled',
        'field hyperion/fixture/label',
        'hyperion/fixture/enabled = 1',
        'hyperion/fixture/label = (empty)',
        'table hyperion_fixture',
        'topic hyperion.fixture.run',
        'widget hyperion_fixture_widget',
        'widget hyperion_fixture_widget device',
    ]);
});

test('http lists routes, cached public paths, headers and the state of the VCL', () => {
    const hash = createHash('sha256').update(readFileSync(join(FIXTURE, CORE, 'etc/varnish/default.vcl'))).digest('hex');
    assert.deepEqual(entriesOf('http'), [
        'header X-Hyperion-Cache',
        'header X-Hyperion-Fixture',
        'public /hyperion/header/state',
        'route /hyperion/header/state',
        `vcl = sha256:${hash}`,
        'vcl version = 3',
    ]);
});

test('packages lists the npm exports, the commands of the CLI and the console commands', () => {
    assert.deepEqual(entriesOf('packages'), [
        'cli hyperion create --force',
        'cli hyperion create = create <directory>',
        'console hyperion:fixture:report',
        'console hyperion:fixture:report --limit = VALUE_REQUIRED, -l',
        'npm @magentofullstackdev/hyperion-theme',
        'npm @magentofullstackdev/hyperion-theme bin hyperion = ./bin/hyperion.js',
        'npm @magentofullstackdev/hyperion-theme exports ./registry = ./src/js/lib/registry.js',
    ]);
});

test('e2e_cli lists the scripts with the arguments of their usage message', () => {
    assert.deepEqual(entriesOf('e2e_cli'), ['pw-fixture.mjs = <baseUrl> [--only=one,two]']);
    assert.equal(SURFACES.e2e_cli.level, 'Stable in intent');
});

test('--write gives the same bytes twice, sorted, without a path of the machine', (t) => {
    const root = recorded(t);
    const first = readFileSync(join(root, SNAPSHOT), 'utf8');
    assert.equal(run('--write', '--root', root).status, 0);
    assert.equal(readFileSync(join(root, SNAPSHOT), 'utf8'), first);
    // Another directory, another order of creation: still the same document.
    assert.equal(readFileSync(join(recorded(t), SNAPSHOT), 'utf8'), first);
    assert.ok(first.endsWith('}\n') && !first.includes('\r') && !first.includes(root));
    const document = JSON.parse(first);
    assert.deepEqual(Object.keys(document), Object.keys(SURFACES).sort());
    for (const { entries } of Object.values(document)) assert.deepEqual(entries, [...new Set(entries)].sort());
});

test('--out writes the document elsewhere and leaves the snapshot alone', (t) => {
    const root = copy(t);
    const file = join(temporary(t), 'surface.json');
    assert.equal(run('--out', file, '--root', root).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), buildSurface(FIXTURE, () => {}));
    assert.equal(existsSync(join(root, SNAPSHOT)), false);
});

test('--check passes on the tree the snapshot was written from', (t) => {
    const { status, stdout } = run('--check', '--root', recorded(t));
    assert.equal(status, 0);
    assert.match(stdout, /^OK 0 removed, 0 changed, 0 added$/m);
});

test('--check fails and names a template that is gone', (t) => {
    const root = recorded(t);
    rmSync(join(root, THEME, 'Magento_Theme/templates/html/header.phtml'));
    const { status, stdout } = run('--check', '--root', root);
    assert.equal(status, 1, stdout);
    assert.ok(stdout.includes(`templates:\n  removed  ${THEME}/Magento_Theme/templates/html/header.phtml\n`), stdout);
    assert.match(stdout, /^FAILED 1 removed, 0 changed, 0 added/m);
});

test('--check fails and names a data attribute the scripts no longer read', (t) => {
    const root = recorded(t);
    edit(root, 'frontend/packages/theme-default/src/js/components/card.js', 'data-hyperion-header', 'data-hyperion-banner');
    const { status, stdout } = run('--check', '--root', root);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /^markup:\n {2}removed {2}data-hyperion-header$/m);
});

test('--check fails and names a data attribute the templates no longer print', (t) => {
    const root = recorded(t);
    edit(root, CARD, 'data-hyperion-card-open', 'data-hyperion-card-toggle');
    const { status, stdout } = run('--check', '--root', root);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /^markup:\n {2}removed {2}data-hyperion-card-open$/m);
});

test('--check fails and shows both values of a configuration default that changed', (t) => {
    const root = recorded(t);
    edit(root, `${CORE}/etc/config.xml`, '<enabled>1</enabled>', '<enabled>0</enabled>');
    const { status, stdout } = run('--check', '--root', root);
    assert.equal(status, 1, stdout);
    assert.match(stdout, /^configuration:\n {2}changed {2}hyperion\/fixture\/enabled = 1\n {8}-> hyperion\/fixture\/enabled = 0$/m);
    assert.match(stdout, /^FAILED 0 removed, 1 changed, 0 added/m);
});

test('--check passes an addition and prints it', (t) => {
    const root = recorded(t);
    edit(root, `${CORE}/etc/config.xml`, '<enabled>1</enabled>', '<enabled>1</enabled><limit>5</limit>');
    writeFileSync(join(root, CORE, 'view/frontend/templates/extra.phtml'), '<p>Extra</p>\n');
    const { status, stdout } = run('--check', '--root', root);
    assert.equal(status, 0, stdout);
    assert.match(stdout, /^ {2}added {4}hyperion\/fixture\/limit = 5$/m);
    assert.match(stdout, /^ {2}added {4}\S+\/extra\.phtml$/m);
    assert.match(stdout, /^OK 0 removed, 0 changed, 2 added$/m);
});

test('--check refuses a snapshot that lost a surface class and names the class', (t) => {
    const root = recorded(t);
    const document = JSON.parse(readFileSync(join(root, SNAPSHOT), 'utf8'));
    const { markup, ...rest } = document;
    for (const [snapshot, name] of [[rest, 'markup'], [{ ...rest, markup: { level: markup.level } }, 'markup'], [{ ...rest, markup: null }, 'markup'], [{}, 'checkout']]) {
        writeFileSync(join(root, SNAPSHOT), JSON.stringify(snapshot));
        const { status, stderr } = run('--check', '--root', root);
        assert.equal(status, 2, stderr);
        assert.match(stderr, new RegExp(`^Unreadable snapshot .*the class "${name}" `, 'm'));
    }
});

test('--write prints the removals and changes it records over an existing snapshot', (t) => {
    const root = recorded(t);
    edit(root, `${CORE}/etc/config.xml`, '<enabled>1</enabled>', '<enabled>0</enabled><limit>5</limit>');
    rmSync(join(root, THEME, 'Magento_Theme/templates/html/header.phtml'));
    const { status, stdout } = run('--write', '--root', root);
    assert.equal(status, 0);
    assert.match(stdout, /^ {2}changed {2}hyperion\/fixture\/enabled = 1\n {8}-> hyperion\/fixture\/enabled = 0$/m);
    assert.match(stdout, /^ {2}removed {2}\S+\/header\.phtml$/m);
    assert.doesNotMatch(stdout, /added/);
    assert.equal(run('--check', '--root', root).status, 0);
});

test('diff reports a changed level, and every entry of a class that is gone', () => {
    const before = { a: { level: 'Stable', entries: ['x'] }, b: { level: 'Stable', entries: ['y = 1'] } };
    const after = { a: { level: 'Internal', entries: ['x'] } };
    assert.deepEqual(diff(before, after), {
        removed: [{ surface: 'b', entry: 'y = 1' }],
        changed: [{ surface: 'a', key: 'level', before: 'Stable', after: 'Internal' }],
        added: [],
    });
});

test('a tree without the sources gives empty classes and one line for each missing one', (t) => {
    const root = temporary(t);
    mkdirSync(join(root, 'docs'));
    const { status, stderr } = run('--write', '--root', root);
    assert.equal(status, 0, stderr);
    const document = JSON.parse(readFileSync(join(root, SNAPSHOT), 'utf8'));
    assert.deepEqual(Object.values(document).flatMap(({ entries }) => entries), []);
    const lines = stderr.trimEnd().split('\n');
    assert.ok(lines.includes(`api-surface: ${MODULES} does not exist, nothing is read from it`), stderr);
    assert.equal(new Set(lines).size, lines.length);
});

test('a usage error or an unreadable snapshot exits 2', (t) => {
    const root = copy(t);
    assert.equal(run().status, 2);
    assert.equal(run('--check', '--write').status, 2);
    assert.equal(run('--check', '--out', join(root, 'x.json')).status, 2);
    assert.equal(run('--unknown').status, 2);
    assert.equal(run('--check', '--root', join(root, 'missing')).status, 2);
    assert.equal(run('--check', '--root', root).status, 2);
    writeFileSync(join(root, SNAPSHOT), '{"templates": []}\n');
    const { status, stderr } = run('--check', '--root', root);
    assert.equal(status, 2);
    assert.match(stderr, /^Unreadable snapshot /);
});
