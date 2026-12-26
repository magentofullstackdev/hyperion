// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
    DEFAULT_ROOT,
    FILL,
    NEW_TAB_EXEMPTIONS,
    blocksZoom,
    checkSource,
    collectFiles,
    hasTintText,
    lexScript,
    linkParents,
    maskPhp,
    maskPhpClass,
    scanTags,
    splitVariant,
    weakBoundary,
} from '../a11y-static.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(HERE, '..', 'a11y-static.mjs');
const THEME = 'app/design/frontend/Magentofullstackdev/hyperion';

/** `line rule` pairs of a check, the shape every assertion compares. */
function hits(source, kind = 'template') {
    return checkSource(source, kind).map((hit) => `${hit.line} ${hit.rule}`);
}

function rules(source, kind = 'template') {
    return checkSource(source, kind).map((hit) => hit.rule);
}

// ---------------------------------------------------------------- the reader

test('PHP blocks are masked with the same length and line breaks, and their strings are kept', () => {
    const source = '<a class="x <?= $on ? \'is-on\' : "is-off" ?>">\n<?php // a comment ?>\n</a>';
    const { masked, strings } = maskPhp(source);
    assert.equal(masked.length, source.length);
    assert.equal(masked.split('\n').length, source.split('\n').length);
    assert.ok(!masked.includes('$on'));
    assert.deepEqual(strings.map((string) => string.value), ['is-on', 'is-off']);
});

test('a PHP line comment ends at the closing tag', () => {
    const { masked } = maskPhp('<?php // note ?><input type="password">');
    assert.ok(masked.endsWith('<input type="password">'));
});

test('the tag reader survives PHP inside attribute values and between attributes', () => {
    const source = [
        '<a href="<?= $escaper->escapeUrl($url) ?>"',
        '   <?php if ($blank): ?>target="_blank"<?php endif; ?>',
        '   class="p-2 <?= $active ? \'font-bold\' : \'\' ?>" data-x>Go</a>',
    ].join('\n');
    const [tag] = scanTags(maskPhp(source).masked);
    assert.equal(tag.name, 'a');
    assert.deepEqual(tag.attrs.map((attr) => attr.name), ['href', 'target', 'class', 'data-x']);
    assert.equal(tag.attrs[1].value, '_blank');
    assert.equal(tag.dynamicAttrs, true);
    assert.ok(tag.attrs[2].value.includes(FILL));
});

test('the tag reader skips comments and the content of script and style elements', () => {
    const tags = scanTags('<!-- <img src=x> --><script>if (a<b) {}</script><style>a>b{}</style><p>')
        .filter((tag) => tag.type === 'open')
        .map((tag) => tag.name);
    assert.deepEqual(tags, ['script', 'style', 'p']);
});

test('a tag that never closes is dropped and the next one is read', () => {
    const tags = scanTags('<div class="a" <span>x</span>').filter((tag) => tag.type === 'open').map((tag) => tag.name);
    assert.deepEqual(tags, ['span']);
});

test('the script reader finds template literals, nested templates and their expressions', () => {
    const source = [
        'const re = /`[\'"]/g; // a backtick ` in a comment',
        'const x = a / b / c;',
        'render() {',
        '  return html`<ul class="${this.open ? \'block\' : \'hidden\'}">${items.map((i) => html`<li>${i}</li>`)}</ul>`;',
        '}',
    ].join('\n');
    const lexed = lexScript(source);
    assert.equal(lexed.ok, true);
    assert.deepEqual(lexed.templates.map((template) => template.tag), ['html', 'html']);
    const outer = lexed.templates[0];
    assert.ok(outer.masked.startsWith('<ul class="'));
    assert.ok(!outer.masked.includes('<li>'));
    assert.equal(lexed.templates[1].masked, `<li>${FILL.repeat(4)}</li>`);
    assert.ok(lexed.strings.some((string) => string.value === 'block'));
});

test('the script reader reports a source that ends inside a literal', () => {
    assert.equal(lexScript('const a = html`<p>${x</p>`;').ok, false);
    assert.equal(lexScript('const a = `<p>`;').ok, true);
});

test('a regular expression after the condition of if, while or for is read as one', () => {
    const source = 'while (x) /`/.test(y);\nconst t = html`<input type="text" class="border border-subtle">`;\n';
    assert.equal(lexScript(source).ok, true);
    assert.deepEqual(hits(source, 'script'), ['2 field-border']);
    assert.equal(lexScript('if (a) /"/.test(b);\nconst c = "x";').ok, true);
    // After any other closing parenthesis a slash divides.
    const division = lexScript('const r = (a + b) / 2 / c;\nconst t = html`<p></p>`;');
    assert.equal(division.ok, true);
    assert.equal(division.templates.length, 1);
});

test('a script the reader cannot read to its end fails on the line of the literal it stopped in', () => {
    const source = 'const a = 1;\nconst b = html`<p>${x</p>`;\n<input type="text" class="border border-subtle">';
    assert.deepEqual(hits(source, 'script'), ['2 parse']);
});

test('variants split on the last colon outside brackets', () => {
    assert.deepEqual(splitVariant('md:hover:!text-primary'), { variant: 'md:hover:', utility: 'text-primary' });
    assert.deepEqual(splitVariant('[&_a:hover]:bg-primary/10'), { variant: '[&_a:hover]:', utility: 'bg-primary/10' });
    assert.deepEqual(splitVariant('text-sm'), { variant: '', utility: 'text-sm' });
});

// ---------------------------------------------------------------- field-border

test('field-border: a text field, a select and a textarea with border-subtle fail', () => {
    assert.deepEqual(hits('<input type="text" class="border border-subtle rounded">'), ['1 field-border']);
    assert.deepEqual(hits('<select class="w-full border border-subtle"></select>'), ['1 field-border']);
    assert.deepEqual(hits('<textarea\n  class="border-b border-subtle"></textarea>'), ['1 field-border']);
    assert.deepEqual(hits('<input name="q" class="border border-subtle">'), ['1 field-border']);
});

test('field-border: border-field, a disabled field, a button and a divider pass', () => {
    assert.deepEqual(hits('<input type="text" class="border border-field rounded">'), []);
    assert.deepEqual(hits('<input type="text" disabled class="border border-subtle">'), []);
    assert.deepEqual(hits('<input type="submit" class="border border-subtle">'), []);
    assert.deepEqual(hits('<input type="hidden" class="border border-subtle">'), []);
    assert.deepEqual(hits('<button class="border border-subtle">Go</button>'), []);
    assert.deepEqual(hits('<div class="border border-subtle"></div>'), []);
    // The sides between a quantity field and its stepper buttons.
    assert.deepEqual(hits('<input type="number" class="w-14 border-x border-subtle">'), []);
    assert.deepEqual(hits('<input type="text" class="border border-field disabled:border-subtle">'), []);
});

test('field-border: a native checkbox passes, a custom drawn one fails', () => {
    assert.deepEqual(hits('<input type="checkbox" class="border border-subtle">'), []);
    assert.deepEqual(hits('<input type="checkbox" class="appearance-none border border-subtle">'), ['1 field-border']);
});

test('field-border: the branch of a PHP ternary and a wrapper variant count', () => {
    const source = '<input type="text"\n       class="w-full <?= $error ? \'border border-error\' : \'border border-subtle\' ?>">';
    assert.deepEqual(hits(source), ['1 field-border']);
    assert.deepEqual(hits('<div class="[&_select]:border [&_select]:border-subtle"></div>'), ['1 field-border']);
    assert.deepEqual(hits('<div class="[&_select]:border [&_select]:border-field"></div>'), []);
});

test('field-border: a class list variable named after a control counts', () => {
    const fails = "<?php\n$inputClass = 'w-full px-4 border '\n    . 'border-subtle rounded-lg';\n?>";
    assert.deepEqual(hits(fails), ['2 field-border']);
    assert.deepEqual(hits("<?php $selectClass = 'border border-subtle'; ?>"), ['1 field-border']);
    assert.deepEqual(hits("<?php $inputClass = 'border border-field'; ?>"), []);
    assert.deepEqual(hits("<?php $cardClass = 'border border-subtle'; ?>"), []);
});

