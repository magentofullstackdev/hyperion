// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { describe, expect, it } from 'vitest';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildIconSprite, iconToSymbol, readIconSources } from '../../../vite.config';

const iconsDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STROKE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"';
const icon = (name: string, source: string) => ({ name, source });
const svg = (body: string, attributes = STROKE) =>
    `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${body}</svg>`;

describe('icon sprite', () => {
    it('turns an icon into a symbol that carries the viewBox and the paint attributes', () => {
        expect(iconToSymbol(icon('close', svg('\n    <path d="M6 18L18 6M6 6l12 12"/>\n'))))
            .toBe('<symbol id="hi-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">'
                + '<path d="M6 18L18 6M6 6l12 12"/></symbol>');
    });

    it('sorts the symbols by name whatever the input order', () => {
        const a = icon('a-icon', svg('<path d="M1 1h2"/>'));
        const b = icon('b-icon', svg('<path d="M2 2h2"/>'));
        const forward = buildIconSprite([a, b]);
        const backward = buildIconSprite([b, a]);
        expect(forward.svg).toBe(backward.svg);
        expect(forward.symbols).toEqual(['a-icon', 'b-icon']);
        expect(forward.svg.indexOf('id="hi-a-icon"')).toBeLessThan(forward.svg.indexOf('id="hi-b-icon"'));
    });

    it('wraps the symbols in one hidden svg of zero size', () => {
        const { svg: sprite } = buildIconSprite([icon('dot', svg('<circle cx="12" cy="12" r="3"/>'))]);
        expect(sprite.startsWith('<svg xmlns="http://www.w3.org/2000/svg" hidden aria-hidden="true" width="0" height="0">'))
            .toBe(true);
        expect(sprite.endsWith('</symbol></svg>')).toBe(true);
    });

    it.each([
        ['a script element', svg('<script>alert(1)</script>')],
        ['an id', svg('<path id="x" d="M1 1h2"/>')],
        ['an id on the root', svg('<path d="M1 1h2"/>', `${STROKE} id="root"`)],
        ['a style attribute', svg('<path style="fill:red" d="M1 1h2"/>')],
        ['a style element', svg('<style>path{fill:red}</style>')],
        ['an external use reference', svg('<use href="https://example.com/a.svg#b"/>')],
        ['an xlink reference', svg('<path xlink:href="#a" d="M1 1h2"/>')],
        ['a url() paint', svg('<path fill="url(https://example.com/a.svg#g)" d="M1 1h2"/>')],
        ['an image', svg('<image href="a.png"/>')],
        ['an event handler', svg('<path onclick="x()" d="M1 1h2"/>')],
        ['a nested svg', svg('<svg><path d="M1 1h2"/></svg>')],
        ['two roots', svg('<path d="M1 1h2"/>') + svg('<path d="M1 1h2"/>')],
        ['a root without a viewBox', svg('<path d="M1 1h2"/>', 'fill="none" stroke="currentColor"')],
        ['a class on the root', svg('<path d="M1 1h2"/>', `${STROKE} class="w-4"`)],
        ['an entity declaration', '<!DOCTYPE svg [<!ENTITY a "b">]>' + svg('<path d="M1 1h2"/>')],
        ['text content', svg('hello<path d="M1 1h2"/>')],
    ])('rejects %s', (_label, source) => {
        expect(() => iconToSymbol(icon('bad', source))).toThrow(/src\/icons\/bad\.svg/);
    });

    it('rejects a single-quoted value that would smuggle attributes into the symbol', () => {
        const source = svg('<path d="M1 1h2"/>', `viewBox="0 0 24 24" fill='none" style="color:red'`);
        expect(() => iconToSymbol(icon('bad', source))).toThrow(/src\/icons\/bad\.svg: the value of fill/);
    });

    it('rejects a name that is not lower-case letters, digits and hyphens', () => {
        expect(() => iconToSymbol(icon('Bad_Name', svg('<path d="M1 1h2"/>')))).toThrow(/name/);
    });

    it('builds the shipped icons within the size budget', () => {
        const sprite = buildIconSprite(readIconSources(iconsDir));
        expect(sprite.symbols.length).toBeGreaterThan(0);
        expect(sprite.symbols.length).toBeLessThanOrEqual(28);
        expect(Buffer.byteLength(sprite.svg)).toBeLessThanOrEqual(6 * 1024);
        expect(sprite.symbols.every((name) => sprite.svg.includes(`<symbol id="hi-${name}" viewBox=`))).toBe(true);
    });
});
