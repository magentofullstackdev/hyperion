// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The product page template and the scripts it feeds agree on a few names:
// the gallery's main image, the quantity stepper of lib/qty-stepper.js, the
// phone add bar of lib/sticky-atc.js and the three spans of an Add to Cart
// button. These checks read the templates as text.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const TEMPLATES = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion/Magento_Catalog/templates/product`;
const view = readFileSync(`${TEMPLATES}/view.phtml`, 'utf8');
const bar = readFileSync(`${TEMPLATES}/view/sticky-bar.phtml`, 'utf8');

const indexOf = (needle) => {
    const index = view.indexOf(needle);
    expect(index, needle).toBeGreaterThan(-1);
    return index;
};

describe('product page markup', () => {
    test('the main image is the one the gallery adopts and shares the preload sizes', () => {
        expect(view).toMatch(/<picture slot="main">/);
        expect(view).toMatch(/slot="main"\s+data-hyperion-gallery-main>/);
        expect(view).toContain('$vm?->getGallerySizes()');
        expect(view).toContain('fetchpriority="high"');
        expect(view).not.toMatch(/itemprop|itemscope|itemtype/);
    });

    test('the gallery carries the attributes its component reads', () => {
        const start = indexOf('<hyperion-gallery');
        const host = view.slice(start, view.indexOf('images=', start));
        ['product-id', 'gallery-label', 'zoom-label', 'previous-label', 'next-label'].forEach((name) => {
            expect(host).toMatch(new RegExp(`\\s${name}="`));
        });
    });

    test('the gallery skeleton has a strip from md and a dots row below it', () => {
        expect(view).toContain('data-hyperion-gallery-skeleton="strip"');
        expect(view).toContain('data-hyperion-gallery-skeleton="dots"');
    });

    test('the form keeps its extension inputs before the quantity stepper, which names its field', () => {
        const form = indexOf('<form id="product_addtocart_form"');
        const additional = indexOf("getChildHtml('form_additional')");
        const qty = indexOf('id="qty" name="qty"');
        const end = view.indexOf('</form>', form);
        expect(form).toBeLessThan(additional);
        expect(additional).toBeLessThan(qty);
        expect(qty).toBeLessThan(end);
        expect(view.match(/data-hyperion-qty-step="(-1|1)"\s+aria-controls="qty"/g)).toHaveLength(2);
        expect(view.match(/name="qty"/g)).toHaveLength(1);
    });

    test('the phone add bar follows the buttons under the form and submits the same form', () => {
        const after = indexOf("getChildHtml('info_after_addtocart')");
        const sticky = indexOf("getChildHtml('sticky_atc')");
        expect(after).toBeLessThan(sticky);
        expect(view).toContain('id="product-addtocart-button"');
        expect(bar).toContain('data-hyperion-sticky-atc');
        expect(bar).toContain('data-hyperion-sticky-for="product-addtocart-button"');
        expect(bar).toContain('form="product_addtocart_form"');
        expect(bar).toContain('data-hyperion-sticky-price');
        expect(bar).toContain('data-hyperion-sticky-variant');
        expect(bar).not.toMatch(/<input/);
    });

    test('both Add to Cart buttons hold the label, busy and added spans', () => {
        [view, bar].forEach((source) => {
            ['data-hyperion-atc-label', 'data-hyperion-atc-busy', 'data-hyperion-atc-added'].forEach((name) => {
                expect(source).toContain(`<span ${name}`);
            });
        });
    });
});