test('field-border: Lit class bindings are read through their string literals', () => {
    const plain = 'html`<input type="text" class="${this.compact ? "px-2" : "px-4"} border border-subtle">`';
    assert.deepEqual(hits(plain, 'script'), ['1 field-border']);
    const mapped = "html`<select class=${classMap({ 'border border-subtle': !this.invalid, 'border border-error': this.invalid })}></select>`";
    assert.deepEqual(hits(mapped, 'script'), ['1 field-border']);
    const good = "html`<select class=${classMap({ 'border border-field': !this.invalid })}></select>`";
    assert.deepEqual(hits(good, 'script'), []);
});

test('weakBoundary needs a width under the same variant', () => {
    assert.equal(weakBoundary(['border', 'border-subtle'], 'field'), 'border-subtle');
    assert.equal(weakBoundary(['border', 'border-subtle'], false), null);
    assert.equal(weakBoundary(['border-subtle'], 'field'), null);
    assert.equal(weakBoundary(['border-2', 'border-subtle'], 'drawn'), 'border-subtle');
    assert.equal(weakBoundary(['border-e', 'border-subtle'], 'field'), null);
    assert.equal(weakBoundary(['border', 'border-divider'], 'field'), 'border-divider');
});

test('field-border: a text field, select or textarea with a width and no border color fails', () => {
    assert.deepEqual(hits('<input type="text" class="w-full border rounded">'), ['1 field-border']);
    assert.deepEqual(hits('<select class="border-2 px-2"></select>'), ['1 field-border']);
    assert.deepEqual(hits('<textarea class="border-b"></textarea>'), ['1 field-border']);
    // A color under a state only leaves the resting boundary gray.
    assert.deepEqual(hits('<input type="email" class="border focus:border-primary">'), ['1 field-border']);
    assert.deepEqual(hits('<input type="text" class="border border-divider">'), ['1 field-border']);
});

test('field-border: a field color, a disabled field, a native checkbox and no width pass', () => {
    assert.deepEqual(hits('<input type="text" class="border border-error">'), []);
    assert.deepEqual(hits('<input type="text" class="border border-transparent bg-surface-raised">'), []);
    assert.deepEqual(hits('<input type="text" disabled class="border">'), []);
    assert.deepEqual(hits('<input type="checkbox" class="border">'), []);
    assert.deepEqual(hits('<input type="text" class="border-0 bg-transparent">'), []);
    assert.deepEqual(hits('<div class="border rounded"></div>'), []);
});

test('field-border: the box that draws the boundary of a field without one of its own counts', () => {
    const stepper = [
        '<div class="inline-flex h-11 items-stretch rounded-lg border border-subtle bg-surface">',
        '  <button type="button">-</button>',
        '  <input type="number" class="w-14 border-x border-subtle text-center">',
        '  <button type="button">+</button>',
        '</div>',
    ].join('\n');
    assert.deepEqual(hits(stepper), ['1 field-border']);
    assert.deepEqual(hits('<div class="border rounded">\n  <span><input type="text" class="w-full border-0"></span>\n</div>'), ['1 field-border']);
    assert.deepEqual(hits(stepper.replace('border border-subtle bg-surface', 'border border-field bg-surface')), []);
    // A field with its own boundary, or with classes printed at run time.
    assert.deepEqual(hits('<div class="border border-subtle p-4">\n<input type="text" class="border border-field">\n</div>'), []);
    assert.deepEqual(hits('<div class="border border-subtle p-4">\n<input type="text" class="<?= $fieldClass ?>">\n</div>'), []);
    // A field after the box closed is not inside it.
    assert.deepEqual(hits('<div class="border border-subtle"></div>\n<input type="text" class="w-full">'), []);
});

test('field-border: a border color printed at run time passes (a Lit ternary, a PHP ternary, a variable, an escaper call, classMap)', () => {
    assert.deepEqual(hits("html`<input class=\"border ${bad ? 'border-danger' : 'border-field'}\">`", 'script'), []);
    assert.deepEqual(hits('<input type="text" class="border <?= $hasError ? \'border-danger\' : \'border-field\' ?>">'), []);
    assert.deepEqual(hits('<input type="text" class="border <?= $borderColor ?>">'), []);
    assert.deepEqual(hits('html`<input class="border ${this.borderColor}">`', 'script'), []);
    assert.deepEqual(hits('<input type="text" class="border <?= $escaper->escapeHtmlAttr($colorClass) ?>">'), []);
    assert.deepEqual(hits("html`<input class=\"border ${classMap({ 'border-danger': this.invalid, 'border-field': !this.invalid })}\">`", 'script'), []);
});

test('field-border: a class printed at run time fails when none of the literals it can print states a border color', () => {
    assert.deepEqual(hits('<input type="text" class="border <?= $wide ? \'w-full\' : \'w-48\' ?>">'), ['1 field-border']);
    assert.deepEqual(hits("html`<input class=\"border ${this.wide ? 'w-full' : nothing}\">`", 'script'), ['1 field-border']);
    assert.deepEqual(hits("html`<select class=${classMap({ 'border w-full': true, 'opacity-50': this.busy })}></select>`", 'script'), ['1 field-border']);
    assert.deepEqual(hits('<textarea class="border <?php if ($wide): ?>w-full<?php endif; ?>"></textarea>'), ['1 field-border']);
    // A branch with a light color still fails on its own.
    assert.deepEqual(hits("html`<input class=\"border ${bad ? 'border-danger' : 'border-subtle'}\">`", 'script'), ['1 field-border']);
    // A value the source does not state may hold the color.
    assert.deepEqual(hits('<input type="text" class="border <?= $wide ? \'w-full\' : $width ?>">'), []);
    assert.deepEqual(hits('<input type="text" class="border <?= $color ?: \'w-full\' ?>">'), []);
});

test('field-border: only a static disabled exempts a field, a Lit boolean or property binding does not', () => {
    assert.deepEqual(hits('html`<input class="border border-subtle" ?disabled=${this.busy}>`', 'script'), ['1 field-border']);
    assert.deepEqual(hits('html`<select class="border border-subtle" .disabled=${this.busy}></select>`', 'script'), ['1 field-border']);
    assert.deepEqual(hits('html`<input class="border border-subtle" disabled>`', 'script'), []);
});

test('field-border: field classes kept in a script constant named after the control are read', () => {
    const captcha = "export class C extends CaptchaElement {\n    static classes = {\n        image: 'rounded border border-subtle',\n        input: 'w-full px-4 border border-subtle rounded-lg',\n    };\n}";
    assert.deepEqual(hits(captcha, 'script'), ['4 field-border']);
    assert.deepEqual(hits(captcha.replace('px-4 border border-subtle', 'px-4 border border-field'), 'script'), []);
    const typed = "public static override classes: CaptchaClasses = {\n    input: 'mt-2 block w-full rounded-md border border-divider',\n};";
    assert.deepEqual(hits(typed, 'script'), ['2 field-border']);
    assert.deepEqual(hits("export const HOSTED_FIELD_BOX = 'h-[42px] w-full rounded-md border border-subtle px-3';", 'script'), ['1 field-border']);
    assert.deepEqual(hits("const inputClass: string = 'border-b border-gray-200';", 'script'), ['1 field-border']);
    // A list with a field component class is the class of a field whatever its name.
    assert.deepEqual(hits("area.className = 'hc-field-control h-24 border-subtle bg-surface';", 'script'), ['1 field-border']);
    assert.deepEqual(hits("area.className = 'hc-field-control h-24 border-field bg-surface';", 'script'), []);
    // The color of a box is often added where the box is used.
    assert.deepEqual(hits("export const HOSTED_FIELD_BOX = 'mt-1 block h-[42px] w-full rounded-md border bg-surface px-3';", 'script'), []);
    assert.deepEqual(hits("const CARD_CLASS = 'rounded border border-subtle';", 'script'), []);
});

