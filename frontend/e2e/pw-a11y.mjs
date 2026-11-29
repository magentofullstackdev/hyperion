// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Accessibility gate: axe-core, injected
// from the workspace's devDependency, scans the home page, a category, a
// product page, the login, registration and contact forms, the cart, a CMS
// page, the 404 page and the PageBuilder kitchen sink page (when the store
// has it) with its default rule set (every rule that is not experimental:
// WCAG 2.x A / AA and the best practices). Any `critical` or `serious`
// violation fails the run; `moderate` and `minor` ones are listed as
// warnings. A page error fails the page too. Open states follow: the search
// suggestions of the header, the filter drawer of a listing on a phone and
// the quick add dialog opened from the "Choose options" link of a tile (the
// focus inside, Escape closes it and gives the focus back to the link). A
// listing of a store view whose products have no reviews follows: every tile
// prints the first review link, named after its product, one tab stop per
// tile. Then the wish list and the compare page of a signed in customer
// (roni_cost, needs the customer_login reCAPTCHA relaxed; one product is put
// into each list from a tile and taken out again). The checkout follows with a product in the cart,
// scanned twice: as it loads, and with the billing address form open next to
// the shipping one after a press on Place Order with nothing filled in (every
// error message showing). There a duplicate id or a second main landmark
// fails the run whatever impact the rule carries.
// Then a forced colors pass (axe again, plus what axe cannot judge: the color
// swatches keep distinct backgrounds, primary buttons keep a visible edge, the
// focused control keeps a visible outline; the open quick add dialog too), a
// reduced motion pass (the
// navigation drawer, the mini-cart, the filter drawer and the quick add
// dialog are at their final place 50 ms after they open) and a target size
// pass on a phone (no interactive element under 24 x 24 CSS px without 24 px
// of spacing on a listing, a product page, the cart and the open mini-cart).
// node e2e/pw-a11y.mjs <baseUrl> [--only=<parts>] [--store=<code>] [--dump=<file>] [--shots=<dir>]
//   --only  comma separated: pages, states, no-reviews, customer-lists,
//           checkout, forced-colors, reduced-motion, targets (default: all
//           of them)
//   --store the store view code for the listing without reviews (default:
//           the first store view of the switcher whose listing has no review)
//   --dump  writes every violation with its nodes (selector, HTML, failure summary) to a JSON file
//   --shots saves the screenshots of the forced colors pass into that directory
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
// PW_HOST_RESOLVER="MAP shop.example 10.0.0.4" resolves an install's host that is
// not in /etc/hosts.
import { createRequire } from 'node:module';
import path from 'node:path';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { ON_INTENT_ELEMENTS } from './lib/page-probes.mjs';
import { QUICK_ADD_DIALOG, QUICK_ADD_LINK, openQuickAddFromTile, quickAddFacts, quickAddLoaded as quickAddShown } from './lib/quick-add.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const base = (process.argv[2] || '').replace(/\/$/, '');
const u = makeUrl(await resolveUrlSuffix(base));
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl>');
    process.exit(2);
}
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});
let axePath;
try {
    axePath = require.resolve('axe-core/axe.min.js');
} catch (_e) {
    console.error('axe-core is not installed: run `pnpm install --frozen-lockfile` in the frontend workspace (`frontend/`) first.');
    process.exit(2);
}

