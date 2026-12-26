#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/*
 * Static accessibility gate of the storefront sources. Read-only: it reads the
 * theme templates and layout, the storefront templates of the Hyperion
 * modules, every PHP file of the modules that holds a string literal in which
 * a tag starts (outside `Test/`, `Setup/`, `Adminhtml/`, `etc/` and `view/`:
 * blocks, renderers, view models, controllers that answer with a fragment),
 * the theme scripts and stylesheets, the shared package and the checkout
 * sources, and reports the markup patterns that are known to fail WCAG 2.2
 * Level AA in this code base.
 *
 * Rules:
 *   field-border           a text field, select, textarea, hosted payment
 *                          field box (`data-hosted-field`) or custom drawn
 *                          checkbox / radio draws its boundary (border,
 *                          outline or ring) with `border-subtle` or another
 *                          light gray (the field boundary is `border-field`);
 *                          a text field, select or textarea with a border
 *                          width and no border color at all (the preflight
 *                          gray); a box that draws the boundary of a field
 *                          without one of its own (a quantity stepper, a
 *                          field with no class in a template) with such a
 *                          color; also class lists kept under a name of a
 *                          control (`$inputClass` in a template; `input:`,
 *                          `inputClass`, `HOSTED_FIELD_BOX` in a script, or
 *                          any script literal with a field component class)
 *                          and a script constant the file passes to a field
 *                          (`class=${BOX}`). A field with a static
 *                          `disabled` is exempt (a Lit `?disabled=${...}` is
 *                          not).
 *   tint-text              `text-primary` (with or without an opacity) on
 *                          `bg-primary/<n>` with n up to 20 (or `text-info`
 *                          on an info tint) in one class list, also behind
 *                          one state variant: the text on a tint is
 *                          `text-primary-strong` / `text-info-strong`.
 *   filled-focus           a link, button, summary or input filled with the
 *                          primary color (`bg-primary`, `bg-accent` in the
 *                          checkout, also behind a state variant) whose
 *                          focus ring has no gap, and any solid fill
 *                          (`bg-error`, ...) with a ring of its own color
 *                          and no gap: a ring in
 *                          the color of the control it surrounds cannot be
 *                          seen. `btn-primary`, `ring-offset-<n>`, an outline
 *                          offset or a ring in another color pass; a class
 *                          string or an `@apply` list counts when it holds
 *                          the fill and a ring.
 *   swapped-live-region    an element that an out of band swap replaces
 *                          (`hx-swap-oob` empty, `true` or `outerHTML`) is a
 *                          live region or holds one; swap the content of the
 *                          region with `innerHTML` instead.
 *   password-autocomplete  a password field without `current-password` or
 *                          `new-password`, or one that can print `off`.
 *   signin-autocomplete    the email or username field of a sign-in form can
 *                          print `autocomplete="off"`.
 *   positive-tabindex      `tabindex` greater than 0.
 *   viewport-zoom          the viewport meta blocks zooming.
 *   img-alt                an `<img>` without `alt` (and not hidden).
 *   iframe-title           an `<iframe>` without `title`.
 *   literal-name           `aria-label`, `aria-roledescription`,
 *                          `aria-description`, `placeholder` or `title`
 *                          written as a literal word in the markup, also
 *                          beside a printed part (`aria-label="Go to slide
 *                          ${n}"`), or set from script with a literal
 *                          (`setAttribute('aria-label', 'Close')`,
 *                          `el.ariaLabel = 'Close'`): every store view would
 *                          read the same English text.
 *   hidden-name-space      (templates) a visually hidden inline element
 *                          (`<span class="sr-only">`, `<strong>`, ...) whose
 *                          content starts with a space, or starts on a new
 *                          line right after a word, or is glued to a word
 *                          with no space: the HTML minifier drops the space
 *                          and the hidden name joins the visible word; the
 *                          space goes before the element. A PHP block that
 *                          prints nothing is looked through.
 *   generic-link-text      (templates and scripts) a link whose whole text is
 *                          a phrase that names no target ("Learn more",
 *                          "Read more", "here", the list of the Lighthouse
 *                          audit "Links do not have descriptive text"): a
 *                          list of links and a crawler read it without the
 *                          sentence around it. Read: a literal text, a
 *                          printed phrase (`__('Learn more')`) and the
 *                          fallback literal of an expression; a hidden part
 *                          (`sr-only`) counts, an `aria-label` does not (the
 *                          audit reads the text). A link that prints any
 *                          other value is not judged.
 *   new-tab-notice         a link that opens a new tab (`target="_blank"`,
 *                          also printed by one branch of an expression) whose
 *                          accessible name does not say so: a visually hidden
 *                          "(opens in a new tab)" in the link, or the same
 *                          words in its `aria-label`, which replaces the
 *                          text. Read: the words as a phrase or a literal
 *                          ("opens in a new tab" or "window"), and a label
 *                          handed over under a name with `newTab`
 *                          (`${this.newTabLabel}`). An attribute string that
 *                          the source keeps outside a tag (a class that
 *                          appends `' target="_blank"'`) needs the words
 *                          somewhere in the same file. Not judged: a target
 *                          known only at run time and a target set by script.
 *                          NEW_TAB_EXEMPTIONS lists the links left out, with
 *                          the reason; the summary counts them.
 *   parse                  a script the reader could not read to its end;
 *                          nothing after the literal it stopped in was
 *                          checked, so it fails like a rule.
 *
 * House rule for literal-name: a value that reads the same in every language
 * (a brand name, a format example such as "MM/YY") still goes through a
 * phrase, so a store can adapt it. When it truly must stay literal, a comment
 * `a11y-literal: <reason>` on the line of the attribute or on the line above
 * exempts it (`<?php /* a11y-literal: brand name *\/ ?>` in a template, a
 * `<!-- a11y-literal: ... -->` line before the tag in a Lit template).
 *
 * The PHP classes are read as the markup their string literals spell, for
 * the rules that hold there (literal-name and hidden-name-space do not: a
 * literal in a class is often the argument of a phrase).
 *
 * The scanner is a tolerant tag reader. PHP blocks (`<?php ... ?>`,
 * `<?= ... ?>`) and template expressions (`${...}`) are masked before the tags
 * are read, so a value that is printed at run time is never guessed: a rule
 * fires on what the source states. The string literals inside a masked
 * expression are read as the alternatives the expression can print (the
 * branches of a ternary, the keys of `classMap`). A class printed at run
 * time fails "no border color" only when every expression of it prints
 * literals the source states (a ternary of literals, `classMap` with literal
 * keys, a constant of the same file) and none of them sets a border color;
 * a variable, a call or an imported constant may hold the color. Scripts are
 * tokenized, so only their template literals and the strings that hold
 * markup are read as markup.
 *
 * What field-border does not read: a field class list built in a function
 * or imported from another file (only literals bound to a name of a control
 * and constants of the same file are read; a class list constant is a part,
 * so its missing color is not judged); a bracket color or a color with an
 * opacity is never judged light (`border-[#e5e7eb]`, `border-field/40`); an
 * outline or ring with no color is not judged (their default is not the
 * preflight gray); a field without a class in a script (a shadow root and the
 * checkout keep the browser's own field border); a field in a PHP class
 * whose class is concatenated from a value; native checkboxes, color chips,
 * skeleton boxes and the side dividers of a stepper (`border-x`) are outside
 * the rule.
 *
 * Usage: node a11y-static.mjs [--root <repositoryRoot>] [--json <file>]
 *
 * Exit 0 when no rule fails, 1 with `file:line rule message` lines on stdout
 * when one does (or when the scan finds no file, a wrong root, and, run on
 * this repository, when one kind of source has no file: a moved directory),
 * 2 on bad arguments. The summary on stderr counts the files per kind.
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = resolve(HERE, '..', '..');

/** Stands for a masked character (PHP or a template expression). */
export const FILL = '\u0001';

export const RULES = {
    'field-border': 'the boundary of a form field is border-field, not border-subtle',
    'tint-text': 'text on a primary or info tint is text-primary-strong / text-info-strong',
    'filled-focus': 'a control filled with a solid color needs a focus ring with a gap (btn-primary, or ring-offset-2)',
    'swapped-live-region': 'an element replaced by an out of band swap must not be a live region (swap its content with innerHTML)',
    'password-autocomplete': 'a password field needs autocomplete="current-password" or "new-password", never "off"',
    'signin-autocomplete': 'the email or username field of a sign-in form must not print autocomplete="off"',
    'positive-tabindex': 'tabindex greater than 0 breaks the focus order',
    'viewport-zoom': 'the viewport meta must not block zooming',
    'img-alt': 'an image needs an alt attribute (alt="" when it is decoration)',
    'iframe-title': 'a frame needs a title',
    'literal-name': 'an accessible name, description or placeholder is a translated phrase, not a literal',
    'hidden-name-space': 'the space between a visible word and a visually hidden name goes before the span: the HTML minifier drops a space at the start of its content',
    'generic-link-text': 'the text of a link names its target: a phrase of its own, or a visually hidden part with the name',
    'new-tab-notice': 'a link that opens a new tab says so: a visually hidden "(opens in a new tab)", or the words in its aria-label',
    parse: 'a script the gate cannot read to its end is not checked: rewrite the construct or teach the reader',
};

/**
 * The links of the checkout bundle that open a new tab without saying so, a
 * known limitation in docs/accessibility.md. `links` is exact: one link more
 * in the file fails, and one less asks for the entry to be updated.
 */
export const NEW_TAB_EXEMPTIONS = [
    { file: 'frontend/packages/module-checkout/src/components/payment-renderers/paypal/payment-paypal-express.ts', links: 1, reason: '"What is PayPal?" of the PayPal row' },
    { file: 'frontend/packages/module-checkout/src/components/hyperion-recaptcha.ts', links: 2, reason: 'the privacy policy and the terms of service of the reCAPTCHA note' },
];

// ---------------------------------------------------------------- sources

const THEME = 'app/design/frontend/Magentofullstackdev/hyperion';
const MODULES = 'app/code/Magentofullstackdev';
const PACKAGES = 'frontend/packages';
const SKIP_DIRS = new Set(['node_modules', '__tests__', 'Test', 'web', 'i18n', 'dist', 'fixtures', '.vite']);

// Directories of a module that hold no storefront class: the admin, the
// installation patches, the configuration and the templates (read as
// templates).
const CLASS_SKIP_DIRS = new Set([...SKIP_DIRS, 'Adminhtml', 'Setup', 'etc', 'view']);

function walk(dir, accept, out = [], skip = SKIP_DIRS) {
    let entries;
    try {
        entries = readdirSync(dir, { withFileTypes: true });
    } catch {
        return out;
    }
    for (const entry of entries) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) {
            if (!skip.has(entry.name)) {
                walk(path, accept, out, skip);
            }
        } else if (accept(path)) {
            out.push(path);
        }
    }
    return out;
}

const isTemplate = (path) => path.endsWith('.phtml');
const isScript = (path) => /\.(?:js|ts|mjs)$/.test(path) && !/\.(?:test|spec|d)\.[jt]s$/.test(path);
const isStylesheet = (path) => path.endsWith('.css');

