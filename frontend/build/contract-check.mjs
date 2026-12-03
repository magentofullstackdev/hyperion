#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/*
 * Static contract check of the theme and the Hyperion modules against an
 * installed Magento project. Two checks, both read-only:
 *
 * (b) Every theme override still has an upstream file. A theme template under
 *     `<Vendor_Module>/templates/<rest>` overrides
 *     `view/{frontend,base}/templates/<rest>` of the installed module. A
 *     template without upstream is theme-own when something live references
 *     it as `Vendor_Module::<rest>`: the layout XML or PHP of the theme and the
 *     modules, a module template, or a template that is itself live (an
 *     override, or a theme-own template already reached). A template nothing
 *     reaches is an orphan: a renamed or removed core template the theme
 *     still carries. `layout/*.xml` files are merged handles and need no
 *     upstream; `layout/override/base/*.xml` and `page_layout/override/base/*`
 *     replace an upstream file, which must exist; `page_layout/*.xml` without
 *     upstream is a new page layout.
 * (c) Every `referenceBlock` / `referenceContainer` name in the frontend
 *     layout XML of the theme and the modules is declared (`block`,
 *     `container`, `uiComponent`) by a layout or page layout of an enabled
 *     module, of a Hyperion module or of the theme. The theme has no parent,
 *     so the blank and Luma themes are not part of the merge; a module file
 *     the theme replaces through `override/base/` is not counted either.
 *
 * The theme and the Hyperion modules are read from <repositoryRoot>; the
 * copies Composer installed under `vendor/magentofullstackdev/` are left out
 * of the module map. A theme module directory whose module is not enabled in
 * the project is skipped only when the allowlist names the module (an
 * optional module); otherwise it is a defect, which catches a misspelled
 * directory or a module the platform dropped.
 *
 * Usage: node contract-check.mjs <magentoRoot> <repositoryRoot> [--json <file>] [--allowlist <file>]
 *
 * Exit 0 when both checks pass (warnings allowed), 1 on a defect or when a
 * scan finds nothing (a wrong root), 2 on bad arguments.
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    HYPERION_VENDOR,
    MODULE_DIR,
    buildModuleMap,
    findUpstream,
    isDir,
    isEntryPoint,
    isFile,
    listThemeFiles,
    parseArgs,
    parseRegistration,
    walkFiles,
    writeJson,
} from './upstream-drift.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ALLOWLIST = join(HERE, 'contract-allowlist.json');
export const THEME_PATH = 'app/design/frontend/Magentofullstackdev/hyperion';
export const MODULES_PATH = 'app/code/Magentofullstackdev';

const TEMPLATE_REFERENCE = /\b([A-Z][A-Za-z0-9]*_[A-Za-z0-9]+)::([A-Za-z0-9_./-]+\.phtml)\b/g;
const LAYOUT_TAG = /<(block|container|uiComponent|referenceBlock|referenceContainer)\b([^>]*)>/g;
const NAME_ATTRIBUTE = /\sname\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const DECLARING_TAGS = new Set(['block', 'container', 'uiComponent']);

/** Reads the allowlist: `{ entries: [{ module, reason } | { name, module, reason }] }`. */
export function loadAllowlist(file) {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const modules = new Map();
    const names = new Map();
    for (const entry of entries) {
        if (typeof entry.module !== 'string' || typeof entry.reason !== 'string' || entry.reason.trim() === '') {
            throw new Error(`Allowlist entry ${JSON.stringify(entry)} needs a module and a reason.`);
        }
        if (typeof entry.name === 'string') {
            names.set(entry.name, entry);
        } else {
            modules.set(entry.module, entry);
        }
    }
    return { modules, names };
}

/** Hyperion modules of the repository: name to directory. */
export function repositoryModules(repositoryRoot) {
    const modules = new Map();
    const root = join(repositoryRoot, MODULES_PATH);
    if (!isDir(root)) {
        return modules;
    }
    for (const name of walkFiles(root, (rel) => rel.split('/').length > 2)) {
        if (!name.endsWith('/registration.php')) {
            continue;
        }
        const file = join(root, name);
        for (const registration of parseRegistration(readFileSync(file, 'utf8'))) {
            modules.set(registration.name, dirname(file));
        }
    }
    return modules;
}

