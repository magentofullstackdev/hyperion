// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Custom Elements Manifest of the theme components.
 *
 * Runs `@custom-elements-manifest/analyzer` on the component modules the
 * theme package names in `custom-elements-manifest.config.mjs` and returns a
 * manifest that only depends on the sources: modules, declarations, members,
 * attributes, events, slots, parts and CSS properties sorted by name, module
 * paths relative to the package, no time stamp. The Vite plugin
 * (`plugin.ts`) writes it into the theme `web/`, `write-package.mjs` writes
 * the package copies, and the component reference (`render-docs.mjs`) reads
 * it, so all three always describe the same thing.
 *
 * The components do not call `customElements.define()`: each
 * `src/js/components/hyperion-<name>.js` registers its classes through
 * `hyperion.define()` (lib/registry.js), and the theme entry registers
 * `<hyperion-confirm>`. The tag of each class is read from those modules
 * (`readRegistrations()`), never from a list kept by hand.
 *
 * Left out of the manifest: members whose name starts with `_` or `#`,
 * private and protected members, and the lifecycle methods of
 * `HTMLElement` and Lit, which are no part of a component's API.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { globSync } from 'glob';
import { create, ts } from '@custom-elements-manifest/analyzer';
import { litPlugin } from '@custom-elements-manifest/analyzer/src/features/framework-plugins/lit/lit.js';

/** File name of the analyzer configuration inside the theme package. */
export const CONFIG_FILE = 'custom-elements-manifest.config.mjs';

/** Registration modules, relative to the theme package. */
export const REGISTRATION_GLOB = 'src/js/components/hyperion-*.js';

/** The theme entry, which registers `<hyperion-confirm>` itself. */
export const ENTRY_MODULE = 'src/js/entry.js';

/** Lifecycle and framework members that are no part of a component's API. */
const LIFECYCLE = new Set([
    'adoptedCallback',
    'attributeChangedCallback',
    'connectedCallback',
    'constructor',
    'createRenderRoot',
    'disconnectedCallback',
    'firstUpdated',
    'formAssociatedCallback',
    'formDisabledCallback',
    'formResetCallback',
    'formStateRestoreCallback',
    'getUpdateComplete',
    'observedAttributes',
    'performUpdate',
    'properties',
    'render',
    'requestUpdate',
    'scheduleUpdate',
    'shadowRootOptions',
    'shouldUpdate',
    'styles',
    'update',
    'updated',
    'willUpdate',
]);

/** A custom element name. */
const TAG_NAME = /^[a-z][a-z0-9._]*-[a-z0-9._-]*$/;

const toPosix = (path) => path.split(sep).join('/');

const byName = (a, b) => {
    const left = `${a?.name ?? ''}`;
    const right = `${b?.name ?? ''}`;
    if (left !== right) return left < right ? -1 : 1;
    const leftKey = `${a?.kind ?? ''}:${a?.static ? 1 : 0}`;
    const rightKey = `${b?.kind ?? ''}:${b?.static ? 1 : 0}`;
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
};

/**
 * Whether a class member belongs to the public API of the component.
 *
 * @param {{name?: string, privacy?: string}} member
 * @returns {boolean}
 */
export function isPublicMember(member) {
    const name = member?.name ?? '';
    if (!name || name.startsWith('_') || name.startsWith('#')) return false;
    if (member.privacy === 'private' || member.privacy === 'protected') return false;
    return !LIFECYCLE.has(name);
}

/**
 * The text of every `@example` tag of a JSDoc comment, dedented, without the
 * comment markers. An example ends at the next line that starts with a tag.
 *
 * @param {string} comment the raw comment, `/**` to `*\/`
 * @returns {string[]}
 */
export function extractExamples(comment) {
    const lines = comment
        .replace(/^\s*\/\*\*/, '')
        .replace(/\*\/\s*$/, '')
        .split('\n')
        .map((line) => line.replace(/^\s*\* ?/, '').replace(/\s+$/, ''));
    const examples = [];
    let current = null;
    for (const line of lines) {
        const tag = /^@(\w+)\s?(.*)$/.exec(line);
        if (tag) {
            if (current) examples.push(current);
            current = tag[1] === 'example' ? (tag[2] ? [tag[2]] : []) : null;
            continue;
        }
        if (current) current.push(line);
    }
    if (current) examples.push(current);
    return examples
        .map((body) => {
            while (body.length && body[0].trim() === '') body.shift();
            while (body.length && body[body.length - 1].trim() === '') body.pop();
            const indent = Math.min(...body.filter((line) => line.trim()).map((line) => /^ */.exec(line)[0].length));
            return body.map((line) => line.slice(Number.isFinite(indent) ? indent : 0)).join('\n');
        })
        .filter((text) => text !== '');
}