/**
 * True for a PHP file with a string literal in which a tag starts (`'<p '`,
 * `"</li>"`): a class that writes markup, whatever its directory (blocks,
 * renderers, view models, controllers that answer with a fragment). A
 * literal shaped like a regular expression does not count.
 */
export function holdsMarkup(source) {
    return maskPhpClass(source).strings.some((string) => /<\/?[A-Za-z]/.test(string.value));
}

const isMarkupClass = (path) => {
    if (!path.endsWith('.php')) {
        return false;
    }
    try {
        return holdsMarkup(readFileSync(path, 'utf8'));
    } catch {
        return false;
    }
};

/**
 * Lists the files the gate reads, as `{ path, kind }` with kind `template`,
 * `layout`, `script`, `stylesheet` or `class` (a PHP class that prints
 * markup).
 */
export function collectFiles(root) {
    const files = [];
    const add = (kind) => (path) => files.push({ path, kind });
    walk(join(root, THEME), isTemplate).forEach(add('template'));
    walk(join(root, THEME), (path) => path.endsWith('.xml') && path.includes(`${sep}layout${sep}`)).forEach(add('layout'));
    let modules;
    try {
        modules = readdirSync(join(root, MODULES));
    } catch {
        modules = [];
    }
    for (const module of modules) {
        const view = join(root, MODULES, module, 'view', 'frontend');
        walk(join(view, 'templates'), isTemplate).forEach(add('template'));
        walk(join(view, 'layout'), (path) => path.endsWith('.xml')).forEach(add('layout'));
        walk(join(root, MODULES, module), isMarkupClass, [], CLASS_SKIP_DIRS).forEach(add('class'));
    }
    walk(join(root, PACKAGES, 'theme-default', 'src', 'js'), isScript).forEach(add('script'));
    walk(join(root, PACKAGES, 'theme-default', 'src', 'css'), isStylesheet).forEach(add('stylesheet'));
    walk(join(root, PACKAGES, 'shared', 'src'), isScript).forEach(add('script'));
    walk(join(root, PACKAGES, 'module-checkout', 'src'), isScript).forEach(add('script'));
    walk(join(root, PACKAGES, 'module-checkout', 'src'), isStylesheet).forEach(add('stylesheet'));
    return files;
}

// ---------------------------------------------------------------- masking

/** Replaces `text[start, end)` with FILL in `chars`, keeping line breaks. */
function fill(chars, start, end) {
    for (let i = start; i < end; i++) {
        if (chars[i] !== '\n') {
            chars[i] = FILL;
        }
    }
}

/**
 * Masks the PHP blocks of a template. Returns the masked text (same length,
 * same line breaks) and the PHP string literals with their offsets.
 */
export function maskPhp(text) {
    const chars = text.split('');
    const strings = [];
    const blocks = [];
    let i = 0;
    while (i < text.length) {
        const open = text.indexOf('<?', i);
        if (open === -1) {
            break;
        }
        let j = open + 2;
        if (text.startsWith('php', j)) {
            j += 3;
        } else if (text[j] === '=') {
            j += 1;
        }
        while (j < text.length) {
            const c = text[j];
            if (c === '?' && text[j + 1] === '>') {
                j += 2;
                break;
            }
            if (c === "'" || c === '"') {
                const end = readQuoted(text, j, c, false);
                strings.push({ start: j + 1, end: end - 1, value: text.slice(j + 1, end - 1) });
                j = end;
            } else if (c === '/' && text[j + 1] === '*') {
                const end = text.indexOf('*/', j + 2);
                j = end === -1 ? text.length : end + 2;
            } else if ((c === '/' && text[j + 1] === '/') || c === '#') {
                // A line comment ends at the line break or at the closing tag.
                while (j < text.length && text[j] !== '\n' && !(text[j] === '?' && text[j + 1] === '>')) {
                    j++;
                }
            } else {
                j++;
            }
        }
        blocks.push({ start: open, end: j, code: text.slice(open, j) });
        fill(chars, open, j);
        i = j;
    }
    return { masked: chars.join(''), strings, blocks };
}

/** Index after the closing quote of the literal opened at `start`. */
function readQuoted(text, start, quote, stopAtLineBreak) {
    let j = start + 1;
    while (j < text.length) {
        const c = text[j];
        if (c === '\\') {
            j += 2;
            continue;
        }
        if (c === quote) {
            return j + 1;
        }
        if (stopAtLineBreak && c === '\n') {
            return j;
        }
        j++;
    }
    return text.length;
}

const PHP_PATTERN = /^([/#~])[\s\S]*\1[a-zA-Z]*$/;
const HEREDOC_START = /^<<<[ \t]*(["']?)([A-Za-z_]\w*)\1\r?\n/;
const SPRINTF_PLACEHOLDER =/%(?:\d+\$)?[-+0]?\d*(?:\.\d+)?[sdfu]/g;

/**
 * Reads a PHP class as the markup its string literals spell. The code between
 * the literals and the comments become FILL, the text of each literal stays
 * in place, so `'<li class="' . $class . '" role="alert">'` reads as one tag
 * with a value printed at run time. Escaped quotes keep their place, and
 * interpolated variables and `sprintf` placeholders become FILL. Returns the
 * masked text and the literals (`{ start, end, value }`, value as read).
 */
export function maskPhpClass(text) {
    const chars = text.split('').map((c) => (c === '\n' ? '\n' : FILL));
    const strings = [];
    let i = 0;
    while (i < text.length) {
        const c = text[i];
        if (c === '/' && text[i + 1] === '*') {
            const end = text.indexOf('*/', i + 2);
            i = end === -1 ? text.length : end + 2;
        } else if ((c === '/' && text[i + 1] === '/') || c === '#') {
            while (i < text.length && text[i] !== '\n') {
                i++;
            }
        } else if (text.startsWith('<<<', i) && HEREDOC_START.test(text.slice(i, i + 80))) {
            // A heredoc (interpolated) or a nowdoc (`<<<'ID'`): its body is a
            // literal up to the line that starts with the identifier.
            const [opener, quote, id] = HEREDOC_START.exec(text.slice(i, i + 80));
            const bodyStart = i + opener.length;
            const close = new RegExp(`\\n[ \\t]*${id}\\b`).exec(text.slice(bodyStart - 1));
            const bodyEnd = close ? bodyStart - 1 + close.index : text.length;
            let value = text.slice(bodyStart, bodyEnd);
            if (quote !== "'") {
                value = value.replace(/\{\$[^}]*\}|\$[A-Za-z_]\w*(?:->\w+|\[[^\]]*\])*/g, (expression) => FILL.repeat(expression.length));
            }
            value = value.replace(SPRINTF_PLACEHOLDER, (placeholder) => FILL.repeat(placeholder.length));
            for (let k = 0; k < value.length; k++) {
                chars[bodyStart + k] = text[bodyStart + k] === '\n' ? '\n' : value[k];
            }
            strings.push({ start: bodyStart, end: bodyEnd, value });
            i = close ? bodyEnd + close[0].length : text.length;
        } else if (c === "'" || c === '"') {
            const end = readQuoted(text, i, c, false);
            if (PHP_PATTERN.test(text.slice(i + 1, end - 1))) {
                // A regular expression (`'/<img\b/i'`) spells no markup.
                i = end;
                continue;
            }
            let value = text.slice(i + 1, end - 1).replace(/\\(.)/g, ' $1');
            if (c === '"') {
                value = value.replace(/\{\$[^}]*\}|\$[A-Za-z_]\w*(?:->\w+|\[[^\]]*\])*/g, (expression) => FILL.repeat(expression.length));
            }
            value = value.replace(SPRINTF_PLACEHOLDER, (placeholder) => FILL.repeat(placeholder.length));
            for (let k = 0; k < value.length; k++) {
                chars[i + 1 + k] = text[i + 1 + k] === '\n' ? '\n' : value[k];
            }
            strings.push({ start: i + 1, end: end - 1, value });
            i = end;
        } else {
            i++;
        }
    }
    return { masked: chars.join(''), strings };
}