/**
 * Enabled modules of the project with the Hyperion modules taken from the
 * repository (they win over a copy of the same name in `app/code`).
 */
export function installedModules(magentoRoot, repositoryRoot) {
    const map = buildModuleMap(magentoRoot, { excludeVendors: [HYPERION_VENDOR] });
    const hyperion = repositoryModules(repositoryRoot);
    for (const [name, dir] of hyperion) {
        map.modules.set(name, dir);
        map.disabled.delete(name);
    }
    return { ...map, hyperion };
}

/** XML comments removed, the line breaks kept so line numbers still match. */
export function stripXmlComments(text) {
    return text.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/[^\n]/g, ''));
}

/**
 * PHP block comments removed. Quoted strings are matched first and kept, so
 * a `/*` inside a string (`'sendfriend/*'`) does not open a comment that
 * would hide the code up to the next `*\/`.
 */
export function stripBlockComments(text) {
    return text.replace(
        /'(?:[^'\\]|\\[\s\S])*'|"(?:[^"\\]|\\[\s\S])*"|\/\*[\s\S]*?\*\//g,
        (match) => (match.startsWith('/*') ? match.replace(/[^\n]/g, '') : match),
    );
}

/** Declared names and referenced names of one layout file. */
export function parseLayout(text) {
    const body = stripXmlComments(text);
    const declared = [];
    const references = [];
    for (const match of body.matchAll(LAYOUT_TAG)) {
        const attribute = NAME_ATTRIBUTE.exec(match[2]);
        if (attribute === null) {
            continue;
        }
        const name = attribute[1] ?? attribute[2];
        const line = body.slice(0, match.index).split('\n').length;
        if (DECLARING_TAGS.has(match[1])) {
            declared.push({ name, line });
        } else {
            references.push({ tag: match[1], name, line });
        }
    }
    return { declared, references };
}

/** `Vendor_Module::path.phtml` strings of a source file, comments removed. */
export function templateReferences(text, extension) {
    let body = text;
    if (extension === 'xml' || extension === 'phtml') {
        body = stripXmlComments(body);
    }
    if (extension === 'php' || extension === 'phtml') {
        body = stripBlockComments(body);
    }
    const found = new Set();
    for (const match of body.matchAll(TEMPLATE_REFERENCE)) {
        found.add(`${match[1]}::${match[2]}`);
    }
    return found;
}

function layoutFiles(moduleDir) {
    const files = [];
    for (const area of ['frontend', 'base']) {
        for (const subdir of ['layout', 'page_layout']) {
            const root = join(moduleDir, 'view', area, subdir);
            for (const rel of walkFiles(root)) {
                if (rel.endsWith('.xml')) {
                    files.push({ file: join(root, rel), subdir, rel });
                }
            }
        }
    }
    return files;
}

function relativeTo(root, file) {
    return file.startsWith(root + '/') ? file.slice(root.length + 1) : file;
}

/**
 * Source files of the repository that can reference a template: the theme
 * (without its build output) and the Hyperion modules (without their tests).
 */
function referenceSources(repositoryRoot) {
    const sources = [];
    const theme = join(repositoryRoot, THEME_PATH);
    for (const rel of walkFiles(theme, (path) => path === 'web' || path === 'media' || path === 'i18n')) {
        sources.push({ file: join(theme, rel), rel: `${THEME_PATH}/${rel}`, theme: rel });
    }
    const modules = join(repositoryRoot, MODULES_PATH);
    for (const rel of walkFiles(modules, (path) => /^[^/]+\/(Test|view\/frontend\/web|view\/adminhtml\/web)$/.test(path))) {
        sources.push({ file: join(modules, rel), rel: `${MODULES_PATH}/${rel}`, theme: null });
    }
    return sources.filter((source) => /\.(xml|phtml|php)$/.test(source.file));
}