test('field-border: a class constant the file passes to a field is read with the field', () => {
    assert.deepEqual(hits("const BOX = 'w-full border px-3';\nconst t = html`<input class=${BOX}>`;", 'script'), ['2 field-border']);
    assert.deepEqual(hits("const look = { box: 'w-full border border-subtle' };\nconst t = html`<input class=\"${look.box} px-2\">`;", 'script'), ['2 field-border']);
    assert.deepEqual(hits("const BOX = 'w-full border border-field';\nconst t = html`<input class=${BOX}>`;", 'script'), []);
});

test('field-border: a hosted field box draws the boundary of the payment field inside it', () => {
    const box = (color) => [
        "import { HOSTED_FIELD_BOX } from './hosted-field-styles';",
        'const t = html`<div data-hosted-field=${name}',
        '     role="group"',
        `     class="\${HOSTED_FIELD_BOX} \${invalid ? 'border-danger' : '${color}'} \${focused ? 'ring-2 ring-accent' : ''}"></div>\`;`,
    ].join('\n');
    assert.deepEqual(hits(box('border-subtle'), 'script'), ['2 field-border']);
    assert.deepEqual(hits(box('border-field'), 'script'), []);
});

test('field-border: a wrapper whose class is a PHP ternary is read through each branch', () => {
    const qty = (color) => [
        '<div class="<?= $isMinicart',
        "        ? 'inline-flex items-stretch rounded border border-field text-sm'",
        `        : 'inline-flex h-11 items-stretch rounded-lg outline outline-1 -outline-offset-1 ${color} bg-surface' ?>"`,
        '     role="group">',
        '    <button type="button">-</button>',
        '    <input type="number" class="<?= $isMinicart',
        "        ? 'w-10 py-0.5 text-center bg-surface border-x border-field'",
        "        : 'w-[3.625rem] text-center bg-surface border-x border-field' ?>\">",
        '    <button type="button">+</button>',
        '</div>',
    ].join('\n');
    assert.deepEqual(hits(qty('outline-subtle')), ['1 field-border']);
    assert.deepEqual(hits(qty('outline-field')), []);
    assert.deepEqual(hits(qty('outline-field').replace('border border-field', 'border border-divider')), ['1 field-border']);
});

test('field-border: a boundary drawn with an outline or a ring uses a field color', () => {
    assert.deepEqual(hits('<input type="text" class="outline outline-1 outline-subtle">'), ['1 field-border']);
    assert.deepEqual(hits('<select class="ring-1 ring-subtle"></select>'), ['1 field-border']);
    assert.deepEqual(hits('<input type="text" class="ring-1 ring-field">'), []);
    assert.deepEqual(hits('<input type="text" class="border border-field focus:ring-2 focus:ring-subtle">'), []);
    assert.deepEqual(hits('<input type="text" class="border border-field ring-offset-2 ring-subtle">'), []);
    assert.equal(weakBoundary(['outline', 'outline-subtle'], 'field'), 'outline-subtle');
    assert.equal(weakBoundary(['ring-0', 'ring-subtle'], 'field'), null);
    assert.equal(weakBoundary(['border'], 'field', { requireColor: false }), null);
});

test('field-border: a field without a class inside a box with a light boundary fails in a template', () => {
    assert.deepEqual(hits('<div class="flex border border-subtle rounded">\n  <input type="text" name="q">\n</div>'), ['1 field-border']);
    assert.deepEqual(hits('<div class="flex border border-field rounded">\n  <input type="text" name="q">\n</div>'), []);
    // A field that is not seen, or whose attributes are printed at run time.
    assert.deepEqual(hits('<div class="border border-subtle"><input type="text" class="peer sr-only"></div>'), []);
    assert.deepEqual(hits('<div class="border border-subtle"><input type="text" hidden></div>'), []);
    const honeypot = '<form class="border border-subtle p-6">\n<div class="hidden" aria-hidden="true">\n<input type="text" name="hideit" tabindex="-1">\n</div>\n</form>';
    assert.deepEqual(hits(honeypot), []);
    assert.deepEqual(hits('<div class="border border-subtle"><input type="text" <?= $attributes ?>></div>'), []);
    // A field drawn by a component class of the stylesheets.
    assert.deepEqual(hits('<div class="border border-subtle p-4"><input type="text" class="field-input"></div>'), []);
    // Scripts may render into a shadow root or the checkout, which keep the
    // browser's own field border.
    assert.deepEqual(hits('html`<div class="border border-subtle"><input type="text"></div>`', 'script'), []);
});

test('field-border: a bracket color is a color, a bracket length a width', () => {
    assert.deepEqual(hits('<input type="text" class="border border-[#7f8794]">'), []);
    assert.deepEqual(hits('<input type="text" class="border border-[color:var(--x)]">'), []);
    assert.deepEqual(hits('<input type="text" class="border border-[var(--x)]">'), []);
    assert.deepEqual(hits('<input type="text" class="border-[2px] rounded">'), ['1 field-border']);
    assert.deepEqual(hits('<input type="text" class="border-[length:var(--w)] border-subtle">'), ['1 field-border']);
});

// ---------------------------------------------------------------- filled-focus

test('filled-focus: a control filled with the primary color needs a focus ring with a gap', () => {
    assert.deepEqual(hits('<button class="bg-primary text-on-primary focus:outline-none focus:ring-2 focus:ring-primary">Go</button>'), ['1 filled-focus']);
    assert.deepEqual(hits('<a href="/" class="bg-primary text-on-primary">Women</a>'), ['1 filled-focus']);
    assert.deepEqual(hits('<a href="/" class="border border-primary hover:bg-primary focus:ring-2 focus:ring-primary">Women</a>'), ['1 filled-focus']);
});

test('filled-focus: the button class, a gap, a ring in another color, a tint and a badge pass', () => {
    assert.deepEqual(hits('<button class="btn-primary w-full">Go</button>'), []);
    assert.deepEqual(hits('<button class="bg-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">Go</button>'), []);
    assert.deepEqual(hits('<button class="bg-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-white">Go</button>'), []);
    assert.deepEqual(hits('<button class="bg-primary/10 text-primary-strong focus:ring-2 focus:ring-primary">Go</button>'), []);
    assert.deepEqual(hits('<span class="bg-primary text-on-primary">3</span>'), []);
    assert.deepEqual(hits('<?php $ring = \'focus:ring-2 focus:ring-primary focus:ring-offset-2\'; ?>\n<a href="/" class="<?= $escaper->escapeHtmlAttr($ring) ?> bg-primary">Women</a>'), []);
    assert.deepEqual(hits('<a href="/" class="<?= $escaper->escapeHtmlAttr($layout) ?> bg-primary">Women</a>'), []);
});

test('filled-focus: any solid fill with a ring of its own color fails, a shade of the fill is no other color, a pseudo-element is no fill', () => {
    assert.deepEqual(hits('<button class="bg-error text-on-error focus:outline-none focus:ring-2 focus:ring-error">Cancel order</button>'), ['1 filled-focus']);
    assert.deepEqual(hits('<button class="bg-error text-on-error focus:outline-none focus:ring-2 focus:ring-error focus:ring-offset-2">Cancel order</button>'), []);
    assert.deepEqual(hits('<button class="bg-error text-on-error">Cancel order</button>'), []);
    assert.deepEqual(hits('<button class="bg-primary focus:outline-none focus:ring-2 focus:ring-primary-hover">Go</button>'), ['1 filled-focus']);
    assert.deepEqual(hits('<a href="/" class="relative after:absolute after:bg-primary focus-visible:ring-2 focus-visible:ring-primary">Women</a>'), []);
});