const REGEX_AFTER = new Set('(,=:[!&|?{};+-*%<>~^'.split(''));
const REGEX_KEYWORDS = new Set(['return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'yield', 'await', 'instanceof']);
// After the `)` that closes the condition of one of these, a `/` starts a
// regular expression (`if (x) /re/.test(y)`), elsewhere it divides.
const CONDITION_KEYWORDS = new Set(['if', 'while', 'for', 'with']);

/**
 * Tokenizes a script far enough to find its comments, string literals and
 * template literals. Returns
 *   strings:   every quoted string and every template part (`value` raw),
 *   templates: `{ start, end, tag, masked }` per template literal, where
 *              `masked` is the text between the backticks with each `${...}`
 *              replaced by FILL (nested templates are listed on their own),
 *   expressions: `{ start, end }` of every `${...}`, the braces included,
 *   code:      the source with comments blanked,
 *   ok:        false when the source ended inside a literal,
 *   problemAt: the offset where that literal started (null when ok).
 */
export function lexScript(text) {
    const strings = [];
    const templates = [];
    const expressions = [];
    const code = text.split('');
    let ok = true;
    let problemAt = null;
    let prev = '';
    let word = '';

    const fail = (offset) => {
        if (ok) {
            ok = false;
            problemAt = offset;
        }
    };

    const blank = (start, end) => {
        for (let k = start; k < end; k++) {
            if (code[k] !== '\n') {
                code[k] = ' ';
            }
        }
    };

    function tagBefore(index) {
        let k = index - 1;
        while (k >= 0 && /\s/.test(text[k])) {
            k--;
        }
        let e = k + 1;
        while (k >= 0 && /[\w$.]/.test(text[k])) {
            k--;
        }
        const word = text.slice(k + 1, e);
        return word.split('.').pop();
    }

    // Reads code from `i`; returns the index after the `}` that closes an
    // expression when `inExpression`, else the end of the text.
    function readCode(i, inExpression) {
        const from = i;
        let depth = 0;
        // One entry per open parenthesis: true when it opened the condition
        // of an `if`, `while`, `for` or `with`.
        const parens = [];
        while (i < text.length) {
            const c = text[i];
            if (c === '/' && text[i + 1] === '/') {
                const end = text.indexOf('\n', i);
                const stop = end === -1 ? text.length : end;
                blank(i, stop);
                i = stop;
                continue;
            }
            if (c === '/' && text[i + 1] === '*') {
                const end = text.indexOf('*/', i + 2);
                const stop = end === -1 ? text.length : end + 2;
                blank(i, stop);
                i = stop;
                continue;
            }
            if (c === "'" || c === '"') {
                const end = readQuoted(text, i, c, true);
                strings.push({ start: i + 1, end: end - 1, value: text.slice(i + 1, end - 1), quote: c });
                i = end;
                prev = 'a';
                word = '';
                continue;
            }
            if (c === '`') {
                i = readTemplate(i);
                prev = 'a';
                word = '';
                continue;
            }
            if (c === '/') {
                word = '';
                if (prev === '' || REGEX_AFTER.has(prev) || prev === '}' || REGEX_KEYWORDS.has(prev)) {
                    i = readRegex(i);
                    prev = 'a';
                    continue;
                }
                prev = '/';
                i++;
                continue;
            }
            if (c === '(') {
                parens.push(CONDITION_KEYWORDS.has(word));
            } else if (c === ')') {
                prev = parens.pop() ? '(' : 'a';
                word = '';
                i++;
                continue;
            }
            if (inExpression) {
                if (c === '{') {
                    depth++;
                } else if (c === '}') {
                    if (depth === 0) {
                        return i + 1;
                    }
                    depth--;
                }
            }
            if (/[A-Za-z_$]/.test(c)) {
                let e = i + 1;
                while (e < text.length && /[\w$]/.test(text[e])) {
                    e++;
                }
                word = text.slice(i, e);
                prev = REGEX_KEYWORDS.has(word) ? word : 'a';
                i = e;
                continue;
            }
            if (!/\s/.test(c)) {
                prev = /[0-9\]]/.test(c) ? 'a' : c;
                word = '';
            }
            i++;
        }
        if (inExpression) {
            fail(from);
        }
        return i;
    }

    function readRegex(i) {
        let j = i + 1;
        let inClass = false;
        while (j < text.length) {
            const c = text[j];
            if (c === '\\') {
                j += 2;
                continue;
            }
            if (c === '\n') {
                return j;
            }
            if (inClass) {
                if (c === ']') {
                    inClass = false;
                }
            } else if (c === '[') {
                inClass = true;
            } else if (c === '/') {
                j++;
                while (j < text.length && /[a-z]/.test(text[j])) {
                    j++;
                }
                return j;
            }
            j++;
        }
        return j;
    }

    function readTemplate(i) {
        const template = { start: i + 1, end: i + 1, tag: tagBefore(i), masked: '' };
        templates.push(template);
        const chars = [];
        let j = i + 1;
        let partStart = j;
        while (j < text.length) {
            const c = text[j];
            if (c === '\\') {
                chars.push(text[j], text[j + 1] ?? '');
                j += 2;
                continue;
            }
            if (c === '`') {
                strings.push({ start: partStart, end: j, value: text.slice(partStart, j), quote: '`' });
                template.end = j;
                template.masked = chars.join('');
                return j + 1;
            }
            if (c === '$' && text[j + 1] === '{') {
                strings.push({ start: partStart, end: j, value: text.slice(partStart, j), quote: '`' });
                const end = readCode(j + 2, true);
                expressions.push({ start: j, end });
                for (let k = j; k < end; k++) {
                    chars.push(text[k] === '\n' ? '\n' : FILL);
                }
                j = end;
                partStart = j;
                continue;
            }
            chars.push(c);
            j++;
        }
        fail(i);
        template.end = text.length;
        template.masked = chars.join('');
        return text.length;
    }

    readCode(0, false);
    return { strings, templates, expressions, code: code.join(''), ok, problemAt };
}

// ---------------------------------------------------------------- tags

const RAW_TEXT = new Set(['script', 'style']);

/**
 * Reads the tags of a masked markup text. `base` is the offset of the text in
 * its file. Returns `{ type: 'open', name, start, end, attrs, dynamicAttrs }`
 * and `{ type: 'close', name, start }` in document order. An attribute is
 * `{ name, value, start, end }` (value null when it has none; start and end
 * are file offsets of the value without its quotes).
 */
export function scanTags(masked, base = 0) {
    const out = [];
    const n = masked.length;
    let i = 0;
    while (i < n) {
        const lt = masked.indexOf('<', i);
        if (lt === -1) {
            break;
        }
        if (masked.startsWith('<!--', lt)) {
            const end = masked.indexOf('-->', lt + 4);
            i = end === -1 ? n : end + 3;
            continue;
        }
        if (masked[lt + 1] === '/') {
            const m = /^<\/([A-Za-z][\w:-]*)/.exec(masked.slice(lt, lt + 64));
            if (m) {
                out.push({ type: 'close', name: m[1].toLowerCase(), start: base + lt });
            }
            i = lt + 2;
            continue;
        }
        const m = /^<([A-Za-z][\w:-]*)/.exec(masked.slice(lt, lt + 64));
        if (!m) {
            i = lt + 1;
            continue;
        }
        const tag = {
            type: 'open', name: m[1].toLowerCase(), start: base + lt, end: base + lt, attrs: [], dynamicAttrs: false, dynamicRuns: [], selfClosing: false,
        };
        let j = lt + m[0].length;
        let closed = false;
        while (j < n) {
            const c = masked[j];
            if (c === '>') {
                closed = true;
                j++;
                break;
            }
            if (c === '/' && masked[j + 1] === '>') {
                closed = true;
                tag.selfClosing = true;
                j += 2;
                break;
            }
            if (c === '<') {
                // A tag that never closed: give up on it and read the next one.
                break;
            }
            if (/\s/.test(c) || c === '/') {
                j++;
                continue;
            }
            if (c === FILL) {
                tag.dynamicAttrs = true;
                const from = j;
                while (j < n && masked[j] === FILL) {
                    j++;
                }
                tag.dynamicRuns.push({ start: base + from, end: base + j });
                continue;
            }
            let e = j;
            while (e < n && !/[\s"'>/=<]/.test(masked[e]) && masked[e] !== FILL) {
                e++;
            }
            if (e === j) {
                j++;
                continue;
            }
            const attr = { name: masked.slice(j, e), value: null, start: base + e, end: base + e };
            j = e;
            let k = j;
            while (k < n && /[ \t]/.test(masked[k])) {
                k++;
            }
            if (masked[k] === '=') {
                k++;
                while (k < n && /\s/.test(masked[k])) {
                    k++;
                }
                const q = masked[k];
                if (q === '"' || q === "'") {
                    const close = masked.indexOf(q, k + 1);
                    const stop = close === -1 ? n : close;
                    attr.value = masked.slice(k + 1, stop);
                    attr.start = base + k + 1;
                    attr.end = base + stop;
                    j = close === -1 ? n : close + 1;
                } else {
                    let v = k;
                    while (v < n && !/[\s>]/.test(masked[v])) {
                        v++;
                    }
                    attr.value = masked.slice(k, v);
                    attr.start = base + k;
                    attr.end = base + v;
                    j = v;
                }
            }
            tag.attrs.push(attr);
        }
        if (!closed) {
            i = j > lt + 1 ? j : lt + 1;
            continue;
        }
        tag.end = base + j;
        out.push(tag);
        i = j;
        if (RAW_TEXT.has(tag.name)) {
            const close = masked.toLowerCase().indexOf(`</${tag.name}`, j);
            i = close === -1 ? n : close;
        }
    }
    return out;
}

// ---------------------------------------------------------------- class lists

/** Splits a class string into the tokens that hold no masked character. */
export function tokens(value) {
    return value.split(/[\s]+/).filter((token) => token !== '' && !token.includes(FILL));
}

/** Splits `md:hover:!text-primary` into `{ variant: 'md:hover:', utility: 'text-primary' }`. */
export function splitVariant(token) {
    let depth = 0;
    let cut = -1;
    for (let k = 0; k < token.length; k++) {
        const c = token[k];
        if (c === '[' || c === '(') {
            depth++;
        } else if (c === ']' || c === ')') {
            depth--;
        } else if (c === ':' && depth === 0) {
            cut = k;
        }
    }
    const variant = token.slice(0, cut + 1);
    const utility = token.slice(cut + 1).replace(/^!/, '');
    return { variant, utility };
}

const TEXT_NOT_COLOR = /^text-(?:xs|sm|base|lg|xl|\d+xl|left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip|\[\d[^\]]*\])$/;
const BG_NOT_COLOR = /^bg-(?:none|fixed|local|scroll|cover|contain|auto|center|top|bottom|left|right|left-top|left-bottom|right-top|right-bottom|repeat|no-repeat|repeat-x|repeat-y|repeat-round|repeat-space|clip-.*|origin-.*|blend-.*|opacity-.*|gradient-.*|\[url\(.*)$/;
// Every tint up to 20 percent: the strong ink is needed on all of them.
const PRIMARY_TINT = /^bg-primary\/(?:[1-9]|1\d|20)$/;
const INFO_TINT = /^bg-info\/(?:[1-9]|1\d|20)$/;
// The plain ink, also with an opacity that only makes it lighter.
const PRIMARY_INK = /^text-primary(?:\/\d+)?$/;
const INFO_INK = /^text-info(?:\/\d+)?$/;

/**
 * True when one class list puts primary text on a primary tint (or info text
 * on an info tint) in its base state or under one of its state variants. A
 * variant that sets its own text color overrides the base text color, a
 * variant that sets its own background overrides the base background.
 */
export function hasTintText(list) {
    const text = new Map();
    const bg = new Map();
    for (const token of list) {
        const { variant, utility } = splitVariant(token);
        if (utility.startsWith('text-') && !TEXT_NOT_COLOR.test(utility)) {
            text.set(variant, utility);
        } else if (utility.startsWith('bg-') && !BG_NOT_COLOR.test(utility)) {
            bg.set(variant, utility);
        }
    }
    const variants = new Set([...text.keys(), ...bg.keys()]);
    for (const variant of variants) {
        const ink = text.get(variant) ?? text.get('');
        const paper = bg.get(variant) ?? bg.get('');
        if (!ink || !paper) {
            continue;
        }
        if ((PRIMARY_INK.test(ink) && PRIMARY_TINT.test(paper)) || (INFO_INK.test(ink) && INFO_TINT.test(paper))) {
            return true;
        }
    }
    return false;
}

const RING_WIDTH = /^ring(?:-(?:\d+|\[[^\]]+\]))?$/;
const RING_GAP = /^(?:ring-offset-(?:\d|\[)|-?outline-offset-)/;
// The color family of a ring (`ring-primary`, `ring-primary-hover`, `ring-error/50` are `primary`, `primary`, `error`).
const RING_COLOR = /^ring-(?!offset-|inset$|\d|\[)([a-z]+)/;
// Solid fills whose own color is a common choice for the ring.
const SOLID_FILL = /^bg-(primary|accent|error|success|info|warning)$/;
// A variant that paints a pseudo-element, not the control.
const PSEUDO_ELEMENT_VARIANT = /(?:^|:)(?:after|before|file|placeholder|marker|selection|backdrop|first-letter|first-line)(?::|$)/;
const FILLED_CONTROLS = new Set(['a', 'button', 'summary', 'input']);

/**
 * A class list fills its element with a solid color and gives its focus
 * ring the same color with no gap: nothing shows around the control. For the
 * primary fill a ring without a color counts too, and with `control` (the
 * list sits on a link, button, summary or input) a missing ring as well: the
 * browser's own outline differs from one browser to the next. A bare class
 * string counts only when it holds a ring. A fill of a pseudo-element
 * (`after:bg-primary`, an underline) is not a fill of the control.
 */
export function hasFilledFocus(list, control = false) {
    const fills = new Set();
    const rings = new Set();
    let ring = false;
    for (const token of list) {
        const { variant, utility } = splitVariant(token);
        if (utility === 'btn-primary' || RING_GAP.test(utility)) {
            return false;
        }
        const fill = SOLID_FILL.exec(utility);
        if (fill && !variant.includes('::') && !PSEUDO_ELEMENT_VARIANT.test(variant)) {
            fills.add(fill[1]);
        }
        const color = RING_COLOR.exec(utility);
        if (color) {
            rings.add(color[1]);
        }
        if (RING_WIDTH.test(utility)) {
            ring = true;
        }
    }
    for (const fill of fills) {
        if (rings.has(fill)) {
            return true;
        }
    }
    // The primary fill (the checkout calls it accent): the theme's ring is
    // primary unless the list names another color.
    const primary = fills.has('primary') || fills.has('accent');
    const other = [...rings].some((name) => name !== 'primary' && name !== 'accent');
    return primary && !other && (control || ring);
}

// A bracket value is a width when Tailwind reads it as a length (`[2px]`,
// `[length:var(--w)]`, a math function, a width keyword); any other bracket
// value (`[#7f8794]`, `[color:var(--x)]`, `[var(--x)]`) is a color.
const BRACKET_LENGTH = /^\[(?:length:|line-width:|[\d.]|calc\(|min\(|max\(|clamp\(|(?:thin|medium|thick)\]$)/;
// `border-*` values that set a style or a table spacing, neither width nor color.
const BORDER_OTHER = /^(?:solid|dashed|dotted|double|hidden|none|collapse|separate|spacing(?:-.*)?|opacity(?:-.*)?)$/;
const OUTLINE_OTHER = /^(?:none|solid|dashed|dotted|double|offset(?:-.*)?)$/;
const RING_OTHER = /^(?:inset|offset(?:-.*)?|opacity(?:-.*)?)$/;

/**
 * Reads one utility (variant removed) as a part of an edge: `{ edge, part,
 * side }` with edge `border`, `outline` or `ring`, part `width` or `color`,
 * side the border side letter ('' for every side), or null for any other
 * utility. A zero width is no width.
 */
export function edgePart(utility) {
    const border = /^border(?:-([xytblrse]))?(?:-(.+))?$/.exec(utility);
    if (border) {
        const side = border[1] ?? '';
        const value = border[2];
        if (value === undefined || /^[1-9]\d*$/.test(value) || (value.startsWith('[') && BRACKET_LENGTH.test(value))) {
            return { edge: 'border', part: 'width', side };
        }
        if (value === '0' || BORDER_OTHER.test(value)) {
            return null;
        }
        return { edge: 'border', part: 'color', side };
    }
    const ring = /^(outline|ring)(?:-(.+))?$/.exec(utility);
    if (ring) {
        const value = ring[2];
        if (value === undefined || /^[1-9]\d*$/.test(value) || (value.startsWith('[') && BRACKET_LENGTH.test(value))) {
            return { edge: ring[1], part: 'width', side: '' };
        }
        if (value === '0' || (ring[1] === 'outline' ? OUTLINE_OTHER : RING_OTHER).test(value)) {
            return null;
        }
        return { edge: ring[1], part: 'color', side: '' };
    }
    return null;
}

// Colors too light to draw a field boundary on a light surface (the subtle
// gray measures 1.2:1 on white). The field color is `border-field`.
const WEAK_COLOR = /^(?:subtle|border-default|divider|surface(?:-raised|-sunken|-overlay)?|(?:gray|slate)-(?:50|100|200|300))(?:\/\d+)?$/;
const WRAPPER_VARIANT = /^\[[^\]]*(?<![a-z-])(?:input|select|textarea)(?![a-z-])[^\]]*\]:$/;

/** The text weakBoundary() answers for a border width with no border color. */
export const NO_BORDER_COLOR = 'no border color (the default gray)';

/**
 * A width that draws a boundary around a field or under it: a border on
 * every side, the top, the bottom or both, an outline or a ring. The
 * vertical sides alone (`border-x`, `border-s`) are the dividers between a
 * quantity field and its stepper buttons, inside a group that draws the
 * boundary.
 */
const isBoundaryWidth = (part) => part !== null && part.part === 'width' && ['', 't', 'b', 'y'].includes(part.side);

/** True when one of the unprefixed tokens of a list sets a border color. */
function statesBorderColor(list) {
    return list.some((token) => {
        const { variant, utility } = splitVariant(token);
        const part = edgePart(utility);
        return variant === '' && part !== null && part.edge === 'border' && part.part === 'color';
    });
}

/**
 * Describes a weak boundary drawn by a class list, or answers null: a width
 * that draws a boundary (border, outline or ring) together with a light
 * color of the same edge (`border-subtle`, `outline-subtle` and their peers)
 * under the same variant, or, on a text field, select or text area
 * (`control` = 'field'), an unprefixed border width with no unprefixed
 * border color at all, which paints the preflight gray (the preset sets no
 * default border color). `control` is 'field', 'drawn' (a custom drawn
 * checkbox or radio) or false. Unprefixed tokens count only on a control; a
 * wrapper that styles the control inside it (`[&_select]:border-subtle`)
 * counts anywhere. `requireColor: false` leaves the missing color out, for a
 * list that is only a part of the class (a constant, a branch).
 */
export function weakBoundary(list, control, { requireColor = true } = {}) {
    const widths = new Set();
    const colors = new Map();
    for (const token of list) {
        const { variant, utility } = splitVariant(token);
        const part = edgePart(utility);
        if (part === null) {
            continue;
        }
        const key = `${part.edge}\u0000${variant}`;
        if (isBoundaryWidth(part)) {
            widths.add(key);
        } else if (part.part === 'color') {
            if (!colors.has(key)) {
                colors.set(key, []);
            }
            colors.get(key).push(utility);
        }
    }
    for (const [key, utilities] of colors) {
        const variant = key.slice(key.indexOf('\u0000') + 1);
        const weak = utilities.find((utility) => WEAK_COLOR.test(utility.replace(/^(?:border(?:-[xytblrse])?|outline|ring)-/, '')));
        if (weak && widths.has(key) && (variant === '' ? Boolean(control) : WRAPPER_VARIANT.test(variant))) {
            return weak;
        }
    }
    if (requireColor && control === 'field' && widths.has('border\u0000') && !colors.has('border\u0000')) {
        return NO_BORDER_COLOR;
    }
    return null;
}

/** True when a class list draws a full boundary on all four sides. */
function drawsFullBoundary(list) {
    return list.some((token) => {
        const { variant, utility } = splitVariant(token);
        const part = edgePart(utility);
        return variant === '' && part !== null && part.part === 'width' && part.side === '';
    });
}

// Component classes of the stylesheets that draw a field boundary with the
// field color (`_components.css`, the checkout `tailwind.css`).
const FIELD_COMPONENT_CLASSES = new Set(['field-input', 'field-select', 'hc-field-control']);

/**
 * True when a class list draws a boundary of its own: a width on every side
 * or under the field (the vertical sides alone are the dividers next to
 * stepper buttons), an outline, a ring or a field component class.
 */
function drawsOwnBoundary(list) {
    return list.some((token) => {
        const { variant, utility } = splitVariant(token);
        return variant === '' && (isBoundaryWidth(edgePart(utility)) || FIELD_COMPONENT_CLASSES.has(utility));
    });
}

// ---------------------------------------------------------------- the check

function lineIndex(text) {
    const starts = [0];
    for (let k = 0; k < text.length; k++) {
        if (text[k] === '\n') {
            starts.push(k + 1);
        }
    }
    return (offset) => {
        let lo = 0;
        let hi = starts.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (starts[mid] <= offset) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        return lo + 1;
    };
}

const attrName = (attr) => attr.name.toLowerCase().replace(/^[.?]/, '');

function getAttr(tag, name) {
    return tag.attrs.find((attr) => attrName(attr) === name) ?? null;
}

const isDynamic = (attr) => attr.value !== null && attr.value.includes(FILL);

/**
 * The alternatives an attribute value can print: its static text plus, for
 * each string literal inside a masked expression of the value, the static
 * text joined with that literal.
 */
function alternatives(attr, doc) {
    if (attr.value === null) {
        return [''];
    }
    const fixed = attr.value.split(FILL).join(' ');
    const out = [fixed];
    for (const string of doc.strings) {
        if (string.start < attr.start || string.start >= attr.end) {
            continue;
        }
        if (doc.maskedAt(string.start) !== FILL) {
            continue;
        }
        out.push(`${fixed} ${string.value}`);
    }
    return out;
}

/** Index of the bracket that closes the one opened at `open` in `text`, or -1. */
function closingBracket(text, open) {
    const pairs = { '(': ')', '[': ']', '{': '}' };
    const stack = [];
    for (let k = open; k < text.length; k++) {
        const c = text[k];
        if (pairs[c]) {
            stack.push(pairs[c]);
        } else if (c === ')' || c === ']' || c === '}') {
            if (stack.pop() !== c) {
                return -1;
            }
            if (!stack.length) {
                return k;
            }
        }
    }
    return -1;
}

/** Splits `text` on `separator` outside brackets. */
function splitTop(text, separator) {
    const parts = [];
    let depth = 0;
    let from = 0;
    for (let k = 0; k < text.length; k++) {
        const c = text[k];
        if (c === '(' || c === '[' || c === '{') {
            depth++;
        } else if (c === ')' || c === ']' || c === '}') {
            depth--;
        } else if (depth === 0 && text.startsWith(separator, k)) {
            parts.push(text.slice(from, k));
            from = k + separator.length;
            k = from - 1;
        }
    }
    parts.push(text.slice(from));
    return parts;
}

/** The two branches of a top-level ternary, `elvis` for `a ?: b`, or null. */
function topTernary(text) {
    let depth = 0;
    for (let k = 0; k < text.length; k++) {
        const c = text[k];
        if (c === '(' || c === '[' || c === '{') {
            depth++;
        } else if (c === ')' || c === ']' || c === '}') {
            depth--;
        } else if (depth === 0 && c === '?') {
            const next = text[k + 1];
            if (next === '?' || next === '.' || next === '-' || text[k - 1] === '?') {
                k++;
                continue;
            }
            const rest = text.slice(k + 1);
            if (/^\s*:/.test(rest)) {
                return 'elvis';
            }
            let nested = 0;
            let inner = 0;
            for (let e = 0; e < rest.length; e++) {
                const d = rest[e];
                if (d === '(' || d === '[' || d === '{') {
                    inner++;
                } else if (d === ')' || d === ']' || d === '}') {
                    inner--;
                } else if (inner === 0 && d === '?' && rest[e + 1] !== '?' && rest[e + 1] !== '.' && rest[e + 1] !== '-') {
                    nested++;
                } else if (inner === 0 && d === ':' && rest[e + 1] !== ':' && rest[e - 1] !== ':') {
                    if (nested === 0) {
                        return { yes: rest.slice(0, e), no: rest.slice(e + 1) };
                    }
                    nested--;
                }
            }
            return null;
        }
    }
    return null;
}

// Calls that print their argument unchanged as far as classes go.
const PASS_THROUGH_CALL = /^(?:\$escaper->escape\w*|\$block->escape\w*|\$this->escape\w*|classMap|String|trim)\s*\(/;

/**
 * True when an expression can print nothing but string literals: a literal
 * (`L` once its literals are replaced), an empty value, a ternary of such
 * values (the condition is not printed), a `classMap` whose keys are all
 * literals, a concatenation of literals, an escaper call around one, or a
 * name of the same file bound to literals (`names`; their values are pushed
 * to `values`). A variable, a call result or `$a ?: 'b'` prints a value the
 * source does not state.
 */
function printsOnlyLiterals(expression, names, values) {
    let text = expression.trim().replace(/;\s*$/, '').trim();
    for (;;) {
        const call = PASS_THROUGH_CALL.exec(text);
        const open = call ? call[0].length - 1 : (text.startsWith('(') ? 0 : -1);
        if (open === -1 || closingBracket(text, open) !== text.length - 1) {
            break;
        }
        text = text.slice(open + 1, -1).trim();
    }
    if (text === 'L' || /^(?:nothing|null|undefined|false)$/.test(text)) {
        return true;
    }
    if (text.startsWith('{') && closingBracket(text, 0) === text.length - 1) {
        return splitTop(text.slice(1, -1), ',').every((entry) => entry.trim() === '' || /^L\s*:/.test(entry.trim()));
    }
    const ternary = topTernary(text);
    if (ternary === 'elvis') {
        return false;
    }
    if (ternary) {
        return printsOnlyLiterals(ternary.yes, names, values) && printsOnlyLiterals(ternary.no, names, values);
    }
    const and = splitTop(text, '&&');
    if (and.length > 1) {
        return printsOnlyLiterals(and[and.length - 1], names, values);
    }
    if (/^(?:this\??\.)?[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)*$/.test(text)) {
        const name = text.split('.').pop();
        if (names?.has(name)) {
            values.push(...names.get(name));
            return true;
        }
        return false;
    }
    for (const operator of [' . ', '+']) {
        const parts = splitTop(text, operator);
        if (parts.length > 1) {
            return parts.every((part) => printsOnlyLiterals(part, names, values));
        }
    }
    return false;
}

/**
 * Reads one masked expression of a document (a PHP block, a `${...}` of a
 * template literal) as `{ literalOnly, values }`: whether it prints only
 * the literals the source states, and the values of the names it resolved.
 */
function readExpression(expression, doc) {
    const values = [];
    let code = '';
    let at = expression.start;
    for (const string of doc.strings) {
        if (string.start <= expression.start || string.end >= expression.end || string.start - 1 < at) {
            continue;
        }
        if (string.quote === '`') {
            return { literalOnly: false, values };
        }
        code += doc.source.slice(at, string.start - 1) + ' L ';
        at = string.end + 1;
    }
    code += doc.source.slice(at, expression.end);
    let body;
    if (code.startsWith('${')) {
        body = code.slice(2, -1);
    } else if (code.startsWith('<?=')) {
        body = code.slice(3).replace(/\?>$/, '');
    } else if (code.startsWith('<?php') || code.startsWith('<?')) {
        body = code.replace(/^<\?(?:php)?/, '').replace(/\?>$/, '');
        const echo = /^\s*(?:echo|print)\b([\s\S]*)$/.exec(body);
        if (!echo) {
            // A control block (`if`, `endif`, an assignment) prints nothing.
            return { literalOnly: !/\b(?:echo|print|printf)\b/.test(body), values };
        }
        body = echo[1];
    } else {
        return { literalOnly: false, values };
    }
    return { literalOnly: printsOnlyLiterals(body, doc.names, values), values };
}

/**
 * The class lists a class attribute can print (`alternatives()` plus the
 * literals of the names its expressions resolve to), and whether every
 * expression of the value prints only literals the source states. A static
 * value has one list and `literalOnly` true.
 */
function classAlternatives(attr, doc) {
    const lists = alternatives(attr, doc);
    if (!isDynamic(attr)) {
        return { lists: lists.map(tokens), literalOnly: true };
    }
    const fixed = lists[0];
    const expressions = (doc.expressions ?? []).filter((expression) => expression.start >= attr.start && expression.start < attr.end);
    let literalOnly = expressions.length > 0;
    for (const expression of expressions) {
        const read = readExpression(expression, doc);
        literalOnly = literalOnly && read.literalOnly;
        for (const value of read.values) {
            lists.push(`${fixed} ${value}`);
        }
    }
    return { lists: lists.map(tokens), literalOnly };
}

/** The string literals of masked expressions inside an attribute value. */
function pieces(attr, doc) {
    return alternatives(attr, doc).slice(1).map((value) => value.slice(attr.value.split(FILL).join(' ').length + 1).trim());
}

const TEXT_LIKE_EXCLUDED = new Set(['hidden', 'checkbox', 'radio', 'range', 'file', 'submit', 'button', 'image', 'reset', 'color']);

/**
 * 'field' for a text field, select or text area, 'drawn' for a checkbox or
 * radio drawn by its classes (`appearance-none`), false otherwise.
 */
function fieldControl(tag, doc) {
    // The box a payment gateway fills with its hosted field frame draws the
    // boundary of that field.
    if (tag.name === 'select' || tag.name === 'textarea' || getAttr(tag, 'data-hosted-field') !== null) {
        return 'field';
    }
    if (tag.name !== 'input') {
        return false;
    }
    const type = getAttr(tag, 'type');
    if (type === null) {
        return 'field';
    }
    if (isDynamic(type)) {
        // A type printed at run time: a field unless one of its values is a
        // type that has no field boundary.
        return pieces(type, doc).some((value) => TEXT_LIKE_EXCLUDED.has(value.trim().toLowerCase())) ? false : 'field';
    }
    const value = (type.value ?? '').trim().toLowerCase();
    if (!TEXT_LIKE_EXCLUDED.has(value)) {
        return 'field';
    }
    if (value === 'checkbox' || value === 'radio') {
        const cls = getAttr(tag, 'class');
        return cls !== null && alternatives(cls, doc).some((alt) => tokens(alt).includes('appearance-none')) ? 'drawn' : false;
    }
    return false;
}

/** True when the tag is a live region (`role` status, alert or log, or `aria-live` not off). */
function isLiveRegion(tag) {
    const role = getAttr(tag, 'role');
    const live = getAttr(tag, 'aria-live');
    return (role !== null && !isDynamic(role) && /\b(?:status|alert|log)\b/.test((role.value ?? '').toLowerCase()))
        || (live !== null && (live.value ?? '').trim().toLowerCase() !== 'off');
}

/** The `hx-swap-oob` value when an out of band swap replaces the element itself, else null. */
function replacingSwap(tag) {
    const oob = getAttr(tag, 'hx-swap-oob');
    if (!oob || isDynamic(oob)) {
        return null;
    }
    const value = (oob.value ?? '').trim().toLowerCase();
    return value === '' || value === 'true' || value.startsWith('outerhtml') ? (oob.value ?? '') : null;
}

/**
 * True for a control that is always disabled: a `disabled` attribute the
 * source states. A Lit binding (`?disabled=${...}`, `.disabled=${...}`) or a
 * printed value disables it only at times, so its boundary is checked.
 */
function isStaticallyDisabled(tag) {
    return tag.attrs.some((attr) => attr.name.toLowerCase() === 'disabled' && !attr.conditional && (attr.value === null || !attr.value.includes(FILL)));
}

/**
 * True for a field nobody sees: it or an element around it is `hidden`,
 * `sr-only` or hidden from assistive technology (a honeypot field).
 */
function isUnseenField(tag) {
    for (let node = tag; node; node = node.parent) {
        const cls = getAttr(node, 'class');
        const list = cls && cls.value !== null ? tokens(cls.value) : [];
        if (getAttr(node, 'hidden') !== null || list.includes('sr-only') || list.includes('hidden') || isHidden(node)) {
            return true;
        }
    }
    return false;
}

/**
 * field-border on one tag. A class printed at run time is judged on what the
 * source states: a light color in any of the lists it can print fails; the
 * missing color fails only when every expression of the value prints
 * literals the source states and none of them sets a border color, since a
 * variable, a call or a constant of another file may hold the color.
 */
function checkFieldBorder(tag, cls, lists, literalOnly, doc, report) {
    const control = isStaticallyDisabled(tag) ? false : fieldControl(tag, doc);
    // The width may come from a value the source does not state (an
    // imported box constant) or from a field component class: a light
    // border color stated beside it is then read with a width.
    const widened = (list) => (control && (!literalOnly || list.some((token) => FIELD_COMPONENT_CLASSES.has(token))) ? ['border', ...list] : list);
    let weak = lists.map((list) => weakBoundary(widened(list), control, { requireColor: false })).find((found) => found !== null) ?? null;
    if (weak === null && control === 'field' && literalOnly && !lists.some(statesBorderColor)) {
        weak = lists.map((list) => weakBoundary(list, control)).find((found) => found !== null) ?? null;
    }
    if (weak) {
        report(tag.start, 'field-border', `<${tag.name}> draws its boundary with ${weak}`);
    }
    // Only a field whose classes the source states in full (every branch of
    // a ternary of literals included): a value printed at run time may draw
    // the boundary.
    if (control === 'field' && literalOnly && !lists.some(drawsOwnBoundary) && !isUnseenField(tag)) {
        checkBoundaryWrapper(tag, doc, report);
    }
}

function checkTag(tag, doc, report, forms) {
    const cls = getAttr(tag, 'class');
    const { lists: classLists, literalOnly } = cls ? classAlternatives(cls, doc) : { lists: [], literalOnly: true };

    // field-border
    if (cls) {
        checkFieldBorder(tag, cls, classLists, literalOnly, doc, report);
        // Text contrast is about text: an element hidden from assistive
        // technology is decoration (an icon badge), held to 3:1, which
        // primary on its own tints reaches.
        const ariaHidden = getAttr(tag, 'aria-hidden');
        if (!(ariaHidden && (ariaHidden.value ?? '').trim() === 'true') && classLists.some(hasTintText)) {
            report(tag.start, 'tint-text', `<${tag.name}> puts text-primary on a primary tint (or text-info on an info tint)`);
        }
        // A value with expressions is judged as one list (the ring may come
        // from a name the fill does not share a literal with), and only on
        // a ring it states: the rest of it is not known here.
        const filled = isDynamic(cls)
            ? hasFilledFocus(classLists.flat())
            : classLists.some((list) => hasFilledFocus(list, true));
        if (FILLED_CONTROLS.has(tag.name) && filled) {
            report(tag.start, 'filled-focus', `<${tag.name}> is filled with a solid color and its focus ring has that color and no gap`);
        }
    } else if (doc.kind === 'template' && !tag.dynamicAttrs && !isStaticallyDisabled(tag)
        && fieldControl(tag, doc) === 'field' && !isUnseenField(tag)) {
        // A field without classes draws no boundary under the preflight of
        // the theme stylesheet: the box around it does. Templates only: a
        // script may render into a shadow root or into the checkout, where
        // the field keeps the browser's own border.
        checkBoundaryWrapper(tag, doc, report);
    }

    // swapped-live-region: the element itself, or an element that holds it,
    // is replaced by an out of band swap, so the region is created again
    // together with its text.
    if (isLiveRegion(tag)) {
        const swap = replacingSwap(tag);
        if (swap !== null) {
            report(tag.start, 'swapped-live-region', `<${tag.name}> is a live region replaced by hx-swap-oob="${swap}"`);
        } else {
            for (let parent = tag.parent; parent; parent = parent.parent) {
                const outer = replacingSwap(parent);
                if (outer !== null) {
                    report(tag.start, 'swapped-live-region', `<${tag.name}> is a live region inside <${parent.name}> replaced by hx-swap-oob="${outer}"`);
                    break;
                }
            }
        }
    }

    // password-autocomplete, signin-autocomplete
    if (tag.name === 'input') {
        const type = getAttr(tag, 'type');
        const typeValue = type && !isDynamic(type) ? (type.value ?? '').trim().toLowerCase() : null;
        const autocomplete = getAttr(tag, 'autocomplete');
        const canPrintOff = autocomplete !== null && alternatives(autocomplete, doc)
            .some((alt, index) => (index === 0 && isDynamic(autocomplete) ? false : /(?:^|\s)off(?:\s|$)/i.test(alt.trim())));
        if (typeValue === 'password') {
            if (autocomplete === null) {
                if (!tag.dynamicAttrs) {
                    report(tag.start, 'password-autocomplete', 'password field without an autocomplete token');
                }
            } else if (canPrintOff) {
                report(tag.start, 'password-autocomplete', 'password field that can print autocomplete="off"');
            } else if (!isDynamic(autocomplete) && !/\b(?:current|new)-password\b/.test(autocomplete.value ?? '')) {
                report(tag.start, 'password-autocomplete', `password field with autocomplete="${autocomplete.value ?? ''}"`);
            }
        } else if (canPrintOff && (typeValue === 'email' || typeValue === 'text' || typeValue === null)) {
            const name = getAttr(tag, 'name');
            const nameValue = name && !isDynamic(name) ? (name.value ?? '') : '';
            const inSignInForm = forms.some((form) => form.hasPassword && tag.start > form.start && tag.start < form.end);
            const identifier = typeValue === 'email' || /user(?:name)?|e-?mail|login/i.test(nameValue);
            if (identifier && (inSignInForm || /username/i.test(nameValue))) {
                report(tag.start, 'signin-autocomplete', 'sign-in identifier field that can print autocomplete="off"');
            }
        }
    }

    // positive-tabindex
    const tabindex = getAttr(tag, 'tabindex');
    if (tabindex && !isDynamic(tabindex) && /^\s*\+?[1-9]\d*\s*$/.test(tabindex.value ?? '')) {
        report(tag.start, 'positive-tabindex', `tabindex="${tabindex.value.trim()}" on <${tag.name}>`);
    }

    // viewport-zoom
    if (tag.name === 'meta') {
        const name = getAttr(tag, 'name');
        const content = getAttr(tag, 'content');
        if (name && /^viewport$/i.test(name.value ?? '') && content && !isDynamic(content) && blocksZoom(content.value ?? '')) {
            report(tag.start, 'viewport-zoom', `viewport meta "${content.value}" blocks zooming`);
        }
    }

    checkLiteralNames(tag, report, doc);
    if (doc.kind === 'template') {
        checkHiddenNameSpace(tag, doc, report);
    }

    // img-alt, iframe-title
    if (tag.name === 'img' && !tag.dynamicAttrs && getAttr(tag, 'alt') === null && !isHidden(tag)) {
        report(tag.start, 'img-alt', '<img> without alt');
    }
    if (tag.name === 'iframe' && !tag.dynamicAttrs && getAttr(tag, 'title') === null && !isHidden(tag)) {
        report(tag.start, 'iframe-title', '<iframe> without title');
    }
}

/**
 * A field that styles no boundary of its own (the quantity field between its
 * stepper buttons) is drawn by the nearest of its three closest ancestors
 * that has a full boundary (a border on every side, an outline or a ring):
 * that box must use a field color. A class printed at run time is read
 * through the lists it can print (each branch of a ternary); an ancestor
 * whose classes are all printed from values the source does not state stops
 * the search.
 */
function checkBoundaryWrapper(field, doc, report) {
    let parent = field.parent;
    for (let level = 0; parent && level < 3; level++, parent = parent.parent) {
        const cls = getAttr(parent, 'class');
        if (!cls || cls.value === null) {
            continue;
        }
        const { lists, literalOnly } = classAlternatives(cls, doc);
        const drawing = lists.filter(drawsFullBoundary);
        if (!drawing.length) {
            if (!literalOnly && !tokens(cls.value).length) {
                return;
            }
            continue;
        }
        const requireColor = literalOnly && !lists.some(statesBorderColor);
        const weak = drawing.map((list) => weakBoundary(list, 'field', { requireColor })).find((found) => found !== null);
        if (weak) {
            report(parent.start, 'field-border', `<${parent.name}> draws the boundary of the <${field.name}> inside it with ${weak}`);
        }
        return;
    }
}

/**
 * Sets `parent` on every open tag: the nearest open element that is not
 * closed yet. A close tag closes the last open element of its name and every
 * element opened after it; a close tag with no open element of its name is
 * ignored, so markup split over PHP branches stays readable.
 */
export function linkParents(tags) {
    const stack = [];
    for (const tag of tags) {
        if (tag.type === 'open') {
            tag.parent = stack.length ? stack[stack.length - 1] : null;
            if (!tag.selfClosing && !VOID_ELEMENTS.has(tag.name)) {
                stack.push(tag);
            }
        } else {
            for (let k = stack.length - 1; k >= 0; k--) {
                if (stack[k].name === tag.name) {
                    stack.length = k;
                    break;
                }
            }
        }
    }
    return tags;
}

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

// Inline elements whose text joins the name of the control around them.
const PHRASING = new Set(['span', 'strong', 'em', 'b', 'i', 'small', 'abbr', 'bdi', 'bdo', 'cite', 'code', 'data', 'kbd', 'mark', 'q', 's', 'samp', 'sub', 'sup', 'time', 'u', 'var']);

/**
 * What comes before `offset` in a template, skipping the PHP blocks that
 * print nothing (`<?php if (...): ?>`): `{ kind, sample }` with kind `none`
 * (start of the file), `space`, `tag` (a `>`), `text` (a literal word,
 * sample = its end), `phrase` (a printed phrase, `<?= __('Remove') ?>`) or
 * `printed` (another printed value, which may end with markup).
 */
function contentBefore(offset, doc) {
    let k = offset - 1;
    while (k >= 0) {
        const c = doc.maskedAt(k);
        if (c !== FILL) {
            break;
        }
        const block = (doc.blocks ?? []).find((candidate) => candidate.start <= k && k < candidate.end);
        if (!block) {
            return { kind: 'printed', sample: '' };
        }
        if (block.code.startsWith('<?=') || /\b(?:echo|print|printf)\b/.test(block.code)) {
            return /\b__\(/.test(block.code) ? { kind: 'phrase', sample: block.code.replace(/\s+/g, ' ') } : { kind: 'printed', sample: '' };
        }
        k = block.start - 1;
    }
    if (k < 0) {
        return { kind: 'none', sample: '' };
    }
    const c = doc.maskedAt(k);
    if (/\s/.test(c)) {
        return { kind: 'space', sample: '' };
    }
    if (c === '>') {
        return { kind: 'tag', sample: '' };
    }
    let from = k;
    while (from > 0 && !/[\s>]/.test(doc.maskedAt(from - 1)) && doc.maskedAt(from - 1) !== FILL) {
        from--;
    }
    return { kind: 'text', sample: doc.masked.slice(from - doc.base, k + 1 - doc.base) };
}

/**
 * hidden-name-space: a visually hidden inline element (`sr-only`) that joins
 * its name to the visible word before it. Magento's HTML minifier drops a
 * space between `>` and `<` (also before `<?=`) unless the `>` closes a PHP
 * tag or a bare inline tag name, so `<?= __('Remove') ?><span
 * class="sr-only"> <?= $name ?>` reads "RemoveFusion Backpack". The space
 * goes before the element, after the PHP close tag. Read: content that starts
 * with a space; content that starts on a new line right after a word; and
 * content glued to a word with no space at all. A PHP block that prints
 * nothing is looked through; a printed value other than a phrase may end
 * with markup and does not count as a word for the glued case.
 */
function checkHiddenNameSpace(tag, doc, report) {
    if (!PHRASING.has(tag.name)) {
        return;
    }
    const cls = getAttr(tag, 'class');
    if (!cls || cls.value === null || !tokens(cls.value).includes('sr-only')) {
        return;
    }
    const label = `<${tag.name} class="sr-only">`;
    const first = doc.maskedAt(tag.end);
    if (first === ' ' || first === '\t') {
        report(tag.start, 'hidden-name-space', `${label} starts with a space the HTML minifier drops: put the space before the element`);
        return;
    }
    const before = contentBefore(tag.start, doc);
    const what = before.kind === 'text' ? `"${before.sample}"` : (before.kind === 'phrase' ? `the printed phrase ${before.sample}` : 'a printed value');
    if ((first === '\n' || first === '\r') && ['text', 'phrase', 'printed'].includes(before.kind)) {
        report(tag.start, 'hidden-name-space', `${label} follows ${what} with no space and starts on a new line the HTML minifier joins: put a space before the element`);
    } else if (first !== undefined && (first === FILL || /[\p{L}\p{N}]/u.test(first))
        && (before.kind === 'phrase' || (before.kind === 'text' && /[\p{L}\p{N}]$/u.test(before.sample)))) {
        // A word joined to a word; punctuation between them (", My
        // Orders") keeps the two apart.
        report(tag.start, 'hidden-name-space', `${label} is glued to ${what} with no space: the name reads as one word, put a space before the element`);
    }
}

// The English list of the Lighthouse link text audit.
const GENERIC_LINK_TEXTS = new Set(['click here', 'click this', 'go', 'here', 'information', 'learn more', 'more', 'more info', 'more information', 'right here', 'read more', 'see more', 'start', 'this']);

/**
 * The text a link prints as far as the source states it, or null when a part
 * of it is only known at run time. `code` is the source between the tags.
 */
export function statedLinkText(code) {
    let unknown = false;
    const literalOf = (expression) => {
        const literals = [...expression.matchAll(/'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"/g)].map((m) => m[1] ?? m[2]);
        if (literals.length !== 1) {
            unknown = true;
            return '';
        }
        return literals[0];
    };
    const text = code
        .replace(/<svg\b[\s\S]*?<\/svg>/g, ' ')
        .replace(/<\?(=|php\b)([\s\S]*?)\?>/g, (block, open, body) => {
            if (open !== '=' && !/\b(?:echo|print|printf)\b/.test(body)) {
                return '';
            }
            const phrase = /\b__\(\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\s*\)/.exec(body);
            if (!phrase) {
                unknown = true;
                return '';
            }
            return literalOf(phrase[1]);
        })
        .replace(/\$\{([^{}]*)\}/g, (expression, body) => literalOf(body))
        .replace(/<[^>]*>/g, ' ');
    if (unknown || text.includes('${')) {
        return null;
    }
    return text.replace(/&\w+;|[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function checkLinkText(tag, doc, report) {
    if (tag.name !== 'a' || typeof doc.source !== 'string') {
        return;
    }
    const end = doc.source.indexOf('</a', tag.end);
    if (end === -1) {
        return;
    }
    const text = statedLinkText(doc.source.slice(tag.end, end));
    if (text !== null && GENERIC_LINK_TEXTS.has(text.toLowerCase())) {
        report(tag.start, 'generic-link-text', `<a> reads "${text}" and names no target`);
    }
}

const NEW_TAB_NOTICE = /opens in a new (?:tab|window)|new_?tab/i;
const NEW_TAB_ATTRIBUTE = /(?:^|\s)target\s*=\s*\\?["']_blank/;

/**
 * new-tab-notice on a link the source states as a tag. A PHP class builds a
 * link in parts: checkNewTabStrings() reads it.
 */
function checkNewTab(tag, doc, report) {
    // The text as written: PHP blocks and expressions are not masked in it.
    const written = (from, to) => (typeof doc.source === 'string' ? doc.source.slice(from, to) : doc.masked.slice(from - doc.base, to - doc.base));
    const rawAttribute = (attr) => (attr.start < 0 ? attr.value ?? '' : written(attr.start, attr.end));
    if (tag.name !== 'a' || doc.kind === 'class' || !tag.attrs.some((attr) => attrName(attr) === 'target' && rawAttribute(attr).includes('_blank'))) {
        return;
    }
    const label = getAttr(tag, 'aria-label');
    let name;
    if (label) {
        name = rawAttribute(label);
    } else {
        // A part hidden from the accessibility tree is in no name.
        name = written(tag.end, Infinity).split('</a', 1)[0]
            .replace(/<([a-z][\w-]*)\b[^>]*\baria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, ' ');
    }
    if (!NEW_TAB_NOTICE.test(name)) {
        report(tag.start, 'new-tab-notice', label ? 'the aria-label of a link that opens a new tab does not say so' : 'a link opens a new tab and its text does not say so');
    }
}

/**
 * new-tab-notice on the attribute strings kept outside a tag: the link they
 * end up in is not stated, so the words are looked for in the whole file.
 */
function checkNewTabStrings(strings, tags, report) {
    if (strings.some((string) => /opens in a new (?:tab|window)/i.test(string.value))) {
        return;
    }
    for (const string of strings) {
        if (NEW_TAB_ATTRIBUTE.test(string.value) && !tags.some((tag) => tag.start <= string.start && string.start < tag.end)) {
            report(string.start, 'new-tab-notice', 'a string adds target="_blank" to a link and the file never says "(opens in a new tab)"');
        }
    }
}

const NAME_ATTRIBUTES = new Set(['aria-label', 'aria-roledescription', 'aria-description', 'aria-placeholder', 'placeholder', 'title']);

function checkLiteralNames(tag, report, doc) {
    for (const attr of tag.attrs) {
        if (attr.conditional || attr.value === null || attr.name.startsWith('.') || attr.name.startsWith('?')) {
            continue;
        }
        const name = attr.name.toLowerCase();
        if (!NAME_ATTRIBUTES.has(name) || doc.literalAllowed?.(attr.start)) {
            continue;
        }
        if (!attr.value.includes(FILL)) {
            if (/\p{L}/u.test(attr.value)) {
                report(tag.start, 'literal-name', `${name}="${attr.value.trim()}" on <${tag.name}> is not translated`);
            }
            continue;
        }
        // A name printed in part: the literal words around the printed value
        // stay English, and their order is fixed for every language.
        const words = literalWords(attr.value);
        if (words.length) {
            report(tag.start, 'literal-name', `${name} on <${tag.name}> holds the literal text "${words.join(' ... ')}" beside a printed value: the whole name is one translated phrase`);
        }
    }
}

function isHidden(tag) {
    const hidden = getAttr(tag, 'aria-hidden');
    const role = getAttr(tag, 'role');
    return (hidden !== null && (hidden.value ?? '').trim() === 'true')
        || (role !== null && /^(?:presentation|none)$/.test((role.value ?? '').trim()));
}

/** True when a viewport content string disables zoom or caps it below 2. */
export function blocksZoom(content) {
    const parts = Object.fromEntries(content.split(/[,;]/).map((part) => {
        const [key, value = ''] = part.split('=');
        return [key.trim().toLowerCase(), value.trim().toLowerCase()];
    }));
    if (parts['user-scalable'] === 'no' || parts['user-scalable'] === '0') {
        return true;
    }
    return parts['maximum-scale'] !== undefined && Number.parseFloat(parts['maximum-scale']) < 2;
}

/** Form spans of a document, with whether they hold a static password field. */
function formSpans(tags) {
    const spans = [];
    const open = [];
    for (const tag of tags) {
        if (tag.type === 'open' && tag.name === 'form') {
            const span = { start: tag.start, end: Infinity, hasPassword: false };
            spans.push(span);
            open.push(span);
        } else if (tag.type === 'close' && tag.name === 'form' && open.length) {
            open.pop().end = tag.start;
        } else if (tag.type === 'open' && tag.name === 'input') {
            const type = getAttr(tag, 'type');
            if (type && /^\s*password\s*$/i.test(type.value ?? '')) {
                open.forEach((span) => { span.hasPassword = true; });
            }
        }
    }
    return spans;
}

const PRINTED_ATTRIBUTE = /([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;

/**
 * Adds the attributes a masked expression in attribute position can print
 * (`<?= $oob ? 'hx-swap-oob="outerHTML"' : '' ?>`), read from its string
 * literals, after the attributes the tag states. They are marked
 * `conditional`; a stated attribute of the same name wins.
 */
function addPrintedAttributes(tag, doc) {
    for (const run of tag.dynamicRuns) {
        for (const string of doc.strings) {
            if (string.start < run.start || string.start >= run.end || !/=\s*["']/.test(string.value)) {
                continue;
            }
            PRINTED_ATTRIBUTE.lastIndex = 0;
            let m;
            while ((m = PRINTED_ATTRIBUTE.exec(string.value)) !== null) {
                const value = m[2] ?? m[3] ?? null;
                tag.attrs.push({ name: m[1], value, start: -1, end: -1, conditional: true });
            }
        }
    }
}

function checkDocument(doc, report) {
    const tags = linkParents(scanTags(doc.masked, doc.base));
    for (const tag of tags) {
        if (tag.type === 'open' && tag.dynamicRuns.length) {
            addPrintedAttributes(tag, doc);
        }
    }
    const forms = formSpans(tags);
    for (const tag of tags) {
        if (tag.type === 'open') {
            checkTag(tag, doc, report, forms);
            checkLinkText(tag, doc, report);
            checkNewTab(tag, doc, report);
        }
    }
    return tags;
}

const CONTROL_CLASS_VARIABLE = /\$(?:input|field|select|textarea|control)[A-Za-z]*Class(?:es|List)?\b\s*(?:\.?=)/g;

function checkPhpCode(source, php, report) {
    for (const block of php.blocks) {
        CONTROL_CLASS_VARIABLE.lastIndex = 0;
        let m;
        while ((m = CONTROL_CLASS_VARIABLE.exec(block.code)) !== null) {
            const from = block.start + m.index;
            const end = endOfStatement(source, from + m[0].length, block.end);
            // The literals of the statement are read as one list, so a list
            // concatenated over several lines still counts.
            const list = php.strings
                .filter((string) => string.start > from && string.start < end)
                .flatMap((string) => tokens(string.value));
            const weak = weakBoundary(list, 'field');
            if (weak) {
                report(from, 'field-border', `${m[0].replace(/\s*\.?=$/, '')} draws a boundary with ${weak}`);
            }
        }
    }
}

/** Offset of the `;` that ends the PHP statement started at `from`. */
function endOfStatement(source, from, limit) {
    let depth = 0;
    for (let k = from; k < limit; k++) {
        const c = source[k];
        if (c === "'" || c === '"') {
            k = readQuoted(source, k, c, false) - 1;
        } else if (c === '(' || c === '[') {
            depth++;
        } else if (c === ')' || c === ']') {
            depth--;
        } else if (c === ';' && depth <= 0) {
            return k;
        }
    }
    return limit;
}

const BOUND_BY_ASSIGNMENT = /([A-Za-z_$][\w$]*)\s*(?::\s*[\w$.<>[\]| ]+?)?\s*=\s*$/;
const BOUND_AS_PROPERTY = /(?:^|[{,\n])\s*([A-Za-z_$][\w$]*)\s*:\s*$/;

/**
 * The string literals of a script bound to a name: `const NAME = '...'`,
 * `name: '...'` in an object, `this.name = '...'`, as `{ name, value,
 * start }`. A template literal counts up to its first expression.
 */
export function boundLiterals(source, lexed) {
    const out = [];
    for (const string of lexed.strings) {
        const quote = source[string.start - 1];
        if (quote !== "'" && quote !== '"' && quote !== '`') {
            continue;
        }
        const before = lexed.code.slice(Math.max(0, string.start - 161), string.start - 1);
        let m = BOUND_BY_ASSIGNMENT.exec(before);
        if (m) {
            const equals = before.lastIndexOf('=');
            if ('=!<>+-*/%&|^?'.includes(before[equals - 1] ?? '')) {
                m = null;
            }
        }
        m = m ?? BOUND_AS_PROPERTY.exec(before);
        if (m) {
            out.push({ name: m[1], value: string.value, start: string.start });
        }
    }
    return out;
}

const CONTROL_WORDS = new Set(['input', 'field', 'select', 'textarea', 'control']);
const CONTROL_NAME_ENDS = new Set([...CONTROL_WORDS, 'class', 'classes', 'classname', 'box']);

/**
 * True for a name that holds the classes of a field: `input` (a key of a
 * class map), `inputClass`, `fieldClasses`, `HOSTED_FIELD_BOX`.
 */
export function isControlClassName(name) {
    const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_]+/).filter(Boolean);
    return words.some((word) => CONTROL_WORDS.has(word)) && CONTROL_NAME_ENDS.has(words[words.length - 1]);
}

/**
 * field-border on the class literals a script keeps under a name that holds
 * the classes of a field (the class map a base element passes to its input,
 * the box of a hosted field). A part of a class list: a light color fails,
 * the missing color does not (the color may be added where it is used).
 */
function checkControlConstants(bound, report) {
    for (const entry of bound) {
        const list = tokens(entry.value.replace(/\$\{[^}]*\}/g, ' '));
        // A list with a field component class (`area.className =
        // 'hc-field-control ...'`) is the class of a field whatever its name.
        const component = list.some((token) => FIELD_COMPONENT_CLASSES.has(token));
        if (!component && !isControlClassName(entry.name)) {
            continue;
        }
        const weak = weakBoundary(component ? ['border', ...list] : list, 'field', { requireColor: false });
        if (weak) {
            report(entry.start, 'field-border', `${entry.name} holds the classes of a field with ${weak}`);
        }
    }
}

// An accessible name or description set from script with a literal.
const SCRIPT_NAME = /\bsetAttribute\(\s*(['"])(aria-label|aria-description|aria-roledescription|aria-placeholder|placeholder|title)\1\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3|\.(ariaLabel|ariaDescription|ariaRoleDescription|ariaPlaceholder|placeholder)\s*=(?!=)\s*(['"`])((?:\\.|(?!\6)[^\\])*)\6/g;

function checkScriptNames(lexed, report, literalAllowed) {
    let m;
    SCRIPT_NAME.lastIndex = 0;
    while ((m = SCRIPT_NAME.exec(lexed.code)) !== null) {
        const name = m[2] ?? m[5];
        const words = literalWords(m[4] ?? m[7]);
        if (words.length && !literalAllowed(m.index)) {
            report(m.index, 'literal-name', `${name} set from script to the literal "${words.join(' ... ')}" is not translated`);
        }
    }
}

/**
 * The literal runs of a name that hold a word (two letters or more), with
 * template expressions, masked parts and character references removed.
 */
function literalWords(value) {
    return value
        .replace(/\$\{[^}]*\}/g, FILL)
        .split(FILL)
        .map((part) => part.replace(/&(?:#\d+|#x[\da-f]+|\w+);/gi, ' ').trim())
        .filter((part) => /\p{L}{2}/u.test(part));
}

function checkStrings(strings, report) {
    // A literal that holds both halves of a tint pair is a class list
    // wherever it is used (a constant, a classMap key, a PHP variable).
    for (const string of strings) {
        if (string.value.includes('primary') || string.value.includes('info')) {
            if (hasTintText(tokens(string.value.replace(/\$\{[^}]*\}/g, ' ')))) {
                report(string.start, 'tint-text', 'class string puts text-primary on a primary tint (or text-info on an info tint)');
            }
        }
        if (string.value.includes('bg-primary') || string.value.includes('bg-accent')) {
            if (hasFilledFocus(tokens(string.value.replace(/\$\{[^}]*\}/g, ' ')))) {
                report(string.start, 'filled-focus', 'class string fills a control with a solid color and gives its focus ring that color and no gap');
            }
        }
    }
}

const APPLY = /@apply\s+([^;{}]+);/g;

function checkStylesheet(source, report) {
    let m;
    APPLY.lastIndex = 0;
    while ((m = APPLY.exec(source)) !== null) {
        if (hasTintText(tokens(m[1]))) {
            report(m.index, 'tint-text', '@apply puts text-primary on a primary tint (or text-info on an info tint)');
        }
        if (hasFilledFocus(tokens(m[1]))) {
            report(m.index, 'filled-focus', '@apply fills a control with a solid color and gives its focus ring that color and no gap');
        }
    }
}

// The rules that hold on the markup a PHP class spells through its literals.
// literal-name does not: a literal there is often a value passed to __() or a
// class constant, which the reader cannot tell from a written name.
const CLASS_RULES = new Set(['swapped-live-region', 'positive-tabindex', 'tint-text', 'filled-focus', 'field-border', 'img-alt', 'iframe-title', 'viewport-zoom', 'password-autocomplete', 'signin-autocomplete', 'new-tab-notice']);

// `a11y-literal: <reason>` in a comment of any kind; the reason starts with a
// letter, so `<!-- a11y-literal: -->` gives none.
const LITERAL_MARKER = /a11y-literal:\s*\p{L}/u;

const TABINDEX_SCRIPT =/\.tabIndex\s*=\s*\+?([1-9]\d*)\b|setAttribute\(\s*['"]tabindex['"]\s*,\s*['"]?\+?([1-9]\d*)['"]?\s*\)/g;

/**
 * Checks one source text. `kind` is `template`, `layout`, `script` or
 * `stylesheet`. Returns `[{ line, rule, message }]`, one per line and rule.
 */
export function checkSource(source, kind) {
    const lineOf = lineIndex(source);
    const lines = source.split('\n');
    const seen = new Set();
    const hits = [];
    const report = (offset, rule, message) => {
        if (kind === 'class' && !CLASS_RULES.has(rule)) {
            return;
        }
        const line = lineOf(offset);
        const key = `${line}\u0000${rule}`;
        if (!seen.has(key)) {
            seen.add(key);
            hits.push({ line, rule, message });
        }
    };
    // A literal name that is the same in every language carries the marker
    // on its own line or on the line above.
    const literalAllowed = (offset) => {
        const line = lineOf(offset);
        return LITERAL_MARKER.test(lines[line - 1] ?? '') || LITERAL_MARKER.test(lines[line - 2] ?? '');
    };

    if (kind === 'template') {
        const php = maskPhp(source);
        const doc = {
            kind, source, masked: php.masked, base: 0, strings: php.strings, expressions: php.blocks, blocks: php.blocks, maskedAt: (offset) => php.masked[offset], literalAllowed,
        };
        const tags = checkDocument(doc, report);
        checkNewTabStrings(php.strings, tags, report);
        checkPhpCode(source, php, report);
        checkStrings(php.strings, report);
    } else if (kind === 'layout') {
        const doc = { kind, masked: source, base: 0, strings: [], maskedAt: (offset) => source[offset], literalAllowed };
        const tags = scanTags(source, 0).filter((tag) => tag.type === 'open' && tag.name === 'meta');
        for (const tag of tags) {
            checkTag(tag, doc, report, []);
        }
    } else if (kind === 'class') {
        const { masked, strings } = maskPhpClass(source);
        checkDocument({ kind, masked, base: 0, strings: [], maskedAt: (offset) => masked[offset] }, report);
        checkNewTabStrings(strings, [], report);
        checkStrings(strings, report);
    } else if (kind === 'script') {
        const lexed = lexScript(source);
        const bound = boundLiterals(source, lexed);
        const names = new Map();
        for (const entry of bound) {
            if (!names.has(entry.name)) {
                names.set(entry.name, []);
            }
            names.get(entry.name).push(entry.value);
        }
        for (const template of lexed.templates) {
            if (template.tag === 'css') {
                continue;
            }
            const masked = template.masked;
            checkDocument({
                kind,
                source,
                masked,
                base: template.start,
                strings: lexed.strings,
                expressions: lexed.expressions,
                names,
                maskedAt: (offset) => masked[offset - template.start],
                literalAllowed,
            }, report);
        }
        checkControlConstants(bound, report);
        checkScriptNames(lexed, report, literalAllowed);
        for (const string of lexed.strings) {
            if (string.quote !== '`' && /<[A-Za-z]/.test(string.value)) {
                const masked = string.value;
                checkDocument({ kind, masked, base: string.start, strings: [], maskedAt: (offset) => masked[offset - string.start], literalAllowed }, report);
            }
        }
        checkStrings(lexed.strings.filter((string) => !isCssTemplatePart(string, lexed.templates)), report);
        let m;
        TABINDEX_SCRIPT.lastIndex = 0;
        while ((m = TABINDEX_SCRIPT.exec(lexed.code)) !== null) {
            report(m.index, 'positive-tabindex', `tabindex ${m[1] ?? m[2]} set from script`);
        }
        if (!lexed.ok) {
            // The rest of the file was read as one literal, so its markup was
            // never checked: that is a failure of the gate, not a pass.
            report(lexed.problemAt, 'parse', 'the script could not be read to its end from this literal: nothing after it was checked');
        }
    } else if (kind === 'stylesheet') {
        // Comments are blanked so a commented example does not count.
        checkStylesheet(source.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' ')), report);
    }
    hits.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
    return hits;
}

function isCssTemplatePart(string, templates) {
    return string.quote === '`' && templates.some((template) => template.tag === 'css' && string.start >= template.start && string.end <= template.end);
}

// ---------------------------------------------------------------- command line

export const KINDS = ['template', 'layout', 'script', 'stylesheet', 'class'];

/**
 * Runs the gate on a repository root; returns `{ files, counts, exempted,
 * hits }`, `counts` being the number of files read per kind and `exempted`
 * the links NEW_TAB_EXEMPTIONS leaves out.
 */
export function runGate(root) {
    const files = collectFiles(root);
    const counts = Object.fromEntries(KINDS.map((kind) => [kind, 0]));
    const hits = [];
    let exempted = 0;
    for (const file of files) {
        counts[file.kind]++;
        const source = readFileSync(file.path, 'utf8');
        const rel = relative(root, file.path).split(sep).join('/');
        const exemption = NEW_TAB_EXEMPTIONS.find((entry) => entry.file === rel);
        const found = checkSource(source, file.kind);
        const links = found.filter((hit) => hit.rule === 'new-tab-notice');
        const exempt = exemption !== undefined && links.length === exemption.links;
        if (exempt) {
            exempted += links.length;
        } else if (exemption && links.length < exemption.links) {
            hits.push({ file: rel, line: 1, rule: 'new-tab-notice', message: `NEW_TAB_EXEMPTIONS lists ${exemption.links} for this file, which has ${links.length}: update the entry` });
        }
        for (const hit of found) {
            if (!exempt || hit.rule !== 'new-tab-notice') {
                hits.push({ file: rel, ...hit });
            }
        }
    }
    hits.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
    return { files: files.length, counts, exempted, hits };
}

export function parseCliArgs(argv) {
    const options = { root: DEFAULT_ROOT, json: null };
    for (let k = 0; k < argv.length; k++) {
        const arg = argv[k];
        if (arg === '--root' || arg === '--json') {
            const value = argv[k + 1];
            if (value === undefined || value.startsWith('--')) {
                throw new Error(`${arg} needs a value`);
            }
            options[arg.slice(2)] = resolve(value);
            k++;
        } else if (arg === '--help' || arg === '-h') {
            options.help = true;
        } else {
            throw new Error(`unknown argument ${arg}`);
        }
    }
    return options;
}

const USAGE = 'Usage: node a11y-static.mjs [--root <repositoryRoot>] [--json <file>]';

export function main(argv) {
    let options;
    try {
        options = parseCliArgs(argv);
    } catch (error) {
        console.error(`${error.message}\n${USAGE}`);
        return 2;
    }
    if (options.help) {
        process.stdout.write(`${USAGE}\n`);
        return 0;
    }
    try {
        if (!statSync(options.root).isDirectory()) {
            throw new Error('not a directory');
        }
    } catch {
        console.error(`--root ${options.root} is not a directory\n${USAGE}`);
        return 2;
    }
    const result = runGate(options.root);
    if (options.json) {
        writeFileSync(options.json, `${JSON.stringify({ rules: RULES, ...result }, null, 2)}\n`);
    }
    if (result.files === 0) {
        console.error(`a11y-static: no source file under ${options.root}`);
        return 1;
    }
    for (const hit of result.hits) {
        process.stdout.write(`${hit.file}:${hit.line} ${hit.rule} ${hit.message}\n`);
    }
    const count = result.hits.length;
    const perKind = KINDS.map((kind) => `${result.counts[kind]} ${kind}`).join(', ');
    console.error(`a11y-static: ${result.files} files (${perKind}), ${count} ${count === 1 ? 'failure' : 'failures'}${result.exempted ? `, ${result.exempted} ${result.exempted === 1 ? 'link' : 'links'} exempt from new-tab-notice` : ''}`);
    // On this repository every kind exists: a kind read zero times means a
    // source tree moved and the gate silently stopped reading it.
    const missing = options.root === DEFAULT_ROOT ? KINDS.filter((kind) => result.counts[kind] === 0) : [];
    if (missing.length) {
        console.error(`a11y-static: no ${missing.join(', ')} file found under ${options.root}: a source directory moved`);
        return 1;
    }
    return count === 0 ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    process.exitCode = main(process.argv.slice(2));
}
