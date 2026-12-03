// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { contractCheck, loadAllowlist, parseLayout, templateReferences, THEME_PATH } from '../contract-check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, 'fixtures');
const SCRIPT = join(HERE, '..', 'contract-check.mjs');
const ALLOWLIST = join(FIXTURES, 'contract-allowlist.json');

/**
 * Copies a fixture tree to a temporary directory. The fixtures keep their
 * Composer tree in `_vendor/` because the repository ignores `vendor/`.
 */
function copy(name, t) {
    const root = mkdtempSync(join(tmpdir(), `${name}-`));
    cpSync(join(FIXTURES, name), root, { recursive: true });
    if (existsSync(join(root, '_vendor'))) {
        renameSync(join(root, '_vendor'), join(root, 'vendor'));
    }
    t.after(() => rmSync(root, { recursive: true, force: true }));
    return root;
}

function setup(t) {
    return { magentoRoot: copy('contract-project', t), repositoryRoot: copy('contract-repo', t) };
}

function run({ magentoRoot, repositoryRoot }, allowlist = loadAllowlist(ALLOWLIST)) {
    return contractCheck({ magentoRoot, repositoryRoot, allowlist });
}

function theme(repositoryRoot, rel) {
    return join(repositoryRoot, THEME_PATH, rel);
}

/** Adds a line before `</body>` of a theme layout file. */
function addToLayout(file, line) {
    writeFileSync(file, readFileSync(file, 'utf8').replace('</body>', `    ${line}\n    </body>`));
}

function problems(result) {
    return [
        ...result.overrides.defects.map((defect) => `(b) ${defect.path}: ${defect.problem}`),
        ...result.references.defects.map((defect) => `(c) ${defect.path}: ${defect.problem}`),
    ];
}

test('parseLayout reads names in any attribute order across lines and skips comments', () => {
    const parsed = parseLayout([
        '<page><body>',
        '<block class="X"',
        '       name="a.block"/>',
        '<!-- <block name="commented"/> -->',
        "<referenceContainer name='main'>",
        '<uiComponent name="a.listing"/>',
        '<referenceBlock remove="true" name="b.block"/>',
        '</referenceContainer></body></page>',
    ].join('\n'));
    assert.deepEqual(parsed.declared, [{ name: 'a.block', line: 2 }, { name: 'a.listing', line: 6 }]);
    assert.deepEqual(parsed.references, [
        { tag: 'referenceContainer', name: 'main', line: 5 },
        { tag: 'referenceBlock', name: 'b.block', line: 7 },
    ]);
});

test('templateReferences finds Module::path strings outside comments', () => {
    const php = "/* Magento_A::in-comment.phtml */ $x = 'Magento_A::b/c.phtml';";
    assert.deepEqual([...templateReferences(php, 'php')], ['Magento_A::b/c.phtml']);
    const glob = "$skip = ['sendfriend/*']; $t = 'Magento_A::after-glob.phtml'; /* end */";
    assert.deepEqual([...templateReferences(glob, 'php')], ['Magento_A::after-glob.phtml'], 'a /* inside a string opens no comment');
    const xml = '<!-- template="Magento_A::old.phtml" --><argument>Magento_Vault::cards_list.phtml</argument>';
    assert.deepEqual([...templateReferences(xml, 'xml')], ['Magento_Vault::cards_list.phtml']);
});

test('the fixture passes both checks', (t) => {
    const result = run(setup(t));
    assert.deepEqual(problems(result), []);
    assert.deepEqual(result.fatal, []);
    assert.equal(result.ok, true);
    const o = result.overrides.counts;
    assert.deepEqual(
        [o.templateOverrides, o.themeOwn, o.orphans, o.layoutHandles, o.layoutOverrides, o.pageLayoutOverrides, o.newPageLayouts, o.skipped],
        [2, 3, 0, 1, 1, 1, 1, 2],
    );
    assert.deepEqual(
        result.overrides.themeOwn.map((row) => row.path),
        ['Magento_Shop/templates/child.phtml', 'Magento_Shop/templates/from-php.phtml', 'Magento_Shop/templates/own.phtml'],
    );
    const r = result.references.counts;
    assert.deepEqual([r.resolved, r.skipped, r.unresolved], [7, 2, 0]);
    assert.deepEqual(result.references.warnings, []);
    assert.deepEqual(result.modules.disabled, ['Magento_Off']);
});

