// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The listing toolbar and the Filter and Sort bar are read by the keyboard
// and by screen readers in source order, so the source order has to be the
// order on screen at every width: no utility may move a control away from
// its place in the markup. These checks read the templates as text.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const THEME = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
const read = (path) => readFileSync(`${THEME}/${path}`, 'utf8');

const toolbar = read('Magento_Catalog/templates/product/list/toolbar.phtml');
const filterBar = read('Magento_Catalog/templates/product/list/filter-bar.phtml');

// Utilities that paint an item somewhere else than its place in the source:
// flex and grid order, reversed directions, explicit grid lines, floats. The
// prefix keeps `border-*` and friends out of the match.
const REORDER = /(?:^|[\s"'`:])(?:order-(?:first|last|none|\d+)|flex-(?:row|col)-reverse|(?:col|row)-(?:start|end)-\d+|float-(?:start|end|left|right|none))(?=[\s"'`]|$)/m;

// The listing templates whose controls sit in the toolbar, the filter bar,
// the chips row, the layered navigation and the pager.
const LISTING_TEMPLATES = [
    'Magento_Catalog/templates/product/list/toolbar.phtml',
    'Magento_Catalog/templates/product/list/filter-bar.phtml',
    'Magento_Catalog/templates/category/view.phtml',
    'Magento_CatalogSearch/templates/result.phtml',
    'Magento_LayeredNavigation/templates/layer/view.phtml',
    'Magento_LayeredNavigation/templates/layer/state.phtml',
    'Magento_LayeredNavigation/templates/layer/filter.phtml',
    'Magento_Theme/templates/html/pager.phtml',
];

const positions = (source, needles) => needles.map((needle) => {
    const index = source.indexOf(needle);
    expect(index, needle).toBeGreaterThan(-1);
    return index;
});

const ascending = (list) => list.every((value, i) => i === 0 || list[i - 1] < value);

describe('listing toolbar source order', () => {
    test('the Filter and Sort bar comes first, then the count, the view switch and the page size', () => {
        const order = positions(toolbar, [
            '$filterBarHtml ?>',
            'data-hyperion-toolbar-summary',
            'escapeHtml($totalText)',
            'data-hyperion-view-mode-link=',
            'name="product_list_limit"',
        ]);
        expect(ascending(order)).toBe(true);
        expect(toolbar.indexOf('data-hyperion-toolbar>')).toBeLessThan(order[0]);
    });

    test('the bar holds the Filters button, the sort select and the direction toggle in that order, the chips row after it', () => {
        const order = positions(filterBar, [
            'data-hyperion-listing-bar',
            'data-hyperion-filter-open',
            'name="product_list_order"',
            'data-hyperion-sort-direction=',
            'data-hyperion-filter-chips',
        ]);
        expect(ascending(order)).toBe(true);
    });

    test('the toolbar keys the focus logic reads follow the visual order', () => {
        const keys = [...`${filterBar}\n${toolbar}`.matchAll(/data-hyperion-toolbar-control="([a-z]+)/g)].map((m) => m[1]);
        expect(keys).toEqual(['filters', 'direction', 'mode']);
    });

    test('the page size sits in the same row as the count and the view switch, not floated beside it', () => {
        const row = toolbar.slice(toolbar.indexOf('data-hyperion-toolbar-summary'));
        expect(row).toContain('name="product_list_limit"');
        expect(toolbar).not.toMatch(/\bfloat-/);
    });

    test('the toolbar and the bar are not positioned out of the flow', () => {
        // The label of an icon control is decoration (hidden from assistive technology), not a control of the row.
        const label = /<span data-hyperion-tooltip="end" aria-hidden="true" class="[^"]*">/g;
        expect(filterBar.match(label)).toHaveLength(1);
        [toolbar, filterBar].forEach((source) => {
            expect(source.replace(label, '')).not.toMatch(/class="[^"]*\b(?:absolute|fixed)\b/);
        });
    });

    test.each(LISTING_TEMPLATES)('%s carries no utility that reorders its controls', (path) => {
        expect(read(path)).not.toMatch(REORDER);
    });
});

describe('filter chips row of the Filter and Sort bar', () => {
    const start = filterBar.indexOf('<div class="flex h-10');
    const row = filterBar.slice(start, filterBar.indexOf('</div>', start));
    const openTag = row.slice(0, row.indexOf('>\n') + 1);
    const chip = row.slice(row.indexOf('<a '), row.indexOf('</a>') + 4);

    test('the row declares the grid target and the swap of its chips once', () => {
        expect(start).toBeGreaterThan(-1);
        expect(openTag).toContain('data-hyperion-filter-chips');
        expect(openTag).toContain('hx-target="#<?= $escaper->escapeHtmlAttr($gridId) ?>"');
        expect(openTag).toContain('hx-swap="outerHTML"');
        expect(openTag).toMatch(/<\?php if \(\$fragmentUrl !== ''\): \?> hx-target=/);
    });

    test('a chip carries its href and its hx-get and nothing htmx inherits', () => {
        expect(chip).toMatch(/^<a href="<\?= \$escaper->escapeUrl\(\$publicHref\) \?>"/);
        expect(chip).toContain('hx-get="<?= $escaper->escapeUrl($listing->toFragmentUrl($listProduct, $removeUrl)) ?>"');
        expect(chip).toContain('data-hyperion-filter=');
        expect(chip).not.toMatch(/hx-(?:target|swap|push-url)=/);
    });

    test('no chip pushes a URL from an attribute: the fragment answer names it in a header', () => {
        expect(row).not.toContain('hx-push-url');
    });

    test('a chip prints on one line with a space after the filter name and before the icon', () => {
        expect(chip).not.toContain('\n');
        expect(chip).toContain('getName()) ?>: <?=');
        expect(chip).toContain('getLabel())) ?> <?= /* @noEscape */ $icons->render(\'close\'');
    });
});

describe('listing sheet', () => {
    const sheet = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../css/source/_listing.css'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '');
    // The text of an at-rule block, braces balanced.
    const block = (opening) => {
        const at = sheet.indexOf(opening);
        expect(at, opening).toBeGreaterThan(-1);
        let depth = 0;
        for (let i = sheet.indexOf('{', at); i < sheet.length; i++) {
            if (sheet[i] === '{') depth++;
            if (sheet[i] === '}' && --depth === 0) return sheet.slice(at, i + 1);
        }
        return '';
    };
    const TILE = '[data-hyperion-tiles][data-hyperion-list-mode="grid"] > li[data-hyperion-tile-deferred]';

    test('without scripting the Filters button and the drawer close button are hidden, the footer too when nothing else is in it', () => {
        const noScript = block('@media (scripting: none)');
        expect(noScript).toContain('[data-hyperion-listing-bar] [data-hyperion-filter-open]');
        expect(noScript).toContain('[data-hyperion-filter-footer] [data-hyperion-filter-close]');
        expect(noScript).toContain('[data-hyperion-filter-footer]:not(:has(> :not([data-hyperion-filter-close])))');
        expect(noScript).toMatch(/display:\s*none;/);
        // The hooks the rule needs are in the markup.
        expect(filterBar).toContain('data-hyperion-listing-bar');
        expect(filterBar).toContain('data-hyperion-filter-open');
        const view = read('Magento_LayeredNavigation/templates/layer/view.phtml');
        expect(view).toContain('data-hyperion-filter-footer');
        expect(view).toContain('data-hyperion-filter-close');
    });

    test('the Filters button still hides when the listing has no filter to offer', () => {
        expect(sheet).toContain('body:has(#hyperion-filter-drawer[hidden]) [data-hyperion-filter-open]');
    });

    test('the tiles skipped below the first rows hold an estimate of their height per breakpoint', () => {
        const base = sheet.slice(sheet.indexOf(`${TILE} {`));
        expect(base).toMatch(/^[^}]*content-visibility:\s*auto;[^}]*contain-intrinsic-block-size:\s*auto 400px;/);
        expect(block('@media (min-width: 768px)')).toMatch(/contain-intrinsic-block-size:\s*auto 460px;/);
    });

    test('the skipped tiles are chosen by a marker of the server, never by their place in the list', () => {
        // Each content-visibility rule names the marker; an index would move when a page is inserted before the tiles.
        const rules = sheet.split('}').filter((rule) => /content-visibility|contain-intrinsic/.test(rule));
        expect(rules.length).toBeGreaterThan(0);
        for (const rule of rules) {
            expect(rule).toContain('li[data-hyperion-tile-deferred]');
            expect(rule).not.toMatch(/nth-(?:last-)?(?:child|of-type)/);
        }
    });

    describe('the deferred marker in each renderer of the tiles', () => {
        const list = read('Magento_Catalog/templates/product/list.phtml');
        const loop = list.slice(list.indexOf('$deferFrom ='), list.indexOf('<?php endforeach; ?>'));

        test('one loop prints every tile: full page, filter and sort swap, Load more and Load previous answers', () => {
            expect(list.match(/<li class="flex"/g)).toHaveLength(1);
            expect(loop).toContain('<li class="flex"<?= $tileIndex++ >= $deferFrom ? \' data-hyperion-tile-deferred\' : \'\' ?>>');
        });

        test('a full page and a filter or sort swap mark the tiles from the ninth on', () => {
            // Neither is an append request: $prepend is false.
            expect(loop).toMatch(/\$deferFrom = \$prepend \? PHP_INT_MAX : 8;/);
        });

        test('a Load more answer marks the tiles of its page from the ninth on, like a full page', () => {
            expect(list).toContain('$prepend = $listing->isPrepend();');
            expect(loop).not.toMatch(/\$deferFrom = [^;]*\$append/);
        });

        test('a Load previous answer marks no tile', () => {
            expect(loop).toMatch(/\$prepend \? PHP_INT_MAX/);
        });

        test('the tile index the tile template reads starts at 0 on each page', () => {
            expect(loop).toContain('$tileIndex = 0;');
            expect(loop).toContain("'index' => $tileIndex,");
        });
    });
});