/** Check (b): upstream of every theme override, theme-own and orphan templates. */
export function checkOverrides({ repositoryRoot, installed, allowlist }) {
    const theme = join(repositoryRoot, THEME_PATH);
    const { entries, other } = listThemeFiles(theme, { includeHyperion: true });
    const defects = [];
    const skipped = [];
    const absentModules = new Map();
    const counts = {
        files: entries.length,
        templateOverrides: 0,
        themeOwn: 0,
        orphans: 0,
        layoutHandles: 0,
        layoutOverrides: 0,
        pageLayoutOverrides: 0,
        newPageLayouts: 0,
        skipped: 0,
    };
    const templates = new Map();
    for (const entry of entries) {
        const moduleDir = installed.modules.get(entry.module);
        if (moduleDir === undefined) {
            if (!absentModules.has(entry.module)) {
                absentModules.set(entry.module, []);
            }
            absentModules.get(entry.module).push(entry.path);
            continue;
        }
        if (entry.override === 'theme') {
            defects.push({ path: entry.path, problem: 'overrides a parent theme file, but the theme has no parent' });
            continue;
        }
        const upstream = findUpstream(moduleDir, entry.subdir, entry.upstreamRest);
        if (entry.subdir === 'templates') {
            templates.set(`${entry.module}::${entry.rest}`, { entry, upstream });
            continue;
        }
        if (entry.override === 'base') {
            if (upstream === null) {
                defects.push({
                    path: entry.path,
                    problem: `replaces view/{frontend,base}/${entry.subdir}/${entry.upstreamRest} of ${entry.module}, which does not exist`,
                });
            } else if (entry.subdir === 'layout') {
                counts.layoutOverrides++;
            } else {
                counts.pageLayoutOverrides++;
            }
            continue;
        }
        if (entry.subdir === 'layout') {
            counts.layoutHandles++;
        } else if (upstream === null) {
            counts.newPageLayouts++;
        } else {
            counts.pageLayoutOverrides++;
        }
    }
    for (const [module, paths] of absentModules) {
        if (allowlist.modules.has(module)) {
            counts.skipped += paths.length;
            skipped.push({ module, files: paths.length, reason: 'optional module not installed' });
        } else {
            defects.push({
                path: `${module}/`,
                problem: `module ${module} is not installed${installed.disabled.has(module) ? ' (disabled)' : ''} and not on the allowlist: ${paths.length} theme file(s) cannot be checked`,
            });
        }
    }

    // Which templates are reached: a fixpoint over the references of every
    // live source file. Layout XML and PHP are live; a theme template is
    // live when it overrides an upstream file or once it has been reached.
    const sources = referenceSources(repositoryRoot).map((source) => {
        const extension = source.file.split('.').pop();
        const key = themeTemplateKey(source.theme);
        return { ...source, key, refs: templateReferences(readFileSync(source.file, 'utf8'), extension) };
    });
    const reachedBy = new Map();
    const live = (source) => {
        if (source.key === null) {
            return source.theme === null || !absentModules.has(source.theme.split('/')[0]);
        }
        const template = templates.get(source.key);
        return template !== undefined && (template.upstream !== null || reachedBy.has(source.key));
    };
    let grew = true;
    while (grew) {
        grew = false;
        for (const source of sources) {
            if (!live(source)) {
                continue;
            }
            for (const ref of source.refs) {
                if (ref === source.key) {
                    continue;
                }
                if (!reachedBy.has(ref)) {
                    reachedBy.set(ref, new Set());
                    grew = true;
                }
                reachedBy.get(ref).add(source.rel);
            }
        }
    }
    const themeOwn = [];
    for (const [key, { entry, upstream }] of templates) {
        if (upstream !== null) {
            counts.templateOverrides++;
        } else if (reachedBy.has(key)) {
            counts.themeOwn++;
            themeOwn.push({ path: entry.path, referencedBy: [...reachedBy.get(key)].sort() });
        } else {
            counts.orphans++;
            defects.push({
                path: entry.path,
                problem: `no upstream view/{frontend,base}/templates/${entry.rest} in ${entry.module} and nothing references ${key}`,
            });
        }
    }
    themeOwn.sort((x, y) => x.path.localeCompare(y.path));
    return { counts, defects, skipped, themeOwn, notChecked: other };
}

