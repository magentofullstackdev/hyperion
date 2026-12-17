// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Tailwind configuration of the page type critical sheets.
 *
 * A critical sheet is the theme stylesheet reduced to what the fold of ONE
 * page type can use: a second Tailwind pass whose `content` is the list of
 * templates, layout files and PHP renderers that print the markup above the
 * fold of that page type. The list, not a store's rendered page, is the
 * extraction mechanism, so the result is the same on every machine (CI
 * rebuilds the committed assets and compares them) and covers every store
 * that renders those templates, whatever its content.
 *
 * The sheet is inlined into every HTML response of its page type; the theme
 * stylesheet then loads without blocking (HyperionCore::head/scripts.phtml).
 * A file belongs in a list when a styled element of the fold needs it; the
 * gate is `e2e/pw-critical.mjs`, which paints the fold with the critical
 * sheet alone and with the full sheet and compares the pixels. Something
 * missing shows up there as a difference, something superfluous only as
 * bytes in every response of the type.
 *
 * Two reductions apply to every pass (`criticalConfig()`): the class
 * candidates of the interaction variants (hover, focus, active, an htmx
 * request in flight) are dropped before Tailwind reads a fold file, and the
 * typography scale keeps only what a fold of content uses. Both leave the
 * critical sheet a subset of the theme stylesheet, which stays authoritative
 * once it applies.
 *
 * Paths are relative to this directory (`content.relative`).
 */
import type { Config } from 'tailwindcss';
import hyperionPreset from '@magentofullstackdev/hyperion-shared/tailwind/preset';

