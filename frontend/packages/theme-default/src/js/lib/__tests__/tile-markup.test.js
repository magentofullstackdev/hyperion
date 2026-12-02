// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The product tile is server rendered: its image box, its rating row and its
// quick add trigger are decided by the template and the listing sheet. These
// checks read the templates and the sheet as text.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '../../../../../../..');
const THEME = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
const read = (path) => readFileSync(`${THEME}/${path}`, 'utf8');

const tile = read('Magento_Catalog/templates/product/list/tile.phtml');
const summary = read('Magento_Review/templates/helper/summary_short.phtml');
const sheet = readFileSync(resolve(HERE, '../../../css/source/_listing.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');

// The ratio map of the template: reduced "w/h" key to its literal box class.
const ratioMap = () => {
    const body = tile.slice(tile.indexOf('$ratioClasses = ['), tile.indexOf('];', tile.indexOf('$ratioClasses = [')));
    return Object.fromEntries([...body.matchAll(/'(\d+\/\d+)' => '([^']+)'/g)].map((m) => [m[1], m[2]]));
};

// The same reduction as the template (Euclid on the configured width and height).
const reduce = (width, height) => {
    let [divisor, rest] = [width, height];
    while (rest > 0) [divisor, rest] = [rest, divisor % rest];
    return `${width / divisor}/${height / divisor}`;
};

describe('tile image box', () => {
    // [width, height] of `category_page_grid` a child theme may set in view.xml, and the box class.
    const RATIOS = [
        [400, 400, 'aspect-square'],
        [400, 500, 'aspect-[4/5]'],
        [480, 640, 'aspect-[3/4]'],
        [400, 600, 'aspect-[2/3]'],
        [600, 400, 'aspect-[3/2]'],
        [640, 480, 'aspect-[4/3]'],
        [1280, 720, 'aspect-video'],
    ];

    test.each(RATIOS)('a %ix%i grid image gets the box %s', (width, height, box) => {
        expect(ratioMap()[reduce(width, height)]).toBe(box);
    });

    test('a ratio outside the map gets no box class and the image keeps its own ratio', () => {
        expect(ratioMap()[reduce(500, 700)]).toBeUndefined();
        expect(tile).toContain("'ratio' => $ratioClasses[$ratioKey] ?? '',");
        // Without a box the image is h-auto, held by its width / height attributes.
        expect(tile).toContain("<?= $isList || $s['ratio'] !== '' ? 'h-full' : 'h-auto' ?> w-full object-cover");
        expect(tile).toMatch(/width="<\?= \(int\) \$imgW \?>" height="<\?= \(int\) \$imgH \?>"/);
    });

    test('the box class is printed on the image link from the map, never built from a string', () => {
        expect(tile).toContain("$isList ? 'h-full' : $s['ratio'] ?> overflow-hidden");
        for (const box of Object.values(ratioMap())) {
            expect(box).toMatch(/^aspect-(?:square|video|\[\d+\/\d+\])$/);
        }
    });
});

describe('product image boxes outside the tile', () => {
    // Every template that prints a product image in a box derives the box from the reduced
    // width / height of its image id, with the same map as the tile, and prints no box for any
    // other ratio: the image is then sized by its width / height attributes.
    const mapOf = (text, start) => {
        const from = text.indexOf(start);
        const body = text.slice(from, text.indexOf('];', from));
        return Object.fromEntries([...body.matchAll(/'(\d+\/\d+)' => '([^']+)'/g)].map((m) => [m[1], m[2]]));
    };
    // [template, start of its map, the box variable, the image class pair of the fallback]
    const TEMPLATES = [
        ['Magento_Catalog/templates/product/list/items.phtml', '$ratioClasses = [', '$ratioClass', "$ratioClass === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Catalog/templates/product/list/related.phtml', '$ratioClasses = [', '$ratioClass', "$ratioClass === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Checkout/templates/cart/crosssell.phtml', '$ratioClasses = [', '$ratioClass', "$ratioClass === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Checkout/templates/cart/item/default.phtml', '$ratioClasses = [', '$ratioClass', "$ratioClass === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Wishlist/templates/item/column/image.phtml', '$ratioClasses = [', '$ratioClass', "$ratioClass === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Wishlist/templates/shared.phtml', '$ratioClasses = [', '$ratioClass', "$ratioClass === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Catalog/templates/product/compare/list.phtml', '$ratioClasses = [', '$imgBox', "$imgBox === '' ? 'h-auto' : 'h-full'"],
        ['Magento_Catalog/templates/product/view.phtml', '$aspectClass = [', '$aspectClass', null],
    ];

    test.each(TEMPLATES)('%s boxes a 4:5 and a 4:3 image id by their ratio and leaves 5:7 to the image', (path, start, box, fallback) => {
        const text = read(path);
        const map = mapOf(text, start);
        expect(map).toEqual(ratioMap());
        expect(map[reduce(400, 500)]).toBe('aspect-[4/5]');
        expect(map[reduce(640, 480)]).toBe('aspect-[4/3]');
        expect(map[reduce(500, 700)]).toBeUndefined();
        expect(text).toContain(`] ?? '';`);
        // The box variable is printed as is, never concatenated into a class name.
        expect(text).toMatch(new RegExp(`class="block [^"]*<\\?= /\\* @noEscape -- [^*]+\\*/ \\${box} \\?>`));
        if (fallback !== null) expect(text).toContain(fallback);
        // No fixed box survives next to the derived one.
        expect(text).not.toMatch(/\$imgW \* [0-9] === \$imgH/);
    });

    test('the product page stage without a known ratio keeps the image attributes as its box', () => {
        const view = read('Magento_Catalog/templates/product/view.phtml');
        expect(view).not.toContain("default => 'aspect-square'");
        expect(view).toContain('width="<?= (int) $mainWidth ?>"');
        expect(view).toContain('height="<?= (int) $mainHeight ?>"');
    });
});

describe('tile rating row', () => {
    const row = tile.slice(tile.indexOf('<div class="<?= $s[\'ratingMd\']'), tile.indexOf('</div>', tile.indexOf('<div class="<?= $s[\'ratingMd\']')));

    test('the setting hides the row below md with a literal class and keeps its h-4 box otherwise', () => {
        expect(tile).toContain("'ratingMd' => $vm->isTileRatingHiddenOnPhones(),");
        expect(row).toContain("<?= $s['ratingMd'] ? 'flex h-4 items-center max-md:hidden' : 'flex h-4 items-center' ?>");
        expect(row).toContain('data-hyperion-tile-rating');
    });

    test('the tile marks itself for the smaller estimate only when the row is hidden on phones', () => {
        expect(tile).toContain("<?= $s['ratingMd'] ? ' data-hyperion-tile-rating-md' : '' ?>");
    });

    test('the tile asks for the summary even without reviews', () => {
        expect(tile).toMatch(/getReviewsSummaryHtml\(\s*\$product,\s*\\Magento\\Catalog\\Block\\Product\\ReviewRendererInterface::SHORT_VIEW,\s*true\s*\)/);
    });

    test('the phone estimate of a skipped tile follows the rating row, keyed on the tile marker', () => {
        const TILE = '[data-hyperion-tiles][data-hyperion-list-mode="grid"] > li[data-hyperion-tile-deferred]';
        expect(sheet).toMatch(new RegExp(`${TILE.replace(/[[\]().>*"=-]/g, '\\$&')} \\{[^}]*auto 400px;`));
        const phone = sheet.slice(sheet.indexOf('@media (max-width: 767.98px) {\n    [data-hyperion-tiles]'));
        expect(phone).toMatch(/^@media \(max-width: 767\.98px\) \{\s*\[data-hyperion-tiles\]\[data-hyperion-list-mode="grid"\] > li\[data-hyperion-tile-deferred\]:has\(> \[data-hyperion-tile-rating-md\]\) \{\s*contain-intrinsic-block-size: auto 380px;/);
        expect(sheet).not.toMatch(/style=/);
    });
});

describe('tile Add to Cart button', () => {
    const motion = readFileSync(resolve(HERE, '../../../css/source/_motion.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

    test('the button carries its label, its busy text and its "Added" text', () => {
        const button = tile.slice(tile.indexOf('<button type="submit" data-hyperion-tile-cart data-hyperion-atc'), tile.indexOf('</button>', tile.indexOf('data-hyperion-tile-cart data-hyperion-atc')));
        expect(button).toContain('<span data-hyperion-atc-label>');
        expect(button).toContain('<span data-hyperion-atc-busy aria-hidden="true">');
        expect(button).toMatch(/<span data-hyperion-atc-added class="[^"]*" aria-hidden="true">.*__\('Added'\)/);
    });

    test('the "Added" state hides the label only of a button that carries the "Added" text', () => {
        const hidden = [...motion.matchAll(/([^{}]+)\{\s*visibility: hidden;\s*opacity: 0;\s*\}/g)]
            .flatMap((rule) => rule[1].split(',').map((selector) => selector.trim()))
            .filter((selector) => selector.includes('[data-hyperion-added]'));
        expect(hidden).toHaveLength(3);
        for (const selector of hidden) expect(selector).toContain('[data-hyperion-added]:has(> [data-hyperion-atc-added])');
    });
});

describe('review summary without reviews', () => {
    const empty = summary.slice(summary.indexOf('if ($count <= 0) {'), summary.indexOf('$steps = 5;'));

    test('nothing at all while reviews are disabled', () => {
        expect(summary.indexOf('if (!$block->isReviewEnabled()) {\n    return;\n}')).toBeLessThan(summary.indexOf('$count ='));
    });

    test('only a caller that asks for it gets the first review link', () => {
        expect(empty).toContain('if (!$block->getDisplayIfEmpty()) {\n        return;');
    });

    test('the link opens the review form of the product page on one truncated line', () => {
        expect(empty).toContain("getReviewsUrl() . '#review-form'");
        expect(empty).toContain('<span class="truncate"><?= $escaper->escapeHtml($firstReview) ?></span>');
        expect(empty).toContain('leading-4');
        expect(empty).toContain('data-hyperion-review-link');
    });

    test('its name starts with the visible text and names the product', () => {
        expect(empty).toContain("$firstReview = (string) __('Be the first to review this product');");
        expect(empty).toContain("aria-label=\"<?= $escaper->escapeHtml($firstReview . ', ' . $productName) ?>\"");
    });

    test('the emitted lines are flush left', () => {
        const html = empty.slice(empty.indexOf('?>'), empty.lastIndexOf('<?php'));
        for (const line of html.split('\n').slice(1)) expect(line).not.toMatch(/^\s/);
    });
});

describe('quick add trigger on the tile', () => {
    const branch = tile.slice(tile.indexOf("<?php elseif ($s['showCart'] && $saleable): ?>"), tile.indexOf("<?php elseif ($s['showCart']): ?>"));

    test('only a product the dialog serves gets the trigger attributes', () => {
        expect(branch).toContain("$s['quickAdd'] && $vm->isQuickAddServed($product)");
        expect(branch).toContain('data-hyperion-quick-add="\' . (int) $productId . \'" aria-haspopup="dialog" aria-controls="hyperion-quick-add"');
    });

    test('the trigger stays the product link labeled Choose options', () => {
        expect(branch).toMatch(/<a href="<\?= \/\* @noEscape \*\/ \$urlHtml \?>" data-hyperion-tile-cart<\?= [^>]*\$quickAddAttr \?> class=/);
        expect(branch).toContain("__('Choose options')");
        expect(tile.match(/data-hyperion-quick-add=/g)).toHaveLength(1);
    });
});

describe('wish list and compare buttons of the tile', () => {
    const definition = tile.slice(tile.indexOf('$listButtons = static function'), tile.indexOf('<article '));
    const markup = tile.slice(tile.indexOf('<article '));

    test('the buttons are written once and printed in exactly one place per mode', () => {
        expect(tile.match(/<hyperion-list-toggle kind="wishlist"/g)).toHaveLength(1);
        expect(tile.match(/<hyperion-list-toggle kind="compare"/g)).toHaveLength(1);
        expect(definition).toContain('<hyperion-list-toggle kind="wishlist"');
        expect(markup.match(/\$listButtons\(\)/g)).toHaveLength(2);
        expect(markup).toContain('<?php if (!$isList): $listButtons(); endif; ?>');
        expect(markup).toContain('<?php if ($isList): $listButtons(); endif; ?>');
    });

    test('in grid mode they follow the image box and come before the name, as a child of the article', () => {
        const grid = markup.indexOf('<?php if (!$isList): $listButtons(); endif; ?>');
        // The image box closes right before them; the text column opens right after.
        expect(markup.slice(0, grid)).toMatch(/<\/a>\n<\?php if \(\$badges !== \[\]\): \?>[\s\S]*<\?php endif; \?>\n<\/div>\n$/);
        expect(markup.slice(grid)).toMatch(/^<\?php if \(!\$isList\): \$listButtons\(\); endif; \?>\n<div class="flex min-w-0 flex-1 flex-col gap-1 p-3">/);
        expect(grid).toBeLessThan(markup.indexOf('<h2 '));
        expect(definition).toContain("<div class=\"<?= $isList ? 'flex gap-2' : 'absolute end-1 top-1 flex gap-1' ?>\">");
    });

    test('in list mode they keep their place in the text column, before the cart control', () => {
        const list = markup.indexOf('<?php if ($isList): $listButtons(); endif; ?>');
        expect(list).toBeGreaterThan(markup.indexOf('<hyperion-swatches '));
        expect(list).toBeLessThan(markup.indexOf('data-hyperion-tile-actions'));
    });

    test('each form keeps its own request queue', () => {
        // Each open tag runs from `<form ` to the hidden fields printed after it.
        const forms = definition.split('<form ').slice(1).map((part) => part.slice(0, part.indexOf('$s[\'formKey\']')));
        expect(forms).toHaveLength(2);
        for (const form of forms) expect(form).toContain('hx-sync="this:drop"');
    });
});

describe('more colors link of the tile', () => {
    test('the "+N" link is a box of the row height at least 24 px wide, named with its visible text', () => {
        const link = tile.slice(tile.lastIndexOf('<a ', tile.indexOf('+<?= (int) $hiddenColors ?>')), tile.indexOf('+<?= (int) $hiddenColors ?>'));
        expect(link).toContain('class="flex h-5 min-w-6 items-center justify-center text-xs text-muted hover:text-primary"');
        expect(link).toContain("__('+%1 more colors', $hiddenColors)");
        expect(tile).toContain('<ul class="flex h-5 items-center gap-1">');
    });
});