describe('phone bar rules of the product sheet', () => {
    const sheet = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../css/source/_product.css'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '');
    const cartBar = readFileSync(`${REPO}/app/design/frontend/Magentofullstackdev/hyperion/Magento_Checkout/templates/cart/sticky-bar.phtml`, 'utf8');
    const BARS = ':is([data-hyperion-sticky-atc], [data-hyperion-checkout-bar])';
    // The declarations of the rule whose selector list is exactly `selector` and that sets transitions.
    const rule = (selector) => {
        const bodies = sheet.split(`\n${selector} {`).slice(1).map((rest) => rest.slice(0, rest.indexOf('}')));
        const body = bodies.find((text) => text.includes('transition:'));
        expect(body, selector).toBeDefined();
        return body;
    };

    test('the bars are hidden until they carry data-visible, in every browser', () => {
        const hidden = rule(BARS);
        expect(hidden).toMatch(/visibility:\s*hidden;/);
        expect(hidden).toMatch(/opacity:\s*0;/);
        // `visibility` turns hidden at the end of the exit, not before.
        expect(hidden).toMatch(/visibility 0s linear var\(--hyperion-motion-fast\)/);
        const shown = rule(`${BARS}[data-visible]`);
        expect(shown).toMatch(/visibility:\s*visible;/);
        expect(shown).toMatch(/visibility 0s[,;\s]/);
        // No scroll-driven path that would keep a fading bar visible and focusable.
        expect(sheet).not.toMatch(/animation-timeline|view-timeline|timeline-scope/);
    });

    test('under reduced motion the bars do not slide, after the transitions they override', () => {
        const media = sheet.lastIndexOf('@media (prefers-reduced-motion: reduce)');
        expect(media).toBeGreaterThan(sheet.indexOf(`${BARS}[data-visible] {`));
        expect(sheet.slice(media, sheet.indexOf('}', media))).toMatch(/translate:\s*0 0;/);
    });

    test('the server prints both bars hidden: no state attribute of the script in the markup', () => {
        for (const markup of [bar, cartBar]) {
            expect(markup).not.toMatch(/\sdata-visible/);
            expect(markup).not.toMatch(/\sinert/);
        }
        expect(cartBar).toContain('data-hyperion-checkout-bar');
        expect(cartBar).toContain('data-hyperion-sticky-for=');
    });

    test('the cart bar puts the total label on a row of its own below 360 px, and at every phone width while the total does not include shipping', () => {
        // Every layout variable of the template reads `$stacked ? '<stacked>' : '<by width>'`.
        const layout = (name) => {
            const found = cartBar.match(new RegExp(`\\$${name} = \\$stacked\\s*\\? '([^']*)'\\s*: '([^']*)';`));
            expect(found, name).not.toBeNull();
            const list = (text) => text.split(/\s+/).filter(Boolean).sort();
            return { stacked: list(found[1]), byWidth: list(found[2]) };
        };
        const NARROW = 'max-[359px]:';
        const narrow = (classes) => classes.filter((name) => name.startsWith(NARROW)).map((name) => name.slice(NARROW.length)).sort();
        const wide = (classes) => classes.filter((name) => !name.startsWith(NARROW)).sort();

        // Below 360 px the layout by width is the stacked one; from 360 px up the bar is the one it was.
        const bar = layout('barLayout');
        expect(bar.stacked).toEqual(['content-center', 'flex-wrap', 'gap-x-3', 'gap-y-1', 'h-auto', 'pt-1']);
        expect(narrow(bar.byWidth)).toEqual(bar.stacked);
        expect(wide(bar.byWidth)).toEqual(['gap-4']);
        const text = layout('textLayout');
        expect(text.stacked).toEqual(['contents']);
        expect(narrow(text.byWidth)).toEqual(text.stacked);
        expect(wide(text.byWidth)).toEqual(['flex', 'flex-col']);
        const label = layout('labelLayout');
        expect(label.stacked).toEqual(['basis-full']);
        expect(narrow(label.byWidth)).toEqual(label.stacked);
        expect(wide(label.byWidth)).toEqual([]);
        const link = layout('linkLayout');
        expect(link.stacked).toEqual(['basis-0', 'grow', 'px-3']);
        expect(narrow(link.byWidth)).toEqual(link.stacked);
        expect(wide(link.byWidth)).toEqual(['px-5']);

        // The row that says shipping is not in the total selects the stacked layout.
        expect(cartBar).toMatch(/\$row\['code'\] === 'shipping_estimate'\) \{\s*\$stacked = true;/);
        // The link keeps its height in both layouts.
        expect(cartBar).toMatch(/\$linkClasses = '[^']*\bmin-h-11\b/);
        // Nothing is clamped, truncated or hidden, and the reading order stays label, amount, link.
        expect(cartBar).not.toMatch(/\b(?:truncate|line-clamp-\d|overflow-hidden|text-ellipsis|sr-only)\b/);
        const labelAt = cartBar.indexOf("$grandRow['label']");
        const amountAt = cartBar.indexOf('data-hyperion-checkout-bar-total');
        expect(labelAt).toBeGreaterThan(-1);
        expect(amountAt).toBeGreaterThan(labelAt);
        expect(cartBar.indexOf('data-hyperion-checkout-bar-link')).toBeGreaterThan(amountAt);
    });

    test('the rows below the fold of the product page render like the rest of the page', () => {
        expect(sheet).not.toMatch(/content-visibility|contain-intrinsic/);
    });
});

