// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * `hyperion override` copies a template of the parent into a child theme and
 * records which version and which content it copied; `hyperion diff` shows
 * what separates the copy from the template the installed parent ships now.
 */
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { HYPERION_VERSION, fail, writeFiles } from './cli.js';
import { unifiedDiff } from './diff.js';
import { findParentTemplate, parentThemeDir, parentVersion, parseTemplateId, readText, resolveMagentoRoot, resolveTheme, sha256 } from './project.js';

const HEADER = /\/\*\*\n \* Override of [^\n]+\n(?: \*[^\n]*\n)*? \* @hyperion-parent-hash [0-9a-f]{64}\n \*\/\n/;

/**
 * The copy of a parent template with its origin. The comment goes inside
 * the template's opening PHP block, so nothing is printed; a template that
 * starts with markup gets a PHP block of its own (PHP drops the line feed
 * after its closing tag).
 */
export function withHeader(content, { id, version }) {
    const header = [
        '/**',
        ` * Override of ${id}.`,
        ' * "hyperion diff" compares it with the installed parent, "hyperion doctor"',
        ' * reports it when the parent changed: raise both values after a merge.',
        ' *',
        ` * @hyperion-parent-version ${version}`,
        ` * @hyperion-parent-hash ${sha256(content)}`,
        ' */',
        '',
    ].join('\n');
    return content.startsWith('<?php\n') ? `<?php\n${header}${content.slice(6)}` : `<?php\n${header}?>\n${content}`;
}

/** The template without the comment `withHeader()` added. */
export function withoutHeader(content) {
    const match = HEADER.exec(content);
    if (!match) return content;
    const rest = content.slice(0, match.index) + content.slice(match.index + match[0].length);
    return rest.startsWith('<?php\n?>\n') ? rest.slice(9) : rest;
}

/** The parent hash an override records, null when it records none. */
export function recordedHash(content) {
    return /@hyperion-parent-hash ([0-9a-f]{64})/.exec(content)?.[1] ?? null;
}

function locate(args) {
    const template = parseTemplateId(args.positional[0]);
    const root = resolveMagentoRoot(args.options['magento-root']);
    if (!parentThemeDir(root)) fail(`the Hyperion theme is not installed in ${root}.`);
    const theme = resolveTheme(args.options.theme, root);
    const id = `${template.module}::${template.path}`;
    const parent = findParentTemplate(root, template);
    if (!parent) fail(`neither the Hyperion theme nor a Hyperion module ships ${id}.`);
    const target = `${template.module}/templates/${template.path}`;
    return { root, theme, id, parent, target, file: join(theme, target) };
}

export function override(args, { out }) {
    const { root, theme, id, parent, target, file } = locate(args);
    const version = parentVersion(root) ?? HYPERION_VERSION;
    writeFiles(theme, { [target]: withHeader(readText(parent), { id, version }) }, { force: args.options.force });
    out(`Copied ${relative(root, parent)}\n    to ${relative(root, file)} (parent ${version})\n`);
    out('Flush the cache (bin/magento cache:flush) and rebuild the theme when the copy gets classes of its own.\n');
}

export function diff(args, { out, err }) {
    const { root, id, parent, file } = locate(args);
    if (!existsSync(file)) fail(`${file} does not exist: create it with "hyperion override ${id}".`);
    const parentText = readText(parent);
    const childText = readText(file);
    const hash = recordedHash(childText);
    if (hash && hash !== sha256(parentText)) {
        err(`The parent template changed since this copy was made (now ${parentVersion(root) ?? 'unknown version'}).\n`);
    }
    out(unifiedDiff(parentText, withoutHeader(childText), { from: relative(root, parent), to: relative(root, file) })
        || `${id}: no difference from the parent.\n`);
}
