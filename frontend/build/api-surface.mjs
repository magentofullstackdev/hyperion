#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/*
 * Extracts the public surface of the suite from its sources and compares it
 * with the committed snapshot `docs/api-surface.json`, so a removal, a rename
 * or an incompatible change of something a store or an extension relies on
 * cannot go unnoticed.
 *
 * The snapshot holds one object per surface class: its stability `level` and
 * a sorted list of `entries`. An entry is `key` or `key = value`. A key that
 * is gone is a removal, a key whose value differs is a change (both fail the
 * check), a new key is an addition (reported, never a failure).
 *
 * Every list is derived from the code. What no rule below reaches is
 * Internal and stays out. The document carries no date, no absolute path and
 * no tool version: the same tree gives the same bytes on every machine.
 *
 * It only reads the repository (Node and the TypeScript of the workspace);
 * PHP and XML are read by the small parsers of this file. A source an older
 * checkout does not have gives an empty list and one line on standard error.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isDir, isEntryPoint, isFile, walkFiles } from './upstream-drift.mjs';

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const SNAPSHOT = 'docs/api-surface.json';
export const MODULES = 'app/code/Magentofullstackdev';
export const THEME = 'app/design/frontend/Magentofullstackdev/hyperion';
const PACKAGES = 'frontend/packages';
const CHECKOUT = `${PACKAGES}/module-checkout`;
const THEME_PACKAGE = `${PACKAGES}/theme-default`;
const VCL = `${MODULES}/HyperionCore/etc/varnish/default.vcl`;

/** Configuration rows that only print something: nothing is saved under the path. */
const INFORMATION_ROWS = new Set(['hyperion_checkout/payment/unsupported_methods']);
/** Keys of `checkoutConfig.hyperion` that no contract names. */
const INTERNAL_CONFIG_KEYS = new Set(['checkoutVersion']);
/** Lists the surface itself, the Internal names included, so it promises nothing here. */
const SURFACE_DOCUMENT = 'docs/api-stability.md';

// ---------------------------------------------------------------- helpers

/** Plain code unit order, the same on every machine whatever its locale. */
export const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const unique = (values) => [...new Set(values)].sort(compare);
const collapse = (text) => text.replace(/\s+/g, ' ').trim();

/** The key of an entry (`key` or `key = value`). */
export function entryKey(entry) {
    const at = entry.indexOf(' = ');
    return at === -1 ? entry : entry.slice(0, at);
}

/** Collects entries; two values of one key are joined, so a key is listed once. */
class Entries {
    #values = new Map();

    add(key, value = null) {
        if (!this.#values.has(key)) this.#values.set(key, new Set());
        if (value !== null) this.#values.get(key).add(value === '' ? '(empty)' : value);
        return this;
    }

    toArray() {
        return [...this.#values]
            .map(([key, values]) => (values.size === 0 ? key : `${key} = ${[...values].sort(compare).join(' | ')}`))
            .sort(compare);
    }
}

/** Normalizes the white space of a signature or a type. */
export function normalizeCode(text) {
    return collapse(text)
        .replace(/([([<]) /g, '$1')
        .replace(/ ([)\],;>])/g, (match, sign, offset, whole) => (sign === '>' && whole[offset - 1] === '=' ? match : sign))
        .replace(/,([)\]])/g, '$1');
}

/** Access to one checkout: files are read once, what is missing is reported once. */
export function createContext(root, warn = () => {}) {
    const texts = new Map();
    const lists = new Map();
    const reported = new Set();
    const context = {
        root,
        cache: new Map(),
        note(message) {
            if (!reported.has(message)) {
                reported.add(message);
                warn(message);
            }
        },
        has: (path) => isFile(join(root, path)),
        read(path) {
            if (!texts.has(path)) texts.set(path, readFileSync(join(root, path), 'utf8'));
            return texts.get(path);
        },
        /** The text of a file, or null with one line on standard error. */
        optional(path) {
            if (context.has(path)) return context.read(path);
            context.note(`${path} does not exist, nothing is read from it`);
            return null;
        },
        /** Files below a directory that match, relative to the root of the repository. */
        files(dir, pattern) {
            if (!lists.has(dir)) {
                if (!isDir(join(root, dir))) context.note(`${dir} does not exist, nothing is read from it`);
                const skip = (rel) => /(^|\/)(node_modules|__tests__|Test|\.[^/]+)$/.test(rel);
                lists.set(dir, walkFiles(join(root, dir), skip).map((rel) => `${dir}/${rel}`));
            }
            return lists.get(dir).filter((path) => pattern.test(path));
        },
        /** One computation per context. */
        once(key, compute) {
            if (!context.cache.has(key)) context.cache.set(key, compute());
            return context.cache.get(key);
        },
    };
    return context;
}

// -------------------------------------------------------------------- XML

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name) => {
    if (name[0] !== '#') return ENTITIES[name] ?? whole;
    return String.fromCodePoint(/^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10));
});