test('filled-focus: a class string or an @apply list that holds the fill and a ring without a gap fails', () => {
    assert.deepEqual(hits("const PRIMARY = 'bg-primary text-on-primary focus:outline-none focus:ring-2 focus:ring-primary';", 'script'), ['1 filled-focus']);
    assert.deepEqual(hits("const PRIMARY = 'bg-primary text-on-primary focus:ring-2 focus:ring-primary focus:ring-offset-2';", 'script'), []);
    assert.deepEqual(hits("const BADGE = 'bg-primary text-on-primary rounded-full';", 'script'), []);
    assert.deepEqual(hits("const base = 'bg-accent text-on-accent focus:outline-none focus:ring-2 focus:ring-accent';", 'script'), ['1 filled-focus']);
    assert.deepEqual(hits("const base = 'bg-accent text-on-accent focus:ring-2 focus:ring-accent focus:ring-offset-2';", 'script'), []);
    assert.deepEqual(hits('.x { @apply bg-primary focus:ring-2 focus:ring-primary; }', 'stylesheet'), ['1 filled-focus']);
    assert.deepEqual(hits('.x { @apply bg-primary focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2; }', 'stylesheet'), []);
});

// ---------------------------------------------------------------- tint-text

test('tint-text: primary text on a primary tint fails, also behind one state variant', () => {
    assert.deepEqual(hits('<span class="bg-primary/10 text-primary">New</span>'), ['1 tint-text']);
    assert.deepEqual(hits('<a class="text-muted hover:bg-primary/5 hover:text-primary">x</a>'), ['1 tint-text']);
    assert.deepEqual(hits('<a class="text-primary hover:bg-primary/20">x</a>'), ['1 tint-text']);
    assert.deepEqual(hits('<ul class="[&_a:hover]:bg-primary/10 [&_a:hover]:text-primary"></ul>'), ['1 tint-text']);
    assert.deepEqual(hits('<p class="bg-info/10 text-info">i</p>'), ['1 tint-text']);
});

test('tint-text: the strong inks, other tints and a state that changes the ink pass', () => {
    assert.deepEqual(hits('<span class="bg-primary/10 text-primary-strong">New</span>'), []);
    assert.deepEqual(hits('<span class="bg-primary text-on-primary">New</span>'), []);
    assert.deepEqual(hits('<span class="bg-primary/50 text-primary">New</span>'), []);
    assert.deepEqual(hits('<a class="text-primary hover:bg-primary/10 hover:text-primary-strong">x</a>'), []);
    assert.deepEqual(hits('<a class="hover:text-primary aria-selected:bg-primary/10">x</a>'), []);
    assert.deepEqual(hits('<span class="bg-primary/10 text-primary" aria-hidden="true"><svg></svg></span>'), []);
});

test('tint-text: exclusive branches pass, a branch that holds the pair fails', () => {
    const exclusive = '<a class="<?= $on ? \'bg-primary/10 text-primary-strong\' : \'text-primary\' ?>">x</a>';
    assert.deepEqual(hits(exclusive), []);
    const branch = '<a class="px-2 <?= $on ? \'bg-primary/10\' : \'\' ?> text-primary">x</a>';
    assert.deepEqual(hits(branch), ['1 tint-text']);
});

test('tint-text: a string literal that holds the pair fails wherever it is used', () => {
    assert.deepEqual(hits("const ACTIVE = 'bg-primary/10 text-primary font-semibold';", 'script'), ['1 tint-text']);
    assert.deepEqual(hits("<?php $current = 'text-primary bg-primary/10'; ?>"), ['1 tint-text']);
    assert.deepEqual(hits("const ACTIVE = 'bg-primary/10 text-primary-strong';", 'script'), []);
    assert.deepEqual(hits('// bg-primary/10 text-primary in a comment', 'script'), []);
});

test('tint-text: an @apply list of a stylesheet counts, a comment does not', () => {
    assert.deepEqual(hits('.x {\n  @apply hover:bg-primary/10 hover:text-primary;\n}', 'stylesheet'), ['2 tint-text']);
    assert.deepEqual(hits('.x { @apply hover:bg-primary/10 hover:text-primary-strong; }', 'stylesheet'), []);
    assert.deepEqual(hits('/* @apply bg-primary/10 text-primary; */', 'stylesheet'), []);
});

test('tint-text: every tint up to 20 and an ink with an opacity count', () => {
    assert.deepEqual(hits('<a class="bg-primary/15 text-primary">x</a>'), ['1 tint-text']);
    assert.deepEqual(hits('<a class="bg-primary/8 text-primary">x</a>'), ['1 tint-text']);
    assert.deepEqual(hits('<p class="bg-info/5 text-info">i</p>'), ['1 tint-text']);
    assert.deepEqual(hits('<span class="bg-primary/10 text-primary/80">New</span>'), ['1 tint-text']);
    assert.deepEqual(hits('<span class="bg-primary/25 text-primary">New</span>'), []);
    assert.deepEqual(hits('<span class="bg-primary/15 text-primary-strong">New</span>'), []);
});

test('hasTintText ignores sizes and background utilities that are not colors', () => {
    assert.equal(hasTintText(['text-sm', 'bg-primary/10', 'text-primary']), true);
    assert.equal(hasTintText(['text-primary', 'bg-cover', 'text-lg']), false);
});

// ---------------------------------------------------------------- swapped-live-region

test('swapped-live-region: a live region replaced out of band fails', () => {
    assert.deepEqual(hits('<span id="c" hx-swap-oob="true" role="status">1</span>'), ['1 swapped-live-region']);
    assert.deepEqual(hits('<div id="n" hx-swap-oob="outerHTML" aria-live="polite"></div>'), ['1 swapped-live-region']);
    assert.deepEqual(hits('<div id="n" hx-swap-oob role="alert"></div>'), ['1 swapped-live-region']);
    assert.deepEqual(hits('<div id="n" hx-swap-oob="outerHTML:#n" role="log"></div>'), ['1 swapped-live-region']);
});

test('swapped-live-region: an attribute printed by PHP counts, in a block or in a string', () => {
    const block = '<span id="c"\n  <?php if ($oob): ?>hx-swap-oob="outerHTML"<?php endif; ?>\n  aria-live="polite">';
    assert.deepEqual(hits(block), ['1 swapped-live-region']);
    const string = '<div id="n"\n     <?= $block->getData(\'oob\') ? \'hx-swap-oob="outerHTML"\' : \'\' ?>\n     role="status">';
    assert.deepEqual(hits(string), ['1 swapped-live-region']);
});

test('swapped-live-region: a content swap, a region that is not swapped and aria-live off pass', () => {
    assert.deepEqual(hits('<p id="s" hx-swap-oob="innerHTML" role="status">2 items</p>'), []);
    assert.deepEqual(hits('<p id="s" role="status"></p>'), []);
    assert.deepEqual(hits('<div id="n" hx-swap-oob="true" aria-live="off"></div>'), []);
    assert.deepEqual(hits('<div id="n" hx-swap-oob="true" class="sr-only"></div>'), []);
});

test('swapped-live-region: a live region inside an element replaced out of band fails', () => {
    assert.deepEqual(hits('<div id="x" hx-swap-oob="true"><p role="status">Saved</p></div>'), ['1 swapped-live-region']);
    const nested = [
        '<aside id="t"',
        '  <?php if ($oob): ?>hx-swap-oob="outerHTML"<?php endif; ?>>',
        '  <img src="a.png" alt=""><input type="hidden" name="k">',
        '  <div class="p-4">',
        '    <div aria-live="polite"><?= $escaper->escapeHtml($text) ?></div>',
        '  </div>',
        '</aside>',
    ].join('\n');
    assert.deepEqual(hits(nested), ['5 swapped-live-region']);
    const lit = 'html`<div id="c" hx-swap-oob="outerHTML"><span role="alert">${this.error}</span></div>`';
    assert.deepEqual(hits(lit, 'script'), ['1 swapped-live-region']);
});

test('swapped-live-region: a content swap into a region and a region outside the swapped element pass', () => {
    assert.deepEqual(hits('<div id="w" hx-swap-oob="true"><p class="x">Saved</p></div>'), []);
    assert.deepEqual(hits('<div id="c" hx-swap-oob="true"></div>\n<p id="s" role="status"></p>'), []);
    assert.deepEqual(hits('<div id="c" hx-swap-oob="true"><input type="text" class="border border-field"><br></div><p role="status"></p>'), []);
    assert.deepEqual(hits('<div id="w"><p id="s" hx-swap-oob="innerHTML" role="status">2 items</p></div>'), []);
    // innerHTML replaces the content of the target, never the region itself.
    assert.deepEqual(hits('<div id="w" hx-swap-oob="innerHTML"><p>2 items</p></div>'), []);
});