/**
 * The names of the events a module creates with a literal name:
 * `new CustomEvent('name', ...)`.
 *
 * @param {string} source
 * @returns {Set<string>}
 */
export function dispatchedEventNames(source) {
    return new Set([...source.matchAll(/new\s+CustomEvent\(\s*(['"`])([^'"`$]+)\1/g)].map((match) => match[2]));
}

/**
 * The tag -> class pairs one module registers.
 *
 * Two forms are read: a call `define(<tag>, <Class>)` whose tag is a string
 * literal or a `const` holding one, and a `[<tag>, <Class>]` pair of an array
 * literal (the modules that register several tags loop over such a list). The
 * class must be imported, which gives the module that declares it.
 *
 * @param {string} file path of the module relative to `packageDir`, POSIX separators
 * @param {string} source
 * @param {string} packageDir
 * @returns {Array<{tag: string, className: string, module: string, registeredIn: string}>}
 */
export function parseRegistrations(file, source, packageDir) {
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.ES2022, true);
    const imports = new Map();
    const strings = new Map();
    const found = [];

    const visitDeclarations = (node) => {
        if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
            const from = toPosix(relative(packageDir, resolve(packageDir, dirname(file), node.moduleSpecifier.text)));
            const bindings = node.importClause?.namedBindings;
            if (bindings && ts.isNamedImports(bindings)) {
                for (const element of bindings.elements) {
                    imports.set(element.name.text, { className: (element.propertyName ?? element.name).text, module: from });
                }
            }
        }
        if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isStringLiteral(node.initializer)) {
            strings.set(node.name.text, node.initializer.text);
        }
        ts.forEachChild(node, visitDeclarations);
    };
    visitDeclarations(sourceFile);

    const tagOf = (node) => {
        if (!node) return null;
        if (ts.isStringLiteral(node)) return node.text;
        if (ts.isIdentifier(node)) return strings.get(node.text) ?? null;
        return null;
    };
    const record = (tagNode, classNode) => {
        const tag = tagOf(tagNode);
        if (!tag || !TAG_NAME.test(tag) || !classNode || !ts.isIdentifier(classNode)) return;
        const imported = imports.get(classNode.text);
        if (!imported) return;
        found.push({ tag, className: imported.className, module: imported.module, registeredIn: file });
    };
    const visitCalls = (node) => {
        if (ts.isCallExpression(node) && node.arguments.length === 2) {
            const callee = node.expression;
            const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
            if (name === 'define') record(node.arguments[0], node.arguments[1]);
        }
        if (ts.isArrayLiteralExpression(node) && node.elements.length === 2) {
            record(node.elements[0], node.elements[1]);
        }
        ts.forEachChild(node, visitCalls);
    };
    visitCalls(sourceFile);

    const unique = new Map();
    for (const entry of found) unique.set(`${entry.tag}\n${entry.className}\n${entry.module}`, entry);
    return [...unique.values()];
}

/**
 * The names of a class's `static properties` entries declared with
 * `state: true` and with `attribute: false`.
 *
 * @param {import('typescript').ClassDeclaration} node
 * @returns {{state: Set<string>, attributeFalse: Set<string>}}
 */
export function readReactiveOptions(node) {
    const state = new Set();
    const attributeFalse = new Set();
    for (const member of node.members ?? []) {
        const isStatic = member.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword);
        if (!isStatic || !member.name || member.name.getText() !== 'properties') continue;
        let object = null;
        if (ts.isPropertyDeclaration(member)) object = member.initializer;
        if (ts.isGetAccessorDeclaration(member)) {
            const returned = member.body?.statements?.find(ts.isReturnStatement);
            object = returned?.expression ?? null;
        }
        if (!object || !ts.isObjectLiteralExpression(object)) continue;
        for (const property of object.properties) {
            if (!ts.isPropertyAssignment(property) || !ts.isObjectLiteralExpression(property.initializer)) continue;
            const name = property.name.getText().replace(/^['"]|['"]$/g, '');
            for (const option of property.initializer.properties) {
                if (!ts.isPropertyAssignment(option)) continue;
                const key = option.name.getText();
                const value = option.initializer.kind;
                if (key === 'state' && value === ts.SyntaxKind.TrueKeyword) state.add(name);
                if (key === 'attribute' && value === ts.SyntaxKind.FalseKeyword) attributeFalse.add(name);
            }
        }
    }
    return { state, attributeFalse };
}

/**
 * Every registration of the theme: the registration modules first, the
 * entry after them, one record per tag (the first module that registers a
 * tag is the one the manifest names). Two classes for one tag fail.
 *
 * @param {string} packageDir
 * @returns {Array<{tag: string, className: string, module: string, registeredIn: string}>}
 */
export function readRegistrations(packageDir) {
    const files = [...globSync(REGISTRATION_GLOB, { cwd: packageDir, posix: true }).sort(), ENTRY_MODULE];
    const byTag = new Map();
    for (const file of files) {
        for (const entry of parseRegistrations(file, readFileSync(join(packageDir, file), 'utf8'), packageDir)) {
            const known = byTag.get(entry.tag);
            if (known && (known.className !== entry.className || known.module !== entry.module)) {
                throw new Error(`<${entry.tag}> is registered with ${known.className} (${known.module}) and ${entry.className} (${entry.module})`);
            }
            if (!known) byTag.set(entry.tag, entry);
        }
    }
    return [...byTag.values()].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
}

/**
 * Analyzer plugins of the theme: examples, tag names from the registration
 * modules, public members only, and the deterministic order.
 *
 * @param {{packageDir: string}} options
 * @returns {Array<object>}
 */
export function hyperionCemPlugins({ packageDir }) {
    // Per class (`<module path>#<class name>`): the reactive properties that
    // are no attribute (`attribute: false`) and the ones that are internal
    // state (`state: true`). The Lit plugin of the analyzer turns both into
    // attributes.
    const nonAttributes = new Map();
    const keyOf = (path, name) => `${toPosix(path)}#${name}`;
    return [
        {
            name: 'hyperion-reactive-options',
            analyzePhase({ node, moduleDoc }) {
                if (!ts.isClassDeclaration(node) || !node.name) return;
                const found = readReactiveOptions(node);
                if (found.attributeFalse.size || found.state.size) {
                    nonAttributes.set(keyOf(moduleDoc.path, node.name.text), found);
                }
            },
        },
        {
            name: 'hyperion-examples',
            analyzePhase({ node, moduleDoc }) {
                if (!ts.isClassDeclaration(node) || !node.name) return;
                const declaration = moduleDoc.declarations?.find((item) => item.name === node.name.text);
                if (!declaration) return;
                const examples = (node.jsDoc ?? []).flatMap((doc) => extractExamples(doc.getFullText()));
                if (examples.length) declaration.examples = examples;
            },
        },
        {
            name: 'hyperion-registrations',
            packageLinkPhase({ customElementsManifest }) {
                for (const entry of readRegistrations(packageDir)) {
                    const classModule = customElementsManifest.modules.find((module) => module.path === entry.module);
                    const declaration = classModule?.declarations?.find((item) => item.kind === 'class' && item.name === entry.className);
                    if (!declaration) {
                        throw new Error(`<${entry.tag}>: ${entry.registeredIn} registers ${entry.className}, which ${entry.module} does not export`);
                    }
                    declaration.tagName = entry.tag;
                    declaration.customElement = true;
                    const definingModule = customElementsManifest.modules.find((module) => module.path === entry.registeredIn) ?? classModule;
                    definingModule.exports = definingModule.exports ?? [];
                    definingModule.exports.push({
                        kind: 'custom-element-definition',
                        name: entry.tag,
                        declaration: { name: entry.className, module: entry.module },
                    });
                }
            },
        },
        {
            name: 'hyperion-order',
            packageLinkPhase({ customElementsManifest }) {
                const manifest = customElementsManifest;
                for (const module of manifest.modules) {
                    module.path = toPosix(module.path);
                    let literal = null;
                    const literalEvents = () => (literal ??= dispatchedEventNames(readFileSync(join(packageDir, module.path), 'utf8')));
                    for (const declaration of module.declarations ?? []) {
                        // Lit reactive state (`state: true`) is neither an
                        // attribute nor public API; `attribute: false` keeps
                        // the property and drops the attribute.
                        const options = nonAttributes.get(keyOf(module.path, declaration.name));
                        const noAttribute = (name) => Boolean(options && (options.state.has(name) || options.attributeFalse.has(name)));
                        if (Array.isArray(declaration.attributes)) {
                            declaration.attributes = declaration.attributes.filter((attribute) => attribute.name
                                && !attribute.name.startsWith('_')
                                && !noAttribute(attribute.fieldName ?? attribute.name));
                        }
                        if (Array.isArray(declaration.members) && options) {
                            declaration.members = declaration.members.filter((member) => !options.state.has(member.name));
                            for (const member of declaration.members) {
                                if (options.attributeFalse.has(member.name)) delete member.attribute;
                            }
                        }
                        // The analyzer names an event after the first argument of
                        // `new CustomEvent()`, also when that is a variable or an
                        // expression: such a name is kept only when the JSDoc
                        // describes it (`@fires`) or when the module dispatches it
                        // by its literal name.
                        if (Array.isArray(declaration.events)) {
                            declaration.events = declaration.events.filter((event) => event.name
                                && (event.description || literalEvents().has(event.name)));
                        }
                        if (Array.isArray(declaration.members)) {
                            declaration.members = declaration.members.filter(isPublicMember).sort(byName);
                        }
                        for (const list of ['attributes', 'events', 'slots', 'cssParts', 'cssProperties', 'cssStates']) {
                            if (Array.isArray(declaration[list])) declaration[list].sort(byName);
                        }
                        // An attribute whose field is not public (a private field
                        // reflected to an attribute) keeps its name, not the field.
                        for (const attribute of declaration.attributes ?? []) {
                            if (attribute.fieldName && !declaration.members?.some((member) => member.name === attribute.fieldName)) {
                                delete attribute.fieldName;
                            }
                        }
                    }
                    module.declarations?.sort(byName);
                    module.exports?.sort(byName);
                }
                manifest.modules.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
            },
        },
    ];
}

/**
 * Loads the analyzer configuration of a package.
 *
 * @param {string} packageDir
 * @returns {Promise<{globs: string[], exclude?: string[], litelement?: boolean, plugins?: Array<object>}>}
 */
export async function loadConfig(packageDir) {
    const module = await import(pathToFileURL(join(packageDir, CONFIG_FILE)).href);
    return module.default;
}

/**
 * The manifest of a package, built from its analyzer configuration.
 *
 * @param {{packageDir: string, config?: object}} options
 * @returns {Promise<object>}
 */
export async function createManifest({ packageDir, config }) {
    const settings = config ?? (await loadConfig(packageDir));
    const files = globSync(settings.globs, { cwd: packageDir, ignore: settings.exclude ?? [], posix: true, nodir: true })
        .sort();
    const modules = files.map((file) => ts.createSourceFile(file, readFileSync(join(packageDir, file), 'utf8'), ts.ScriptTarget.ES2015, true));
    const plugins = [...(settings.litelement ? litPlugin() : []), ...(settings.plugins ?? [])];
    return create({ modules, plugins, context: { dev: false, thirdPartyCEMs: [] } });
}

/**
 * The JSON text of a manifest or custom data file: two spaces, trailing newline.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function serialize(value) {
    return `${JSON.stringify(value, null, 2)}\n`;
}

/**
 * The custom element declarations of a manifest, sorted by tag.
 *
 * @param {{modules: Array<{path: string, declarations?: Array<object>}>}} manifest
 * @returns {Array<object & {tagName: string, modulePath: string}>}
 */
export function customElements(manifest) {
    return manifest.modules
        .flatMap((module) => (module.declarations ?? [])
            .filter((declaration) => declaration.customElement && declaration.tagName)
            .map((declaration) => ({ ...declaration, modulePath: module.path })))
        .sort((a, b) => (a.tagName < b.tagName ? -1 : a.tagName > b.tagName ? 1 : 0));
}

/** Where the generated component reference lives, for the custom data links. */
export const REFERENCE_URL = 'https://github.com/magentofullstackdev/hyperion/blob/main/docs/components.md';

/**
 * The VS Code HTML custom data of a manifest: one entry per tag with its
 * attributes, so the editor completes and describes them in `.phtml` files.
 *
 * @param {object} manifest
 * @returns {{version: number, tags: Array<object>}}
 */
export function toVsCodeCustomData(manifest) {
    const tags = customElements(manifest).map((element) => {
        const description = [element.summary, element.description].filter(Boolean).join('\n\n');
        const tag = { name: element.tagName };
        if (description) tag.description = { kind: 'markdown', value: description };
        tag.attributes = (element.attributes ?? []).map((attribute) => {
            const entry = { name: attribute.name };
            if (attribute.description) entry.description = { kind: 'markdown', value: attribute.description };
            if (attribute.type?.text === 'boolean') entry.valueSet = 'v';
            return entry;
        });
        tag.references = [{ name: 'Hyperion component reference', url: `${REFERENCE_URL}#${element.tagName}` }];
        return tag;
    });
    return { version: 1.1, tags };
}