test('(b) a template override whose upstream file disappeared is an orphan', (t) => {
    const roots = setup(t);
    rmSync(join(roots.magentoRoot, 'vendor/acme/module-shop/view/frontend/templates/list.phtml'));
    assert.deepEqual(problems(run(roots)), [
        '(b) Magento_Shop/templates/list.phtml: no upstream view/{frontend,base}/templates/list.phtml in Magento_Shop and nothing references Magento_Shop::list.phtml',
    ]);
});

test('(b) a template without upstream that nothing reaches is an orphan', (t) => {
    const roots = setup(t);
    writeFileSync(
        theme(roots.repositoryRoot, 'Magento_Shop/templates/orphan-child.phtml'),
        '<?php // printed by orphan.phtml only ?>\n',
    );
    writeFileSync(
        theme(roots.repositoryRoot, 'Magento_Shop/templates/orphan.phtml'),
        "<?= $block->fetchView($block->getTemplateFile('Magento_Shop::orphan-child.phtml')) ?>\n",
    );
    const found = problems(run(roots));
    assert.equal(found.length, 2, found.join('\n'));
    assert.match(found[0], /orphan-child\.phtml: no upstream/);
    assert.match(found[1], /orphan\.phtml: no upstream/);
});

test('(b) a reference inside a comment or a unit test is no evidence', (t) => {
    const roots = setup(t);
    writeFileSync(theme(roots.repositoryRoot, 'Magento_Shop/templates/test-only.phtml'), '<p>x</p>\n');
    writeFileSync(theme(roots.repositoryRoot, 'Magento_Shop/templates/commented.phtml'), '<p>x</p>\n');
    addToLayout(theme(roots.repositoryRoot, 'Magento_Shop/layout/default.xml'), '<!-- <block template="Magento_Shop::commented.phtml"/> -->');
    const found = problems(run(roots));
    assert.equal(found.length, 2, found.join('\n'));
    assert.match(found.join('\n'), /commented\.phtml: no upstream/);
    assert.match(found.join('\n'), /test-only\.phtml: no upstream/);
});

test('(b) a layout override must replace an existing upstream file', (t) => {
    const roots = setup(t);
    rmSync(join(roots.magentoRoot, 'vendor/acme/module-shop/view/frontend/layout/shop_index.xml'));
    assert.deepEqual(problems(run(roots)), [
        '(b) Magento_Shop/layout/override/base/shop_index.xml: replaces view/{frontend,base}/layout/shop_index.xml of Magento_Shop, which does not exist',
    ]);
});

test('(b) a theme directory of a module that is not installed needs a module allowlist entry', (t) => {
    const roots = setup(t);
    const result = run(roots, { modules: new Map(), names: loadAllowlist(ALLOWLIST).names });
    assert.deepEqual(problems(result), [
        '(b) Magento_Optional/: module Magento_Optional is not installed and not on the allowlist: 2 theme file(s) cannot be checked',
    ]);
});

test('(b) a disabled module counts as not installed', (t) => {
    const roots = setup(t);
    mkdirSync(theme(roots.repositoryRoot, 'Magento_Off/templates'), { recursive: true });
    writeFileSync(theme(roots.repositoryRoot, 'Magento_Off/templates/list.phtml'), '<p>x</p>\n');
    assert.deepEqual(problems(run(roots)), [
        '(b) Magento_Off/: module Magento_Off is not installed (disabled) and not on the allowlist: 1 theme file(s) cannot be checked',
    ]);
});

test('(c) a reference to a name nothing declares is a defect', (t) => {
    const roots = setup(t);
    addToLayout(theme(roots.repositoryRoot, 'Magento_Shop/layout/default.xml'), '<referenceBlock name="hyperion.does.not.exist" remove="true"/>');
    const result = run(roots);
    assert.equal(result.ok, false);
    assert.deepEqual(problems(result), [
        `(c) ${THEME_PATH}/Magento_Shop/layout/default.xml:13: referenceBlock name="hyperion.does.not.exist" is declared by no enabled module, Hyperion module or theme layout`,
    ]);
});

test('(c) commented, disabled, replaced and vendor copy declarations do not count', (t) => {
    const roots = setup(t);
    const layout = theme(roots.repositoryRoot, 'Magento_Shop/layout/default.xml');
    for (const name of ['commented.block', 'off.block', 'shop.index.replaced', 'copy.only.block']) {
        addToLayout(layout, `<referenceBlock name="${name}"/>`);
    }
    const found = problems(run(roots));
    assert.equal(found.length, 4, found.join('\n'));
    assert.match(found[0], /name="commented\.block" is declared by no/);
    assert.match(found[1], /name="off\.block" .*\(only by Magento_Off, which is disabled\)/);
    assert.match(found[2], /name="shop\.index\.replaced" is declared by no/);
    assert.match(found[3], /name="copy\.only\.block" is declared by no/);
});

