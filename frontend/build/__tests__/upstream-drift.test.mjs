// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, renameSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
    buildModuleMap,
    classifyThemeFile,
    driftReport,
    lineDiff,
    normalizeForDiff,
    parseRegistration,
} from '../upstream-drift.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, 'fixtures');
const SCRIPT = join(HERE, '..', 'upstream-drift.mjs');
const THEME = join(FIXTURES, 'drift-theme');

/**
 * Copies a fixture project to a temporary directory. The fixtures keep their
 * Composer tree in `_vendor/` because the repository ignores `vendor/`.
 */
function project(name, t) {
    const root = mkdtempSync(join(tmpdir(), `${name}-`));
    cpSync(join(FIXTURES, name), root, { recursive: true });
    if (existsSync(join(root, '_vendor'))) {
        renameSync(join(root, '_vendor'), join(root, 'vendor'));
    }
    t.after(() => rmSync(root, { recursive: true, force: true }));
    return root;
}

function rowOf(report, path) {
    return [...report.overrides, ...report.themeOwn].find((row) => row.path === path);
}

test('parseRegistration reads single and multi-line module registrations', () => {
    const multi = "ComponentRegistrar::register(\n    ComponentRegistrar::MODULE,\n    'Magento_Shop',\n    __DIR__\n);";
    assert.deepEqual(parseRegistration(multi), [{ name: 'Magento_Shop', suffix: '' }]);
    const qualified = "\\Magento\\Framework\\Component\\ComponentRegistrar::register(\\Magento\\Framework\\Component\\ComponentRegistrar::MODULE, 'Vendor_Mod', __DIR__ . '/src');";
    assert.deepEqual(parseRegistration(qualified), [{ name: 'Vendor_Mod', suffix: '/src' }]);
    assert.deepEqual(parseRegistration("ComponentRegistrar::register(ComponentRegistrar::THEME, 'frontend/A/b', __DIR__);"), []);
});

test('buildModuleMap resolves registrations one level deeper and drops excluded vendors', (t) => {
    const root = project('drift-a', t);
    const all = buildModuleMap(root, { enabledOnly: false });
    assert.equal(all.modules.get('Magento_Shop'), join(root, 'vendor/acme/module-shop'));
    assert.equal(all.modules.get('Magento_Nested'), join(root, 'vendor/acme/module-nested/src'));
    const enabled = buildModuleMap(root);
    assert.equal(enabled.modules.has('Magento_Nested'), false, 'disabled in app/etc/config.php');
    assert.ok(enabled.disabled.has('Magento_Nested'));
    assert.ok(all.modules.has('Magento_Ghost'));
    const excluded = buildModuleMap(root, { excludeVendors: ['magentofullstackdev'], enabledOnly: false });
    assert.equal(excluded.modules.has('Magento_Ghost'), false);
});

test('classifyThemeFile maps override directories to the upstream path', () => {
    assert.deepEqual(classifyThemeFile('templates/a/b.phtml'), { subdir: 'templates', rest: 'a/b.phtml', override: false, upstreamRest: 'a/b.phtml' });
    assert.equal(classifyThemeFile('layout/override/base/x.xml').upstreamRest, 'x.xml');
    assert.equal(classifyThemeFile('page_layout/override/base/y.xml').override, 'base');
    assert.equal(classifyThemeFile('layout/override/theme/Vendor/parent/x.xml').override, 'theme');
    assert.equal(classifyThemeFile('web/css/x.css'), null);
});