/** `Module::rest` of a theme template path (`Magento_Catalog/templates/x.phtml`), else null. */
function themeTemplateKey(themeRel) {
    if (themeRel === null) {
        return null;
    }
    const parts = themeRel.split('/');
    if (parts.length < 3 || !MODULE_DIR.test(parts[0]) || parts[1] !== 'templates') {
        return null;
    }
    return `${parts[0]}::${parts.slice(2).join('/')}`;
}

/** Check (c): every referenced block or container name is declared. */
export function checkReferences({ repositoryRoot, installed, allowlist, absentModules }) {
    const theme = join(repositoryRoot, THEME_PATH);
    const declared = new Map();
    const declaredByDisabled = new Map();
    const declare = (target, name, where) => {
        if (!target.has(name)) {
            target.set(name, where);
        }
    };

    // Module files the theme replaces through override/base are not merged.
    const replaced = new Set();
    const { entries } = listThemeFiles(theme, { includeHyperion: true });
    for (const entry of entries) {
        if (entry.override === 'base' && entry.subdir !== 'templates') {
            replaced.add(`${entry.module}|${entry.subdir}|${entry.upstreamRest}`);
        }
    }
    let declaringFiles = 0;
    for (const [module, dir] of installed.modules) {
        for (const { file, subdir, rel } of layoutFiles(dir)) {
            if (replaced.has(`${module}|${subdir}|${rel}`)) {
                continue;
            }
            declaringFiles++;
            for (const { name } of parseLayout(readFileSync(file, 'utf8')).declared) {
                declare(declared, name, module);
            }
        }
    }
    for (const [module, dir] of installed.disabled) {
        for (const { file } of layoutFiles(dir)) {
            for (const { name } of parseLayout(readFileSync(file, 'utf8')).declared) {
                declare(declaredByDisabled, name, module);
            }
        }
    }

    // Referencing files: the theme's module layouts and the Hyperion modules' layouts.
    const referencing = [];
    for (const entry of entries) {
        if (entry.subdir === 'templates' || !entry.file.endsWith('.xml')) {
            continue;
        }
        referencing.push({ file: entry.file, rel: `${THEME_PATH}/${entry.path}`, module: entry.module });
    }
    for (const [module, dir] of installed.hyperion) {
        for (const { file } of layoutFiles(dir)) {
            referencing.push({ file, rel: `${MODULES_PATH}/${relativeTo(join(repositoryRoot, MODULES_PATH), file)}`, module });
        }
    }

    const references = [];
    for (const source of referencing) {
        const parsed = parseLayout(readFileSync(source.file, 'utf8'));
        const theme = source.rel.startsWith(THEME_PATH);
        if (theme && installed.modules.has(source.module)) {
            for (const { name } of parsed.declared) {
                declare(declared, name, `theme ${source.module}`);
            }
        }
        for (const reference of parsed.references) {
            references.push({ ...reference, file: source.rel, module: source.module, absentModule: theme && absentModules.has(source.module) });
        }
    }

    const counts = { files: referencing.length, declaringFiles, declaredNames: declared.size, references: references.length, resolved: 0, skipped: 0, unresolved: 0 };
    const defects = [];
    const skipped = [];
    const warnings = [];
    for (const reference of references) {
        const where = `${reference.file}:${reference.line}`;
        if (reference.absentModule) {
            counts.skipped++;
            skipped.push({ name: reference.name, at: where, reason: `theme layout of ${reference.module}, which is not installed` });
            continue;
        }
        if (declared.has(reference.name)) {
            counts.resolved++;
            continue;
        }
        const entry = allowlist.names.get(reference.name);
        if (entry !== undefined && !installed.modules.has(entry.module)) {
            counts.skipped++;
            skipped.push({ name: reference.name, at: where, reason: `optional module not installed (${entry.module})` });
            continue;
        }
        counts.unresolved++;
        let problem = `${reference.tag} name="${reference.name}" is declared by no enabled module, Hyperion module or theme layout`;
        if (declaredByDisabled.has(reference.name)) {
            problem += ` (only by ${declaredByDisabled.get(reference.name)}, which is disabled)`;
        } else if (entry !== undefined) {
            problem += ` (allowlisted for ${entry.module}, which is installed and does not declare it)`;
        }
        defects.push({ path: where, problem });
    }

    // Allowlist entries that no longer do anything.
    const referencedNames = new Set(references.map((reference) => reference.name));
    for (const [name, entry] of allowlist.names) {
        if (!referencedNames.has(name)) {
            warnings.push(`allowlist entry ${name} (${entry.module}) is not needed: no layout references the name`);
        } else if (!installed.modules.has(entry.module) && declared.has(name)) {
            warnings.push(`allowlist entry ${name} (${entry.module}) is not needed: ${declared.get(name)} declares the name`);
        }
    }
    const themeModules = new Set(entries.map((entry) => entry.module));
    const nameModules = new Set([...allowlist.names.values()].map((entry) => entry.module));
    for (const [module] of allowlist.modules) {
        if (!themeModules.has(module) && !nameModules.has(module)) {
            warnings.push(`allowlist entry ${module} is not needed: the theme has no ${module} directory`);
        }
    }
    return { counts, defects, skipped, warnings };
}