const NOT_FOUND = '/no-such-page-for-accessibility';
// [name, path, expected status, optional]: an optional page the store does not have (404) is skipped.
const PAGES = [
    ['home', '/', 200],
    ['category', u('/women.html'), 200],
    ['product', u('/joust-duffle-bag.html'), 200],
    ['login', '/customer/account/login/', 200],
    ['register', '/customer/account/create/', 200],
    ['contact', '/contact/', 200],
    ['cart', '/checkout/cart/', 200],
    ['cms page', '/about-us', 200],
    ['not found', NOT_FOUND, 404],
    ['kitchen sink', '/pb-kitchen-sink', 200, true],
];
const FAILING = new Set(['critical', 'serious']);
// Options are written --name=value.
const option = (name) => (process.argv.find((a) => a.startsWith(name + '=')) ?? '').slice(name.length + 1);
const PARTS = ['pages', 'states', 'no-reviews', 'customer-lists', 'checkout', 'forced-colors', 'reduced-motion', 'targets'];
const only = option('--only') ? option('--only').split(',').map((p) => p.trim()).filter(Boolean) : PARTS;
if (only.some((p) => !PARTS.includes(p))) {
    console.error('--only takes: ' + PARTS.join(', '));
    process.exit(2);
}
const want = (part) => only.includes(part);
const dumpFile = option('--dump');
const shotsDir = option('--shots') ? path.resolve(option('--shots')) : '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const dump = [];
const CHECKOUT_PRODUCT = u('/fusion-backpack.html');
const CATEGORY = u('/women/tops-women.html');
const CONFIGURABLE = u('/radiant-tee.html');
// Rules the checkout must pass at any impact: the two address forms share field names, and the theme owns the main landmark.
const CHECKOUT_STRICT = new Set(['duplicate-id', 'duplicate-id-aria', 'duplicate-id-active', 'landmark-no-duplicate-main', 'landmark-one-main']);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1366, height: 900 } };

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 400) : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const describeViolation = (v) => {
    const targets = v.nodes.slice(0, 3).map((n) => (Array.isArray(n.target) ? n.target.join(' >>> ') : String(n.target)));
    return `${v.id} [${v.impact}] ${v.nodes.length} node${v.nodes.length === 1 ? '' : 's'}: ${targets.join(' | ')}`;
};

const browser = await chromium.launch({ headless: true, ...launchOptions() });
const warnings = [];

// A page with its own error list and its axe scan.
const openPage = async (contextOptions) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...contextOptions });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 160)));
    // The elements that load on intent (lib/page-probes.mjs) are not waited for: they stay undefined until used.
    const waitForComponents = () => page.evaluate((intent) => Promise.all(
        [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.startsWith('hyperion-') && !intent.includes(n)))]
            .map((n) => Promise.race([customElements.whenDefined(n), new Promise((r) => setTimeout(r, 3000))]))
    ), Object.keys(ON_INTENT_ELEMENTS));
    // `disabled` names axe rules that cannot judge the page in this mode.
    const scan = async (name, pagePath, status, { strict = new Set(), expected = 200, disabled = [] } = {}) => {
        await sleep(500);
        // A page under an enforced content security policy refuses the script tag: the source is evaluated there.
        if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: axePath }).catch(() => page.evaluate(readFileSync(axePath, 'utf8')));
        const axe = await page.evaluate(async (off) => {
            const r = await window.axe.run(document, { resultTypes: ['violations'], rules: Object.fromEntries(off.map((id) => [id, { enabled: false }])) });
            return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html, failureSummary: n.failureSummary })) }));
        }, disabled);
        dump.push({ name, path: pagePath, violations: axe });
        const failing = axe.filter((v) => FAILING.has(v.impact) || strict.has(v.id));
        const minor = axe.filter((v) => !failing.includes(v));
        for (const v of failing) {
            console.log(`  VIOLATION  ${name} ${pagePath}: ${describeViolation(v)}  (${v.help})`);
            for (const n of v.nodes.slice(0, 12)) console.log(`             ${(Array.isArray(n.target) ? n.target.join(' >>> ') : String(n.target))}  ${String(n.html).replace(/\s+/g, ' ').slice(0, 260)}  [${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 240)}]`);
        }
        for (const v of minor) {
            const line = `${name} ${pagePath}: ${describeViolation(v)}  (${v.help})`;
            warnings.push(line);
            console.log(`  WARN       ${line}`);
        }
        check(`${name} ${pagePath}: HTTP ${status}, no critical or serious axe violation`, status === expected && failing.length === 0, failing.length ? `${failing.length} failing rule${failing.length === 1 ? '' : 's'}, ${minor.length} warning${minor.length === 1 ? '' : 's'}` : `${axe.length} warning${axe.length === 1 ? '' : 's'}`);
        check(`${name} ${pagePath}: no page errors`, pageErrors.length === 0, pageErrors.join(' | '));
    };
    const visit = async (pagePath) => {
        pageErrors.length = 0;
        const response = await page.goto(base + pagePath, { waitUntil: 'networkidle' });
        // The header state and the component chunks arrive after load.
        await waitForComponents();
        return response ? response.status() : 0;
    };
    const addToCart = async (productPath) => {
        await page.goto(base + productPath, { waitUntil: 'networkidle' });
        await Promise.all([
            page.waitForResponse((r) => /checkout\/cart\/add/.test(r.url()), { timeout: 30000 }),
            page.click('#product_addtocart_form button[type="submit"]'),
        ]);
        await sleep(800);
    };
    return { ctx, page, pageErrors, scan, visit, waitForComponents, addToCart, close: () => ctx.close() };
};

