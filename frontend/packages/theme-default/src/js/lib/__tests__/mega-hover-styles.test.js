// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The rules of the desktop menu that lib/mega-hover.js relies on: without the
// script a root panel opens on hover and on focus, with it only on the class
// the script sets; the toggle of a root item keeps one box from the first
// paint and is never taken out of the focus order.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { describe, expect, test } from 'vitest';

const SOURCE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'css', 'source');
const read = (file) => postcss.parse(readFileSync(resolve(SOURCE, file), 'utf8'));
const FIRST_PAINT = read('_topmenu.css');
const OPEN = read('_topmenu-open.css');

/** Every rule of a sheet with its selectors, its declarations and the media query around it. */
function rules(sheet) {
    const out = [];
    sheet.walkRules((rule) => {
        if (rule.parent?.type === 'atrule' && rule.parent.name === 'starting-style') return;
        const media = rule.parent?.type === 'atrule' && rule.parent.name === 'media' ? rule.parent.params : '';
        const declarations = {};
        rule.walkDecls((decl) => {
            declarations[decl.prop] = decl.value;
        });
        out.push({ selectors: rule.selectors.map((s) => s.replace(/\s+/g, ' ').trim()), declarations, media });
    });
    return out;
}

const ROOT_PANEL = /^\[data-hyperion-topmenu\](\S*) > li(\S*) > \[data-hyperion-submenu\]$/;
// The toggle is the subject of the selector (not a `:has()` or `:not()` argument, not an ancestor).
const isToggleSubject = (selector) => /\[data-hyperion-root-toggle\][^ >+~]*$/.test(selector.replace(/:(?:has|not)\([^)]*\)/g, ''));
const remOf = (value) => Number.parseFloat(String(value).replace(/rem$/, ''));
const HOVER = '(min-width: 1024px) and (hover: hover)';
const NO_HOVER = '(min-width: 1024px) and (hover: none)';
// The end padding of a root link (`px-4` in both renderers) and the focus ring of the toggle (`ring-2`).
const LINK_PADDING_REM = 1;
const RING_REM = 0.125;

describe('the open state of a root panel', () => {
    const openRule = rules(OPEN).find((rule) => rule.declarations.display === 'block');
    const rootSelectors = openRule.selectors.map((s) => s.match(ROOT_PANEL)).filter(Boolean);

    test('opens on hover and on focus within its item only while the script has not marked the menu', () => {
        const pseudo = rootSelectors.filter(([, , item]) => /:hover|:focus-within/.test(item));
        expect(pseudo.map(([, menu, item]) => `${menu} ${item.replace(/:not\(\.is-closed\)/, '')}`).sort())
            .toEqual([':not([data-hyperion-hover-intent]) :focus-within', ':not([data-hyperion-hover-intent]) :hover']);
    });

    test('opens on the class of the script once the menu is marked', () => {
        expect(rootSelectors.some(([, menu, item]) => menu === '' && item === '.is-open')).toBe(true);
    });

    test('the nested flyouts keep hover, focus within and the keyboard close', () => {
        expect(openRule.selectors).toEqual(expect.arrayContaining([
            '[data-hyperion-submenu] li:hover > [data-hyperion-submenu]',
            '[data-hyperion-submenu] li:focus-within:not(.is-closed) > [data-hyperion-submenu]',
        ]));
    });

    test('a closed panel is out of the layout and of the focus order', () => {
        const closed = rules(FIRST_PAINT).find((rule) => rule.selectors.includes('[data-hyperion-topmenu] [data-hyperion-submenu]') && rule.media === '(min-width: 1024px)');
        expect(closed.declarations.display).toBe('none');
    });
});

