// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Documentation gate of the components: the Custom Elements Manifest built
// from the sources (frontend/build/cem/manifest.mjs) must describe every
// element the theme registers. The tags, the observed attributes and the
// dispatched events are read here independently of the analyzer: the tags
// from the registration modules and the loader maps of the entry, the
// attributes from the classes themselves, the events from the class source.
import { describe, test, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createManifest, customElements as manifestElements } from '../../../../build/cem/manifest.mjs';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const componentsDir = resolve(packageDir, 'src/js/components');
const entrySource = readFileSync(resolve(packageDir, 'src/js/entry.js'), 'utf8');
const classModules = import.meta.glob(['../js/components/*.js', '!../js/components/hyperion-*.js']);

/** Every `'hyperion-...'` string literal of the registration modules. */
function registeredTags() {
    const tags = new Set();
    for (const file of readdirSync(componentsDir).filter((name) => /^hyperion-.+\.js$/.test(name))) {
        const source = readFileSync(resolve(componentsDir, file), 'utf8');
        for (const match of source.matchAll(/(['"])(hyperion-[a-z0-9-]+)\1/g)) tags.add(match[2]);
    }
    for (const match of entrySource.matchAll(/\bdefine\(\s*(['"])(hyperion-[a-z0-9-]+)\1/g)) tags.add(match[2]);
    return tags;
}

/** The element names in the selector keys of the entry's loader maps. */
function loaderMapTags() {
    const tags = new Set();
    for (const map of ['EAGER', 'ON_PRESENCE', 'ON_INTENT']) {
        const start = entrySource.indexOf(`const ${map} = {`);
        if (start === -1) throw new Error(`loader map ${map} not found in entry.js`);
        const body = entrySource.slice(start, entrySource.indexOf('\n};', start));
        for (const key of body.matchAll(/^\s*(['"])(.+?)\1\s*:/gm)) {
            for (const selector of key[2].split(',')) {
                const name = selector.trim();
                if (/^hyperion-[a-z0-9-]+$/.test(name)) tags.add(name);
            }
        }
    }
    return tags;
}

/**
 * The event names a class dispatches, as far as its source shows: the
 * string literals of the first argument of `new CustomEvent()` inside the
 * class body (both branches of a condition), and, when that argument is a
 * parameter of the method, the literal first arguments of the calls of that
 * method on `this`.
 */
function dispatchedEvents(source, className) {
    const file = ts.createSourceFile('module.js', source, ts.ScriptTarget.ES2022, true);
    let declaration = null;
    file.forEachChild((node) => {
        if (ts.isClassDeclaration(node) && node.name?.text === className) declaration = node;
    });
    if (!declaration) throw new Error(`class ${className} not found`);
    const names = new Set();
    const forwarded = new Set();
    const literals = (node) => {
        const found = [];
        const visit = (child) => {
            if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) found.push(child.text);
            ts.forEachChild(child, visit);
        };
        visit(node);
        return found;
    };
    const visit = (node) => {
        if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'CustomEvent' && node.arguments?.length) {
            const first = node.arguments[0];
            literals(first).forEach((name) => names.add(name));
            if (ts.isIdentifier(first)) {
                let method = node.parent;
                while (method && !ts.isMethodDeclaration(method)) method = method.parent;
                if (method?.parameters.some((parameter) => parameter.name.getText() === first.text)) forwarded.add(method.name.getText());
            }
        }
        ts.forEachChild(node, visit);
    };
    visit(declaration);
    const calls = (node) => {
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
            && node.expression.expression.kind === ts.SyntaxKind.ThisKeyword
            && forwarded.has(node.expression.name.text) && node.arguments.length
            && ts.isStringLiteral(node.arguments[0])) {
            names.add(node.arguments[0].text);
        }
        ts.forEachChild(node, calls);
    };
    calls(declaration);
    return names;
}

let elements = [];
const byTag = (tag) => elements.find((element) => element.tagName === tag);

beforeAll(async () => {
    elements = manifestElements(await createManifest({ packageDir }));
}, 30_000);

describe('custom elements manifest', () => {
    test('has an entry for every tag the registration modules or the entry register', () => {
        const missing = [...registeredTags()].filter((tag) => !byTag(tag));
        expect(missing).toEqual([]);
        expect(registeredTags().size).toBeGreaterThan(30);
    });

    test('has an entry for every element named in the loader maps of the entry', () => {
        const missing = [...loaderMapTags()].filter((tag) => !byTag(tag));
        expect(missing).toEqual([]);
        expect(loaderMapTags().size).toBeGreaterThan(30);
    });

    test('gives every element a summary', () => {
        expect(elements.filter((element) => !element.summary?.trim()).map((element) => element.tagName)).toEqual([]);
    });

    test('gives every element an example', () => {
        expect(elements.filter((element) => !element.examples?.length).map((element) => element.tagName)).toEqual([]);
    });

    test('describes every attribute the element observes', async () => {
        const undocumented = [];
        for (const element of elements) {
            const load = classModules[`../js/components/${element.modulePath.replace(/^.*\//, '')}`];
            expect(load, element.modulePath).toBeTypeOf('function');
            const cls = (await load())[element.name];
            expect(cls, `${element.name} exported by ${element.modulePath}`).toBeTypeOf('function');
            for (const attribute of cls.observedAttributes ?? []) {
                const documented = element.attributes?.find((entry) => entry.name === attribute);
                if (!documented?.description?.trim()) undocumented.push(`${element.tagName} ${attribute}`);
            }
        }
        expect(undocumented).toEqual([]);
    });

    test('describes every event the class dispatches', () => {
        const undocumented = [];
        for (const element of elements) {
            const source = readFileSync(resolve(packageDir, element.modulePath), 'utf8');
            for (const name of dispatchedEvents(source, element.name)) {
                const documented = element.events?.find((entry) => entry.name === name);
                if (!documented?.description?.trim()) undocumented.push(`${element.tagName} ${name}`);
            }
        }
        expect(undocumented).toEqual([]);
    });

    test('gives every element its slots or a light DOM contract', () => {
        const silent = elements.filter((element) => !element.slots?.length && !/Light DOM/i.test(element.description ?? ''));
        expect(silent.map((element) => element.tagName)).toEqual([]);
    });
});

describe('dispatchedEvents', () => {
    test('reads literal names, both branches of a condition and names forwarded by a helper', () => {
        const source = `
            function outside() { document.dispatchEvent(new CustomEvent('not-the-class')); }
            class Probe {
                a() { this.dispatchEvent(new CustomEvent('one')); }
                b(open) { this.dispatchEvent(new CustomEvent(open ? 'two-open' : 'two-close')); }
                _signal(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
                c() { this._signal('three'); this._other('ignored'); }
            }`;
        expect([...dispatchedEvents(source, 'Probe')].sort()).toEqual(['one', 'three', 'two-close', 'two-open']);
    });
});