describe('sort control of the Filter and Sort bar', () => {
    test('the label names the select only, the direction link keeps its own name', () => {
        const sort = filterBar.slice(filterBar.indexOf("<?php if (!empty($sortOptions)): ?>"), filterBar.indexOf('data-hyperion-filter-chips'));
        expect(sort).toContain('<label for="<?= $escaper->escapeHtmlAttr($sortId) ?>"');
        expect(sort).toContain('<select id="<?= $escaper->escapeHtmlAttr($sortId) ?>" name="product_list_order"');
        // The label closes before the select, so the link is not part of its name.
        expect(sort.indexOf('</label>')).toBeLessThan(sort.indexOf('<select '));
        expect(sort.match(/<label/g)).toHaveLength(1);
        expect(sort.indexOf('data-hyperion-sort-direction=')).toBeGreaterThan(sort.indexOf('</select>'));
        expect(sort).toMatch(/aria-label="<\?= \$escaper->escapeHtmlAttr\(\s*\$currentDir === 'asc' \? __\('Sort Descending'\) : __\('Sort Ascending'\)/);
    });
});

describe('infinite loading markup', () => {
    const loadMore = read('Magento_Catalog/templates/product/list/load-more.phtml');
    const list = read('Magento_Catalog/templates/product/list.phtml');
    const SYNC_DROP = 'hx-sync="#<?= $escaper->escapeHtmlAttr($gridId) ?>:drop"';
    const linkOf = (marker) => loadMore.slice(loadMore.lastIndexOf('<a ', loadMore.indexOf(marker)), loadMore.indexOf('>\n', loadMore.indexOf('<?php endif; ?>', loadMore.indexOf(marker))));

    test('Load more and Load previous never abort a request of the grid: they join its queue with drop', () => {
        for (const marker of ['data-hyperion-load-more-button', 'data-hyperion-load-previous-button']) {
            const link = linkOf(marker);
            expect(link, marker).toContain('hx-get=');
            expect(link, marker).toContain(SYNC_DROP);
            expect(link, marker).not.toContain('hx-push-url');
        }
        // The automatic trigger is on the link that drops.
        expect(linkOf('data-hyperion-load-more-button')).toContain("$automatic ? 'intersect once, click' : 'click'");
        // Sort, filter and page requests still replace whatever runs.
        expect(list).toContain('hx-sync="#<?= $escaper->escapeHtmlAttr($gridId) ?>:replace"');
    });

    test('the status of the foot is not a live region: the listing status line outside the grid speaks', () => {
        const status = loadMore.slice(loadMore.indexOf('<p ', loadMore.indexOf('id="hyperion-load-more"')), loadMore.indexOf('data-hyperion-load-more-status>'));
        expect(status).not.toContain('role=');
        expect(status).not.toContain('aria-live');
        expect(status).toContain('tabindex="-1"');
        for (const path of ['Magento_Catalog/templates/category/view.phtml', 'Magento_CatalogSearch/templates/result.phtml']) {
            expect(read(path), path).toContain('<p class="sr-only" role="status" data-hyperion-listing-status></p>');
        }
    });

    // The failed load branch of the grid: the appended row of a failed Load
    // more, then the box that takes the place of the tiles.
    const failedStart = list.indexOf('<?php if ($loadFailed): ?>');
    const failedElse = list.indexOf('<?php else: ?>', failedStart);
    const failedEnd = list.indexOf('<?php endif; ?>', failedElse);

    test('a failed Load more appends a plain row that the listing status line reads out: no live region in it', () => {
        const row = list.slice(failedStart, failedElse);
        expect(row).toMatch(/<li class="col-span-full py-6 text-center text-muted" data-hyperion-listing-error>/);
        expect(row).toContain("We can't load the products right now.");
        expect(row).not.toContain('role=');
        expect(row).not.toContain('aria-live');
    });

    test('a failed grid load is no live region and hands its message to the status line as the count text', () => {
        const box = list.slice(failedElse, failedEnd);
        expect(box).toContain('data-hyperion-listing-error');
        expect(box).not.toContain('role=');
        expect(box).not.toContain('aria-live');
        // The grid's count text is the failure message, not "0 products".
        const countText = list.slice(list.indexOf('$countText = '), list.indexOf(';', list.indexOf('$countText = ')));
        expect(countText).toMatch(/^\$countText = \$loadFailed\s*\?\s*__\("We can't load the products right now\. Please try again in a moment\."\)/);
        expect(list).toContain('data-hyperion-listing-count-text="<?= $escaper->escapeHtml($countText) ?>"');
    });

    test('the way back from a page past the end is the public listing URL', () => {
        const back = list.slice(list.indexOf('data-hyperion-page-past-end'), list.indexOf("__('Back to the first page')"));
        expect(back).toContain("$listing->toPublicUrl($block, (string) $toolbarBlock->getPagerUrl(['p' => null]))");
    });
});