test('(c) an allowlisted name is skipped only while its module is absent', (t) => {
    const roots = setup(t);
    const installed = join(roots.magentoRoot, 'vendor/acme/module-optional');
    cpSync(join(roots.magentoRoot, 'vendor/acme/module-off'), installed, { recursive: true });
    writeFileSync(
        join(installed, 'registration.php'),
        "<?php\n\\Magento\\Framework\\Component\\ComponentRegistrar::register(\\Magento\\Framework\\Component\\ComponentRegistrar::MODULE, 'Magento_Optional', __DIR__);\n",
    );
    const config = join(roots.magentoRoot, 'app/etc/config.php');
    writeFileSync(config, readFileSync(config, 'utf8').replace("'Magento_Off' => 0,", "'Magento_Off' => 0,\n        'Magento_Optional' => 1,"));
    const found = problems(run(roots));
    assert.ok(
        found.some((line) => /name="opt\.block" .*\(allowlisted for Magento_Optional, which is installed and does not declare it\)/.test(line)),
        found.join('\n'),
    );
    assert.ok(found.some((line) => /Magento_Optional\/templates\/x\.phtml: no upstream/.test(line)), found.join('\n'));
});

test('(c) allowlist entries that are no longer needed are warnings', (t) => {
    const roots = setup(t);
    const allowlist = loadAllowlist(ALLOWLIST);
    allowlist.names.set('shop.list', { name: 'shop.list', module: 'Magento_Gone', reason: 'test' });
    allowlist.names.set('never.referenced', { name: 'never.referenced', module: 'Magento_Gone', reason: 'test' });
    allowlist.modules.set('Magento_Unused', { module: 'Magento_Unused', reason: 'test' });
    const result = run(roots, allowlist);
    assert.equal(result.ok, true, problems(result).join('\n'));
    assert.deepEqual(result.references.warnings, [
        'allowlist entry shop.list (Magento_Gone) is not needed: Magento_Shop declares the name',
        'allowlist entry never.referenced (Magento_Gone) is not needed: no layout references the name',
        'allowlist entry Magento_Unused is not needed: the theme has no Magento_Unused directory',
    ]);
});

test('an allowlist entry without a reason is refused', (t) => {
    const roots = setup(t);
    const file = join(roots.magentoRoot, 'allowlist.json');
    writeFileSync(file, JSON.stringify({ entries: [{ module: 'Magento_X' }] }));
    assert.throws(() => loadAllowlist(file), /needs a module and a reason/);
});

test('the command exits 0 on the fixture, 1 on a defect or an empty scan, 2 on bad arguments', (t) => {
    const roots = setup(t);
    const args = [SCRIPT, roots.magentoRoot, roots.repositoryRoot, '--allowlist', ALLOWLIST];
    const json = join(roots.magentoRoot, 'out', 'contract.json');
    const ok = spawnSync(process.execPath, [...args, '--json', json], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /^\(b\) overrides: /m);
    assert.match(ok.stdout, /^\(c\) references: /m);
    assert.match(ok.stdout, /^OK /m);
    assert.equal(JSON.parse(readFileSync(json, 'utf8')).ok, true);

    addToLayout(theme(roots.repositoryRoot, 'Magento_Shop/layout/default.xml'), '<referenceBlock name="hyperion.does.not.exist" remove="true"/>');
    const bad = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /^DEFECT \(c\) .*hyperion\.does\.not\.exist/m);

    const empty = mkdtempSync(join(tmpdir(), 'contract-empty-'));
    t.after(() => rmSync(empty, { recursive: true, force: true }));
    mkdirSync(join(empty, 'vendor'));
    const none = spawnSync(process.execPath, [SCRIPT, empty, roots.repositoryRoot, '--allowlist', ALLOWLIST], { encoding: 'utf8' });
    assert.equal(none.status, 1);
    assert.match(none.stdout, /FAILED no module registration found/);

    assert.equal(spawnSync(process.execPath, [SCRIPT, roots.magentoRoot], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [SCRIPT, roots.magentoRoot, roots.magentoRoot], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync(process.execPath, [...args, '--allowlist', join(empty, 'missing.json')], { encoding: 'utf8' }).status, 2);
});