test('normalizeForDiff drops the license header, whitespace and blank lines', () => {
    const a = '<?php\n/**\n * Copyright 2014 One\n */\n/** @var $block */\n?>\n<div  class="x">\n\n</div>\n';
    const b = '<?php\n/**\n * Copyright 2024 Two\n * Other words.\n */\n/** @var $block */\n?>\n<div class="x">\n\t</div>';
    assert.deepEqual(normalizeForDiff(a), normalizeForDiff(b));
    assert.ok(normalizeForDiff(a).includes('/**@var$block*/'), 'a docblock that is not a license header stays');
    const xml = '<?xml version="1.0"?>\n<!--\n/**\n * Copyright 2013 One\n */\n-->\n<page/>';
    assert.deepEqual(normalizeForDiff(xml), ['<?xmlversion="1.0"?>', '<page/>']);
});

test('lineDiff counts added and removed lines through the common subsequence', () => {
    assert.deepEqual(lineDiff(['a', 'b', 'c'], ['a', 'b', 'c']), { removed: 0, added: 0 });
    assert.deepEqual(lineDiff(['a', 'b', 'c', 'd'], ['a', 'x', 'c', 'd', 'e']), { removed: 1, added: 2 });
    assert.deepEqual(lineDiff([], ['a']), { removed: 0, added: 1 });
});

test('driftReport classifies unchanged, changed, missing upstream and theme-own files', (t) => {
    const report = driftReport({ projectA: project('drift-a', t), projectB: project('drift-b', t), themeDir: THEME });

    const list = rowOf(report, 'Magento_Shop/templates/list.phtml');
    assert.equal(list.status, 'unchanged', 'license header and whitespace differences are ignored');

    const changed = rowOf(report, 'Magento_Shop/templates/changed.phtml');
    assert.equal(changed.status, 'changed');
    assert.deepEqual([changed.removed, changed.added, changed.linesChanged], [1, 2, 3]);

    const base = rowOf(report, 'Magento_Shop/templates/base-only.phtml');
    assert.equal(base.status, 'unchanged');
    assert.match(base.upstreamA, /view\/base\/templates\/base-only\.phtml$/);

    const onlyA = rowOf(report, 'Magento_Shop/templates/only-a.phtml');
    assert.deepEqual([onlyA.status, onlyA.a, onlyA.b], ['missing upstream', 'present', 'missing']);

    assert.equal(rowOf(report, 'Magento_Nested/templates/nested.phtml').status, 'unchanged', 'a disabled module still has its files');
    assert.equal(rowOf(report, 'Magento_Shop/layout/shop_index.xml').status, 'unchanged');

    const own = report.themeOwn.map((row) => row.path);
    assert.deepEqual(own, [
        'Magento_Ghost/templates/ghost.phtml',
        'Magento_Shop/layout/hyperion_own_handle.xml',
        'Magento_Shop/templates/own.phtml',
    ]);
    assert.equal(rowOf(report, 'Magento_Ghost/templates/ghost.phtml').a, 'module absent', 'the Hyperion vendor copy is not an upstream');
    assert.equal(rowOf(report, 'Magentofullstackdev_HyperionShop/templates/x.phtml'), undefined);
    assert.deepEqual(report.notChecked, ['Magento_Shop/web/shop.css']);
    assert.deepEqual(report.counts, { unchanged: 4, changed: 1, 'missing upstream': 1, 'theme-own': 3 });
});

test('the command prints the table, writes JSON and exits 0; bad arguments exit 2', (t) => {
    const a = project('drift-a', t);
    const b = project('drift-b', t);
    const json = join(a, 'out', 'drift.json');
    const run = spawnSync(process.execPath, [SCRIPT, a, b, '--theme', THEME, '--json', json], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /changed\s+\+2\/-1\s+present\s+present\s+Magento_Shop\/templates\/changed\.phtml/);
    assert.match(run.stdout, /SUMMARY unchanged 4, changed 1, missing upstream 1, theme-own 3/);
    assert.equal(JSON.parse(readFileSync(json, 'utf8')).counts.changed, 1);

    assert.equal(spawnSync(process.execPath, [SCRIPT, a], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, a, b, '--bogus', 'x'], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, a, join(a, 'nowhere')], { encoding: 'utf8' }).status, 2);
});