const REPO = '../../../../../..';
const THEME = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion`;
const MODULES = `${REPO}/app/code/Magentofullstackdev`;
const SRC = '../..';

/**
 * The page chrome every typed page paints first: the global notice bars,
 * header, menus, breadcrumbs, title, and the footer, which is inside the fold
 * of a short page (a CMS page of a few paragraphs, a category with a handful
 * of products).
 */
export const FOLD_COMMON: string[] = [
    `${THEME}/Magento_Theme/templates/root.phtml`,
    `${THEME}/Magento_Theme/templates/messages.phtml`,
    `${THEME}/Magento_Theme/templates/html/icons.phtml`,
    `${THEME}/Magento_Theme/templates/html/header.phtml`,
    `${THEME}/Magento_Theme/templates/html/header/*.phtml`,
    `${THEME}/Magento_Theme/templates/html/topmenu.phtml`,
    `${THEME}/Magento_Theme/templates/html/breadcrumbs.phtml`,
    `${THEME}/Magento_Theme/templates/html/title.phtml`,
    `${THEME}/Magento_Theme/templates/html/notices.phtml`,
    `${THEME}/Magento_Theme/templates/html/notifications.phtml`,
    `${THEME}/Magento_Theme/templates/html/footer.phtml`,
    `${THEME}/Magento_Theme/layout/default.xml`,
    `${THEME}/Magento_Theme/page_layout/*.xml`,
    `${THEME}/Magento_Newsletter/templates/subscribe.phtml`,
    `${THEME}/Magento_Store/templates/switch/*.phtml`,
    `${THEME}/Magento_ReCaptchaFrontendUi/templates/*.phtml`,
    `${MODULES}/HyperionNavigation/Block/**/*.php`,
    `${MODULES}/HyperionMegaMenu/Model/**/Renderer.php`,
    `${MODULES}/HyperionCustomer/view/frontend/templates/welcome/fragment.phtml`,
    `${MODULES}/HyperionCustomer/view/frontend/templates/wishlist/fragment.phtml`,
    `${MODULES}/HyperionCatalog/view/frontend/templates/compare/fragment.phtml`,
];

/** The PHP that prints price markup (every other view model hands templates data, not classes). */
const PRICING_PHP: string[] = [
    `${MODULES}/HyperionCore/ViewModel/Pricing.php`,
    `${MODULES}/HyperionCatalog/ViewModel/Pricing.php`,
    `${MODULES}/HyperionCatalog/ViewModel/ProductList.php`,
    `${MODULES}/HyperionCatalog/ViewModel/ProductView.php`,
];

/** Home and CMS pages: PageBuilder content, widgets, the product widgets under a hero. */
export const FOLD_CMS: string[] = [
    `${THEME}/Magento_Cms/**/*.phtml`,
    `${THEME}/Magento_Cms/**/*.xml`,
    `${THEME}/Magento_PageBuilder/**/*.phtml`,
    `${THEME}/Magento_PageBuilder/**/*.xml`,
    `${THEME}/Magento_CatalogWidget/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/product/widget/**/*.phtml`,
    // The product widget grid prints its tiles through the listing's tile partial.
    `${THEME}/Magento_Catalog/templates/product/list/tile.phtml`,
    `${THEME}/Magento_Review/templates/helper/summary_short.phtml`,
    `${THEME}/Magento_Catalog/templates/product/price/**/*.phtml`,
    ...PRICING_PHP,
    `${SRC}/js/lib/product-card.js`,
];

/**
 * Category and search results: title, toolbar, tiles, layered navigation,
 * pricing, and the landing block or description a category may show above
 * the grid (CMS content, hence the widget templates).
 */
export const FOLD_CATEGORY: string[] = [
    `${THEME}/Magento_Cms/templates/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/category/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/navigation/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/product/list.phtml`,
    `${THEME}/Magento_Catalog/templates/product/list/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/product/price/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/product/swatches/skeleton.phtml`,
    `${THEME}/Magento_Catalog/layout/catalog_category_view.xml`,
    `${THEME}/Magento_CatalogSearch/templates/result.phtml`,
    `${THEME}/Magento_CatalogSearch/layout/catalogsearch_result_index.xml`,
    `${THEME}/Magento_LayeredNavigation/**/*.phtml`,
    `${THEME}/Magento_LayeredNavigation/**/*.xml`,
    `${THEME}/Magento_Review/templates/helper/summary_short.phtml`,
    `${THEME}/Magento_Msrp/**/*.phtml`,
    ...PRICING_PHP,
    `${SRC}/js/components/hyperion-list-toggle.*`,
    `${SRC}/js/components/hyperion-swatches.js`,
];

/** Product page: gallery skeleton, title, price, swatches, add to cart, express buttons, PayPal, delivery estimate, tabs strip. */
export const FOLD_PRODUCT: string[] = [
    `${THEME}/Magento_Catalog/templates/product/view.phtml`,
    `${THEME}/Magento_Catalog/templates/product/view/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/product/price/**/*.phtml`,
    `${THEME}/Magento_Catalog/templates/product/swatches/**/*.phtml`,
    `${THEME}/Magento_Catalog/layout/catalog_product_view.xml`,
    `${THEME}/Magento_Swatches/**/*.phtml`,
    `${THEME}/Magento_Bundle/**/*.phtml`,
    `${THEME}/Magento_GroupedProduct/**/*.phtml`,
    `${THEME}/Magento_Review/templates/helper/summary.phtml`,
    `${THEME}/Magento_Msrp/**/*.phtml`,
    `${THEME}/Magento_Paypal/templates/hyperion/**/*.phtml`,
    `${MODULES}/HyperionCheckout/view/frontend/templates/express/**/*.phtml`,
    `${THEME}/Magento_Paypal/templates/paylater/**/*.phtml`,
    `${THEME}/Magento_Wishlist/templates/item/configure/**/*.phtml`,
    // The availability panel of the optional stock visualizer (Mage-OS 4): it stands above the form.
    `${THEME}/Magento_InventoryStockVisualizer/templates/**/*.phtml`,
    // The delivery estimate under the Add to Cart button.
    `${MODULES}/HyperionDelivery/view/frontend/templates/product/**/*.phtml`,
    ...PRICING_PHP,
    `${SRC}/js/components/hyperion-swatches.js`,
    `${SRC}/js/components/hyperion-paypal-buttons.js`,
    `${SRC}/js/components/hyperion-msrp-popup.js`,
    `${SRC}/js/components/hyperion-delivery-estimate.js`,
];

/**
 * Variants that only match after the shopper interacts: nothing is hovered,
 * focused, pressed or waiting for an htmx answer when the first paint
 * happens, so their utilities are left to the theme stylesheet.
 */
const INTERACTION_VARIANT = /^(?:group-|peer-)?(?:hover|focus|focus-visible|focus-within|active)(?:\/[\w-]+)?$/;

/** An arbitrary variant (`[&_a:focus]`, `group-[.htmx-request]`) keyed on the same states. */
const INTERACTION_ARBITRARY = /:(?:hover|focus|focus-visible|focus-within|active)\b|\.htmx-request\b/;

/** The variants of a class candidate: what precedes its last top level colon. */
export function variantsOf(candidate: string): string[] {
    const variants: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < candidate.length; i += 1) {
        const char = candidate[i];
        if (char === '[' || char === '(') depth += 1;
        else if ((char === ']' || char === ')') && depth > 0) depth -= 1;
        else if (char === ':' && depth === 0) {
            variants.push(candidate.slice(start, i));
            start = i + 1;
        }
    }
    return variants;
}

/** True when a class candidate applies only in an interaction state. */
export function isInteractionCandidate(candidate: string): boolean {
    return variantsOf(candidate.replace(/^!/, '')).some(
        (variant) => INTERACTION_VARIANT.test(variant)
            || ((variant.includes('[') || variant.startsWith('group-') || variant.startsWith('peer-'))
                && INTERACTION_ARBITRARY.test(variant)),
    );
}

/**
 * Content transform of the critical passes: drops the class candidates of the
 * interaction variants from a fold file before Tailwind reads it. The theme
 * stylesheet still has them (its own pass reads the files untouched); a
 * candidate this misses only stays in the critical sheet. A quoted class list
 * that shows a visually hidden element on focus (a skip link) is kept whole:
 * it must look right on the first Tab even before the theme stylesheet
 * applies. (The pattern spells that class with `[n]`: this file is scanned
 * by the theme pass too, and a literal class name here would reach the
 * theme stylesheet.)
 */
export function withoutInteractionCandidates(content: string): string {
    return content.replace(
        /"[^"]*\b[n]ot-sr-only\b[^"]*"|[^\s"'`<>{}]+/g,
        (token) => (token.startsWith('"') || !isInteractionCandidate(token) ? token : ''),
    );
}

