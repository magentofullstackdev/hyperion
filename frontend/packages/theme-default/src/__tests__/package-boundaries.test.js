// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// The theme ships without the checkout package: code both need (payment SDK
// loaders, the API version reader) lives in the shared package. No theme
// source may import the checkout, by package name or by a path into it.
// The scaffolds under bin/templates/ are not theme code: they are the files
// of a new extension, which imports the checkout's testing kit.
import { describe, test, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = /\.(?:[cm]?js|ts)$/;
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])([^'"]+)\1/g;

function sources(dir) {
    const found = [];
    for (const name of readdirSync(dir)) {
        if (name === 'node_modules') continue;
        const path = join(dir, name);
        if (statSync(path).isDirectory()) found.push(...sources(path));
        else if (SOURCE.test(name)) found.push(path);
    }
    return found;
}

function crossesIntoCheckout(specifier) {
    return specifier.startsWith('@magentofullstackdev/hyperion-checkout') || /(?:^|\/)module-checkout(?:\/|$)/.test(specifier);
}

describe('package boundaries', () => {
    test('no theme source imports the checkout package', () => {
        const offenders = [];
        for (const dir of ['src', 'vite.config.ts'].map((name) => join(packageDir, name))) {
            let files;
            try {
                files = statSync(dir).isDirectory() ? sources(dir) : [dir];
            } catch {
                continue;
            }
            for (const file of files) {
                const text = readFileSync(file, 'utf8');
                for (const match of text.matchAll(SPECIFIER)) {
                    if (crossesIntoCheckout(match[2])) offenders.push(`${relative(packageDir, file)}: ${match[2]}`);
                }
            }
        }
        expect(offenders).toEqual([]);
    });

    test('the guard recognizes both forms of a checkout import', () => {
        expect(crossesIntoCheckout('@magentofullstackdev/hyperion-checkout/extension-api')).toBe(true);
        expect(crossesIntoCheckout('../../../module-checkout/src/api/client.ts')).toBe(true);
        expect(crossesIntoCheckout('@magentofullstackdev/hyperion-shared/payments/failure')).toBe(false);
    });
});