test('linkParents nests open tags and skips void and self-closing elements', () => {
    const tags = linkParents(scanTags('<div><input><img/><p><span></span></p></div><b></b>')).filter((tag) => tag.type === 'open');
    const parentOf = Object.fromEntries(tags.map((tag) => [tag.name, tag.parent?.name ?? null]));
    assert.deepEqual(parentOf, { div: null, input: 'div', img: 'div', p: 'div', span: 'p', b: null });
});

// ---------------------------------------------------------------- generic-link-text

test('generic-link-text: a link whose whole text names no target fails, literal, phrase or fallback', () => {
    assert.deepEqual(hits('<p>\n<a href="/x" class="underline">\n    <?= $escaper->escapeHtml(__(\'Learn more\')) ?>\n</a></p>'), ['2 generic-link-text']);
    assert.deepEqual(hits('<a href="/x">Read more &raquo;</a>'), ['1 generic-link-text']);
    assert.deepEqual(hits('<a href="/x" aria-label="Terms"><span>here</span><svg><path d="M1 1"/></svg></a>').filter((hit) => hit.endsWith('text')), ['1 generic-link-text']);
    assert.deepEqual(hits('const card = html`<a href=${url} class="x">${labels.more || \'Learn More\'}</a>`;', 'script'), ['1 generic-link-text']);
});

test('generic-link-text: a text that names its target and a text known only at run time pass', () => {
    assert.deepEqual(hits('<a href="/x"><?= $escaper->escapeHtml(__(\'Read the privacy and cookie policy\')) ?></a>'), []);
    assert.deepEqual(hits('<a href="/x"><?= $escaper->escapeHtml(__(\'Learn more\')) ?> <span class="sr-only"><?= $escaper->escapeHtml($name) ?></span></a>'), []);
    assert.deepEqual(hits('<a href="/x"><?= $escaper->escapeHtml($label) ?></a>'), []);
    assert.deepEqual(hits('const card = html`<a href=${url}>${labels.more || \'Learn More\'} <span class="sr-only">${item.name}</span></a>`;', 'script'), []);
    assert.deepEqual(hits('<button type="button">More</button>'), []);
});

// ---------------------------------------------------------------- new-tab-notice

const NOTICE = '<span class="sr-only"><?= $escaper->escapeHtml(__(\'(opens in a new tab)\')) ?></span>';

test('new-tab-notice: a link that opens a new tab without saying so fails, stated, conditional or printed', () => {
    assert.deepEqual(hits('<p>\n<a href="/x"\n   target="_blank" rel="noopener">\n    <?= $escaper->escapeHtml(__(\'Print Order\')) ?>\n</a></p>'), ['2 new-tab-notice']);
    assert.deepEqual(hits('<a href="/x" <?php if ($new): ?>target="_blank"<?php endif; ?>><?= $escaper->escapeHtml($title) ?></a>'), ['1 new-tab-notice']);
    assert.deepEqual(hits('<a href="/x" <?= $block->isNew() ? \'target="_blank" rel="noopener"\' : \'\' ?>>Sample</a>'), ['1 new-tab-notice']);
    assert.deepEqual(hits('<a href="/x" target="<?= $block->isNew() ? \'_blank\' : \'_self\' ?>">Sample</a>'), ['1 new-tab-notice']);
    assert.deepEqual(hits('const link = html`<a href=${url} target="_blank">${label}</a>`;', 'script'), ['1 new-tab-notice']);
    assert.deepEqual(hits('const link = \'<a href="/x" target="_blank">Sample</a>\';', 'script'), ['1 new-tab-notice']);
});

test('new-tab-notice: the words elsewhere, hidden from the name or behind an aria-label do not count', () => {
    assert.deepEqual(hits(`<a href="/x" target="_blank">Sample</a> ${NOTICE}`), ['1 new-tab-notice']);
    assert.deepEqual(hits('<a href="/x" target="_blank">Sample <span aria-hidden="true"><?= __(\'(opens in a new tab)\') ?></span></a>'), ['1 new-tab-notice']);
    assert.deepEqual(hits(`<a href="/x" target="_blank" aria-label="<?= $name ?>">Sample ${NOTICE}</a>`), ['1 new-tab-notice']);
});

test('new-tab-notice: a hidden part, an aria-label or a label handed over by the caller says it', () => {
    assert.deepEqual(hits(`<a href="/x" target="_blank"><?= __('Print Order') ?> ${NOTICE}</a>`), []);
    assert.deepEqual(hits(`<a href="/x" <?= $new ? 'target="_blank"' : '' ?>>\n<?= $title ?>\n<?php if ($new): ?> ${NOTICE}<?php endif; ?>\n</a>`), []);
    assert.deepEqual(hits('<a href="/x" target="_blank" aria-label="<?= $escaper->escapeHtmlAttr(__(\'%1 (opens in a new tab)\', $name)) ?>">Go there</a>'), []);
    assert.deepEqual(hits('const link = html`<a href=${url} target="_blank">${label}${this.newTabLabel ? html`<span class="sr-only"> ${this.newTabLabel}</span>` : nothing}</a>`;', 'script'), []);
});

test('new-tab-notice: a link in the same tab and a target known only at run time are not judged', () => {
    assert.deepEqual(hits('<a href="/x" target="_self">Sample</a><a href="/y">Sample</a><a href="/z" target="<?= $target ?>">Sample</a>'), []);
});

test('new-tab-notice: an attribute string kept outside a tag needs the words in the same file', () => {
    const appended = '<?php\n$attributes = \' href="/x"\';\nif ($new) {\n    $attributes .= \' target="_blank"\';\n}\nreturn \'<a\' . $attributes . \'>\' . $title . $notice . \'</a>\';';
    assert.deepEqual(hits(appended, 'class'), ['4 new-tab-notice']);
    assert.deepEqual(hits(`${appended}\n$notice = __('(opens in a new tab)');`, 'class'), []);
    assert.deepEqual(hits('<?php\n$css = \'a[target="_blank"]\' . "[target=_blank]";\nif ($target === \'_blank\') {}', 'class').length, 0);
    assert.deepEqual(hits('<?php $target = \'target="_blank"\'; ?>\n<a href="/x" <?= $target ?>>Sample</a>'), ['1 new-tab-notice']);
});

test('new-tab-notice: the exempt links are the ones the sources hold, one more or one less fails', (t) => {
    for (const { file, links, reason } of NEW_TAB_EXEMPTIONS) {
        const found = checkSource(readFileSync(join(DEFAULT_ROOT, file), 'utf8'), 'script').filter((hit) => hit.rule === 'new-tab-notice');
        assert.equal(found.length, links, file);
        assert.notEqual(reason, '');
    }
    const { file } = NEW_TAB_EXEMPTIONS.find((entry) => entry.links === 1);
    const link = 'const a = html`<a href="/x" target="_blank">${label}</a>`;\n';
    const run = (source) => cli('--root', makeRoot(t, { [file]: source }));
    assert.equal(run(link).status, 0);
    assert.match(run(link).stderr, /0 failures, 1 link exempt from new-tab-notice/);
    assert.equal(run(link.repeat(2)).stdout.trim().split('\n').length, 2);
    assert.match(run('const a = 1;\n').stdout, /:1 new-tab-notice NEW_TAB_EXEMPTIONS lists 1/);
});

// ---------------------------------------------------------------- hidden-name-space

test('hidden-name-space: a hidden name that starts with a space after its start tag fails', () => {
    const cartLine = '<button type="submit">\n    <?= $escaper->escapeHtml(__(\'Remove\')) ?><span class="sr-only"> <?= $escaper->escapeHtml($item[\'name\']) ?></span>\n</button>';
    assert.deepEqual(hits(cartLine), ['2 hidden-name-space']);
    assert.deepEqual(hits('<a href="#">Edit<span class="sr-only"> Fusion Backpack</span></a>'), ['1 hidden-name-space']);
    // A new line collapses to a space the minifier drops just the same.
    assert.deepEqual(hits('<?= __(\'Edit\') ?><span class="sr-only">\n<?= $name ?></span>'), ['1 hidden-name-space']);
});