describe('the toggle of a root item on desktop', () => {
    const firstPaint = rules(FIRST_PAINT);
    const toggleRules = [...firstPaint, ...rules(OPEN)].filter((rule) => rule.selectors.some(isToggleSubject));

    test('has a box of at least 24 by 24 px in the first paint half, the same whatever the pointer', () => {
        const box = firstPaint.find((rule) => rule.media === '(min-width: 1024px)' && rule.selectors.some(isToggleSubject) && rule.declarations.display);
        expect(box.declarations.display).toBe('inline-flex');
        expect(remOf(box.declarations['inline-size'])).toBeGreaterThanOrEqual(1.5);
        expect(remOf(box.declarations['block-size'])).toBeGreaterThanOrEqual(1.5);
        const size = ['display', 'inline-size', 'block-size', 'width', 'height', 'padding', 'flex'];
        const elsewhere = toggleRules.filter((rule) => rule !== box && Object.keys(rule.declarations).some((prop) => size.includes(prop) || /^padding-/.test(prop)));
        expect(elsewhere).toEqual([]);
    });

    test('is never removed from the focus order', () => {
        for (const rule of toggleRules) {
            expect(rule.declarations.display, rule.selectors.join()).not.toBe('none');
            expect(rule.declarations.visibility, rule.selectors.join()).toBeUndefined();
        }
    });

    test('with a mouse it is unpainted and lets presses through until it has the keyboard focus', () => {
        const unpainted = firstPaint.find((rule) => rule.media === HOVER && rule.selectors.some((s) => s.endsWith(':not(:focus-visible)')));
        expect(unpainted.selectors.every((s) => s.endsWith('[data-hyperion-root-toggle]:not(:focus-visible)'))).toBe(true);
        expect(unpainted.declarations).toEqual({ opacity: '0', 'pointer-events': 'none' });
        expect(toggleRules.filter((rule) => /hover: none/.test(rule.media))).toEqual([]);
    });

    test('the nested toggles stay hidden on desktop, the root ones do not', () => {
        const hidden = firstPaint.filter((rule) => rule.media === '(min-width: 1024px)' && rule.declarations.display === 'none'
            && rule.selectors.some((s) => s.includes('[data-hyperion-submenu-toggle]')));
        expect(hidden.length).toBeGreaterThan(0);
        for (const rule of hidden) {
            for (const selector of rule.selectors) expect(selector).toContain(':not([data-hyperion-root-toggle])');
        }
    });

    test('with a mouse it takes no room: out of the flow, centered on the end edge of its item, its ring clear of both links', () => {
        const box = firstPaint.find((rule) => rule.media === '(min-width: 1024px)' && rule.selectors.some(isToggleSubject) && rule.declarations.display);
        const placed = firstPaint.find((rule) => rule.media === HOVER && rule.selectors.some(isToggleSubject) && rule.declarations.position);
        expect(placed.declarations).toMatchObject({ position: 'absolute', 'inset-block': '0', 'margin-block': 'auto' });
        const half = remOf(box.declarations['inline-size']) / 2;
        expect(-remOf(placed.declarations['inset-inline-end'])).toBe(half);
        expect(half + RING_REM).toBeLessThanOrEqual(LINK_PADDING_REM);
        expect(toggleRules.filter((rule) => rule.media !== HOVER && rule.declarations.position)).toEqual([]);
    });

    test('with a mouse the root link keeps its end padding; without hover it gives half of it to the toggle in the flow', () => {
        const shrink = firstPaint.filter((rule) => rule.selectors.some((s) => s.includes(':has(+ [data-hyperion-root-toggle])')));
        expect(shrink.map((rule) => [rule.media, rule.declarations])).toEqual([[NO_HOVER, { 'padding-inline-end': `${LINK_PADDING_REM / 2}rem` }]]);
    });

    test('the toggle is placed against its root item row: the anchors of the panels and rows are the ones of the closed menu', () => {
        const positioned = firstPaint.filter((rule) => rule.declarations.position && rule.selectors.some((s) => s.startsWith('[data-hyperion-topmenu] > li')))
            .flatMap((rule) => rule.selectors.filter((s) => s.startsWith('[data-hyperion-topmenu] > li')).map((s) => `${s} ${rule.declarations.position}`));
        expect(positioned.sort()).toEqual([
            '[data-hyperion-topmenu] > li relative',
            '[data-hyperion-topmenu] > li[data-hyperion-mega-item] > div:not([data-hyperion-mega-panel]) relative',
            '[data-hyperion-topmenu] > li[data-hyperion-mega-item] static',
        ]);
    });

    test.each(['critical/category.css', 'critical/cms.css', 'critical/product.css'])('%s carries every rule of the toggle box and its placement', (sheet) => {
        const text = readFileSync(resolve(SOURCE, '..', sheet), 'utf8');
        expect(text).toContain("@import '../source/_topmenu.css';");
    });

    test('shows its expanded state by a shape and adds no transition', () => {
        const turned = rules(OPEN).find((rule) => rule.selectors.some((s) => s.includes('[data-hyperion-root-toggle][aria-expanded="true"]')));
        expect(turned.declarations).toEqual({ rotate: '180deg' });
        expect(toggleRules.filter((rule) => Object.keys(rule.declarations).some((prop) => prop.startsWith('transition') || prop.startsWith('animation')))).toEqual([]);
    });
});
