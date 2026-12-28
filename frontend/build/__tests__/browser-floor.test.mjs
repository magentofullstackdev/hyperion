// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The oldest browser that can read the committed scripts
 * (docs/compatibility.md, "Declared requirements"). A construct a browser
 * does not know stops the whole file: one `static {}` block in the chunk of
 * the payment host leaves the checkout of an older Safari without its
 * payment forms. TypeScript class fields become such blocks when the build
 * target allows them, and a dependency can bring its own.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformWithEsbuild } from 'vite';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const FLOOR = 'safari15.4';
const ASSETS = {
    theme: 'app/design/frontend/Magentofullstackdev/hyperion/web/assets',
    checkout: 'app/code/Magentofullstackdev/HyperionCheckout/view/frontend/web/assets',
};

/** Whether the browser knows every construct of the script: esbuild then has nothing to rewrite for it. */
async function readable(code, browser = FLOOR) {
    const print = async (target) => {
        const options = { target, format: 'esm', minify: true, sourcemap: false, logLevel: 'silent' };
        return (await transformWithEsbuild(code, 'chunk.js', options)).code;
    };
    return (await print(browser)) === (await print('esnext'));
}

describe('syntax of the built scripts', () => {
    it('tells a construct the browser does not know', async () => {
        assert.equal(await readable('export class A { static #n = 1; static read() { return A.#n; } }'), true);
        assert.equal(await readable('export class A { static { this.n = 1; } }'), false);
        assert.equal(await readable('export class A { static { this.n = 1; } }', 'safari16.4'), true);
    });

    for (const [name, directory] of Object.entries(ASSETS)) {
        it(`${name}: every script can be read by ${FLOOR}`, async () => {
            const files = readdirSync(join(REPO, directory)).filter((file) => file.endsWith('.js'));
            assert.ok(files.length > 10, `only ${files.length} scripts in ${directory}`);
            const refused = [];
            for (const file of files) {
                if (!(await readable(readFileSync(join(REPO, directory, file), 'utf8')))) refused.push(file);
            }
            assert.deepEqual(refused, []);
        });
    }
});