/**
 * Typography rules a fold of content does not need: lead paragraphs, quotes,
 * rules, figures, video, code, keyboard keys and the
 * numbering styles of `<ol type>`, plus the colors only those (and the
 * inverted scheme) read. The critical passes set them to `null` (the
 * typography plugin then writes no rule for them) in `prose` and `prose-sm`,
 * the scales the fold templates and the content roots of `_prose-core.css`
 * use; the theme stylesheet keeps the whole scale. Headings, paragraphs,
 * links, emphasis, lists, images, tables and definition lists stay.
 */
export const PROSE_BEYOND_FOLD: string[] = [
    '[class~="lead"]',
    'blockquote', 'blockquote p:first-of-type::before', 'blockquote p:last-of-type::after',
    'blockquote strong', 'blockquote code',
    'ol[type="A"]', 'ol[type="a"]', 'ol[type="A" s]', 'ol[type="a" s]',
    'ol[type="I"]', 'ol[type="i"]', 'ol[type="I" s]', 'ol[type="i" s]', 'ol[type="1"]',
    'hr', 'hr + *', 'figure', 'figure > *', 'figcaption', 'video', 'kbd',
    'code', 'code::before', 'code::after', 'a code', 'h1 code', 'h2 code', 'h3 code', 'h4 code',
    'pre', 'pre code', 'pre code::before', 'pre code::after',
    'thead th code',
    // Table footers are rare in admin content; the first and last cell rules
    // of the scale lose to the cell padding of the content rules anyway.
    'tfoot', 'tfoot td', 'thead th:first-child', 'thead th:last-child',
    'tbody td:first-child, tfoot td:first-child', 'tbody td:last-child, tfoot td:last-child',
    ...['lead', 'hr', 'quotes', 'quote-borders', 'kbd', 'kbd-shadows', 'code', 'pre-code', 'pre-bg']
        .map((name) => `--tw-prose-${name}`),
    ...['body', 'headings', 'lead', 'links', 'bold', 'counters', 'bullets', 'hr', 'quotes', 'quote-borders',
        'captions', 'kbd', 'kbd-shadows', 'code', 'pre-code', 'pre-bg', 'th-borders', 'td-borders']
        .map((name) => `--tw-prose-invert-${name}`),
];

/**
 * The tables of the scale (and the colors only they read). A CMS page can
 * open on a table (a shipping or size chart), so the CMS pass keeps them;
 * the category and product passes, whose content roots and descriptions sit
 * beside or below the grid and the buy box, drop them.
 */
export const PROSE_TABLES: string[] = [
    'table', 'thead', 'thead th', 'thead th strong', 'tbody tr', 'tbody tr:last-child', 'tbody td',
    'tbody td, tfoot td', 'th, td',
    ...['captions', 'th-borders', 'td-borders'].map((name) => `--tw-prose-${name}`),
];

/**
 * The definition lists of the scale. The content of Magento's "page not
 * found" CMS page is two of them, and that page is short enough for its
 * whole content to be the fold, so the CMS pass keeps them; the category and
 * product passes drop them with the tables.
 */
export const PROSE_DEFINITION_LISTS: string[] = ['dl', 'dt', 'dd'];

/**
 * Rules of the scale that only reach an element inside a `.prose` element
 * (`.prose > ul > li p`): dead for the content roots, which carry no class.
 * The CMS pass, whose fold templates print no `prose` class, drops them too.
 */
export const PROSE_CLASS_ONLY: string[] = [
    '> ul > li p', '> ul > li > p:first-child', '> ul > li > p:last-child',
    '> ol > li > p:first-child', '> ol > li > p:last-child', '> :first-child', '> :last-child',
];

type ProseTrim = Record<string, null | Record<string, null>>;

function proseFoldCore(extra: string[]): Record<string, { css: ProseTrim }> {
    const css: ProseTrim = Object.fromEntries([...PROSE_BEYOND_FOLD, ...extra].map((key) => [key, null]));
    // The hover color of links (shared preset) is post-interaction too.
    css.a = { '&:hover': null };
    return { DEFAULT: { css }, sm: { css } };
}

/**
 * Tailwind configuration of one critical pass: the fold templates of the page
 * type, read without their interaction variants, and the typography scale
 * reduced to the fold (`proseExtra`: further keys of the scale to drop).
 */
export function criticalConfig(files: string[], proseExtra: string[] = []): Config {
    return {
        presets: [hyperionPreset as Config],
        theme: { extend: { typography: proseFoldCore(proseExtra) } },
        content: {
            relative: true,
            files: [...FOLD_COMMON, ...files],
            transform: withoutInteractionCandidates,
        },
    };
}