test('hidden-name-space: a space before the span, a hidden text alone and a script pass', () => {
    assert.deepEqual(hits('<?= $escaper->escapeHtml(__(\'Remove\')) ?> <span class="sr-only"><?= $name ?></span>'), []);
    assert.deepEqual(hits('<button type="button">\n    <span class="sr-only">\n        <?= __(\'Close\') ?>\n    </span>\n</button>'), []);
    assert.deepEqual(hits('<span class="sr-only"><?= $name ?> </span>'), []);
    assert.deepEqual(hits('<span class="text-sm"> x</span>'), []);
    assert.deepEqual(hits('html`${label}<span class="sr-only"> ${name}</span>`', 'script'), []);
});

test('hidden-name-space: a hidden name on a new line after a PHP control block passes', () => {
    const icon = [
        '<button type="button" class="p-2">',
        '    <?php if ($icon): ?>',
        '        <svg aria-hidden="true"></svg>',
        '    <?php endif; ?><span class="sr-only">',
        '        <?= $escaper->escapeHtml(__(\'Close\')) ?>',
        '    </span>',
        '</button>',
    ].join('\n');
    assert.deepEqual(hits(icon), []);
    // The control block prints nothing: the word before it still counts.
    assert.deepEqual(hits('Edit<?php if ($x): ?><?php endif; ?><span class="sr-only">\n<?= $name ?></span>'), ['1 hidden-name-space']);
});

test('hidden-name-space: a hidden name glued to the visible word fails, also on another inline element', () => {
    const glued = checkSource('<a href="#">Remove<span class="sr-only"><?= $escaper->escapeHtml($name) ?></span></a>', 'template');
    assert.deepEqual(glued.map((hit) => hit.rule), ['hidden-name-space']);
    assert.match(glued[0].message, /"Remove"/);
    assert.deepEqual(hits('<?= $escaper->escapeHtml(__(\'Remove\')) ?><span class="sr-only"><?= $name ?></span>'), ['1 hidden-name-space']);
    assert.deepEqual(hits('<a href="#">Edit<strong class="sr-only"> Fusion Backpack</strong></a>'), ['1 hidden-name-space']);
    // A printed value that may end with markup, a label of its own and a tag before pass.
    assert.deepEqual(hits('<?= $block->getChildHtml(\'icon\') ?><span class="sr-only"><?= $name ?></span>'), []);
    assert.deepEqual(hits('<label for="q" class="sr-only"> Search</label>'), []);
    assert.deepEqual(hits('<svg aria-hidden="true"></svg><span class="sr-only"><?= $name ?></span>'), []);
    // Punctuation keeps the two words apart.
    assert.deepEqual(hits('<?= $escaper->escapeHtml(__(\'View All\')) ?><span class="sr-only">, <?= $escaper->escapeHtml(__(\'My Orders\')) ?></span>'), []);
    assert.deepEqual(hits('<a>Details (<span class="sr-only"><?= $name ?></span>)</a>'), []);
});

test('hidden-name-space: the message says what the hidden name follows', () => {
    const [newline] = checkSource('<a>Edit<span class="sr-only">\n<?= $name ?></span></a>', 'template');
    assert.match(newline.message, /follows "Edit"/);
    const [space] = checkSource('<a>Edit <span class="sr-only"> <?= $name ?></span></a>', 'template');
    assert.match(space.message, /starts with a space/);
});

// ---------------------------------------------------------------- autocomplete

test('password-autocomplete: a password field without a token, with off, or able to print off fails', () => {
    assert.deepEqual(hits('<input type="password" name="p">'), ['1 password-autocomplete']);
    assert.deepEqual(hits('<input type="password" autocomplete="off">'), ['1 password-autocomplete']);
    assert.deepEqual(hits('<input type="password" autocomplete="on">'), ['1 password-autocomplete']);
    const fallback = '<input type="password"\n autocomplete="<?= $escaper->escapeHtmlAttr($ac ?: \'off\') ?>">';
    assert.deepEqual(hits(fallback), ['1 password-autocomplete']);
});

test('password-autocomplete: a token, a value printed without off and a Lit binding pass', () => {
    assert.deepEqual(hits('<input type="password" autocomplete="current-password">'), []);
    assert.deepEqual(hits('<input type="password" autocomplete="new-password">'), []);
    assert.deepEqual(hits('<input type="password" autocomplete="<?= $isNew ? \'new-password\' : \'current-password\' ?>">'), []);
    assert.deepEqual(hits('html`<input type="password" autocomplete=${this.autocomplete}>`', 'script'), []);
    // Attributes printed by PHP may hold the token: the source does not say.
    assert.deepEqual(hits('<input type="password" <?= $attributes ?>>'), []);
});

test('signin-autocomplete: the identifier of a sign-in form that can print off fails', () => {
    const login = '<form>\n<input type="email" name="login[username]"\n autocomplete="<?= $off ? \'off\' : \'username\' ?>">\n</form>';
    assert.deepEqual(hits(login), ['2 signin-autocomplete']);
    const withPassword = '<form>\n<input type="email" name="email" autocomplete="off">\n<input type="password" autocomplete="current-password">\n</form>';
    assert.deepEqual(hits(withPassword), ['2 signin-autocomplete']);
    const lit = 'html`<form><input type="email" autocomplete="off"><input type="password" autocomplete="current-password"></form>`';
    assert.deepEqual(hits(lit, 'script'), ['1 signin-autocomplete']);
});

test('signin-autocomplete: a username token, a search field and an email field outside a sign-in form pass', () => {
    assert.deepEqual(hits('<form><input type="email" name="login[username]" autocomplete="username"></form>'), []);
    assert.deepEqual(hits('<form><input type="search" name="q" autocomplete="off"></form>'), []);
    // The address of a friend is not the shopper's own data.
    assert.deepEqual(hits('<form><input type="email" name="recipients[email][]" autocomplete="off"></form>'), []);
});

// ---------------------------------------------------------------- the other rules

test('positive-tabindex: a positive value fails in markup and in script', () => {
    assert.deepEqual(hits('<div tabindex="1"></div>'), ['1 positive-tabindex']);
    assert.deepEqual(hits('html`<button tabindex="3">x</button>`', 'script'), ['1 positive-tabindex']);
    assert.deepEqual(hits('el.tabIndex = 2;', 'script'), ['1 positive-tabindex']);
    assert.deepEqual(hits("el.setAttribute('tabindex', '1');", 'script'), ['1 positive-tabindex']);
});

test('positive-tabindex: 0, -1 and a binding pass', () => {
    assert.deepEqual(hits('<div tabindex="0"></div><div tabindex="-1"></div>'), []);
    assert.deepEqual(hits('html`<button tabindex=${this.active ? 0 : -1}>x</button>`', 'script'), []);
    assert.deepEqual(hits("el.tabIndex = -1; el.setAttribute('tabindex', '0');", 'script'), []);
    assert.deepEqual(hits('// el.tabIndex = 2;', 'script'), []);
});

test('viewport-zoom: a zoom lock fails, a plain viewport passes', () => {
    assert.deepEqual(hits('<meta name="viewport" content="width=device-width, user-scalable=no"/>', 'layout'), ['1 viewport-zoom']);
    assert.deepEqual(hits('<meta name="viewport" content="width=device-width, maximum-scale=1">'), ['1 viewport-zoom']);
    assert.deepEqual(hits('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>', 'layout'), []);
    assert.equal(blocksZoom('maximum-scale=5'), false);
    assert.equal(blocksZoom('user-scalable=0'), true);
});