/** Both checks over a Magento project and the repository. */
export function contractCheck({ magentoRoot, repositoryRoot, allowlist }) {
    const installed = installedModules(magentoRoot, repositoryRoot);
    const overrides = checkOverrides({ repositoryRoot, installed, allowlist });
    const absentModules = new Set(
        listThemeFiles(join(repositoryRoot, THEME_PATH), { includeHyperion: true }).entries
            .map((entry) => entry.module)
            .filter((module) => !installed.modules.has(module)),
    );
    const references = checkReferences({ repositoryRoot, installed, allowlist, absentModules });
    const fatal = [];
    if (installed.modules.size <= installed.hyperion.size) {
        fatal.push(`no module registration found under ${magentoRoot}/vendor or app/code, wrong Magento root?`);
    }
    if (installed.hyperion.size === 0) {
        fatal.push(`no Hyperion module under ${repositoryRoot}/${MODULES_PATH}, wrong repository root?`);
    }
    if (overrides.counts.files === 0) {
        fatal.push(`no theme module file under ${repositoryRoot}/${THEME_PATH}, wrong repository root?`);
    }
    if (references.counts.references === 0) {
        fatal.push('no referenceBlock or referenceContainer found, nothing was checked');
    }
    return {
        magentoRoot: resolve(magentoRoot),
        repositoryRoot: resolve(repositoryRoot),
        modules: { enabled: installed.modules.size, disabled: [...installed.disabled.keys()].sort(), hyperion: [...installed.hyperion.keys()].sort() },
        overrides,
        references,
        fatal,
        ok: fatal.length === 0 && overrides.defects.length === 0 && references.defects.length === 0,
    };
}

