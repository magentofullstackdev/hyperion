// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Tests of build/size-check.mjs on a small build tree written into a
 * temporary directory: the two manifests, their entry files and a budget.
 */
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { limitOf } from '../size-check.mjs';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'size-check.mjs');
const THEME_WEB = 'app/design/frontend/Magentofullstackdev/hyperion/web';
const CHECKOUT_WEB = 'app/code/Magentofullstackdev/HyperionCheckout/view/frontend/web';

const created = [];
after(() => {
    for (const dir of created) rmSync(dir, { recursive: true, force: true });
});

function write(root, file, content) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
}

/** Incompressible content: its gzip size grows with its length. */
const noise = (length) => randomBytes(length).toString('base64').slice(0, length);
const gz = (root, file) => gzipSync(readFileSync(join(root, file)), { level: 9 }).length;

function tree() {
    const root = mkdtempSync(join(tmpdir(), 'hyperion-size-'));
    created.push(root);
    write(root, `${THEME_WEB}/manifest.json`, JSON.stringify({
        'src/js/entry.js': { file: 'assets/entry.abc.js', isEntry: true, css: ['assets/entry.abc.css'] },
        'src/css/source/critical.css': { file: 'assets/critical.abc.css', isEntry: true },
        htmx: { file: 'assets/htmx.abc.js', name: 'htmx' },
    }));
    write(root, `${THEME_WEB}/assets/entry.abc.js`, noise(2000));
    write(root, `${THEME_WEB}/assets/entry.abc.css`, noise(1000));
    write(root, `${CHECKOUT_WEB}/.vite/manifest.json`, JSON.stringify({
        'src/main.ts': { file: 'assets/checkout-abc.js', isEntry: true, css: ['assets/checkout-abc.css'] },
        '_checkout-app-abc.js': { file: 'assets/checkout-app-abc.js' },
    }));
    write(root, `${CHECKOUT_WEB}/assets/checkout-abc.js`, noise(3000));
    write(root, `${CHECKOUT_WEB}/assets/checkout-abc.css`, noise(500));
    return root;
}

function run(root, ...args) {
    const result = spawnSync(process.execPath, [SCRIPT, '--root', root, '--budget', join(root, 'budget.json'), ...args], { encoding: 'utf8' });
    return { code: result.status, stdout: result.stdout, stderr: result.stderr, output: result.stdout + result.stderr };
}

describe('size-check', () => {
    it('records the four values with --update, keys sorted, and then passes', () => {
        const root = tree();
        const update = run(root, '--update');
        assert.equal(update.code, 0, update.output);
        const text = readFileSync(join(root, 'budget.json'), 'utf8');
        const budget = JSON.parse(text);
        assert.deepEqual(Object.keys(budget), ['checkout-css', 'checkout-js', 'note', 'theme-entry-css', 'theme-entry-js']);
        assert.equal(budget['theme-entry-js'], gz(root, `${THEME_WEB}/assets/entry.abc.js`));
        assert.equal(budget['theme-entry-css'], gz(root, `${THEME_WEB}/assets/entry.abc.css`));
        assert.equal(budget['checkout-js'], gz(root, `${CHECKOUT_WEB}/assets/checkout-abc.js`));
        assert.equal(budget['checkout-css'], gz(root, `${CHECKOUT_WEB}/assets/checkout-abc.css`));
        assert.ok(text.endsWith('}\n'));
        const check = run(root);
        assert.equal(check.code, 0, check.output);
        assert.match(check.stdout, /bundle\s+current\s+budget\s+limit\s+delta/);
        assert.match(check.stdout, /theme-entry-js\s+\d+\s+\d+\s+\d+\s+\+0 B \(\+0\.0%\)/);
    });

    it('passes a growth within 5 percent and fails one above', () => {
        const root = tree();
        run(root, '--update');
        const budgetPath = join(root, 'budget.json');
        const budget = JSON.parse(readFileSync(budgetPath, 'utf8'));
        const recorded = budget['checkout-js'];

        budget['checkout-js'] = Math.ceil(recorded / 1.04);
        writeFileSync(budgetPath, JSON.stringify(budget));
        assert.equal(run(root).code, 0, 'a 4 percent growth passes');

        budget['checkout-js'] = Math.floor(recorded / 1.06);
        writeFileSync(budgetPath, JSON.stringify(budget));
        const over = run(root);
        assert.equal(over.code, 1);
        assert.match(over.stderr, new RegExp(`checkout-js: ${recorded} B gzip is over the limit ${limitOf(budget['checkout-js'])} B`));
        assert.match(over.stderr, /assets\/checkout-abc\.js/);
    });

    it('fails when a bundle has no recorded value', () => {
        const root = tree();
        run(root, '--update');
        const budgetPath = join(root, 'budget.json');
        const budget = JSON.parse(readFileSync(budgetPath, 'utf8'));
        delete budget['theme-entry-css'];
        writeFileSync(budgetPath, JSON.stringify(budget));
        const result = run(root);
        assert.equal(result.code, 1);
        assert.match(result.stderr, /theme-entry-css: no recorded value/);
    });

    it('fails with a clear message without a build', () => {
        const root = mkdtempSync(join(tmpdir(), 'hyperion-size-empty-'));
        created.push(root);
        const result = run(root);
        assert.equal(result.code, 1);
        assert.match(result.stderr, /manifest\.json not found \(run pnpm -r build first\)/);
    });
});
