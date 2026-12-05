// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The skeleton nodes the application keeps and draws inside `<checkout-app>`
 * (the delivery mode control, the pickup panel, the kits under the shipping
 * methods: `holdExtensionSkeletons()`) are styled by the theme stylesheet AND
 * by the checkout's, which scopes every utility to the app root
 * (`important: 'checkout-app'`) and so outranks a responsive theme utility
 * it does not generate itself. A responsive variant on such a node must
 * therefore not sit beside a base utility of the same property that the
 * checkout's stylesheet generates, unless that stylesheet generates the
 * variant too: otherwise the base wins from the first frame on (three
 * fields of the pickup collector in one column on a desktop).
 *
 * The checkout's stylesheet generates a class when its content files
 * (`tailwind.config.ts`: `index.html`, `src/**`) hold the class as a word,
 * so the test reads the sources and needs no build. Class names are never
 * written here as literals: this file is one of those sources.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NO_BOX, templateBlock } from './kit-skeleton-template';

const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** The blocks of `checkout.phtml` that print a kept node, with the marker each must hold. */
const KEPT_BLOCKS: ReadonlyArray<{ start: string; marker: string }> = [
    { start: "<?php if ($card === 'shipping' && $deliveryMode !== null): ?>", marker: 'data-hyperion-skeleton-part="delivery-mode"' },
    { start: "<?php if ($card === 'shipping' && $pickupPanel !== null): ?>", marker: 'data-hyperion-skeleton-extension=' },
    { start: '<?php if ($shippingKitRows !== []): ?>', marker: 'data-hyperion-skeleton-extension=' },
];

const SOURCE_FILE = /\.(ts|js|html|css)$/;

function checkoutSources(): string {
    const files = ['index.html', ...readdirSync(join(PACKAGE, 'src'), { recursive: true, encoding: 'utf8' })
        .filter((file) => SOURCE_FILE.test(file))
        .map((file) => join('src', file))];
    return files.map((file) => readFileSync(join(PACKAGE, file), 'utf8')).join('\n');
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether the checkout's content files hold `cls` as a word of their own. */
function generates(sources: string, cls: string): boolean {
    return new RegExp(`(?<![\\w:/\\[\\]-])${escapeRegExp(cls)}(?![\\w:/\\[\\]-])`).test(sources);
}

/** The classes every `class` attribute of `block` may print: its literal words and the strings of its PHP echoes. */
function classLists(block: string): string[][] {
    const lists: string[][] = [];
    for (const match of block.matchAll(/\sclass="((?:[^"<]|<\?=[\s\S]*?\?>)*)"/g)) {
        const value = match[1]!;
        const literal = value.replace(/<\?=[\s\S]*?\?>/g, ' ');
        const echoed = [...value.matchAll(/<\?=[\s\S]*?\?>/g)]
            .flatMap((echo) => [...echo[0].matchAll(/'([^']*)'/g)].map((s) => s[1]!));
        lists.push([literal, ...echoed].join(' ').split(/\s+/).filter((cls) => cls !== ''));
    }
    return lists;
}

const DISPLAY = new Set(['block', 'inline-block', 'flex', 'inline-flex', 'grid', 'hidden', NO_BOX]);
const PREFIXES = /^-?(grid-cols|grid-rows|col-span|row-span|gap-x|gap-y|gap|space-x|space-y|min-h|min-w|max-h|max-w|m[xytrblse]?|p[xytrblse]?|w|h|text|font|leading|items|justify|self|order|rounded|border|flex)-/;
const RESPONSIVE = /^(sm|md|lg|xl|2xl):(.+)$/;

/** The property a utility sets, coarsely: two utilities of one family may override each other. */
function family(cls: string): string {
    if (DISPLAY.has(cls)) return 'display';
    const prefix = PREFIXES.exec(cls);
    if (prefix !== null) return prefix[1]!.replace(/^([mp])[xytrblse]$/, '$1');
    return cls.replace(/-[^-]*$/, '');
}

/** The pairs of `list` where a base utility the checkout generates outranks a responsive variant it does not. */
export function outranked(list: readonly string[], sources: string): string[] {
    const found: string[] = [];
    for (const cls of list) {
        const responsive = RESPONSIVE.exec(cls);
        if (responsive === null || generates(sources, cls)) continue;
        for (const base of list) {
            if (RESPONSIVE.test(base) || family(base) !== family(responsive[2]!)) continue;
            if (generates(sources, base)) found.push(`${base} beats ${cls}`);
        }
    }
    return found;
}

describe('the skeleton nodes the application keeps inside checkout-app', () => {
    const sources = checkoutSources();

    it('reads the content files of the checkout stylesheet', () => {
        // Sanity: a utility of the shell that the checkout uses, and a responsive one it generates.
        expect(generates(sources, ['grid', 'cols', '1'].join('-'))).toBe(true);
        expect(generates(sources, `lg:${['grid', 'cols'].join('-')}-[1fr_380px]`)).toBe(true);
        expect(generates(sources, `xx${['grid', 'cols', '1'].join('-')}`)).toBe(false);
    });

    it('flags a responsive column count beside a one column base the checkout generates', () => {
        const base = ['grid', 'cols', '1'].join('-');
        const variant = `md:${['grid', 'cols'].join('-')}-${['9', '7'].join('')}`;
        expect(outranked(['grid', base, variant], sources)).toEqual([`${base} beats ${variant}`]);
        expect(outranked(['grid', variant], sources)).toEqual([]);
    });

    for (const { start, marker } of KEPT_BLOCKS) {
        it(`keeps every responsive variant of the block ${start} in force`, () => {
            const block = templateBlock(start);
            expect(block).toContain(marker);
            const lists = classLists(block);
            expect(lists.length).toBeGreaterThan(0);
            expect(lists.flatMap((list) => outranked(list, sources))).toEqual([]);
        });
    }
});
