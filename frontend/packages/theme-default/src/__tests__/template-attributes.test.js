// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Guard of the attribute separators in the templates. PHP drops ONE newline
// that directly follows a closing tag, so a line that ends in a PHP tag and
// is followed by a line that starts at column 0 with an attribute prints the
// two without anything between them:
//
//     data-a="<?= $a ?>"<?= $b ? ' data-b' : '' ?>
//     data-c="..."
//
// renders `data-bdata-c="..."`, one unknown attribute, and both are lost. An
// indented next line keeps its indent as the separator; a line printed flush
// left does not. The test reads every template the way PHP prints it (tags
// replaced, the newline after a closing tag removed), walks the open tags and
// fails where an attribute name starts directly after a PHP tag that has no
// separator in front of it, or after an echo (its value may end without one).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

/** The repository root (theme-default/src/__tests__ -> five levels up). */
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');

const ROOTS = ['app/design/frontend/Magentofullstackdev/hyperion', 'app/code/Magentofullstackdev'];

/**
 * An echo that is followed by an attribute on purpose: the echoed value ends
 * with its own separator. Keyed by the repository path, each entry is the
 * text that follows the echo tag.
 */
const KEPT = {
    // $imgExtra is empty or a list of attributes, each one closed by a space.
    'app/design/frontend/Magentofullstackdev/hyperion/Magento_Catalog/templates/product/list/tile.phtml': ['loading="'],
};

const ECHO = '\uE000';
const BLOCK = '\uE001';
const MARKER = /[\uE000\uE001]/;

const templates = (dir) => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return templates(path);
    return path.endsWith('.phtml') ? [path] : [];
});

/** The template as PHP prints it, with a marker in place of each PHP tag. */
const printed = (source) => source.replace(/<\?(php|=)[\s\S]*?\?>\n?/g, (_, kind) => (kind === '=' ? ECHO : BLOCK));

/**
 * The attribute names glued to what stands before them. Inside an open tag
 * and outside a quoted value, a run of PHP tags directly followed by a name
 * is reported when the run holds an echo, or when the character before the
 * run is not white space (a quote, a bare attribute, the tag name).
 */
const glued = (source) => {
    const text = printed(source);
    const found = [];
    let state = 'text';
    let raw = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (state === 'text') {
            if (raw !== '') {
                // The content of a script or a style element is not markup.
                const end = text.toLowerCase().indexOf(`</${raw}`, i);
                if (end < 0) break;
                i = end;
                raw = '';
            } else if (ch === '<' && /[A-Za-z]/.test(text[i + 1] ?? '')) {
                state = 'tag';
                const name = (/^[A-Za-z]+/.exec(text.slice(i + 1)) ?? [''])[0].toLowerCase();
                raw = name === 'script' || name === 'style' ? name : '';
            }
        } else if (state === '"' || state === "'") {
            if (ch === state) state = 'tag';
        } else if (ch === '>') {
            state = 'text';
        } else if (ch === '"' || ch === "'") {
            state = ch;
        } else if (MARKER.test(ch)) {
            let end = i;
            while (end < text.length && MARKER.test(text[end])) end++;
            const name = /^[A-Za-z_:][\w:.-]*(?:=")?/.exec(text.slice(end));
            if (name && (text.slice(i, end).includes(ECHO) || /\S/.test(text[i - 1] ?? ' '))) found.push(name[0]);
            i = end - 1;
        }
    }
    return found;
};

describe('attribute separators in the templates', () => {
    test('the reader finds an attribute glued by the newline a closing tag drops', () => {
        const broken = ['<a data-a="<?= $a ?>"<?= $b ? \' data-b\' : \'\' ?>', 'data-c="1">'].join('\n');
        const fixed = ['<a<?= $b ? \' data-b\' : \'\' ?> data-a="<?= $a ?>"', 'data-c="1">'].join('\n');
        const indented = ['<a data-a="<?= $a ?>"<?= $b ? \' data-b\' : \'\' ?>', '   data-c="1">'].join('\n');
        expect(glued(broken)).toEqual(['data-c="']);
        expect(glued(fixed)).toEqual([]);
        expect(glued(indented)).toEqual([]);
    });

    test('the reader finds a bare attribute glued to the next line, quoted or not', () => {
        const bare = ['<a href="x"<?php if ($a): ?> data-x<?php endif; ?>', 'class="c">'].join('\n');
        const flag = ['<input value="<?= $a ?>"<?= $b ? \' checked\' : \'\' ?>', 'required>'].join('\n');
        const single = ['<a href="x"<?php if ($a): ?> data-x<?php endif; ?>', "data-c='1'>"].join('\n');
        expect(glued(bare)).toEqual(['class="']);
        expect(glued(flag)).toEqual(['required']);
        expect(glued(single)).toEqual(['data-c']);
    });

    test('the reader leaves quoted values, text and script content alone', () => {
        expect(glued('<a class="a <?= $b ?>c" href="<?= $u ?>">x</a>')).toEqual([]);
        expect(glued(['<p><?= $a ?>', 'text</p>'].join('\n'))).toEqual([]);
        expect(glued('<script type="text/plain">if (a<b) { c = "<?= $d ?>"; }</script><a <?= $e ?>>x</a>')).toEqual([]);
        expect(glued('<a <?php if ($a): ?>hidden <?php endif; ?>href="x">x</a>')).toEqual([]);
    });

    test('no template prints two attributes without a separator', () => {
        const found = [];
        for (const root of ROOTS) {
            for (const path of templates(join(REPO, root))) {
                const file = relative(REPO, path).split('\\').join('/');
                const kept = [...(KEPT[file] ?? [])];
                for (const name of glued(readFileSync(path, 'utf8'))) {
                    const index = kept.indexOf(name);
                    if (index >= 0) kept.splice(index, 1);
                    else found.push(`${file}: ${name}`);
                }
                if (kept.length) found.push(`${file}: listed but not found: ${kept.join(', ')}`);
            }
        }
        expect(found).toEqual([]);
    });
});
