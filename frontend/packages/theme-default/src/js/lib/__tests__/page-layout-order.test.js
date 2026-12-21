// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { describe, test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The order of the columns in the markup is the order the keyboard and a
// screen reader follow: a rail the page shows on the left comes before the
// main column, and `order` keeps the main column first on a phone, where the
// grid is one column.
const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const LAYOUTS = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion/Magento_Theme/page_layout`;
const layout = (name) => readFileSync(`${LAYOUTS}/${name}.xml`, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const classOf = (xml, container) => xml.match(new RegExp(`<referenceContainer name="${container.replace(/\./g, '\\.')}"\\s+htmlClass="([^"]*)"`))?.[1].split(/\s+/) ?? [];

describe('page layouts with a left rail', () => {
    test.each(['2columns-left', '3columns'])('%s puts the left rail before the main column in the markup', (name) => {
        const xml = layout(name);
        expect(xml).toContain('<move element="div.sidebar.main" destination="columns" before="main"/>');
        expect(xml).toContain('<move element="div.sidebar.additional" destination="columns" after="main"/>');
        // One column below md: the main column first, then the rails in their old order.
        expect(classOf(xml, 'div.sidebar.main')).toEqual(expect.arrayContaining(['max-md:order-1', 'md:col-start-1', 'md:row-start-1', 'empty:hidden']));
        expect(classOf(xml, 'div.sidebar.additional')).toEqual(expect.arrayContaining(['max-md:order-2', 'empty:hidden']));
        expect(classOf(xml, 'main').some((token) => /(^|:)order-/.test(token))).toBe(false);
    });

    test('2columns-left keeps the additional sidebar under the filters', () => {
        expect(classOf(layout('2columns-left'), 'div.sidebar.additional')).toEqual(expect.arrayContaining(['md:col-start-1', 'md:row-start-2']));
    });

    test('2columns-right, which includes 2columns-left, moves both rails back after the main column', () => {
        const xml = layout('2columns-right');
        // Page layout files are merged: without its own moves this layout
        // inherits the rail before main.
        expect(xml).toContain('<update handle="2columns-left"/>');
        expect(xml).toContain('<move element="div.sidebar.main" destination="columns" after="main"/>');
        expect(xml).toContain('<move element="div.sidebar.additional" destination="columns" after="div.sidebar.main"/>');
        expect(xml.indexOf('<update handle="2columns-left"/>')).toBeLessThan(xml.indexOf('<move element="div.sidebar.main"'));
        expect(xml).not.toMatch(/<move element="div\.sidebar\.main"[^>]*before="main"/);
        expect(classOf(xml, 'div.sidebar.main').some((token) => /(^|:)order-/.test(token))).toBe(false);
    });
});