test('img-alt and iframe-title: a missing attribute fails, a stated, bound or hidden one passes', () => {
    assert.deepEqual(hits('<img src="a.png">'), ['1 img-alt']);
    assert.deepEqual(hits('html`<iframe src=${url}></iframe>`', 'script'), ['1 iframe-title']);
    assert.deepEqual(hits('<img src="a.png" alt="">'), []);
    assert.deepEqual(hits('html`<img src=${src} alt=${this.alt}>`', 'script'), []);
    assert.deepEqual(hits('<img src="a.png" aria-hidden="true">'), []);
    assert.deepEqual(hits('<img <?= $block->getAttributes() ?>>'), []);
    assert.deepEqual(hits('<iframe src="x" title="<?= $escaper->escapeHtmlAttr(__(\'Map\')) ?>"></iframe>'), []);
});

test('img-alt: markup held in a plain script string is read too', () => {
    assert.deepEqual(hits("el.innerHTML = '<img src=\"a.png\">';", 'script'), ['1 img-alt']);
    assert.deepEqual(hits("const glyph = '<' + tag;", 'script'), []);
});

test('literal-name: a literal accessible name fails, a translated or bound one passes', () => {
    assert.deepEqual(hits('<button aria-label="Close">x</button>'), ['1 literal-name']);
    assert.deepEqual(hits('html`<input placeholder="Search">`', 'script'), ['1 literal-name']);
    assert.deepEqual(hits('<button aria-label="<?= $escaper->escapeHtmlAttr(__(\'Close\')) ?>">x</button>'), []);
    assert.deepEqual(hits('html`<button aria-label=${this.closeLabel}>x</button>`', 'script'), []);
    assert.deepEqual(hits('<input placeholder="0.00">'), []);
    assert.deepEqual(hits('<img src="logo.svg" alt="PayPal">'), []);
});

test('literal-name: a marker with a reason on the line or the line above exempts a literal', () => {
    assert.deepEqual(hits('<button aria-label="PayPal" <?php /* a11y-literal: brand name */ ?>>x</button>'), []);
    assert.deepEqual(hits('<?php /* a11y-literal: format example */ ?>\n<input type="text" placeholder="MM/YY" class="border border-field">'), []);
    assert.deepEqual(hits('html`<!-- a11y-literal: brand name -->\n<button aria-label="PayPal">x</button>`', 'script'), []);
    // No reason, or a marker further away, does not count.
    assert.deepEqual(hits('<!-- a11y-literal: -->\n<button aria-label="PayPal">x</button>'), ['2 literal-name']);
    assert.deepEqual(hits('<!-- a11y-literal: brand name -->\n\n<button aria-label="PayPal">x</button>'), ['3 literal-name']);
});

test('literal-name: a name with a literal word beside a printed part fails', () => {
    assert.deepEqual(hits('html`<button aria-label="Go to slide ${n}">x</button>`', 'script'), ['1 literal-name']);
    assert.deepEqual(hits('<button aria-label="Remove <?= $escaper->escapeHtmlAttr($name) ?>">x</button>'), ['1 literal-name']);
    assert.deepEqual(hits('html`<button aria-label="${this.label} (${count})">x</button>`', 'script'), []);
    assert.deepEqual(hits('html`<span title="${a} &middot; ${b}">x</span>`', 'script'), []);
    assert.deepEqual(hits('html`<img alt="" title="${w}x${h}">`', 'script'), []);
});

test('literal-name: a name set from script as a literal fails', () => {
    assert.deepEqual(hits("button.setAttribute('aria-label', 'Close');", 'script'), ['1 literal-name']);
    assert.deepEqual(hits("button.ariaLabel = 'Close';", 'script'), ['1 literal-name']);
    assert.deepEqual(hits('input.setAttribute("placeholder", `Search ${term}`);', 'script'), ['1 literal-name']);
    assert.deepEqual(hits("button.setAttribute('aria-label', this.closeLabel);", 'script'), []);
    assert.deepEqual(hits("input.setAttribute('placeholder', '0.00');", 'script'), []);
    assert.deepEqual(hits("// a11y-literal: brand name\nbutton.setAttribute('aria-label', 'PayPal');", 'script'), []);
});

// ---------------------------------------------------------------- PHP classes

test('a PHP class is read as the markup its literals spell', () => {
    const { masked } = maskPhpClass('<?php\n$html = \'<li class="\' . $class . \'" role="alert">\' . $m . "</li>"; // <b>\n');
    assert.ok(masked.includes('<li class="'));
    assert.ok(masked.includes('" role="alert">'));
    assert.ok(masked.includes('</li>'));
    assert.ok(!masked.includes('$class'));
    assert.ok(!masked.includes('<b>'));
    assert.equal(masked.length, '<?php\n$html = \'<li class="\' . $class . \'" role="alert">\' . $m . "</li>"; // <b>\n'.length);
});

test('a PHP class is read through its heredoc and nowdoc strings', () => {
    const heredoc = "<?php\nreturn <<<HTML\n    <div id=\"n\" hx-swap-oob=\"true\" role=\"status\">{$text}</div>\n    HTML;\n";
    assert.deepEqual(hits(heredoc, 'class'), ['3 swapped-live-region']);
    const nowdoc = "<?php\n$x = <<<'MARK'\n<a tabindex=\"2\">it's</a>\nMARK;\n$y = '<p role=\"status\" hx-swap-oob=\"true\"></p>';\n";
    assert.deepEqual(hits(nowdoc, 'class'), ['3 positive-tabindex', '5 swapped-live-region']);
});

test('PHP classes: a swapped live region, a positive tabindex and a tint pair fail', () => {
    const oob = '<?php\nreturn \'<div id="n" hx-swap-oob="true">\'\n    . \'<p role="status">\' . $message . \'</p></div>\';\n';
    assert.deepEqual(hits(oob, 'class'), ['3 swapped-live-region']);
    const printed = '<?php\nreturn \'<x-toast id="t"\' . ($oob ? \' hx-swap-oob="outerHTML"\' : \'\') . \' role="status"></x-toast>\';';
    assert.deepEqual(hits(printed, 'class'), ['2 swapped-live-region']);
    assert.deepEqual(hits('<?php\nreturn sprintf(\'<a href="%s" tabindex="2">%s</a>\', $url, $label);', 'class'), ['2 positive-tabindex']);
    assert.deepEqual(hits('<?php\n$c = "<span class=\\"bg-primary/10 text-primary\\">";', 'class'), ['2 tint-text']);
});

test('PHP classes: literal names, regular expressions and an appended row without a swap pass', () => {
    assert.deepEqual(hits('<?php\nreturn \'<button aria-label="Close">x</button>\';', 'class'), []);
    assert.deepEqual(hits('<?php\nreturn preg_replace(\'/<img\\b(?![^>]*\\sloading)/i\', \'$0\', $html);', 'class'), []);
    assert.deepEqual(hits('<?php\nreturn \'<li class="col-span-full" data-hyperion-listing-error>\' . $m . \'</li>\';', 'class'), []);
    assert.deepEqual(hits('<?php\nreturn sprintf(\'<a tabindex="%d">\', $i);', 'class'), []);
});

test('css templates of shadow root components are not read as markup or class lists', () => {
    const source = 'static styles = css`:host { --x: 1; } /* bg-primary/10 text-primary */ a<b {}`;';
    assert.deepEqual(rules(source, 'script'), []);
});

test('one hit per line and rule, on the line of the tag', () => {
    const source = '<div>\n  <span class="bg-primary/10 text-primary <?= $x ? \'bg-primary/10 text-primary\' : \'\' ?>">x</span>\n</div>';
    assert.deepEqual(hits(source), ['2 tint-text']);
});

// ---------------------------------------------------------------- command line