describe('details tabs skeleton', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const strip = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '');
    const component = strip(readFileSync(resolve(here, '../../components/tabs.js'), 'utf8'));
    const sheet = strip(readFileSync(resolve(here, '../../../css/source/_product.css'), 'utf8'));
    const rem = (value) => parseFloat(value) * (value.trim().endsWith('rem') ? 1 : 0);
    // The declarations of `selector { ... }` in a source text.
    const body = (text, selector) => {
        const at = text.indexOf(`${selector} {`);
        expect(at, selector).toBeGreaterThan(-1);
        return text.slice(text.indexOf('{', at) + 1, text.indexOf('}', at));
    };
    const value = (declarations, property) => {
        const match = declarations.match(new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+);`));
        expect(match, property).not.toBeNull();
        return match[1].trim();
    };
    // `padding: <block> <inline>` or `padding-block: <start> <end>` as [start, end] in rem.
    const blockPair = (declarations, shorthand) => {
        const parts = value(declarations, shorthand).split(/\s+/);
        return shorthand === 'padding' ? [rem(parts[0]), rem(parts[2] ?? parts[0])] : [rem(parts[0]), rem(parts[1] ?? parts[0])];
    };

    const panel = blockPair(body(component, '[part="panel"]'), 'padding');
    const slottedEnd = rem(value(body(component, '::slotted(hyperion-tab:not([hidden]))'), 'padding-block-end'));

    test('from md the first panel of the skeleton holds the padding of the upgraded panel plus the slotted tab end', () => {
        const skeleton = blockPair(body(sheet, 'hyperion-tabs:not(:defined) > hyperion-tab:first-of-type'), 'padding-block');
        expect(skeleton).toEqual([panel[0], panel[1] + slottedEnd]);
        expect(skeleton).toEqual([1, 2]);
    });

    test('below md the first panel of the skeleton holds what the accordion gives it', () => {
        expect(component).not.toMatch(/\[part="accordion-panel"\]\s*\{/);
        const media = sheet.slice(sheet.indexOf('@media (max-width: 767.98px)', sheet.indexOf('Below md')));
        const skeleton = blockPair(body(media, 'hyperion-tabs[accordion-below="md"]:not(:defined) > hyperion-tab:first-of-type'), 'padding-block');
        expect(skeleton).toEqual([0, slottedEnd]);
    });
});

describe('forced colors', () => {
    const sheet = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../css/source/_forced-colors.css'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '');

    test('every filled button keeps an outline edge, without a box change and below the focus outline', () => {
        const at = sheet.indexOf('outline: 1px solid ButtonText;');
        expect(at).toBeGreaterThan(-1);
        const selectors = sheet.slice(sheet.lastIndexOf('{', sheet.lastIndexOf('{', at) - 1) + 1, sheet.lastIndexOf('{', at)).split(',').map((s) => s.trim());
        for (const selector of ['.btn-primary', '.btn-icon', '[data-hyperion-tile-cart]', '[data-hyperion-atc]', "[id='product-addtocart-button']", '[data-hyperion-checkout-bar-link]']) {
            expect(selectors).toContain(selector);
        }
        // No id selector: it would outrank `button:focus-visible`.
        expect(selectors.some((s) => s.startsWith('#'))).toBe(false);
        const declarations = sheet.slice(sheet.lastIndexOf('{', at), sheet.indexOf('}', at));
        expect(declarations).not.toMatch(/border/);
        expect(sheet.indexOf('button:focus-visible')).toBeGreaterThan(at);
    });

    test('the buttons it names carry the hooks in the templates', () => {
        const theme = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
        expect(view).toContain('id="product-addtocart-button"');
        expect(bar).toContain('data-hyperion-atc');
        expect(readFileSync(`${theme}/Magento_Checkout/templates/cart/sticky-bar.phtml`, 'utf8')).toContain('data-hyperion-checkout-bar-link');
    });
});