// Opens the quick add dialog from the "Choose options" link of the first tile that offers it (a tap on a
// phone); returns whether it opened, or why it was skipped.
const openQuickAdd = async (page, { tap = false } = {}) => {
    const productId = await page.evaluate((link) => (document.querySelector('hyperion-quick-add') ? document.querySelector(link)?.getAttribute('data-hyperion-quick-add') ?? '' : null), QUICK_ADD_LINK);
    if (productId === null) return { skipped: 'the listing prints no quick add dialog (the quick add is off)' };
    if (productId === '') return { productId, opened: false, error: 'no tile of the listing carries a quick add link' };
    const open = await openQuickAddFromTile(page, productId, { tap });
    return { productId, opened: open.opened && !open.navigated, navigated: open.navigated };
};
const quickAddLoaded = (page) => quickAddShown(page, 20000);
// Escape closes the open quick add dialog and the focus is back on the tile link.
const closeQuickAdd = async (page) => {
    await page.keyboard.press('Escape');
    const closed = await page.waitForFunction((dialog) => !document.querySelector(dialog)?.open, QUICK_ADD_DIALOG, { timeout: 10000 }).then(() => true).catch(() => false);
    await sleep(300);
    const facts = await quickAddFacts(page);
    return { closed, focusOnOpener: !!facts?.focusOnOpener, focused: facts?.focused ?? '' };
};
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };

try {
    if (want('pages')) {
        const p = await openPage(DESKTOP);
        for (const [name, pagePath, expected, optional] of PAGES) {
            const status = await p.visit(pagePath);
            if (optional && status === 404) {
                console.log(`SKIP  ${name} ${pagePath}: the store has no such page`);
                continue;
            }
            await p.scan(name, pagePath, status, { expected });
        }
        await p.close();
    }

    if (want('states')) {
        // The search suggestions of the header, open with results.
        {
            const p = await openPage(DESKTOP);
            const status = await p.visit('/');
            await p.page.click('#search-toggle');
            await p.page.locator('#header-search-input').pressSequentially('bag', { delay: 60 });
            const shown = await p.page.waitForFunction(() => [...document.querySelectorAll('#hyperion-suggest-listbox [role="option"]')].some((o) => o.checkVisibility()), null, { timeout: 15000 }).then(() => true).catch(() => false);
            check('search suggestions: the header search shows options for "bag"', shown);
            await p.scan('search suggestions open', '/', status);
            await p.close();
        }
        // The filter drawer of a listing on a phone.
        {
            const p = await openPage(PHONE);
            const status = await p.visit(CATEGORY);
            await p.page.click('[data-hyperion-filter-open]');
            const opened = await p.page.waitForFunction(() => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open'), null, { timeout: 10000 }).then(() => true).catch(() => false);
            await sleep(600);
            check('filter drawer (phone): the Filters button opens the drawer', opened);
            await p.scan('filter drawer open (phone)', CATEGORY, status);
            await p.close();
        }
        // The quick add dialog with the options of a configurable product.
        {
            const p = await openPage(DESKTOP);
            const status = await p.visit(CATEGORY);
            const quick = await openQuickAdd(p.page);
            if (quick.skipped) {
                console.log(`SKIP  quick add dialog open: ${quick.skipped}`);
            } else {
                const loaded = quick.opened && await quickAddLoaded(p.page);
                check('quick add: the "Choose options" link of a tile opens the dialog with the options of the product', loaded, JSON.stringify(quick));
                const facts = await quickAddFacts(p.page);
                check('quick add: the focus is inside the open dialog', !!facts?.focusInside, facts?.focused ?? '');
                await p.scan('quick add dialog open', CATEGORY, status);
                const closed = await closeQuickAdd(p.page);
                check('quick add: Escape closes the dialog and the focus returns to the tile link', closed.closed && closed.focusOnOpener, JSON.stringify(closed));
            }
            await p.close();
        }
    }

    // ---- a listing of a store view without reviews: every tile prints the first review link
    if (want('no-reviews')) {
        const p = await openPage(DESKTOP);
        const { page } = p;
        try {
            const explicit = option('--store');
            let codes = explicit ? [explicit] : [];
            if (!explicit) {
                await p.visit('/');
                // The store views of the language switcher, or of the store switcher a
                // website with several stores prints instead (the links carry `___store`
                // in the query or in the path).
                codes = await page.evaluate(() => [...new Set([...document.querySelectorAll('[id^="hyperion-lang-switcher"] a[href]:not([aria-current]), [id^="hyperion-store-switcher"] a[href]:not([aria-current])')]
                    .map((a) => (a.getAttribute('href').match(/___store(?:=|\/)([A-Za-z0-9_]+)/) ?? [])[1] ?? '').filter(Boolean))]);
            }
            let chosen = null;
            for (const code of codes) {
                const listing = CATEGORY + (CATEGORY.includes('?') ? '&' : '?') + '___store=' + encodeURIComponent(code);
                const status = await p.visit(listing);
                const tiles = await page.evaluate(() => [...document.querySelectorAll('[data-hyperion-tile]')].map((tile) => {
                    const row = tile.querySelector('[data-hyperion-tile-rating]');
                    const link = row?.querySelector('a[href]');
                    const clean = (t) => (t ?? '').replace(/\s+/g, ' ').trim();
                    const stops = [...(row?.querySelectorAll('a[href], button, input, select, textarea, [tabindex]') ?? [])].filter((el) => el.tabIndex >= 0 && el.checkVisibility());
                    return {
                        id: tile.getAttribute('data-product-id'),
                        stars: !!tile.querySelector('.hyperion-stars'),
                        firstReview: !!link && link.hasAttribute('data-hyperion-review-link') && !link.querySelector('.hyperion-stars'),
                        label: link?.getAttribute('aria-label') ?? '',
                        text: clean(link?.textContent),
                        name: clean(tile.querySelector('h2 a')?.textContent),
                        href: link?.getAttribute('href') ?? '',
                        stops: stops.length,
                    };
                }));
                // The view is chosen by what it lacks (no tile draws stars), never by the link the checks below
                // assert: a listing that stopped printing the link must still be chosen, and fail.
                if (explicit || (status === 200 && tiles.length > 0 && tiles.every((t) => !t.stars))) {
                    chosen = { code, listing, status, tiles };
                    break;
                }
                console.log(`NOTE  store view ${code}: ${tiles.filter((t) => t.stars).length} of ${tiles.length} tiles show stars (HTTP ${status})`);
            }
            if (!chosen) {
                console.log(`SKIP  listing without reviews: no store view of the switcher has a listing whose products all lack reviews (${codes.join(', ') || 'no other store view'}); name one with --store=<code>`);
            } else {
                const { code, listing, status, tiles } = chosen;
                const labels = tiles.map((t) => t.label);
                check(`listing without reviews (store view ${code}): every tile prints the first review link to the review form of its product`,
                    tiles.length > 0 && tiles.every((t) => t.firstReview && /#review-form$/.test(t.href)), JSON.stringify(tiles.slice(0, 3)));
                check(`listing without reviews (store view ${code}): each link is named by its visible text and its product, and no two links share a name`,
                    tiles.every((t) => t.text !== '' && t.label.startsWith(t.text) && t.name !== '' && t.label.includes(t.name)) && new Set(labels).size === labels.length,
                    JSON.stringify(tiles.filter((t) => !(t.label.startsWith(t.text) && t.label.includes(t.name))).slice(0, 3).concat(labels.length === new Set(labels).size ? [] : [{ duplicate: labels.filter((l, i) => labels.indexOf(l) !== i) }])));
                check(`listing without reviews (store view ${code}): the rating row of a tile is one tab stop`, tiles.every((t) => t.stops === 1), JSON.stringify(tiles.filter((t) => t.stops !== 1).map((t) => `${t.id}:${t.stops}`)));
                await p.scan(`listing without reviews (store view ${code})`, listing, status);
            }
        } catch (e) {
            check('listing without reviews run completed', false, e.message);
        }
        await p.close();
    }

    // ---- the wish list and the compare page of a signed in customer, one product in each
    if (want('customer-lists')) {
        const p = await openPage(DESKTOP);
        const { page } = p;
        const added = [];
        const toggleOf = (kind, productId, active) => page.locator(`[data-hyperion-tile] hyperion-list-toggle[kind="${kind}"]${productId ? `[product-id="${productId}"]` : ''}${active ? '[active]' : ':not([active])'}`).first();
        const LIST_POST = /\/(wishlist\/index\/(add|remove)|catalog\/product_compare\/(add|remove))/;
        try {
            await page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
            await page.fill('input[name="login[username]"]', CUSTOMER.email);
            await page.fill('input[name="login[password]"]', CUSTOMER.password);
            await Promise.all([page.waitForURL(/customer\/account\/?(\?.*)?$/, { timeout: 20000 }), page.click('form[action*="loginPost"] button[type="submit"]')]).catch(() => {});
            const signedIn = /customer\/account\/?(\?.*)?$/.test(page.url());
            check('customer lists: the sample customer is signed in', signedIn, page.url().replace(base, ''));
            if (signedIn) {
                await p.visit(CATEGORY);
                for (const kind of ['wishlist', 'compare']) {
                    const toggle = toggleOf(kind, '', false);
                    if (!(await toggle.count())) continue;
                    const productId = await toggle.getAttribute('product-id');
                    await Promise.all([
                        page.waitForResponse((r) => r.request().method() === 'POST' && LIST_POST.test(r.url()), { timeout: 20000 }),
                        toggle.locator('button[type="submit"]').click(),
                    ]);
                    added.push([kind, productId]);
                    await page.waitForFunction(([k, id]) => !!document.querySelector(`[data-hyperion-tile] hyperion-list-toggle[kind="${k}"][product-id="${id}"][active]`), [kind, productId], { timeout: 15000 }).catch(() => {});
                }
                for (const [name, pagePath] of [['wish list (customer)', '/wishlist/'], ['compare (customer)', '/catalog/product_compare/']]) {
                    const status = await p.visit(pagePath);
                    const images = await page.evaluate(() => [...document.querySelectorAll('#maincontent img, main img')].filter((img) => img.checkVisibility()).length);
                    check(`${name} ${pagePath}: the page lists products with their images`, images > 0, `${images} images`);
                    await p.scan(name, pagePath, status);
                }
            }
        } catch (e) {
            check('customer lists run completed', false, e.message);
        } finally {
            // The same tile toggles take out what the run put in.
            if (added.length) {
                try {
                    await p.visit(CATEGORY);
                    for (const [kind, productId] of added) {
                        const toggle = toggleOf(kind, productId, true);
                        if (!(await toggle.count())) continue;
                        await Promise.all([
                            page.waitForResponse((r) => r.request().method() === 'POST' && LIST_POST.test(r.url()), { timeout: 20000 }),
                            toggle.locator('button[type="submit"]').click(),
                        ]);
                        await sleep(500);
                    }
                    console.log(`NOTE  customer lists: removed ${added.map(([k, id]) => `${k} ${id}`).join(', ')} again`);
                } catch (e) {
                    console.log(`NOTE  customer lists: could not remove ${added.map(([k, id]) => `${k} ${id}`).join(', ')} again: ${e.message.split('\n')[0]}`);
                }
            }
            await p.close();
        }
    }

    // ---- the checkout, with a product in the cart
    if (want('checkout')) {
        const p = await openPage(DESKTOP);
        const { page } = p;
        try {
            await p.addToCart(CHECKOUT_PRODUCT);
            p.pageErrors.length = 0;
            const response = await page.goto(base + '/checkout/', { waitUntil: 'networkidle' });
            const status = response ? response.status() : 0;
            const placeOrder = page.locator('[data-hyperion-place-order] button');
            await placeOrder.waitFor({ timeout: 45000 });
            await p.waitForComponents();
            await p.scan('checkout', '/checkout/', status, { strict: CHECKOUT_STRICT });

            // Both address forms, then the press that reveals every error of the incomplete forms.
            p.pageErrors.length = 0;
            const sameAsShipping = page.locator('hc-checkbox[name="billing_same_as_shipping"] input[type="checkbox"]');
            if (await sameAsShipping.isChecked()) await sameAsShipping.click();
            const billingOpen = await page.waitForSelector('#hc-billing-firstname', { timeout: 15000 }).then(() => true).catch(() => false);
            // The control is aria-disabled until the forms are complete and still answers a press.
            await placeOrder.click({ force: true });
            const errorsShown = await page.waitForSelector('checkout-app [aria-invalid="true"]', { timeout: 15000 }).then(() => true).catch(() => false);
            await sleep(700);
            const state = await page.evaluate(() => ({
                forms: document.querySelectorAll('checkout-app address-form').length,
                invalid: document.querySelectorAll('checkout-app [aria-invalid="true"]').length,
                focus: document.activeElement ? document.activeElement.localName + (document.activeElement.id ? '#' + document.activeElement.id : '') : '',
            }));
            check('checkout /checkout/: the billing address form opens next to the shipping one and a press on Place Order shows the errors of the incomplete forms', billingOpen && errorsShown && state.forms === 2, JSON.stringify(state));
            await p.scan('checkout, both address forms and the errors of an early press', '/checkout/', status, { strict: CHECKOUT_STRICT });
        } catch (e) {
            check('checkout scans completed', false, e.message);
        }
        await p.close();
    }

    // ---- forced colors: axe, then what it cannot judge
    if (want('forced-colors')) {
        const p = await openPage({ ...DESKTOP, forcedColors: 'active' });
        const { page } = p;
        for (const [name, pagePath] of [['home', '/'], ['category', CATEGORY], ['product', CONFIGURABLE], ['cart', '/checkout/cart/']]) {
            const status = await p.visit(pagePath);
            // In forced colors the system colors replace the author colors that axe's contrast rule reads.
            await p.scan(`forced colors: ${name}`, pagePath, status, { disabled: ['color-contrast'] });
            const facts = await page.evaluate(() => {
                const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
                // The color swatches of the product page (shadow root of the option picker) and the color dots of the tiles.
                const picker = document.querySelector('hyperion-swatches')?.shadowRoot;
                const swatches = picker ? [...picker.querySelectorAll('button[style*="background"]')].filter(visible).map((b) => getComputedStyle(b).backgroundColor) : [];
                const dots = [...document.querySelectorAll('[data-hyperion-tile-color]')].filter(visible).map((a) => getComputedStyle(a).backgroundColor);
                const edgeless = [...document.querySelectorAll('.btn-primary, [data-hyperion-atc]')].filter(visible).filter((b) => {
                    const s = getComputedStyle(b);
                    return parseFloat(s.borderTopWidth) === 0 && (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0);
                }).map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30));
                return { swatches: swatches.length, swatchColors: new Set(swatches).size, dots: dots.length, dotColors: new Set(dots).size, edgeless };
            });
            if (facts.swatches > 1) check(`forced colors (${name}): the color swatches keep distinct backgrounds`, facts.swatchColors > 1, JSON.stringify(facts));
            if (facts.dots > 1) check(`forced colors (${name}): the color dots of the tiles keep distinct backgrounds`, facts.dotColors > 1, JSON.stringify(facts));
            check(`forced colors (${name}): every primary button keeps a visible edge (border or outline)`, facts.edgeless.length === 0, JSON.stringify(facts.edgeless));
            // The keyboard focus: the first focusable controls of the page keep a visible outline.
            await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
            const outlines = [];
            for (let i = 0; i < 4; i++) {
                await page.keyboard.press('Tab');
                outlines.push(await page.evaluate(() => {
                    let el = document.activeElement;
                    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
                    if (!el || el === document.body) return null;
                    const s = getComputedStyle(el);
                    return { el: el.localName + (el.id ? '#' + el.id : ''), style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
                }));
            }
            const focused = outlines.filter(Boolean);
            check(`forced colors (${name}): the focused control keeps a visible outline (four Tab presses)`, focused.length > 0 && focused.every((o) => o.style !== 'none' && o.width > 0), JSON.stringify(focused));
            if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `forced-colors-${name}.png`) }).catch(() => {});
        }
        // The quick add dialog open from a tile: axe, the Tab focus inside it keeps an outline, Escape closes it.
        const status = await p.visit(CATEGORY);
        const quick = await openQuickAdd(page);
        if (quick.skipped) {
            console.log(`SKIP  forced colors: the quick add dialog  -- ${quick.skipped}`);
        } else {
            const loaded = quick.opened && await quickAddLoaded(page);
            check('forced colors (quick add): the "Choose options" link of a tile opens the dialog with the options of the product', loaded, JSON.stringify(quick));
            await p.scan('forced colors: quick add dialog open', CATEGORY, status, { disabled: ['color-contrast'] });
            await page.keyboard.press('Tab');
            const focus = await page.evaluate((dialog) => {
                let el = document.activeElement;
                while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
                const host = document.querySelector(dialog);
                if (!el || el === document.body) return null;
                const s = getComputedStyle(el);
                return { el: el.localName + (el.id ? '#' + el.id : ''), inside: !!host && (host.contains(el) || host.contains(el.getRootNode().host ?? null)), style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
            }, QUICK_ADD_DIALOG);
            check('forced colors (quick add): Tab keeps the focus inside the dialog on a control with a visible outline', !!focus && focus.inside && focus.style !== 'none' && focus.width > 0, JSON.stringify(focus));
            if (shotsDir) await page.screenshot({ path: path.join(shotsDir, 'forced-colors-quick-add.png') }).catch(() => {});
            const closed = await closeQuickAdd(page);
            check('forced colors (quick add): Escape closes the dialog and the focus returns to the tile link', closed.closed && closed.focusOnOpener, JSON.stringify(closed));
        }
        await p.close();
    }

    // ---- reduced motion: the panels are at their final place right after they open
    if (want('reduced-motion')) {
        const p = await openPage({ ...PHONE, reducedMotion: 'reduce' });
        const { page } = p;
        const panelRect = (selector) => page.evaluate((sel) => {
            const host = document.querySelector(sel);
            const el = host?.shadowRoot?.querySelector('[part="panel"]') ?? host;
            const r = el?.getBoundingClientRect();
            return r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(',') : '';
        }, selector);
        const settledAt50 = async (label, selector, open, close) => {
            await page.evaluate(open, selector);
            await sleep(50);
            const early = await panelRect(selector);
            await sleep(600);
            const late = await panelRect(selector);
            await page.evaluate(close, selector);
            await sleep(400);
            check(`reduced motion (phone): ${label} is at its final place 50 ms after it opens`, early !== '' && early === late, `${early} -> ${late}`);
        };
        await p.visit('/');
        await settledAt50('the navigation drawer', '.page-header hyperion-dropdown[placement="drawer"], header hyperion-dropdown[placement="drawer"]', (sel) => document.querySelector(sel).show(), (sel) => document.querySelector(sel).close());
        await settledAt50('the mini-cart', 'hyperion-mini-cart', (sel) => document.querySelector(sel).openPanel(), (sel) => document.querySelector(sel).close());
        await p.visit(CATEGORY);
        await settledAt50('the filter drawer', '#hyperion-filter-drawer', (sel) => document.querySelector(sel).show(), (sel) => document.querySelector(sel).close());
        const quick = await openQuickAdd(page, { tap: true });
        if (quick.skipped) {
            console.log(`SKIP  reduced motion (phone): the quick add dialog  -- ${quick.skipped}`);
        } else {
            await sleep(50);
            const motion = await page.evaluate(() => {
                const d = document.querySelector('dialog#hyperion-quick-add');
                const s = d ? getComputedStyle(d) : null;
                return s ? { translate: s.translate, transform: s.transform, opacity: s.opacity } : null;
            });
            check('reduced motion (phone): the quick add dialog shows without a slide (no translate, full opacity) 50 ms after it opens',
                quick.opened && !!motion && ['none', '0px', '0px 0px'].includes(motion.translate) && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(motion.transform) && Number(motion.opacity) === 1,
                JSON.stringify({ ...quick, motion }));
            await page.keyboard.press('Escape');
        }
        check('reduced motion (phone): no page errors', p.pageErrors.length === 0, p.pageErrors.join(' | '));
        await p.close();
    }

    // ---- target size on a phone: 24 x 24 CSS px, or 24 px of spacing around a smaller target
    if (want('targets')) {
        const p = await openPage(PHONE);
        const { page } = p;
        const undersized = (scope) => page.evaluate((scopeSelector) => {
            const SELECTOR = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"], [role="switch"]';
            const roots = [];
            const collect = (root) => {
                roots.push(root);
                for (const el of root.querySelectorAll('*')) if (el.shadowRoot) collect(el.shadowRoot);
            };
            const start = scopeSelector ? document.querySelector(scopeSelector)?.shadowRoot : document;
            if (!start) return { targets: 0, offenders: ['scope not found'] };
            collect(start);
            const flat = (el) => (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : el.parentElement);
            const inertOrHidden = (el) => {
                for (let n = el; n; n = flat(n)) {
                    if (n.nodeType !== 1) continue;
                    if (n.hasAttribute('inert') || n.getAttribute('aria-hidden') === 'true') return true;
                }
                return false;
            };
            // Inline links inside a sentence are exempt, as are controls that are not drawn (visually hidden inputs
            // whose label is the target).
            const exempt = (el) => {
                const s = getComputedStyle(el);
                if (el.localName === 'a' && s.display === 'inline' && (el.parentElement?.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 1) return true;
                if (el.localName === 'input' && (Number(s.opacity) === 0 || el.getBoundingClientRect().width <= 2)) return true;
                return false;
            };
            const targets = roots.flatMap((root) => [...root.querySelectorAll(SELECTOR)]).filter((el) => {
                if (el.disabled || el.closest('[hidden]')) return false;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0 || !el.checkVisibility({ visibilityProperty: true })) return false;
                return !inertOrHidden(el) && !exempt(el);
            }).map((el) => ({ el, r: el.getBoundingClientRect() }));
            const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];
            const distanceToRect = ([x, y], r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
            const small = (t) => t.r.width < 24 || t.r.height < 24;
            const related = (a, b) => a.contains(b) || b.contains(a);
            const describe = (t) => `${t.el.localName}${t.el.id ? '#' + t.el.id : ''}${t.el.getAttribute('part') ? '[part=' + t.el.getAttribute('part') + ']' : ''} "${(t.el.getAttribute('aria-label') || t.el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24)}" ${Math.round(t.r.width)}x${Math.round(t.r.height)}`;
            const offenders = targets.filter(small).filter((t) => {
                const c = center(t.r);
                return targets.some((o) => o !== t && !related(o.el, t.el) && (distanceToRect(c, o.r) < 12 || (small(o) && Math.hypot(c[0] - center(o.r)[0], c[1] - center(o.r)[1]) < 24)));
            }).map(describe);
            return { targets: targets.length, offenders };
        }, scope);
        await p.addToCart(CHECKOUT_PRODUCT);
        for (const [name, pagePath] of [['listing', CATEGORY], ['product', CONFIGURABLE], ['cart', '/checkout/cart/']]) {
            await p.visit(pagePath);
            const found = await undersized(null);
            check(`target size (phone, ${name}): no interactive element under 24 x 24 px without 24 px of spacing`, found.targets > 0 && found.offenders.length === 0, `${found.targets} targets; ${found.offenders.slice(0, 8).join(' | ')}`);
        }
        await page.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel());
        await page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-item]'), null, { timeout: 20000 }).catch(() => {});
        await sleep(600);
        const drawer = await undersized('hyperion-mini-cart');
        check('target size (phone, open mini-cart): no control of the drawer under 24 x 24 px without 24 px of spacing', drawer.targets > 0 && drawer.offenders.length === 0, `${drawer.targets} targets; ${drawer.offenders.slice(0, 8).join(' | ')}`);
        await p.close();
    }
} catch (e) {
    check('script completed', false, e.message);
} finally {
    await browser.close();
}
if (dumpFile) {
    writeFileSync(dumpFile, JSON.stringify(dump, null, 2));
    console.log(`violations written to ${dumpFile}`);
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed, warnings: warnings.length }, null, 2));
process.exit(failed.length ? 1 : 0);