/** Plain text output: one summary line per check, then warnings and defects. */
export function formatResult(result) {
    const lines = [];
    const o = result.overrides.counts;
    const r = result.references.counts;
    lines.push(
        `(b) overrides: ${o.files} theme file(s): ${o.templateOverrides} template override(s) with upstream, ${o.themeOwn} theme-own template(s) referenced, ${o.orphans} orphan(s), ${o.layoutHandles} layout handle(s), ${o.layoutOverrides} layout override(s), ${o.pageLayoutOverrides} page layout override(s), ${o.newPageLayouts} new page layout(s), ${o.skipped} skipped (optional module not installed), ${result.overrides.defects.length} defect(s)`,
    );
    lines.push(
        `(c) references: ${r.references} referenceBlock/referenceContainer in ${r.files} layout file(s) against ${r.declaredNames} declared name(s) from ${r.declaringFiles} module layout file(s): ${r.resolved} resolved, ${r.skipped} skipped (optional module not installed), ${r.unresolved} unresolved`,
    );
    for (const skip of result.overrides.skipped) {
        lines.push(`SKIPPED ${skip.module}/: ${skip.files} file(s), ${skip.reason}`);
    }
    for (const skip of result.references.skipped) {
        lines.push(`SKIPPED ${skip.at} ${skip.name}: ${skip.reason}`);
    }
    for (const warning of result.references.warnings) {
        lines.push(`WARNING ${warning}`);
    }
    if (result.overrides.notChecked.length > 0) {
        lines.push(`NOTE ${result.overrides.notChecked.length} file(s) of theme module directories outside templates, layout and page_layout are not checked`);
    }
    for (const defect of result.overrides.defects) {
        lines.push(`DEFECT (b) ${defect.path}: ${defect.problem}`);
    }
    for (const defect of result.references.defects) {
        lines.push(`DEFECT (c) ${defect.path}: ${defect.problem}`);
    }
    for (const message of result.fatal) {
        lines.push(`FAILED ${message}`);
    }
    const total = result.overrides.defects.length + result.references.defects.length;
    lines.push(result.ok ? 'OK theme overrides and layout references match the installed modules' : `FAILED ${total} defect(s)`);
    return lines.join('\n') + '\n';
}

export const USAGE = [
    'Usage: node contract-check.mjs <magentoRoot> <repositoryRoot> [--json <file>] [--allowlist <file>]',
    '',
    'Checks the theme and the Hyperion modules of <repositoryRoot> against the',
    'modules installed in <magentoRoot> (the directory that holds vendor/):',
    '  (b) every theme template override has an upstream file, every template',
    '      without upstream is referenced (theme-own), override/base files replace',
    '      an existing file;',
    '  (c) every referenceBlock / referenceContainer name of the frontend layout',
    '      XML is declared by an enabled module, a Hyperion module or the theme.',
    '',
    '  --json <file>       also write the result as JSON',
    '  --allowlist <file>  optional modules and names (default: contract-allowlist.json',
    '                      next to this script)',
    '',
    'Exit 0 when both checks pass, 1 on a defect, 2 on bad arguments.',
].join('\n');

export function main(argv) {
    const parsed = parseArgs(argv, ['json', 'allowlist'], { allowlist: DEFAULT_ALLOWLIST });
    if (parsed.help) {
        process.stdout.write(USAGE + '\n');
        return 0;
    }
    const fail = (message) => {
        process.stderr.write(`${message}\n${USAGE}\n`);
        return 2;
    };
    if (parsed.error) {
        return fail(parsed.error);
    }
    if (parsed.positional.length !== 2) {
        return fail('A Magento root and a repository root are required.');
    }
    const [magentoRoot, repositoryRoot] = parsed.positional;
    if (!isDir(join(magentoRoot, 'vendor'))) {
        return fail(`No vendor/ directory in ${magentoRoot}.`);
    }
    if (!isDir(join(repositoryRoot, THEME_PATH))) {
        return fail(`No theme at ${join(repositoryRoot, THEME_PATH)}.`);
    }
    if (!isFile(parsed.flags.allowlist)) {
        return fail(`No allowlist at ${parsed.flags.allowlist}.`);
    }
    let allowlist;
    try {
        allowlist = loadAllowlist(parsed.flags.allowlist);
    } catch (error) {
        return fail(`Unreadable allowlist ${parsed.flags.allowlist}: ${error.message}`);
    }
    const result = contractCheck({ magentoRoot, repositoryRoot, allowlist });
    process.stdout.write(formatResult(result));
    if (parsed.flags.json) {
        writeJson(parsed.flags.json, result);
    }
    return result.ok ? 0 : 1;
}

if (isEntryPoint(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