/** A tree of `{ name, attrs, children, text }`; enough for the configuration files of a module. */
export function parseXml(source) {
    const root = { name: '', attrs: {}, children: [], text: '' };
    const stack = [root];
    const token = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!\w[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
    for (const [, cdata, closing, opening, attributes, selfClosing, text] of source.matchAll(token)) {
        const parent = stack[stack.length - 1];
        if (cdata !== undefined) parent.text += cdata;
        else if (text !== undefined) parent.text += decode(text);
        else if (closing !== undefined) {
            if (stack.length > 1) stack.pop();
        } else if (opening !== undefined) {
            const attrs = {};
            for (const [, name, double, single] of attributes.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
                attrs[name] = decode(double ?? single);
            }
            const element = { name: opening, attrs, children: [], text: '' };
            parent.children.push(element);
            if (!selfClosing) stack.push(element);
        }
    }
    return root;
}

/** Every element below `node`, in document order, with its ancestors. */
function* descend(node, ancestors = []) {
    for (const child of node.children) {
        yield [child, ancestors];
        yield* descend(child, [...ancestors, child]);
    }
}

const elements = (node, name) => [...descend(node)].filter(([element]) => element.name === name).map(([element]) => element);
const childrenOf = (node, name) => node.children.filter((child) => child.name === name);

function xmlFiles(context, pattern) {
    return context.files(MODULES, pattern).map((path) => ({ path, xml: context.once(`xml:${path}`, () => parseXml(context.read(path))) }));
}

// -------------------------------------------------------------------- PHP

/**
 * Two copies of a PHP or template source with every position kept: `code`
 * without comments, `mask` also without the content of strings and without
 * the text outside of the PHP tags.
 */
export function scanPhp(source) {
    const code = source.split('');
    const mask = source.split('');
    const docblocks = [];
    const blank = (target, from, to) => {
        for (let i = from; i < to && i < target.length; i++) if (target[i] !== '\n') target[i] = ' ';
    };
    const until = (needle, from) => {
        const at = source.indexOf(needle, from);
        return at === -1 ? source.length : at;
    };
    let index = 0;
    let php = false;
    while (index < source.length) {
        if (!php) {
            const open = /<\?(?:php\b|=)/g;
            open.lastIndex = index;
            const found = open.exec(source);
            const end = found ? found.index + found[0].length : source.length;
            blank(mask, index, end);
            index = end;
            php = true;
            continue;
        }
        const char = source[index];
        const pair = source.slice(index, index + 2);
        if (pair === '?>') {
            php = false;
            index += 2;
        } else if (pair === '/*') {
            const end = until('*/', index + 2) + 2;
            if (source[index + 2] === '*') docblocks.push({ start: index, end, text: source.slice(index, end) });
            blank(code, index, end);
            blank(mask, index, end);
            index = end;
        } else if (pair === '//' || (char === '#' && pair !== '#[')) {
            const end = Math.min(until('\n', index), until('?>', index));
            blank(code, index, end);
            blank(mask, index, end);
            index = end;
        } else if (char === "'" || char === '"' || char === '`') {
            let end = index + 1;
            while (end < source.length && source[end] !== char) end += source[end] === '\\' ? 2 : 1;
            blank(mask, index + 1, end);
            index = end + 1;
        } else if (source.startsWith('<<<', index)) {
            const [opening, label] = /^<<<[ \t]*["']?(\w+)["']?/.exec(source.slice(index, index + 200)) ?? [];
            if (label === undefined) {
                index += 3;
                continue;
            }
            const closing = new RegExp(`\\n[ \\t]*${label}\\b`, 'g');
            closing.lastIndex = index + opening.length;
            const end = closing.exec(source)?.index ?? source.length;
            blank(mask, index, end + 1);
            index = end + 1 + label.length;
        } else {
            index++;
        }
    }
    return { source, code: code.join(''), mask: mask.join(''), docblocks };
}

const OPEN = '([{';
const CLOSE = ')]}';

/** Position of the bracket that closes the one at `open`. */
function closing(mask, open) {
    let depth = 0;
    for (let i = open; i < mask.length; i++) {
        if (OPEN.includes(mask[i])) depth++;
        else if (CLOSE.includes(mask[i]) && --depth === 0) return i;
    }
    return mask.length;
}

/** The parts between two positions that a separator outside of any bracket divides. */
function splitTop(scan, from, to, separator = ',') {
    const parts = [];
    let depth = 0;
    let start = from;
    for (let i = from; i <= to; i++) {
        const char = scan.mask[i];
        if (i === to || (depth === 0 && char === separator)) {
            if (scan.code.slice(start, i).trim() !== '') parts.push({ start, end: i, text: scan.code.slice(start, i).trim() });
            start = i + 1;
        } else if (OPEN.includes(char)) depth++;
        else if (CLOSE.includes(char)) depth--;
    }
    return parts;
}

/** Text of a docblock without its markers. */
const docText = (doc) => doc.replace(/^\/\*\*|\*\/$/g, '').replace(/^[ \t]*\*[ \t]?/gm, '');

/** Whether a docblock carries the tag at the start of a line. */
export const hasTag = (doc, tag) => new RegExp(`^\\s*@${tag}\\b`, 'm').test(docText(doc));

/** The `use` lines of a source: short name to fully qualified name. */
function importsOf(scan, end = scan.mask.length) {
    const imports = new Map();
    for (const [, body] of scan.mask.slice(0, end).matchAll(/(?:^|[\n;])[ \t]*use\s+([^;({]+(?:\{[^}]*\})?)\s*;/g)) {
        const [, prefix = '', list] = /^([^{]*\\)?\{?([^}]*)\}?$/.exec(body.trim()) ?? [];
        for (const item of (list ?? '').split(',')) {
            const [name, alias] = `${prefix}${item.trim()}`.split(/\s+as\s+/);
            if (name) imports.set(alias ?? name.split('\\').pop(), name.replace(/^\\/, ''));
        }
    }
    return imports;
}

/** The fully qualified name of a class name as a source writes it. */
function qualify(name, imports, namespace) {
    if (name.startsWith('\\')) return name.slice(1);
    const [head, ...rest] = name.split('\\');
    if (imports.has(head)) return [imports.get(head), ...rest].join('\\');
    return namespace ? `${namespace}\\${name}` : name;
}

/** Name, modifiers, documentation and members of the first type a PHP file declares, or null. */
export function parsePhpType(source, path = '') {
    const scan = scanPhp(source);
    const declaration = /(?:^|[\n;}\]])[ \t]*((?:(?:abstract|final|readonly)\s+)*)(class|interface|trait|enum)\s+(\w+)([^{;]*)\{/.exec(scan.mask);
    if (declaration === null) return null;
    const start = declaration.index + declaration[0].search(/(?:abstract|final|readonly|class|interface|trait|enum)\b/);
    const open = declaration.index + declaration[0].length - 1;
    const namespace = /(?:^|\n)\s*namespace\s+([\w\\]+)/.exec(scan.mask)?.[1] ?? '';
    const imports = importsOf(scan, start);
    const type = {
        path,
        name: namespace ? `${namespace}\\${declaration[3]}` : declaration[3],
        kind: collapse(`${declaration[1]} ${declaration[2]}`),
        parent: null,
        doc: docBefore(scan, start),
        namespace,
        imports,
        scan,
        methods: [],
        constants: [],
        properties: [],
        cases: [],
    };
    const parent = /\bextends\s+([\w\\]+)/.exec(declaration[4]);
    if (parent) type.parent = qualify(parent[1], imports, namespace);
    readMembers(type, open + 1, closing(scan.mask, open));
    return type;
}

/** The docblock right before a position; attributes may stand between the two. */
function docBefore(scan, position) {
    const doc = scan.docblocks.findLast((block) => block.end <= position);
    if (doc === undefined) return '';
    let between = scan.mask.slice(doc.end, position);
    for (let at = between.indexOf('#['); at !== -1; at = between.indexOf('#[')) {
        between = between.slice(0, at) + between.slice(closing(between, at + 1) + 1);
    }
    return between.trim() === '' ? doc.text : '';
}

const MEMBER = /^((?:(?:public|protected|private|static|abstract|final|readonly|var)(?:\([a-z]+\))?\s+)*)(.*)$/s;

function readMembers(type, from, to) {
    const { scan } = type;
    let index = from;
    while (index < to) {
        while (index < to && /\s/.test(scan.mask[index])) index++;
        if (scan.mask.startsWith('#[', index)) {
            index = closing(scan.mask, index + 1) + 1;
            continue;
        }
        if (index >= to) return;
        const start = index;
        let block = -1;
        for (; index < to; index++) {
            const char = scan.mask[index];
            if (char === ';') break;
            if (char === '{') {
                block = index;
                break;
            }
            if (char === '(' || char === '[') index = closing(scan.mask, index);
        }
        const head = { start, end: index };
        const bodyEnd = block === -1 ? index : closing(scan.mask, block);
        index = bodyEnd + 1;
        readMember(type, head, block === -1 ? null : { start: block + 1, end: bodyEnd });
    }
}

function readMember(type, head, body) {
    const { scan } = type;
    const text = scan.code.slice(head.start, head.end);
    const [, modifiers, rest] = MEMBER.exec(text);
    const isPublic = !/\b(?:private|protected)\b(?!\()/.test(modifiers);
    const doc = docBefore(scan, head.start);
    const method = /^function\s*&?\s*(\w+)\s*\(/.exec(rest);
    if (method) {
        const open = scan.mask.indexOf('(', head.start + modifiers.length);
        const parameters = splitTop(scan, open + 1, closing(scan.mask, open)).map((part) => parseParameter(part.text));
        type.methods.push({ name: method[1], isPublic, doc, signature: normalizeCode(text), parameters, body });
        for (const parameter of method[1] === '__construct' ? parameters : []) {
            if (/\bpublic\b/.test(parameter.modifiers)) type.properties.push({ name: parameter.name, isPublic: true, doc: '', type: parameter.type });
        }
        return;
    }
    if (/^const\s/.test(rest)) {
        const at = head.start + modifiers.length + rest.indexOf('const') + 5;
        for (const part of splitTop(scan, at, head.end)) {
            const [, name, value] = /(\w+)\s*=\s*([\s\S]*)$/.exec(part.text) ?? [];
            if (name) type.constants.push({ name, isPublic, doc, value: value.trim(), end: part.end, start: part.end - value.trimEnd().length });
        }
        return;
    }
    if (/^case\s/.test(rest)) {
        type.cases.push(collapse(rest.replace(/^case\s+/, '')));
        return;
    }
    const property = /^([^$=]*)\$(\w+)/.exec(rest);
    if (property) type.properties.push({ name: property[2], isPublic, doc, type: collapse(property[1]) });
}

function parseParameter(text) {
    const [, attributes = '', modifiers = '', type = '', name = ''] = /^((?:#\[[^\]]*\]\s*)*)((?:(?:public|protected|private|readonly|final)(?:\([a-z]+\))?\s+)*)([^$]*?)\s*(?:&\s*)?(?:\.\.\.\s*)?\$(\w+)/.exec(text) ?? [];
    return { attributes, modifiers: modifiers.trim(), type: collapse(type), name };
}

/** Every type the modules ship, by fully qualified name. */
function phpTypes(context) {
    return context.once('php', () => {
        const types = new Map();
        for (const path of context.files(MODULES, /\.php$/)) {
            const type = parsePhpType(context.read(path), path);
            if (type !== null && !types.has(type.name)) types.set(type.name, type);
        }
        return types;
    });
}


const unquote = (literal) => (literal[0] === "'" ? literal.slice(1, -1).replace(/\\(['\\])/g, '$1') : literal.slice(1, -1));

/** The value of a constant expression: strings, their concatenation, class constants and `X::class`; else null. */
function evaluatePhp(expression, type, types, depth = 0) {
    const text = expression.trim();
    if (depth > 5) return null;
    const scan = scanPhp(`<?php ${text}`);
    const parts = splitTop(scan, 6, scan.mask.length, '.');
    if (parts.length > 1) {
        const values = parts.map((part) => evaluatePhp(part.text, type, types, depth + 1));
        return values.includes(null) ? null : values.join('');
    }
    if (/^'(?:[^'\\]|\\.)*'$|^"[^"$\\]*"$/s.test(text)) return unquote(text);
    const [, owner, name] = /^(\\?[\w\\]+)::(\w+)$/.exec(text) ?? [];
    if (owner === undefined) return null;
    const own = owner === 'self' || owner === 'static';
    const qualified = own ? type.name : qualify(owner, type.imports, type.namespace);
    if (name === 'class') return qualified;
    const target = own ? type : types.get(qualified);
    const constant = target?.constants.find((candidate) => candidate.name === name);
    return constant ? evaluatePhp(constant.value, target, types, depth + 1) : null;
}

/** The strings of a constant array (`self::KNOWN_KEYS`). */
function constantStrings(expression, type, types) {
    const [, owner, name] = /^(\\?[\w\\]+)::(\w+)$/.exec(expression.trim()) ?? [];
    if (owner === undefined) return [];
    const target = owner === 'self' || owner === 'static' ? type : types.get(qualify(owner, type.imports, type.namespace));
    const constant = target?.constants.find((candidate) => candidate.name === name);
    if (!constant?.value.startsWith('[')) return [];
    const scan = scanPhp(`<?php ${constant.value}`);
    return splitTop(scan, 7, closing(scan.mask, 6)).map((part) => evaluatePhp(part.text, target, types)).filter((value) => value !== null);
}

/** Calls of a function or method inside a range: the texts of their arguments. */
function* callsOf(scan, name, from = 0, to = scan.mask.length) {
    const pattern = new RegExp(`(?<![\\w$])${name}\\s*\\(`, 'g');
    pattern.lastIndex = from;
    for (let match = pattern.exec(scan.mask); match !== null && match.index < to; match = pattern.exec(scan.mask)) {
        const open = match.index + match[0].length - 1;
        yield { index: match.index, args: splitTop(scan, open + 1, closing(scan.mask, open)) };
    }
}

// ------------------------------------------------- 1. PHP types with @api

/** The public methods whose own docblock carries `@api`; the tag of a constructor is about its arguments. */
const taggedMethods = (type) => type.methods.filter((method) => method.isPublic && method.name !== '__construct' && hasTag(method.doc, 'api'));

/**
 * Types whose class docblock carries `@api`: kind, public methods, constants
 * and properties, without what is tagged `@internal` and the methods the
 * framework calls (`_resetState`). Of any other type, only the public methods
 * that carry the tag themselves.
 */
export function phpApi(context) {
    const entries = new Entries();
    for (const type of phpTypes(context).values()) {
        if (!hasTag(type.doc, 'api')) {
            for (const method of taggedMethods(type)) entries.add(`${type.name}::${method.name}`, method.signature);
            continue;
        }
        const listed = (member) => member.isPublic && !hasTag(member.doc, 'internal');
        entries.add(type.name, type.kind);
        for (const method of type.methods.filter(listed)) {
            if (!method.name.startsWith('_')) entries.add(`${type.name}::${method.name}`, method.signature);
        }
        for (const constant of type.constants.filter(listed)) entries.add(`${type.name}::${constant.name}`, normalizeCode(constant.value));
        for (const property of type.properties.filter(listed)) entries.add(`${type.name}::$${property.name}`, property.type || 'mixed');
        for (const name of type.cases) entries.add(`${type.name}::${name.split(' = ')[0]}`, `case ${name}`);
    }
    return entries.toArray();
}

// ---------------------------------------- 2. view models templates ask for

const templates = (context) => [
    ...context.files(THEME, /\/templates\/.+\.phtml$/),
    ...context.files(MODULES, /\/view\/frontend\/templates\/.+\.phtml$/),
];

/** The classes the shipped templates pass to `$viewModels->require()` and `->optional()`. */
export function requestedViewModels(context) {
    const names = new Set();
    for (const path of [...context.files(THEME, /\.phtml$/), ...context.files(MODULES, /\.phtml$/)]) {
        const scan = scanPhp(context.read(path));
        const imports = importsOf(scan);
        const call = /\$\w*[vV]iewModels\s*(?:\?->|->)\s*(?:require|optional)\s*\(\s*([^)]*?)\s*\)/g;
        for (const [, argument] of scan.code.matchAll(call)) {
            // A template may keep the class name in a variable, to test that the class exists first.
            const expression = argument.startsWith('$')
                ? new RegExp(`\\${argument}\\s*=\\s*([^;]+);`).exec(scan.code)?.[1].trim() ?? ''
                : argument;
            const [, literal, name] = /^(?:'([^']+)'|(\\?[\w\\]+)::class)$/.exec(expression) ?? [];
            if (literal !== undefined) names.add(literal.replaceAll('\\\\', '\\').replace(/^\\/, ''));
            else if (name !== undefined) names.add(qualify(name, imports, ''));
            else context.note(`${path}: the view model ${argument} is not a class name`);
        }
    }
    return unique(names);
}

/** The requested view models with `@api` on the class or on at least one method. */
export function viewModels(context) {
    const types = phpTypes(context);
    return requestedViewModels(context).filter((name) => {
        const type = types.get(name);
        return type !== undefined && (hasTag(type.doc, 'api') || taggedMethods(type).length > 0);
    });
}

/** View models templates ask for that carry no `@api` at all: Internal. */
export function internalViewModels(context) {
    const listed = new Set(viewModels(context));
    return requestedViewModels(context).filter((name) => !listed.has(name));
}

// ------------------------------------------------------------ 3. DI pools

/** Array arguments the shipped `di.xml` files fill: `Type::$argument` to the scopes and the item values. */
function filledArguments(context) {
    return context.once('di', () => {
        const filled = new Map();
        for (const { path, xml } of xmlFiles(context, /\/etc\/(?:\w+\/)?di\.xml$/)) {
            for (const type of childrenOf(xml.children.find((child) => child.name === 'config') ?? xml, 'type')) {
                for (const argument of childrenOf(type, 'arguments').flatMap((list) => childrenOf(list, 'argument'))) {
                    const items = childrenOf(argument, 'item');
                    if (argument.attrs['xsi:type'] !== 'array' || items.length === 0) continue;
                    const key = `${type.attrs.name.replace(/^\\/, '')}::$${argument.attrs.name}`;
                    if (!filled.has(key)) filled.set(key, { scopes: new Set(), values: [] });
                    filled.get(key).scopes.add(path.slice(path.indexOf('/etc/') + 1));
                    filled.get(key).values.push(...items.map((item) => item.text.trim()));
                }
            }
        }
        return filled;
    });
}

/** Whether a docblock presents the argument as the place where extensions add items. */
function documentsArgument(doc, name) {
    return new RegExp(`\`${name}\`(?:\\s+\\w+)?\\s+argument\\b|<argument\\s+name="${name}"`).test(collapse(docText(doc)));
}

/**
 * The item keys a pool accepts. The checkout pools hand a constant list to
 * `EntryRules::ignoreUnknownKeys()` (a fifth argument names a nested part,
 * labeled after its constant); the other pools are read for the keys they
 * take from an item. An argument the pool passes on to a collaborator is
 * validated there.
 */
function acceptedKeys(type, constructor, argument, types) {
    const { scan } = type;
    const passed = new RegExp(`\\$this->(\\w+)->\\w+\\(\\s*\\$this->${argument}\\s*\\)`).exec(scan.mask);
    if (passed) {
        const collaborator = constructor.parameters.find((parameter) => parameter.name === passed[1]);
        const target = collaborator && types.get(qualify(collaborator.type.replace(/^\?/, ''), type.imports, type.namespace));
        return target ? validatedKeys(target, types) : new Map();
    }
    const validated = validatedKeys(type, types);
    if (validated.size > 0) return validated;
    const keys = new Set();
    for (const { body } of type.methods) {
        if (body === null || !new RegExp(`\\bforeach\\s*\\(\\s*\\$(?:this->)?${argument}\\b`).test(scan.mask.slice(body.start, body.end))) continue;
        for (const [, key] of scan.code.slice(body.start, body.end).matchAll(/\$\w+\[\s*'([a-z][a-z0-9_]*)'\s*\]/g)) keys.add(key);
    }
    return keys.size > 0 ? new Map([['keys', keys]]) : new Map();
}

function validatedKeys(type, types) {
    const keys = new Map();
    for (const { args } of callsOf(type.scan, 'ignoreUnknownKeys')) {
        const list = args[3]?.text ?? '';
        const part = /::(\w+)_KEYS$/.exec(list)?.[1].toLowerCase().replaceAll('_', ' ');
        const label = args.length > 4 && part ? `${part} keys` : 'keys';
        const values = constantStrings(list, type, types);
        if (values.length > 0) keys.set(label, new Set([...(keys.get(label) ?? []), ...values]));
    }
    return keys;
}

/** The array arguments of public types and constructors: the pools, and the arguments nothing presents as one. */
export function poolArguments(context) {
    const types = phpTypes(context);
    const filled = filledArguments(context);
    const pools = [];
    const unclassified = [];
    for (const type of types.values()) {
        const constructor = type.methods.find((method) => method.name === '__construct');
        if (constructor === undefined || !(hasTag(type.doc, 'api') || hasTag(constructor.doc, 'api'))) continue;
        for (const parameter of constructor.parameters.filter(({ type: hint }) => /^\??array$/.test(hint))) {
            const key = `${type.name}::$${parameter.name}`;
            const documented = documentsArgument(type.doc, parameter.name) || documentsArgument(constructor.doc, parameter.name);
            if (!filled.has(key) && !documented) {
                unclassified.push(key);
                continue;
            }
            pools.push({ key, scopes: unique(filled.get(key)?.scopes ?? []), keys: acceptedKeys(type, constructor, parameter.name, types) });
        }
    }
    return { pools, unclassified: unclassified.sort(compare) };
}

export function diPools(context) {
    const entries = new Entries();
    const { pools, unclassified } = poolArguments(context);
    // `$data` is the data array every block of the framework takes.
    for (const key of unclassified.filter((name) => !name.endsWith('::$data'))) {
        context.note(`${key} is an array argument of a public type that nothing presents as a pool, it is not listed`);
    }
    for (const { key, scopes, keys } of pools) {
        const lists = [...keys].sort(([a], [b]) => (a === 'keys' ? -1 : b === 'keys' ? 1 : compare(a, b)));
        entries.add(key, [
            `scopes: ${scopes.join(', ') || 'none'}`,
            ...lists.map(([label, names]) => `${label}: ${unique(names).join(', ')}`),
        ].join('; '));
    }
    return entries.toArray();
}

// -------------------------------------------------------------- 4. events

/** The `hyperion_*` events the modules dispatch, by their literal name or their constant. */
export function events(context) {
    const types = phpTypes(context);
    const entries = new Entries();
    for (const type of types.values()) {
        for (const { index, args } of callsOf(type.scan, 'dispatch')) {
            if (!/->\s*$/.test(type.scan.mask.slice(0, index)) || args.length === 0) continue;
            const name = evaluatePhp(args[0].text, type, types);
            if (name?.startsWith('hyperion_')) entries.add(name);
        }
    }
    return entries.toArray();
}

// -------------------------------------------------------------- 5. layout

function layouts(context) {
    return context.once('layout', () => [
        ...context.files(MODULES, /\/view\/(?:frontend|base)\/(?:page_)?layout\/.+\.xml$/),
        ...context.files(THEME, /\/(?:page_)?layout\/.+\.xml$/),
    ].map((path) => ({ path, xml: parseXml(context.read(path)) })));
}

/** The documentation as one text, without the document that describes the surface itself. */
function documentation(context) {
    return context.once('docs', () => context.files('docs', /\.md$/)
        .filter((path) => path !== SURFACE_DOCUMENT)
        .map((path) => context.read(path))
        .join('\n'));
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text, name) => new RegExp(`(?<![\\w.-])${escapeRegExp(name)}(?![\\w-]|\\.\\w)`).test(text);

/** One section of a Markdown document: from its heading to the next one of the same or a higher level. */
export function markdownSection(text, heading) {
    const lines = text.split('\n');
    const start = lines.findIndex((line) => /^#+ /.test(line) && line.replace(/^#+ /, '').trim() === heading);
    if (start === -1) return '';
    const level = /^#+/.exec(lines[start])[0].length;
    let fenced = false;
    const end = lines.findIndex((line, index) => {
        if (index <= start) return false;
        if (line.startsWith('```')) fenced = !fenced;
        return !fenced && /^#+ /.test(line) && /^#+/.exec(line)[0].length <= level;
    });
    return lines.slice(start, end === -1 ? undefined : end).join('\n');
}

/** Core names the table of the storefront containers promises to extensions. */
export function promisedCoreNames(context) {
    const names = new Set();
    const text = context.optional('docs/extensions.md');
    if (text === null) return [];
    for (const line of markdownSection(text, 'Storefront containers').split('\n')) {
        const cell = /^\|([^|]+)\|/.exec(line)?.[1] ?? '';
        for (const [, name] of cell.matchAll(/`([a-z][\w.-]*)`/g)) {
            if (!name.startsWith('hyperion.')) names.add(name);
        }
    }
    if (names.size === 0) context.note('docs/extensions.md: no core name found in the table of the storefront containers');
    return unique(names);
}

/** Containers of the suite that no document names: Internal. */
export function undocumentedContainers(context) {
    return [...declaredNames(context)].filter(([name, kinds]) => kinds.has('container') && !mentions(documentation(context), name))
        .map(([name]) => name).sort(compare);
}

function declaredNames(context) {
    return context.once('names', () => {
        const names = new Map();
        for (const { xml } of layouts(context)) {
            for (const [element] of descend(xml)) {
                if ((element.name !== 'block' && element.name !== 'container') || !element.attrs.name?.startsWith('hyperion.')) continue;
                if (!names.has(element.attrs.name)) names.set(element.attrs.name, new Set());
                names.get(element.attrs.name).add(element.name);
            }
        }
        return names;
    });
}

export function layout(context) {
    const entries = new Entries();
    for (const { path } of layouts(context)) {
        const handle = /\/layout\/(?:.+\/)?(hyperion_\w+)\.xml$/.exec(path);
        if (handle) entries.add(handle[1], 'handle');
    }
    const internal = new Set(undocumentedContainers(context));
    for (const [name, kinds] of declaredNames(context)) {
        if (!internal.has(name)) kinds.forEach((kind) => entries.add(name, kind));
    }
    for (const name of promisedCoreNames(context)) {
        // The value changes when a shipped layout removes the name, so the check reports it.
        const removed = layouts(context).filter(({ xml }) => [...descend(xml)]
            .some(([element]) => element.attrs.name === name && element.attrs.remove === 'true')).map(({ path }) => path);
        removed.forEach((path) => context.note(`${path} removes "${name}", a core name docs/extensions.md promises`));
        entries.add(name, removed.length > 0 ? `core, removed by ${unique(removed).join(', ')}` : 'core');
    }
    return entries.toArray();
}

// ----------------------------------------------------------- 6. templates

/**
 * Templates of the theme whose path is not promised: the theme removes the
 * core block that would render them. The files stay for a store layout that
 * brings the block back.
 */
export const INTERNAL_TEMPLATES = [
    'Magento_Catalog/templates/product/view/addtocart.phtml',
    'Magento_Catalog/templates/product/view/description.phtml',
    'Magento_Catalog/templates/product/view/details.phtml',
    'Magento_Checkout/templates/cart/form.phtml',
    'Magento_Checkout/templates/cart/noItems.phtml',
].map((path) => `${THEME}/${path}`);

/** The internal templates the checkout holds; one that is gone is reported, its line above is then stale. */
export function internalTemplates(context) {
    const present = new Set(templates(context));
    return INTERNAL_TEMPLATES.filter((path) => {
        if (present.has(path)) return true;
        context.note(`${path} is listed as an internal template and does not exist`);
        return false;
    });
}

export function templatePaths(context) {
    const internal = new Set(internalTemplates(context));
    return unique(templates(context).filter((path) => !internal.has(path)));
}

// -------------------------------------------------------------- 7. markup

const ATTRIBUTE = /data-hyperion(?:-[a-z0-9]+)+(?![\w-])/g;
const kebab = (key) => `data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
/** Methods whose first argument is an attribute they write. */
const WRITERS = new Set(['setAttribute', 'removeAttribute', 'toggleAttribute']);

/** The syntax trees of the shipped scripts of the packages. */
function scripts(context, dir) {
    return context.once(`scripts:${dir}`, () => context.files(dir, /(?<!\.d)\.[jt]s$/)
        .filter((path) => !/\.test\.[jt]s$/.test(path))
        .map((path) => ({ path, tree: ts.createSourceFile(path, context.read(path), ts.ScriptTarget.Latest, true) })));
}

/** Every node of a syntax tree. */
function* nodes(node) {
    yield node;
    const children = [];
    ts.forEachChild(node, (child) => {
        children.push(child);
    });
    for (const child of children) yield* nodes(child);
}

const isText = (node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node)
    || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);

/**
 * The names a template literal builds from a parameter: with
 * `[data-hyperion-rma-${name}]` inside `_part(name)`, one per literal the
 * scripts pass to `_part()`. A method is looked up in its own file.
 */
function builtNames(head, file, files) {
    const expression = head.parent.templateSpans?.[0]?.expression;
    if (expression === undefined || !ts.isIdentifier(expression)) return [];
    let owner = head.parent;
    while (owner && !(ts.isFunctionLike(owner) && owner.parameters.some((parameter) => parameter.name.getText() === expression.text))) owner = owner.parent;
    if (!owner) return [];
    const name = (owner.name ?? owner.parent.name)?.getText();
    const position = owner.parameters.findIndex((parameter) => parameter.name.getText() === expression.text);
    const found = [];
    for (const { tree } of ts.isMethodDeclaration(owner) ? [file] : files) {
        for (const node of nodes(tree)) {
            if (!ts.isCallExpression(node) || (node.expression.name ?? node.expression).getText() !== name) continue;
            const argument = node.arguments[position];
            if (argument) found.push(...[...nodes(argument)].filter((child) => ts.isStringLiteral(child)).map((child) => child.text));
        }
    }
    return found;
}

/** `data-hyperion-*` attributes and `#hyperion-*` ids a set of scripts reads; what it only prints or sets does not count. */
export function readByScripts(files) {
    const attributes = new Set();
    const ids = new Set();
    for (const file of files) {
        for (const node of nodes(file.tree)) {
            if (isText(node)) {
                const { text } = node;
                for (const [, name] of text.matchAll(/\[(data-hyperion(?:-[a-z0-9]+)+)(?![\w-])/g)) attributes.add(name);
                for (const { 0: match, index } of text.matchAll(/#hyperion(?:-[a-z0-9]+)+(?![\w-])/g)) {
                    if (index + match.length < text.length || !(ts.isTemplateHead(node) || ts.isTemplateMiddle(node))) ids.add(match);
                }
                const call = ts.isCallExpression(node.parent) && node.parent.arguments[0] === node ? (node.parent.expression.name ?? node.parent.expression).getText() : '';
                if (/^data-hyperion(?:-[a-z0-9]+)+$/.test(text) && !WRITERS.has(call)) attributes.add(text);
                if (call === 'getElementById' && /^hyperion-[a-z0-9-]+$/.test(text)) ids.add(`#${text}`);
                const built = ts.isTemplateHead(node) ? /\[(data-hyperion-(?:[a-z0-9]+-)*)$/.exec(text) : null;
                if (built) builtNames(node, file, files).forEach((name) => attributes.add(built[1] + name));
            } else if (ts.isPropertyAccessExpression(node) && /^hyperion[A-Z]/.test(node.name.text) && /\bdataset$/.test(node.expression.getText())) {
                const { parent } = node;
                const written = (ts.isBinaryExpression(parent) && parent.left === node && parent.operatorToken.kind === ts.SyntaxKind.EqualsToken)
                    || ts.isDeleteExpression(parent);
                if (!written) attributes.add(kebab(node.name.text));
            }
        }
    }
    return { attributes, ids };
}

/** Attributes the templates, the PHP renderers and the layout files print. */
function printedAttributes(context) {
    const printed = new Set();
    for (const path of [...templates(context), ...context.files(MODULES, /\.php$/i)]) {
        const markup = scanPhp(context.read(path)).code.replace(/<!--[\s\S]*?-->/g, ' ');
        for (const name of markup.match(ATTRIBUTE) ?? []) printed.add(name);
    }
    for (const { path } of layouts(context)) {
        for (const name of context.read(path).replace(/<!--[\s\S]*?-->/g, ' ').match(ATTRIBUTE) ?? []) printed.add(name);
    }
    return printed;
}

/** Ids of the elements the templates target and an answer replaces: the page must hold them. */
function swapTargets(context) {
    const ids = new Set();
    const types = phpTypes(context);
    for (const path of templates(context)) {
        const { code } = scanPhp(context.read(path));
        const markup = code.replace(/<!--[\s\S]*?-->/g, (comment) => ' '.repeat(comment.length));
        // `href` is left out: an anchor of the page is no target.
        for (const [, id] of markup.matchAll(/\s(?:hx-(?:target|select|select-oob|swap-oob|sync|indicator)|[a-z-]+-target)="[^"]*?(#hyperion(?:-[a-z0-9]+)+)(?![\w-])/g)) ids.add(id);
        for (const { index } of markup.matchAll(/hx-swap-oob=/g)) {
            const tag = markup.slice(0, index).search(/<[a-z][\w-]*(?![\s\S]*<[a-z])/);
            const id = tag === -1 ? null : /\sid="(hyperion-[a-z0-9-]*[a-z0-9])"/.exec(markup.slice(tag, index));
            if (id) ids.add(`#${id[1]}`);
        }
    }
    for (const type of types.values()) {
        for (const [, constant] of type.scan.code.matchAll(/ id="'\s*\.\s*(self::\w+)\s*\.\s*'"[^']*hx-swap-oob/g)) {
            const id = evaluatePhp(constant, type, types);
            if (id?.startsWith('hyperion-')) ids.add(`#${id}`);
        }
    }
    for (const type of types.values()) {
        for (const [, id] of type.scan.code.matchAll(/function get\w*TargetId\(\)[^{]*\{\s*return '(hyperion-[a-z0-9-]+)';/g)) ids.add(`#${id}`);
    }
    for (const { xml } of xmlFiles(context, /\/etc\/(?:\w+\/)?di\.xml$/)) {
        for (const item of elements(xml, 'item')) {
            if (item.attrs.name === 'target_id' && item.text.trim().startsWith('hyperion-')) ids.add(`#${item.text.trim()}`);
        }
    }
    return ids;
}

/** Names a guide mentions only to say that they no longer exist. */
export const RETIRED_NAMES = new Set([
    // The Add to Cart forms show their busy state on the button, without an indicator element.
    '#hyperion-add-to-cart-indicator',
]);

/** Names the documentation states as a contract, as far as something shipped still prints or reads them. */
function promisedMarkup(context, known) {
    const child = context.optional('docs/child-themes.md');
    const extensions = context.optional('docs/extensions.md');
    const text = [
        child === null ? '' : markdownSection(child, 'Markup contracts the parent JavaScript relies on'),
        // Backticked names only: `#hyperion-...` is also the anchor of a link.
        ...(extensions ?? '').match(/`[^`\n]+`/g) ?? [],
    ].join('\n');
    return (text.match(/data-hyperion(?:-[a-z0-9]+)+(?![\w-])|#hyperion(?:-[a-z0-9]+)+(?![\w-])/g) ?? []).filter((name) => {
        if (known.has(name)) return true;
        if (!RETIRED_NAMES.has(name)) context.note(`${name} is named in the documentation and nothing shipped prints it`);
        return false;
    });
}

export function markup(context) {
    const printed = printedAttributes(context);
    const read = [`${THEME_PACKAGE}/src/js`, `${CHECKOUT}/src`, `${PACKAGES}/shared/src`].map((dir) => readByScripts(scripts(context, dir)));
    const names = new Set([...read[0].ids, ...swapTargets(context)]);
    // A script also marks elements for itself and renders some of its markup: only what
    // the server prints is markup an override has to keep.
    for (const { attributes } of read) attributes.forEach((name) => printed.has(name) && names.add(name));
    // A style sheet rule that loses its attribute breaks an override as a script does.
    for (const path of context.files(PACKAGES, /\/src\/.+\.css$/)) {
        for (const [, name] of context.read(path).replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/\[(data-hyperion(?:-[a-z0-9]+)+)(?![\w-])/g)) {
            if (printed.has(name)) names.add(name);
        }
    }
    for (const path of templates(context)) {
        for (const line of context.read(path).match(/querySelector[^\n]*/g) ?? []) (line.match(ATTRIBUTE) ?? []).forEach((name) => names.add(name));
    }
    const ids = templates(context).flatMap((path) => [...context.read(path).matchAll(/\sid="(hyperion-[a-z0-9-]*[a-z0-9])"/g)].map(([, id]) => `#${id}`));
    return unique([...names, ...promisedMarkup(context, new Set([...names, ...printed, ...ids, ...read.flatMap(({ attributes }) => [...attributes])]))]);
}

// ----------------------------------------------------- 8. custom elements

/** Tags with their attributes, documented members, events, slots, parts and custom properties, from the committed manifest. */
export function customElements(context) {
    const entries = new Entries();
    const text = context.optional(`${THEME}/web/custom-elements.json`);
    const declarations = text === null ? [] : JSON.parse(text).modules.flatMap((module) => module.declarations ?? []);
    for (const element of declarations.filter((declaration) => declaration.tagName)) {
        const tag = `<${element.tagName}>`;
        entries.add(tag);
        const typed = (item) => (item.type?.text ? collapse(item.type.text) : null);
        for (const attribute of element.attributes ?? []) entries.add(`${tag} attribute ${attribute.name}`, typed(attribute));
        for (const member of element.members ?? []) {
            if (member.kind === 'field' && member.description && !member.attribute) {
                entries.add(`${tag} property ${member.static ? 'static ' : ''}${member.name}`, typed(member));
            }
            // The description of the element names the methods a page may call.
            if (member.kind === 'method' && !member.static && element.description?.includes(`\`${member.name}(`)) entries.add(`${tag} method ${member.name}()`);
        }
        for (const event of element.events ?? []) entries.add(`${tag} event ${event.name}`);
        for (const slot of element.slots ?? []) entries.add(`${tag} slot ${slot.name || '(default)'}`);
        for (const part of element.cssParts ?? []) entries.add(`${tag} part ${part.name}`);
        for (const property of element.cssProperties ?? []) entries.add(`${tag} css ${property.name}`);
    }
    for (const { tree } of scripts(context, `${THEME_PACKAGE}/src/js`)) {
        for (const node of nodes(tree)) {
            if (!ts.isBinaryExpression(node) || node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) continue;
            const target = node.left.getText();
            if (target === 'window.hyperion' && /\{[^}]*\bdefine\b/.test(node.right.getText())) entries.add('window.hyperion.define');
            // The registry owns the queue; every registration module only creates it when it runs first.
            if (target === 'window.hyperionQueue' && ts.isObjectLiteralExpression(node.right)) entries.add('window.hyperionQueue');
        }
    }
    return entries.toArray();
}

// -------------------------------------------------------------- 9. tokens

/** Names of the design tokens, never their values. */
export function tokens(context) {
    const names = new Set();
    for (const path of context.files(`${PACKAGES}/shared/src/tokens`, /\.css$/)) {
        const css = context.read(path).replace(/\/\*[\s\S]*?\*\//g, ' ');
        for (const [, name] of css.matchAll(/(?:^|[;{\s])(--[a-z0-9-]+)\s*:/g)) names.add(name);
    }
    for (const path of context.files(`${THEME_PACKAGE}/src/css`, /\.css$/)) {
        const css = context.read(path).replace(/\/\*[\s\S]*?\*\//g, ' ');
        for (const [name] of css.matchAll(/(?<![\w-])--hyperion(?:-[a-z0-9]+)+/g)) names.add(name);
    }
    return unique(names);
}

// ------------------------------------------------------------ 10. checkout

/** Source text of a node without its comments, white space normalized. */
function declarationText(node, tree) {
    const text = node.getText(tree);
    const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, text);
    let clean = '';
    for (let token = scanner.scan(); token !== ts.SyntaxKind.EndOfFileToken; token = scanner.scan()) {
        clean += token === ts.SyntaxKind.SingleLineCommentTrivia || token === ts.SyntaxKind.MultiLineCommentTrivia ? ' ' : scanner.getTokenText();
    }
    return normalizeCode(clean).replace(/[;,]$/, '').replace(/^\| /, '');
}

const withoutExport = (text) => text.replace(/^export (?:default )?(?:declare )?/, '');

function memberName(member, tree) {
    if (ts.isConstructSignatureDeclaration(member) || ts.isConstructorDeclaration(member)) return 'new()';
    if (ts.isCallSignatureDeclaration(member)) return '()';
    if (ts.isIndexSignatureDeclaration(member)) return `[${member.parameters.map((parameter) => parameter.getText(tree)).join(', ')}]`;
    const name = member.name.getText(tree);
    return /^['"]/.test(name) ? name.slice(1, -1) : name;
}

/** One entry per exported declaration, and one per member of an interface, a class or an object type. */
export function declarations(source, prefix, entries = new Entries()) {
    const tree = ts.createSourceFile('api.d.ts', source, ts.ScriptTarget.Latest, true);
    const members = (name, list) => {
        for (const member of list) entries.add(`${prefix} ${name}.${memberName(member, tree)}`, declarationText(member, tree));
    };
    for (const statement of tree.statements) {
        if (ts.isExportDeclaration(statement)) {
            const from = statement.moduleSpecifier ? ` from ${statement.moduleSpecifier.getText(tree)}` : '';
            const list = statement.exportClause && ts.isNamedExports(statement.exportClause) ? statement.exportClause.elements : [];
            for (const item of list) entries.add(`${prefix} ${item.name.getText(tree)}`, collapse(`export ${item.propertyName?.getText(tree) ?? ''}${from}`));
            if (list.length === 0) entries.add(`${prefix} *`, collapse(`export${from}`));
            continue;
        }
        if (!(ts.canHaveModifiers(statement) && ts.getModifiers(statement)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword))) continue;
        if (ts.isInterfaceDeclaration(statement) || ts.isClassDeclaration(statement)) {
            const head = declarationText(statement, tree);
            entries.add(`${prefix} ${statement.name.text}`, withoutExport(head.slice(0, head.indexOf('{')).trim()));
            members(statement.name.text, statement.members);
        } else if (ts.isTypeAliasDeclaration(statement) && ts.isTypeLiteralNode(statement.type)) {
            entries.add(`${prefix} ${statement.name.text}`, 'type');
            members(statement.name.text, statement.type.members);
        } else if (ts.isVariableStatement(statement)) {
            const keyword = statement.declarationList.flags & ts.NodeFlags.Const ? 'const' : 'let';
            for (const variable of statement.declarationList.declarations) {
                entries.add(`${prefix} ${variable.name.getText(tree)}`, `${keyword} ${declarationText(variable, tree)}`);
            }
        } else if (statement.name) {
            // An alias names itself in its key: its value is the type alone.
            const text = withoutExport(declarationText(statement, tree));
            entries.add(`${prefix} ${statement.name.text}`, ts.isTypeAliasDeclaration(statement) ? text.replace(/ = \| ?/, ' = ') : text);
        }
    }
    return entries;
}

const EVENT = /^hyperion(?:-(?:payment|shipping|express|vault)|:checkout):[a-z-]+$/;

/** The events the checkout and the theme exchange with extensions, as their scripts name them. */
function extensionEvents(context) {
    const names = new Set();
    for (const dir of [`${CHECKOUT}/src`, `${THEME_PACKAGE}/src/js`]) {
        const files = scripts(context, dir);
        for (const file of files) {
            for (const node of nodes(file.tree)) {
                if (!isText(node)) continue;
                if (ts.isTemplateHead(node)) {
                    if (/^hyperion[a-z:-]*:$/.test(node.text)) builtNames(node, file, files).forEach((name) => names.add(node.text + name));
                } else names.add(node.text);
            }
        }
    }
    return [...names].filter((name) => EVENT.test(name));
}

/** The keys the PHP configuration providers write under `checkoutConfig.hyperion`. */
export function checkoutConfigKeys(context) {
    const keys = new Set();
    const collect = (type, open) => {
        for (const part of splitTop(type.scan, open + 1, closing(type.scan.mask, open))) {
            const key = /^'([^']+)'\s*=>/.exec(part.text);
            if (key) keys.add(key[1]);
        }
    };
    for (const type of phpTypes(context).values()) {
        if (!/\bimplements\b[^{]*\bConfigProviderInterface\b/.test(type.scan.mask)) continue;
        for (const match of type.scan.code.matchAll(/'hyperion'\s*=>\s*(\[|\$(\w+))/g)) {
            if (match[2] === undefined) {
                collect(type, match.index + match[0].length - 1);
                continue;
            }
            for (const assigned of type.scan.code.matchAll(new RegExp(`\\$${match[2]}(?:\\['(\\w+)'\\])?\\s*=\\s*(\\[)?`, 'g'))) {
                if (assigned[1] !== undefined) keys.add(assigned[1]);
                else if (assigned[2] !== undefined) collect(type, assigned.index + assigned[0].length - 1);
            }
        }
    }
    return unique([...keys].filter((key) => !INTERNAL_CONFIG_KEYS.has(key)));
}

export function checkout(context) {
    const entries = new Entries();
    const api = context.optional(`${CHECKOUT}/extension-api.d.ts`);
    if (api !== null) declarations(api, 'extension-api', entries);
    const testing = context.optional(`${CHECKOUT}/testing/index.d.ts`);
    if (testing !== null) declarations(testing, 'testing', entries);
    const version = /\bEXTENSION_API\s*=\s*'([^']+)'/.exec(context.optional(`${CHECKOUT}/src/extension/version.ts`) ?? '');
    if (version) entries.add('extensionApi', version[1]);
    for (const name of extensionEvents(context)) entries.add(`event ${name}`);
    for (const key of checkoutConfigKeys(context)) entries.add(`checkoutConfig.hyperion.${key}`);
    return entries.toArray();
}

// ------------------------------------------------------- 11. configuration

function configurationFields(node, path, entries) {
    for (const child of node.children) {
        if (child.name === 'group') configurationFields(child, [...path, child.attrs.id], entries);
        if (child.name === 'field') {
            const own = childrenOf(child, 'config_path')[0]?.text.trim();
            const key = own || [...path, child.attrs.id].join('/');
            if (!INFORMATION_ROWS.has(key)) entries.add(`field ${key}`);
        }
    }
}

export function configuration(context) {
    const entries = new Entries();
    for (const { xml } of xmlFiles(context, /\/etc\/config\.xml$/)) {
        const scopes = xml.children.find((child) => child.name === 'config')?.children ?? [];
        for (const scope of scopes) {
            for (const [element, ancestors] of descend(scope)) {
                if (element.children.length > 0) continue;
                const path = [...ancestors, element].map((part) => part.name).join('/');
                if (!INFORMATION_ROWS.has(path)) entries.add(scope.name === 'default' ? path : `${scope.name}/${path}`, collapse(element.text));
            }
        }
    }
    for (const { xml } of xmlFiles(context, /\/etc\/adminhtml\/system\.xml$/)) {
        for (const section of elements(xml, 'section')) configurationFields(section, [section.attrs.id], entries);
    }
    for (const { xml } of xmlFiles(context, /\/etc\/acl\.xml$/)) {
        for (const resource of elements(xml, 'resource')) {
            // The resources of core around ours only say where they hang.
            if (resource.attrs.id?.startsWith('Magentofullstackdev_')) entries.add(`acl ${resource.attrs.id}`);
        }
    }
    for (const { xml } of xmlFiles(context, /\/etc\/db_schema\.xml$/)) {
        for (const table of elements(xml, 'table')) {
            entries.add(`table ${table.attrs.name}`);
            for (const { attrs } of childrenOf(table, 'column')) {
                if (attrs.disabled === 'true') continue;
                const size = attrs.length ?? (attrs.precision ? `${attrs.precision},${attrs.scale ?? 0}` : null);
                entries.add(`column ${table.attrs.name}.${attrs.name}`, [
                    `${attrs['xsi:type']}${size === null ? '' : `(${size})`}`,
                    attrs.nullable === 'false' ? 'not null' : 'null',
                ].join(' '));
            }
        }
    }
    for (const { xml } of xmlFiles(context, /\/etc\/extension_attributes\.xml$/)) {
        for (const target of elements(xml, 'extension_attributes')) {
            for (const { attrs } of childrenOf(target, 'attribute')) entries.add(`extension attribute ${target.attrs.for}.${attrs.code}`, attrs.type);
        }
    }
    for (const { xml } of xmlFiles(context, /\/etc\/widget\.xml$/)) {
        for (const widget of elements(xml, 'widget')) {
            entries.add(`widget ${widget.attrs.id}`);
            for (const { attrs } of elements(widget, 'parameter')) entries.add(`widget ${widget.attrs.id} ${attrs.name}`);
        }
    }
    for (const { xml } of xmlFiles(context, /\/etc\/communication\.xml$/)) {
        // The name only: the type of a message is a matter of the publisher and the consumer.
        for (const { attrs } of elements(xml, 'topic')) entries.add(`topic ${attrs.name}`);
    }
    const types = phpTypes(context);
    for (const type of types.values()) {
        if (!type.path.includes('/Setup/')) continue;
        for (const { args } of callsOf(type.scan, 'addAttribute')) {
            const code = args.length > 1 ? evaluatePhp(args[1].text, type, types) : null;
            if (code === null) context.note(`${type.path}: the attribute code ${args[1]?.text ?? ''} cannot be resolved`);
            else entries.add(`attribute ${code}`, evaluatePhp(args[0].text, type, types) ?? args[0].text);
        }
    }
    return entries.toArray();
}

// ---------------------------------------------------------------- 12. HTTP

export function http(context) {
    const entries = new Entries();
    for (const { path, xml } of xmlFiles(context, /\/etc\/frontend\/routes\.xml$/)) {
        if (!elements(xml, 'route').some((route) => route.attrs.frontName === 'hyperion')) continue;
        const module = path.slice(0, path.indexOf('/etc/'));
        for (const file of context.files(MODULES, /\.php$/)) {
            if (!file.startsWith(`${module}/Controller/`) || file.startsWith(`${module}/Controller/Adminhtml/`)) continue;
            const type = parsePhpType(context.read(file), file);
            // A controller that extends one of core answers under the front name of core.
            if (type === null || type.kind.includes('abstract') || /^Magento\\\w+\\Controller\\/.test(type.parent ?? '')) continue;
            const parts = file.slice(`${module}/Controller/`.length, -4).toLowerCase().split('/');
            const action = parts.pop();
            entries.add(`route /hyperion/${parts.join('_') || 'index'}/${action}`);
        }
    }
    for (const [key, { values }] of filledArguments(context)) {
        if (key.endsWith('\\PublicRouteRegistry::$paths')) values.forEach((path) => entries.add(`public ${path}`));
    }
    const vcl = context.optional(VCL);
    const sources = context.files(MODULES, /\.(?:php|phtml)$/).map((path) => scanPhp(context.read(path)).code);
    for (const source of [...sources, (vcl ?? '').replace(/\/\*[\s\S]*?\*\/|(?:#|\/\/).*$/gm, ' ')]) {
        for (const name of source.match(/\bX-(?:Hyperion(?:-[A-Za-z]+)+|Esi)\b/g) ?? []) entries.add(`header ${name}`);
    }
    if (vcl !== null) {
        entries.add('vcl', `sha256:${createHash('sha256').update(readFileSync(join(context.root, VCL))).digest('hex')}`);
        const version = /^#\s*hyperion-vcl-version:\s*(\S+)/m.exec(vcl);
        if (version) entries.add('vcl version', version[1]);
    }
    return entries.toArray();
}

// ------------------------------------------------------------ 13. packages

/** The command table of the `hyperion` CLI: usage and options per command. */
function cliCommands(source, entries) {
    const tree = ts.createSourceFile('hyperion.js', source, ts.ScriptTarget.Latest, true);
    const table = [...nodes(tree)].find((node) => ts.isVariableDeclaration(node) && node.name.getText() === 'COMMANDS')?.initializer;
    for (const command of table && ts.isObjectLiteralExpression(table) ? table.properties : []) {
        const name = memberName(command, tree);
        const property = (key) => command.initializer.properties?.find((candidate) => candidate.name.getText() === key)?.initializer;
        entries.add(`cli hyperion ${name}`, property('usage')?.text ?? null);
        for (const option of property('options')?.elements ?? []) entries.add(`cli hyperion ${name} --${option.text}`);
    }
}

function consoleCommands(context, entries) {
    const types = phpTypes(context);
    for (const type of types.values()) {
        if (!/(?:^|\\)Command$/.test(type.parent ?? '')) continue;
        // The name is set in configure() or handed to the parent constructor.
        const names = [...callsOf(type.scan, 'setName'), ...callsOf(type.scan, 'parent::__construct')]
            .flatMap(({ args }) => (args[0]?.text ?? '').split('??'))
            .map((expression) => evaluatePhp(expression, type, types));
        const name = names.find((candidate) => candidate?.startsWith('hyperion:'));
        if (name === undefined) continue;
        entries.add(`console ${name}`);
        for (const [call, kind] of [['addArgument', 'argument'], ['InputArgument', 'argument'], ['addOption', 'option'], ['InputOption', 'option']]) {
            for (const { args } of callsOf(type.scan, call)) {
                const label = evaluatePhp(args[0]?.text ?? '', type, types);
                if (label === null) continue;
                const mode = args[kind === 'option' ? 2 : 1]?.text.replace(/\b(?:InputOption|InputArgument)::/g, '') ?? 'default';
                const shortcut = kind === 'option' ? evaluatePhp(args[1]?.text ?? '', type, types) : null;
                entries.add(`console ${name} ${kind === 'option' ? `--${label}` : `<${label}>`}`, `${mode}${shortcut ? `, -${shortcut}` : ''}`);
            }
        }
    }
}

export function packages(context) {
    const entries = new Entries();
    for (const path of context.files(PACKAGES, new RegExp(`^${PACKAGES}/[^/]+/package\\.json$`))) {
        const manifest = JSON.parse(context.read(path));
        entries.add(`npm ${manifest.name}`);
        const targets = typeof manifest.exports === 'string' ? { '.': manifest.exports } : manifest.exports ?? {};
        for (const [name, target] of Object.entries(targets)) {
            entries.add(`npm ${manifest.name} exports ${name}`, typeof target === 'string' ? target : JSON.stringify(target));
        }
        const bin = typeof manifest.bin === 'string' ? { [manifest.name.split('/').pop()]: manifest.bin } : manifest.bin ?? {};
        for (const [name, target] of Object.entries(bin)) entries.add(`npm ${manifest.name} bin ${name}`, target);
    }
    const cli = context.optional(`${THEME_PACKAGE}/bin/hyperion.js`);
    if (cli !== null) cliCommands(cli, entries);
    consoleCommands(context, entries);
    return entries.toArray();
}

// ------------------------------------------------------------- 14. e2e CLI

/** The value of a string expression of a script: literals, templates, `+` and the `join()` of a constant list; else null. */
function evaluateScript(node, constants, script) {
    const evaluate = (child) => evaluateScript(child, constants, script);
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isTemplateExpression(node)) {
        const parts = node.templateSpans.map((span) => [evaluate(span.expression), span.literal.text]);
        return parts.some(([value]) => value === null) ? null : node.head.text + parts.flat().join('');
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
        const [left, right] = [evaluate(node.left), evaluate(node.right)];
        return left === null || right === null ? null : left + right;
    }
    if (ts.isIdentifier(node) && constants.has(node.text)) return evaluate(constants.get(node.text));
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        if (/^process\.argv\[1\]/.test(node.getText())) return script;
        if (node.expression.name.text === 'join') {
            const values = evaluateList(node.expression.expression, constants, script);
            return values === null || values.includes(null) ? null : values.join(node.arguments[0]?.text ?? ',');
        }
    }
    return null;
}

/** The strings of an array literal, spreads and `Object.keys()` included; null for anything else. */
function evaluateList(node, constants, script) {
    if (ts.isIdentifier(node) && constants.has(node.text)) return evaluateList(constants.get(node.text), constants, script);
    if (ts.isArrayLiteralExpression(node)) {
        const parts = node.elements.map((child) => (ts.isSpreadElement(child)
            ? evaluateList(child.expression, constants, script)
            : [evaluateScript(child, constants, script)]));
        return parts.includes(null) ? null : parts.flat();
    }
    if (ts.isCallExpression(node) && node.expression.getText() === 'Object.keys' && ts.isIdentifier(node.arguments[0])) {
        const target = constants.get(node.arguments[0].text);
        if (target && ts.isObjectLiteralExpression(target)) return target.properties.map((property) => property.name?.text ?? null);
    }
    return null;
}

/** The arguments a script documents in its header, else the ones its usage message prints. */
export function usageOf(source, script) {
    const header = /^\/\/\s*Usage:\s*(?:node\s+)?(?:\S*\/)?[\w-]+\.mjs[ \t]*(.*)$/m.exec(source);
    if (header) return collapse(header[1]);
    const tree = ts.createSourceFile(script, source, ts.ScriptTarget.Latest, true);
    const all = [...nodes(tree)];
    const constants = new Map(all.filter((node) => ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
        .map((node) => [node.name.text, node.initializer]));
    for (const node of all) {
        if (ts.isPropertyAssignment(node) && node.name.getText() === 'usage') {
            const value = evaluateScript(node.initializer, constants, script);
            if (value !== null) return collapse(value);
        }
        if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node) || ts.isBinaryExpression(node)) {
            const [, args] = /^usage:\s*node\s+\S+\s*(.*)/i.exec(evaluateScript(node, constants, script) ?? '') ?? [];
            if (args !== undefined) return collapse(args);
        }
    }
    return null;
}

export function e2eCli(context) {
    const entries = new Entries();
    for (const path of context.files('frontend/e2e', /^frontend\/e2e\/pw-[\w-]+\.mjs$/)) {
        const script = path.split('/').pop();
        const usage = usageOf(context.read(path), script);
        if (usage === null) context.note(`${path}: no usage line found`);
        entries.add(script, usage);
    }
    return entries.toArray();
}

// ---------------------------------------------------------- the document

const STABLE = 'Stable';

/** Surface class to its level and its extractor. */
export const SURFACES = {
    php_api: { level: STABLE, extract: phpApi },
    view_models: { level: STABLE, extract: viewModels },
    di_pools: { level: STABLE, extract: diPools },
    events: { level: STABLE, extract: events },
    layout: { level: STABLE, extract: layout },
    templates: { level: STABLE, extract: templatePaths },
    markup: { level: STABLE, extract: markup },
    custom_elements: { level: STABLE, extract: customElements },
    tokens: { level: STABLE, extract: tokens },
    checkout: { level: STABLE, extract: checkout },
    configuration: { level: STABLE, extract: configuration },
    http: { level: STABLE, extract: http },
    packages: { level: STABLE, extract: packages },
    e2e_cli: { level: 'Stable in intent', extract: e2eCli },
};

/** The whole surface of the checkout at `root`. */
export function buildSurface(root, warn) {
    const context = createContext(root, warn);
    return Object.fromEntries(Object.keys(SURFACES).sort(compare)
        .map((name) => [name, { level: SURFACES[name].level, entries: SURFACES[name].extract(context) }]));
}

export const serialize = (surface) => `${JSON.stringify(surface, null, 2)}\n`;

/** What separates two documents, per surface class: removed and added entries, changed values. */
export function diff(before, after) {
    const result = { removed: [], changed: [], added: [] };
    for (const surface of unique([...Object.keys(before), ...Object.keys(after)])) {
        const [old, next] = [before[surface], after[surface]];
        if (old && next && old.level !== next.level) result.changed.push({ surface, key: 'level', before: old.level, after: next.level });
        const [olds, nexts] = [old, next].map((side) => new Map((side?.entries ?? []).map((entry) => [entryKey(entry), entry])));
        for (const [key, entry] of olds) {
            if (!nexts.has(key)) result.removed.push({ surface, entry });
            else if (nexts.get(key) !== entry) result.changed.push({ surface, key, before: entry, after: nexts.get(key) });
        }
        for (const [key, entry] of nexts) if (!olds.has(key)) result.added.push({ surface, entry });
    }
    return result;
}

/** The differences as text, grouped by surface class. */
export function formatDiff({ removed, changed, added }) {
    const lines = [];
    for (const surface of unique([...removed, ...changed, ...added].map((item) => item.surface))) {
        const own = (list) => list.filter((item) => item.surface === surface);
        lines.push(`${surface}:`);
        for (const { entry } of own(removed)) lines.push(`  removed  ${entry}`);
        for (const item of own(changed)) lines.push(`  changed  ${item.before}`, `        -> ${item.after}`);
        for (const { entry } of own(added)) lines.push(`  added    ${entry}`);
    }
    return lines.join('\n');
}

/** Command line modes that print one Internal list. */
const LISTS = { 'list-internal-view-models': internalViewModels, 'list-internal-templates': internalTemplates };

/** Reads a snapshot; throws when it is not one or when it lost a surface class. */
export function readSnapshot(file) {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a surface snapshot');
    for (const name of unique([...Object.keys(SURFACES), ...Object.keys(data)])) {
        const surface = data[name];
        if (surface === undefined) throw new Error(`the class "${name}" is missing`);
        if (typeof surface?.level !== 'string') throw new Error(`the class "${name}" has no level`);
        if (!Array.isArray(surface.entries) || surface.entries.some((entry) => typeof entry !== 'string')) throw new Error(`the class "${name}" has no list of entries`);
    }
    return data;
}

// -------------------------------------------------------------------- CLI

export const USAGE = [
    'Usage: node build/api-surface.mjs --write | --check | --out <file> [--root <dir>]',
    '',
    'The public surface of the suite, extracted from its sources.',
    '',
    `  --write       regenerate ${SNAPSHOT} and print the entries it no longer`,
    '                holds and the ones that changed',
    '  --check       compare the sources with the committed snapshot: a removed or',
    '                changed entry fails, an addition is only printed',
    '  --out <file>  write the document to <file> instead of the snapshot',
    '  --root <dir>  another checkout of the repository (default: the one that holds',
    '                this script)',
    '  --list-internal-view-models',
    '                print the view models templates ask for that are not public',
    '  --list-internal-templates',
    '                print the theme templates whose path is not promised',
    '',
    'Exit 0 on success, 1 when the check finds a removed or changed entry, 2 on a',
    'usage error or an unreadable snapshot.',
].join('\n');

function parseArgs(argv) {
    const args = { mode: null, root: DEFAULT_ROOT, out: null, help: false };
    const setMode = (mode) => {
        if (args.mode !== null && args.mode !== mode) throw new Error('Pass one mode only: --write, --check or one of the --list options.');
        args.mode = mode;
    };
    for (let index = 0; index < argv.length; index++) {
        const arg = argv[index];
        if (arg === '--help' || arg === '-h') args.help = true;
        else if (['--write', '--check'].includes(arg) || Object.hasOwn(LISTS, arg.slice(2))) setMode(arg.slice(2));
        else if (arg === '--root' || arg === '--out') {
            const value = argv[++index];
            if (value === undefined || value.startsWith('--')) throw new Error(`Option ${arg} needs a value.`);
            args[arg.slice(2)] = resolve(value);
        } else throw new Error(`Unknown argument ${arg}.`);
    }
    if (args.help) return args;
    if (args.out !== null) {
        if (args.mode === null) args.mode = 'write';
        if (args.mode !== 'write') throw new Error('--out only goes with --write.');
    }
    if (args.mode === null) throw new Error('Nothing to do: pass --write, --check or --out <file>.');
    if (!isDir(args.root)) throw new Error(`No directory at ${args.root}.`);
    return args;
}

function check(root, io) {
    const file = join(root, SNAPSHOT);
    let snapshot;
    try {
        snapshot = readSnapshot(file);
    } catch (error) {
        io.err(`Unreadable snapshot ${file}: ${error.message}`);
        return 2;
    }
    const result = diff(snapshot, buildSurface(root, (message) => io.err(`api-surface: ${message}`)));
    const { removed, changed, added } = result;
    const text = formatDiff(result);
    if (text !== '') io.out(text);
    const summary = `${removed.length} removed, ${changed.length} changed, ${added.length} added`;
    if (removed.length + changed.length > 0) {
        io.out(`FAILED ${summary}: the public surface no longer holds what ${SNAPSHOT} lists`);
        return 1;
    }
    io.out(`OK ${summary}`);
    if (added.length > 0) io.out('Record the additions with: node build/api-surface.mjs --write');
    return 0;
}

/** Prints the removals and changes a new snapshot is about to record; one that cannot be read is replaced all the same. */
function announce(file, surface, io) {
    let snapshot;
    try {
        snapshot = readSnapshot(file);
    } catch (error) {
        io.err(`Unreadable snapshot ${file}, replaced without a comparison: ${error.message}`);
        return;
    }
    const text = formatDiff({ ...diff(snapshot, surface), added: [] });
    if (text !== '') io.out(text);
}

/** Entry point; returns the exit code. */
export function main(argv, io = { out: (text) => process.stdout.write(`${text}\n`), err: (text) => process.stderr.write(`${text}\n`) }) {
    let args;
    try {
        args = parseArgs(argv);
    } catch (error) {
        io.err(`${error.message}\n${USAGE}`);
        return 2;
    }
    if (args.help) {
        io.out(USAGE);
        return 0;
    }
    if (args.mode === 'check') return check(args.root, io);
    const warn = (message) => io.err(`api-surface: ${message}`);
    if (Object.hasOwn(LISTS, args.mode)) {
        LISTS[args.mode](createContext(args.root, warn)).forEach((name) => io.out(name));
        return 0;
    }
    const surface = buildSurface(args.root, warn);
    const file = args.out ?? join(args.root, SNAPSHOT);
    if (args.out === null && isFile(file)) announce(file, surface, io);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, serialize(surface));
    const total = Object.values(surface).reduce((sum, { entries }) => sum + entries.length, 0);
    io.out(`${total} entries in ${Object.keys(surface).length} classes written to ${args.out ?? SNAPSHOT}`);
    return 0;
}

if (isEntryPoint(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