function makeRoot(t, files) {
    const root = mkdtempSync(join(tmpdir(), 'a11y-static-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), content);
    }
    return root;
}

function cli(...args) {
    return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
}

test('collectFiles reads every module class that holds markup, outside tests, setup, admin and configuration', (t) => {
    const MODULE = 'app/code/Magentofullstackdev/HyperionCheckout';
    const markup = "<?php\nreturn '<p id=\"s\" hx-swap-oob=\"innerHTML\">' . $text . '</p>';\n";
    const root = makeRoot(t, {
        [`${MODULE}/Model/Cart/StatusLine.php`]: markup,
        [`${MODULE}/Controller/Order/Cancel.php`]: markup,
        [`${MODULE}/ViewModel/Pricing.php`]: "<?php\n$html = \"<span class=\\\"price\\\">{$price}</span>\";\n",
        [`${MODULE}/Model/Config.php`]: "<?php\nif ($a < $b) { return '<'; } // <b>not markup</b>\n",
        [`${MODULE}/Service/Rewriter.php`]: "<?php\nreturn preg_replace('/<img\\b/i', '<img loading=\"lazy\"', $html);\n",
        [`${MODULE}/Service/Pattern.php`]: "<?php\nreturn preg_match('#<script#i', $html);\n",
        [`${MODULE}/Controller/Adminhtml/Grid.php`]: markup,
        [`${MODULE}/Setup/Patch/Data/AddBlock.php`]: markup,
        [`${MODULE}/etc/Fixture.php`]: markup,
        [`${MODULE}/Test/Unit/Model/StatusLineTest.php`]: markup,
    });
    const found = collectFiles(root).map((file) => `${file.kind} ${file.path.slice(root.length + 1)}`).sort();
    assert.deepEqual(found, [
        `class ${MODULE}/Controller/Order/Cancel.php`,
        `class ${MODULE}/Model/Cart/StatusLine.php`,
        `class ${MODULE}/Service/Rewriter.php`,
        `class ${MODULE}/ViewModel/Pricing.php`,
    ]);
});

test('a live region a controller replaces out of band fails the command', (t) => {
    const root = makeRoot(t, {
        [`${THEME}/Magento_Theme/templates/a.phtml`]: '<p></p>',
        'app/code/Magentofullstackdev/HyperionCustomer/Controller/Order/Cancel.php':
            "<?php\nclass Cancel\n{\n    private function status(): string\n    {\n        return '<p id=\"s\" role=\"status\" hx-swap-oob=\"outerHTML\">' . $m . '</p>';\n    }\n}\n",
    });
    const run = cli('--root', root);
    assert.equal(run.status, 1);
    assert.match(run.stdout, /^app\/code\/Magentofullstackdev\/HyperionCustomer\/Controller\/Order\/Cancel\.php:6 swapped-live-region /);
});

test('collectFiles reads templates, layouts, scripts and stylesheets and skips tests and built assets', (t) => {
    const block = "<?php\nreturn '<div class=\"x\"></div>';\n";
    const root = makeRoot(t, {
        [`${THEME}/Magento_Theme/templates/a.phtml`]: '',
        [`${THEME}/Magento_Theme/layout/default.xml`]: '',
        [`${THEME}/web/assets/entry.js`]: '',
        'app/code/Magentofullstackdev/HyperionCore/view/frontend/templates/b.phtml': '',
        'app/code/Magentofullstackdev/HyperionCore/view/adminhtml/templates/c.phtml': '',
        'frontend/packages/theme-default/src/js/components/x.js': '',
        'frontend/packages/theme-default/src/js/components/__tests__/x.test.js': '',
        'frontend/packages/theme-default/src/css/source/_x.css': '',
        'frontend/packages/module-checkout/src/components/y.ts': '',
        'frontend/packages/module-checkout/src/types.d.ts': '',
        'app/code/Magentofullstackdev/HyperionCore/Block/Esi.php': block,
        'app/code/Magentofullstackdev/HyperionCore/Block/Adminhtml/Button.php': block,
        'app/code/Magentofullstackdev/HyperionCore/Model/Htmx/NotificationRenderer.php': block,
        'app/code/Magentofullstackdev/HyperionCore/Model/Listing/FragmentResponse.php': block,
        'app/code/Magentofullstackdev/HyperionCore/Model/Content/TableScrollWrapper.php': block,
        'app/code/Magentofullstackdev/HyperionCore/Model/Config.php': '<?php\nreturn 1;\n',
        'app/code/Magentofullstackdev/HyperionCore/Test/Unit/Block/EsiTest.php': block,
    });
    const found = collectFiles(root).map((file) => `${file.kind} ${file.path.slice(root.length + 1)}`).sort();
    assert.deepEqual(found, [
        'class app/code/Magentofullstackdev/HyperionCore/Block/Esi.php',
        'class app/code/Magentofullstackdev/HyperionCore/Model/Content/TableScrollWrapper.php',
        'class app/code/Magentofullstackdev/HyperionCore/Model/Htmx/NotificationRenderer.php',
        'class app/code/Magentofullstackdev/HyperionCore/Model/Listing/FragmentResponse.php',
        'layout app/design/frontend/Magentofullstackdev/hyperion/Magento_Theme/layout/default.xml',
        'script frontend/packages/module-checkout/src/components/y.ts',
        'script frontend/packages/theme-default/src/js/components/x.js',
        'stylesheet frontend/packages/theme-default/src/css/source/_x.css',
        'template app/code/Magentofullstackdev/HyperionCore/view/frontend/templates/b.phtml',
        'template app/design/frontend/Magentofullstackdev/hyperion/Magento_Theme/templates/a.phtml',
    ]);
});

test('the command exits 0 on a clean tree', (t) => {
    const root = makeRoot(t, { [`${THEME}/Magento_Theme/templates/a.phtml`]: '<input type="text" class="border border-field">' });
    const run = cli('--root', root);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, '');
});

test('the command exits 1 with file:line rule message lines and writes the JSON report', (t) => {
    const root = makeRoot(t, {
        [`${THEME}/Magento_Theme/templates/a.phtml`]: '<p>\n<input type="text" class="border border-subtle">',
        'frontend/packages/theme-default/src/js/components/x.js': 'el.tabIndex = 4;\n',
    });
    const report = join(root, 'report.json');
    const run = cli('--root', root, '--json', report);
    assert.equal(run.status, 1);
    assert.deepEqual(run.stdout.trim().split('\n').map((line) => line.split(' ').slice(0, 2).join(' ')), [
        `${THEME}/Magento_Theme/templates/a.phtml:2 field-border`,
        'frontend/packages/theme-default/src/js/components/x.js:1 positive-tabindex',
    ]);
    assert.match(run.stderr, /2 failures/);
    const json = JSON.parse(readFileSync(report, 'utf8'));
    assert.equal(json.files, 2);
    assert.deepEqual(json.counts, { template: 1, layout: 0, script: 1, stylesheet: 0, class: 0 });
    assert.deepEqual(json.hits.map((hit) => `${hit.file}:${hit.line} ${hit.rule}`), [
        `${THEME}/Magento_Theme/templates/a.phtml:2 field-border`,
        'frontend/packages/theme-default/src/js/components/x.js:1 positive-tabindex',
    ]);
    assert.ok(json.hits.every((hit) => typeof hit.message === 'string' && hit.message !== ''));
    assert.ok(['field-border', 'positive-tabindex', 'hidden-name-space', 'parse'].every((rule) => typeof json.rules[rule] === 'string'));
});

test('the command exits 1 when a script cannot be read to its end', (t) => {
    const root = makeRoot(t, {
        [`${THEME}/Magento_Theme/templates/a.phtml`]: '<p></p>',
        'frontend/packages/theme-default/src/js/components/x.js': 'const a = 1;\nconst t = html`<p>${x</p>`;\n',
    });
    const run = cli('--root', root);
    assert.equal(run.status, 1);
    assert.match(run.stdout, /^frontend\/packages\/theme-default\/src\/js\/components\/x\.js:2 parse /);
    assert.match(run.stderr, /1 template, 0 layout, 1 script, 0 stylesheet, 0 class/);
});

test('the command exits 1 when the root holds no source file', (t) => {
    const root = makeRoot(t, { 'README.md': '' });
    assert.equal(cli('--root', root).status, 1);
});

test('the command exits 2 on a usage error', (t) => {
    const root = makeRoot(t, { 'README.md': '' });
    assert.equal(cli('--bogus').status, 2);
    assert.equal(cli('--root').status, 2);
    assert.equal(cli('--root', join(root, 'missing')).status, 2);
    assert.equal(cli('--root', join(root, 'README.md')).status, 2);
});
