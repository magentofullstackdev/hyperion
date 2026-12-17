// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Accessibility gate: axe-core, injected from the workspace's devDependency,
// with an explicit rule selection (lib/a11y-axe.mjs): every rule carrying a
// WCAG 2.0, 2.1 or 2.2 Level A or AA tag fails the run at ANY impact, the best
// practices are listed as warnings. A page error fails the page too. Open
// shadow roots are scanned; a frame of another origin cannot be, and is listed.
//
// Pages, at 1366 x 900 and at 390 x 844: home, a category landing, a listing,
// the listing with a filter, search results, a simple, a configurable, a
// bundle, a grouped and a downloadable product, compare, login, registration,
// forgotten password, contact, the empty cart, a CMS page, the 404 page and the
// PageBuilder kitchen sink page (when the store has it).
// States, at the viewports where they exist: the search suggestions, the
// account menu, the store and currency switchers, a menu panel, the navigation
// drawer, the quick add dialog (the focus inside, Escape closes it and gives
// the focus back to the link), a filter applied from the sidebar and from the
// filter drawer, the filter drawer, a refused sign-in.
// A listing of a store view whose products have no reviews: every tile prints
// the first review link, named after its product, one tab stop per tile.
// The wish list and the compare page of a signed in customer (roni_cost, needs
// the customer_login reCAPTCHA relaxed; one product is put into each list from
// a tile and taken out again).
// The cart, at both viewports: the toast after Add to Cart, the open
// mini-cart, the cart with an item, the coupon form open and after a refused
// code; on a desktop also an applied coupon and the remove confirmation.
// The checkout with a product in the cart: as it loads, and with the billing
// address form open next to the shipping one after a press on Place Order with
// nothing filled in (every error message showing), at both viewports; on a
// desktop also the coupon form open, after a refused code and with a code
// applied. There a duplicate id or a second main landmark fails the run.
// The account of the sample customer at both viewports: dashboard, address
// book, new address form, orders and one order; then on a desktop the checkout
// with the saved address (the product is added unless the cart holds it) and,
// unless --skip-order, one order with check / money order and the success
// page. The order is placed only when the customer's cart was empty before the
// run's own add (an order takes every line), SKIP otherwise; a line the run
// added and no order took is removed again.
// Every other store view of the store switcher (desktop): home, listing,
// product and the checkout.
// Then a forced colors pass (axe again, plus what axe cannot judge: the color
// swatches keep distinct backgrounds, primary buttons keep a visible edge, the
// focused control keeps a visible outline; the open quick add dialog too), a
// reduced motion pass (the navigation drawer, the mini-cart, the filter drawer
// and the quick add dialog are at their final place 50 ms after they open; in
// the checkout of the sample customer the spinners stand still while the order
// request is held, then refused, so no order is placed) and
// a target size pass on a phone (no interactive element under 24 x 24 CSS px
// without 24 px of spacing on a listing, a product page, the cart and the open
// mini-cart).
// Addresses are built on the base URL; a store code in the address
// (`web/url/use_store`) is followed, never required.
// A state or check whose element the theme prints on every install (the
// account menu, a menu panel, the navigation drawer, the coupon forms, the
// remove confirmation, the color swatches of the configurable product) FAILS
// when the element is missing. SKIP, with its reason and counted in the
// summary, is kept for what depends on the install: the store and currency
// switchers when the store offers one store view or one currency (read from
// GraphQL `availableStores` and REST `directory/currency`, not from the page
// under test), the quick add when it is off, a page the store does not have,
// a store view without reviews, an order the customer does not have.
// The text labels of the order actions (`tooltips`, signed in as the sample
// customer): on the dashboard and the order list, at both viewports and in the
// forced colors emulation, each label opened by keyboard focus, axe with the
// View label open, the contrast of the label's text on its background (4.5:1)
// and of its background against the row behind it (3:1) computed from the
// computed colors (axe does not judge a box that is hidden from the
// accessibility tree), and in forced colors a visible border.
// The order overlay (`reduced-motion`, on the phone checkout while the order
// request is held): the focus is on its box, Tab reaches nothing of the page
// behind it, and after the refusal the focus is back on Place Order.
// The cookie notice (`consent`, needs <slotDir>: the cookie restriction mode is
// switched on for the part and put back as found): on the home page, a
// category and a product page in a fresh session, at both viewports, the
// notice shows with its two buttons, is a region exposed once with its name,
// and axe passes; Decline and Allow Cookies have the same visual weight (height,
// padding, font size and weight, background, text color, border); in the forced
// colors emulation axe again, and both buttons keep an edge at rest (border or
// outline) and a visible focus outline that differs from a resting outline in
// width or offset; after Decline and after Allow Cookies (separate sessions) the next
// load of the home page shows no notice and passes axe.
// The Braintree payments (`braintree`, needs <slotDir> and the PayPal_Braintree
// module in sandbox mode, SKIP otherwise; every setting put back as found): at
// both viewports the express buttons of a product page, the cart and the
// checkout, every Braintree row of the checkout opened, and the forms that add
// a card and a PayPal account to the stored payment methods. The frames of the
// gateway are listed as not scanned.
// node e2e/pw-a11y.mjs <baseUrl> [<slotDir>] [--only=<parts>] [--store=<code>] [--baseline=<file>] [--coupon=<code>:<product path>] [--skip-order] [--dump=<file>] [--shots=<dir>]
//   <slotDir>   the Magento install directory (Docker Compose project): the consent and braintree parts need it, and
//               are one SKIP line each without it
//   --only      comma separated: pages, states, no-reviews, customer-lists, cart,
//               checkout, customer, store-views, forced-colors, reduced-motion,
//               targets, tooltips, consent, braintree (default: all of them)
//   --store     the store view code for the listing without reviews (default:
//               the first store view of the switcher whose listing has no review)
//   --baseline  a JSON file of known violations (rule, page, node target; see
//               lib/a11y-axe.mjs): they are printed as known and do not fail the
//               run; an entry that no longer occurs is reported. Without it
//               nothing is forgiven
//   --coupon    a valid coupon code and the product its rule applies to
//               (default: the Luma sample data coupon H20 on the Affirm Water
//               Bottle)
//   --skip-order  no order: the customer checkout is still scanned with the saved address and the run stops
//               before the payment method is chosen; the order and the success page are SKIP
//   --dump      writes every violation with its nodes (selector, HTML, failure summary) and the scan it
//               belongs to (page, state, viewport, customer or guest, store view) to a JSON file
//   --shots     saves the screenshots of the forced colors pass into that directory
// Options take `--name=value` or `--name value`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
// PW_HOST_RESOLVER="MAP shop.example 10.0.0.4" resolves an install's host that is
// not in /etc/hosts.
import { createRequire } from 'node:module';
import path from 'node:path';
import { BRAINTREE_SETTINGS, braintreeMissing, expressButtonsReady, openAccountForm } from './lib/braintree-buttons.mjs';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import {
    COOKIE_NOTICE, COOKIE_NOTICE_PAGES, ON_INTENT_ELEMENTS, ORDER_TOOLTIPS, describeNotice, describeTooltip, installShell, noticeWait,
    orderActionControls, tooltipWait, withCookieRestriction,
} from './lib/page-probes.mjs';
import { keyboardFocus } from './lib/keyboard-probes.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import { QUICK_ADD_DIALOG, QUICK_ADD_LINK, openQuickAddFromTile, quickAddFacts, quickAddLoaded as quickAddShown } from './lib/quick-add.mjs';
import {
    RUN_TAGS, WCAG_TAGS, axeRulesInPage, contrastRatio, createBaseline, flattenBackgrounds, isWcagRule, pageKey, parseBaseline, runAxeInPage, targetString,
} from './lib/a11y-axe.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
// The arguments that are neither an option nor the value of one: the base URL, then the install directory.
const VALUED = ['--only', '--store', '--baseline', '--coupon', '--dump', '--shots'];
const argv = process.argv.slice(2);
const positional = argv.filter((a, i) => !a.startsWith('--') && !VALUED.includes(argv[i - 1]));
const base = (positional.find((a) => /^https?:\/\//.test(a)) ?? '').replace(/\/$/, '');
const slotArg = positional.find((a) => !/^https?:\/\//.test(a)) ?? '';
const slotDir = slotArg ? path.resolve(slotArg) : '';
if (!/^https?:\/\//.test(base) || (slotDir !== '' && !existsSync(slotDir))) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> [<slotDir>] [--only=<parts>] [--store=<code>] [--baseline=<file>] [--coupon=<code>:<product path>] [--skip-order] [--dump=<file>] [--shots=<dir>]');
    process.exit(2);
}
const u = makeUrl(await resolveUrlSuffix(base));
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});
let axePath;
try {
    axePath = require.resolve('axe-core/axe.min.js');
} catch (_e) {
    console.error('axe-core is not installed: run `pnpm install --frozen-lockfile` in the frontend workspace (`frontend/`) first.');
    process.exit(2);
}

// Options are written --name=value or --name value.
const option = (name) => {
    const inline = process.argv.find((a) => a.startsWith(name + '='));
    if (inline) return inline.slice(name.length + 1);
    const at = process.argv.indexOf(name);
    return at > 2 && process.argv[at + 1] && !process.argv[at + 1].startsWith('--') ? process.argv[at + 1] : '';
};
const PARTS = ['pages', 'states', 'no-reviews', 'customer-lists', 'cart', 'checkout', 'customer', 'store-views', 'forced-colors', 'reduced-motion', 'targets', 'tooltips', 'consent', 'braintree'];
const only = option('--only') ? option('--only').split(',').map((p) => p.trim()).filter(Boolean) : PARTS;
if (only.some((p) => !PARTS.includes(p))) {
    console.error('--only takes: ' + PARTS.join(', '));
    process.exit(2);
}
const want = (part) => only.includes(part);
// The install's shell and the settings of the run, only for a part that switches a setting.
const shell = slotDir && (want('consent') || want('braintree')) ? installShell(slotDir) : null;
const runConfig = shell ? makeRunConfig(shell.sql, shell.flushCaches) : null;
const dumpFile = option('--dump');
const shotsDir = option('--shots') ? path.resolve(option('--shots')) : '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const skipOrder = process.argv.includes('--skip-order');
// The store codes met in the addresses of the pages (the switcher links name them): a leading store code
// segment is left out of the page key of a scan and of a baseline entry.
const storeCodes = new Set();
let baseline = createBaseline([], () => storeCodes);
if (option('--baseline')) {
    try {
        baseline = createBaseline(parseBaseline(readFileSync(path.resolve(option('--baseline')), 'utf8')), () => storeCodes);
    } catch (e) {
        console.error(`--baseline ${option('--baseline')}: ${e.message}`);
        process.exit(2);
    }
}
const [COUPON_CODE, COUPON_PRODUCT_PATH] = (option('--coupon') || 'H20:/affirm-water-bottle.html').split(':');
const COUPON_PRODUCT = u(COUPON_PRODUCT_PATH || '/affirm-water-bottle.html');
const REFUSED_CODE = 'A11Y-NO-SUCH-CODE';

const NOT_FOUND = '/no-such-page-for-accessibility';
const CHECKOUT_PRODUCT = u('/fusion-backpack.html');
const CATEGORY = u('/women/tops-women.html');
const CONFIGURABLE = u('/radiant-tee.html');
// The first filter link of the listing the page itself prints (an id of the install's categories).
const FILTERED = async (page) => {
    await page.goto(base + CATEGORY, { waitUntil: 'domcontentloaded' });
    return page.evaluate(() => document.querySelector('a.hyperion-filter-option[href]')?.href ?? '');
};
// [name, path, expected status, optional]: an optional page the store does not have (404) is skipped; a
// function resolves the address in the page.
const PAGES = [
    ['home', '/', 200],
    ['category', u('/women.html'), 200],
    ['listing', CATEGORY, 200],
    ['listing with a filter', FILTERED, 200],
    ['search results', '/catalogsearch/result/?q=bag', 200],
    ['product', u('/joust-duffle-bag.html'), 200],
    ['configurable product', CONFIGURABLE, 200],
    ['bundle product', u('/sprite-yoga-companion-kit.html'), 200],
    ['grouped product', u('/set-of-sprite-yoga-straps.html'), 200],
    ['downloadable product', u('/beginner-s-yoga.html'), 200],
    ['compare', '/catalog/product_compare/', 200],
    ['login', '/customer/account/login/', 200],
    ['register', '/customer/account/create/', 200],
    ['forgot password', '/customer/account/forgotpassword/', 200],
    ['contact', '/contact/', 200],
    ['cart', '/checkout/cart/', 200],
    ['cms page', '/about-us', 200],
    ['not found', NOT_FOUND, 404],
    ['kitchen sink', '/pb-kitchen-sink', 200, true],
];
// Rules the checkout must pass whatever the tags: the two address forms share field names, and the theme owns the main landmark.
// Ids the payment SDKs write into the page more than once (Google's pay.js, PayPal's buttons): nothing the store prints.
const SDK_IDS = /^<(?:meta|div)\b[^>]*\sid="(?:origin-trial|smart-menu|installments-modal)"/;
const CHECKOUT_STRICT = new Set(['duplicate-id', 'duplicate-id-aria', 'duplicate-id-active', 'landmark-no-duplicate-main', 'landmark-one-main']);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1366, height: 900 } };
const VIEWPORTS = { desktop: DESKTOP, phone: PHONE };
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 400) : ''}`);
    return !!ok;
};
// A check the install cannot run (a setting, sample data, one store view): printed with its reason and counted.
const skip = (name, reason) => {
    results.push({ name, ok: true, skipped: true });
    console.log(`SKIP  ${name}  -- ${reason}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The first line of an error and the locator it waited for.
const brief = (e) => {
    const lines = String(e?.message ?? e).split('\n');
    // eslint-disable-next-line no-control-regex
    const waited = lines.find((l) => /waiting for (locator|selector)/.test(l))?.replace(/\u001b\[[0-9;]*m/g, '').trim();
    return (lines[0] + (waited ? ' ' + waited : '')).slice(0, 300);
};
const describeViolation = (v) => {
    const targets = v.nodes.slice(0, 3).map((n) => targetString(n.target));
    return `${v.id} [${v.impact}] ${v.nodes.length} node${v.nodes.length === 1 ? '' : 's'}: ${targets.join(' | ')}`;
};
const started = Date.now();

const browser = await chromium.launch({ headless: true, ...launchOptions() });
const warnings = [];
const known = [];
const dump = [];
const scans = { count: 0, pages: new Set(), states: new Set() };
let axeRules = null;

// A page with its own error list and its axe scan. `viewport` is `desktop` or `phone`, `who` is `guest` or
// `customer`, `store` the code of a store view entered through the switcher ('' for the default one).
const openPage = async (viewport, { who = 'guest', store = '', extra = {} } = {}) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...VIEWPORTS[viewport], ...extra });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 160)));
    // The elements that load on intent (lib/page-probes.mjs) are not waited for: they stay undefined until used.
    const waitForComponents = () => page.evaluate((intent) => Promise.all(
        [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.startsWith('hyperion-') && !intent.includes(n)))]
            .map((n) => Promise.race([customElements.whenDefined(n), new Promise((r) => setTimeout(r, 3000))]))
    ), Object.keys(ON_INTENT_ELEMENTS));
    const tag = [viewport, who === 'customer' ? 'customer' : '', store, extra.forcedColors === 'active' ? 'forced colors' : ''].filter(Boolean).join(', ');
    // `state` names what is open or shown (`loaded` for the page as it arrives); `disabled` names axe rules
    // that cannot judge the page in this mode; `strict` names rules that fail whatever their tags;
    // `foreign` matches the markup of elements a third party script writes, listed under `duplicate-id` and not failed.
    const scan = async (name, pagePath, status, { state = 'loaded', strict = new Set(), foreign = null, expected = 200, disabled = [] } = {}) => {
        await sleep(500);
        // A page under an enforced content security policy refuses the script tag: the source is evaluated there.
        if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: axePath }).catch(() => page.evaluate(readFileSync(axePath, 'utf8')));
        if (!axeRules) {
            const facts = await page.evaluate(axeRulesInPage);
            axeRules = new Map(facts.rules.map((r) => [r.id, r.tags]));
            const selected = facts.rules.filter((r) => r.tags.some((t) => RUN_TAGS.includes(t)) && !r.tags.includes('experimental'));
            const wcag = selected.filter((r) => isWcagRule(r.tags));
            console.log(`NOTE  axe ${facts.version}: ${wcag.length} rules with a WCAG A / AA tag fail the run at any impact, ${selected.length - wcag.length} best practices are warnings; WCAG 2.2 rules: ${facts.rules.filter((r) => r.tags.includes('wcag22aa')).map((r) => r.id).join(', ') || 'none'}`);
        }
        for (const code of await page.evaluate(() => [...document.querySelectorAll('a[href*="___store"], a[href*="___from_store"]')]
            .flatMap((a) => [...a.getAttribute('href').matchAll(/___(?:from_)?store(?:=|\/)([A-Za-z0-9_]+)/g)].map((m) => m[1])))) storeCodes.add(code);
        const key = { page: pageKey(pagePath, storeCodes), state: (extra.forcedColors === 'active' ? 'forced colors, ' : '') + state, viewport, who, store };
        baseline.scanned(key);
        scans.count++;
        scans.pages.add(key.page);
        scans.states.add(key.state);
        const enable = [...strict].filter((id) => axeRules.has(id) && !axeRules.get(id).some((t) => RUN_TAGS.includes(t)));
        const axe = await page.evaluate(runAxeInPage, { tags: RUN_TAGS, enable, disable: disabled.filter((id) => axeRules.has(id)) });
        const failing = [];
        const minor = [];
        for (const v of axe) {
            if (!isWcagRule(v.tags) && !strict.has(v.id)) {
                minor.push(v);
                continue;
            }
            const fresh = [];
            const own = foreign && v.id === 'duplicate-id' ? v.nodes.filter((n) => !foreign.test(n.html)) : v.nodes;
            if (own.length < v.nodes.length) console.log(`NOTE  ${name} [${tag}] ${key.page}: ${v.nodes.length - own.length} duplicate ids written by a payment SDK`);
            for (const n of own) {
                const entry = baseline.match(key, v.id, targetString(n.target));
                if (entry) known.push(`${name} [${tag}] ${key.page}: ${v.id} ${targetString(n.target)}${entry.note ? '  (' + entry.note + ')' : ''}`);
                else fresh.push(n);
            }
            if (fresh.length) failing.push({ ...v, nodes: fresh });
            if (fresh.length < own.length) console.log(`  KNOWN      ${name} [${tag}] ${key.page}: ${v.id} [${v.impact}] ${own.length - fresh.length} node${own.length - fresh.length === 1 ? '' : 's'} in the baseline`);
        }
        dump.push({
            name, ...key, url: page.url(), status,
            violations: axe.map((v) => ({ ...v, wcag: isWcagRule(v.tags) || strict.has(v.id), failing: failing.some((f) => f.id === v.id) })),
        });
        for (const v of failing) {
            console.log(`  VIOLATION  ${name} [${tag}] ${key.page}: ${describeViolation(v)}  (${v.help}; ${v.tags.filter((t) => WCAG_TAGS.includes(t)).join(' ') || 'checked here at any impact'})`);
            for (const n of v.nodes.slice(0, 12)) console.log(`             ${targetString(n.target)}  ${String(n.html).replace(/\s+/g, ' ').slice(0, 260)}  [${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 240)}]`);
        }
        for (const v of minor) {
            const line = `${name} [${tag}] ${key.page}: ${describeViolation(v)}  (${v.help})`;
            warnings.push(line);
            console.log(`  WARN       ${line}`);
        }
        // A frame of another origin is third party content: axe cannot enter it, so it is listed, never passed.
        const frames = await page.evaluate(() => [...document.querySelectorAll('iframe')].filter((f) => f.checkVisibility()).map((f) => {
            try {
                return new URL(f.src, location.href).origin === location.origin ? '' : new URL(f.src, location.href).host;
            } catch (_e) {
                return String(f.src).slice(0, 60);
            }
        }).filter(Boolean));
        if (frames.length) console.log(`NOTE  ${name} [${tag}] ${key.page}: ${frames.length} frame${frames.length === 1 ? '' : 's'} of another origin not scanned (${[...new Set(frames)].join(', ')})`);
        check(`${name} [${tag}] ${key.page}: HTTP ${status}, no WCAG violation`, status === expected && failing.length === 0, failing.length ? `${failing.length} failing rule${failing.length === 1 ? '' : 's'} (${failing.map((v) => `${v.id}/${v.impact}`).join(', ')}), ${minor.length} warning${minor.length === 1 ? '' : 's'}` : `${minor.length} warning${minor.length === 1 ? '' : 's'}`);
        check(`${name} [${tag}] ${key.page}: no page errors`, pageErrors.length === 0, pageErrors.join(' | '));
    };
    const address = (pagePath) => (/^https?:\/\//.test(pagePath) ? pagePath : base + pagePath);
    const visit = async (pagePath) => {
        pageErrors.length = 0;
        const response = await page.goto(address(pagePath), { waitUntil: 'networkidle' });
        // The header state and the component chunks arrive after load.
        await waitForComponents();
        return response ? response.status() : 0;
    };
    const addToCart = async (productPath) => {
        await page.goto(address(productPath), { waitUntil: 'networkidle' });
        await Promise.all([
            page.waitForResponse((r) => /checkout\/cart\/add/.test(r.url()), { timeout: 30000 }),
            page.click('#product_addtocart_form button[type="submit"]'),
        ]);
        await sleep(800);
    };
    const signIn = async () => {
        await page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
        await page.fill('input[name="login[username]"]', CUSTOMER.email);
        await page.fill('input[name="login[password]"]', CUSTOMER.password);
        await Promise.all([page.waitForURL(/customer\/account\/?(\?.*)?$/, { timeout: 20000 }), page.click('form[action*="loginPost"] button[type="submit"]')]).catch(() => {});
        return /customer\/account\/?(\?.*)?$/.test(page.url());
    };
    return { ctx, page, viewport, pageErrors, scan, visit, waitForComponents, addToCart, signIn, close: () => ctx.close() };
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
const opened = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 10000 }).then(() => true).catch(() => false);

// How many store views the website offers and how many currencies the store shows, read once from the
// storefront's own APIs (never from the page whose switcher is under test). A count stays null when the
// API does not answer, with the reason in `viewsWhy` / `currenciesWhy`. Fetched from inside a page of the
// store, so the browser's host resolution and certificate handling apply.
let storeFactsRead = null;
const storeFacts = (page) => {
    storeFactsRead ??= page.evaluate(async () => {
        const facts = { views: null, viewsWhy: '', currencies: null, currenciesWhy: '' };
        try {
            const r = await fetch('/graphql', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: '{ availableStores { store_code } }' }) });
            const body = await r.json().catch(() => null);
            if (Array.isArray(body?.data?.availableStores)) facts.views = body.data.availableStores.length;
            else facts.viewsWhy = `GraphQL availableStores answered HTTP ${r.status}${body?.errors?.[0]?.message ? ': ' + body.errors[0].message : ''}`;
        } catch (e) {
            facts.viewsWhy = `GraphQL availableStores: ${e.message}`;
        }
        try {
            const r = await fetch('/rest/V1/directory/currency', { headers: { Accept: 'application/json' } });
            const body = await r.json().catch(() => null);
            // The switcher lists the allowed currencies that have a rate (Magento\Directory\Block\Currency).
            if (Array.isArray(body?.exchange_rates)) facts.currencies = body.exchange_rates.filter((x) => Number(x?.rate) > 0).length;
            else facts.currenciesWhy = `REST directory/currency answered HTTP ${r.status}`;
        } catch (e) {
            facts.currenciesWhy = `REST directory/currency: ${e.message}`;
        }
        return facts;
    }).catch((e) => ({ views: null, viewsWhy: brief(e), currencies: null, currenciesWhy: brief(e) }));
    return storeFactsRead;
};
// The reason a missing switcher is SKIP (the store offers one entry, or the count is unknown), or '' when the
// store offers several and the switcher is missing for no reason of the install.
const PLURAL = { 'store view': 'store views', currency: 'currencies' };
const switcherSkipReason = (what, count, why, unit, source) => {
    if (count === null) return `the page prints no ${what} and the number of ${PLURAL[unit] ?? unit} is unknown (${why})`;
    if (count < 2) return `the page prints no ${what}: ${source} lists ${count} ${unit}`;
    return '';
};

// One state: the page is loaded again, `open` brings the state (and says whether it came), then axe.
// `open` returns true, false, `{ ok: false, detail }` (the state did not come, with why), or a string: the
// reason the install has no such state (SKIP).
const scanState = async (p, label, pagePath, state, open) => {
    try {
        const status = await p.visit(pagePath);
        const came = await open(p.page);
        if (typeof came === 'string') {
            skip(`${label} [${p.viewport}]`, came);
            return;
        }
        const shows = typeof came === 'object' && came !== null ? !!came.ok : !!came;
        check(`${label} [${p.viewport}]: the state shows`, shows, came?.detail ?? '');
        if (shows) await p.scan(label, pagePath, status, { state });
    } catch (e) {
        check(`${label} [${p.viewport}]: completed`, false, brief(e));
    }
};

// The applied filter: the first filter link of `scope` (the sidebar, or the open filter drawer), then the
// chip of the active filter.
const applyFirstFilter = async (page, scope) => {
    const link = page.locator(`${scope} a.hyperion-filter-option`).filter({ visible: true }).first();
    if (!(await link.count())) return false;
    await Promise.all([page.waitForResponse((r) => /hyperion\/(category\/filter|catalog\/search)/.test(r.url()), { timeout: 20000 }).catch(() => null), link.click()]);
    const shown = await opened(page, () => {
        const chips = document.querySelector('#hyperion-active-filters');
        return !!chips && !chips.classList.contains('hidden') && !!chips.querySelector('a[href], button');
    });
    await sleep(700);
    return shown;
};

// The coupon form of the cart page: open, then a code submitted (the answer reloads the cart).
const CART_COUPON_FORM = 'hyperion-coupon-form form[data-hyperion-coupon-form]';
// The theme prints the coupon form on every cart with a line: missing is a failure, not a skip.
const openCartCoupon = async (page) => {
    if (!(await page.locator('hyperion-coupon-form').count())) return { ok: false, detail: 'the cart prints no coupon form' };
    const isOpen = () => page.evaluate((form) => document.querySelector(`${form} input[name="coupon_code"]`)?.closest('details')?.open === true, CART_COUPON_FORM);
    if (!(await isOpen())) await page.click('hyperion-coupon-form summary').catch(() => {});
    return opened(page, (form) => document.querySelector(`${form} input[name="coupon_code"]`)?.closest('details')?.open === true, CART_COUPON_FORM);
};
// Resolves `{ applied, attempted }`, or `{ notOpened }` with the reason the form did not open.
const submitCartCoupon = async (p, code) => {
    const came = await openCartCoupon(p.page);
    if (came !== true) return { notOpened: came?.detail ?? 'the coupon form did not open' };
    await p.page.fill(`${CART_COUPON_FORM} input[name="coupon_code"]`, code);
    await Promise.all([
        p.page.waitForResponse((r) => r.url().includes('/checkout/cart/couponPost') && r.request().method() === 'POST', { timeout: 45000 }).catch(() => null),
        p.page.locator(`${CART_COUPON_FORM} button[type="submit"]`).first().click(),
    ]);
    await p.page.waitForLoadState('networkidle').catch(() => {});
    await p.waitForComponents();
    // The answer names the code as applied or as attempted.
    await p.page.waitForFunction((c) => {
        const host = document.querySelector('hyperion-coupon-form');
        return [host?.getAttribute('applied-coupon'), host?.getAttribute('attempted-code')].some((v) => (v ?? '').toUpperCase() === c.toUpperCase());
    }, code, { timeout: 10000 }).catch(() => {});
    await sleep(600);
    return p.page.evaluate(() => {
        const host = document.querySelector('hyperion-coupon-form');
        return { applied: host?.getAttribute('applied-coupon') ?? '', attempted: host?.getAttribute('attempted-code') ?? '' };
    });
};

// The coupon form of the checkout: the toggle opens it, a code is applied; resolves when the code shows as
// applied, the field is marked invalid or the coupon section reports a status.
// The order summary of the checkout always renders the coupon form: missing is a failure.
const openCheckoutCoupon = async (page) => {
    if (!(await page.locator('coupon-form').count())) return false;
    if (await page.locator('coupon-form input[name="coupon_code"]').count() === 0) await page.locator('coupon-form button').first().click();
    return opened(page, () => !!document.querySelector('coupon-form input[name="coupon_code"]'));
};
const applyCheckoutCoupon = async (page, code) => {
    const came = await openCheckoutCoupon(page);
    if (came !== true) return { applied: '', invalid: false, notOpened: true };
    await page.fill('coupon-form input[name="coupon_code"]', code);
    await page.locator('coupon-form hc-button[variant="primary"] button').click();
    await page.waitForFunction(() => document.querySelector('coupon-form code') !== null
        || document.querySelector('coupon-form input[name="coupon_code"]')?.getAttribute('aria-invalid') === 'true'
        || document.querySelector('hc-section-status[section="coupon"] [data-section-status]') !== null, null, { timeout: 30000 }).catch(() => {});
    await sleep(700);
    return page.evaluate(() => ({ applied: (document.querySelector('coupon-form code')?.textContent ?? '').trim(), invalid: document.querySelector('coupon-form input[name="coupon_code"]')?.getAttribute('aria-invalid') === 'true' }));
};
const checkoutReady = async (p) => {
    const response = await p.page.goto(base + '/checkout/', { waitUntil: 'networkidle' });
    await p.page.locator('[data-hyperion-place-order] button').waitFor({ timeout: 45000 });
    await p.waitForComponents();
    return response ? response.status() : 0;
};
// Both address forms, then a press on Place Order with nothing filled in: every error of the incomplete forms shows.
const checkoutErrors = async (page) => {
    const sameAsShipping = page.locator('hc-checkbox[name="billing_same_as_shipping"] input[type="checkbox"]');
    // Space on the focused box: on a phone the pointer click waits for a box that the scrolling header keeps moving.
    if (await sameAsShipping.isChecked()) {
        await sameAsShipping.focus();
        await page.keyboard.press('Space');
    }
    const billingOpen = await page.waitForSelector('#hc-billing-firstname', { timeout: 15000 }).then(() => true).catch(() => false);
    // The control is aria-disabled until the forms are complete and still answers a press.
    await page.locator('[data-hyperion-place-order] button').click({ force: true });
    const errorsShown = await page.waitForSelector('checkout-app [aria-invalid="true"]', { timeout: 15000 }).then(() => true).catch(() => false);
    await sleep(700);
    const state = await page.evaluate(() => ({
        forms: document.querySelectorAll('checkout-app address-form').length,
        invalid: document.querySelectorAll('checkout-app [aria-invalid="true"]').length,
        focus: document.activeElement ? document.activeElement.localName + (document.activeElement.id ? '#' + document.activeElement.id : '') : '',
    }));
    return { ok: billingOpen && errorsShown && state.forms === 2, state };
};

// The lines of the cart page: item id and product link.
const cartLines = (page) => page.evaluate(() => [...document.querySelectorAll('[data-hyperion-cart-item]')].map((li) => ({
    id: li.getAttribute('data-item-id') || li.getAttribute('data-hyperion-cart-item') || '',
    href: li.querySelector('a[href]')?.getAttribute('href') ?? '',
})));
// Removes, through the confirmed remove button, every cart line that is not in `before`; resolves the ids of
// the added lines still in the cart afterwards (empty when the clean-up worked).
const removeAddedLines = async (p, before) => {
    const { page } = p;
    const added = async () => {
        await p.visit('/checkout/cart/');
        return (await cartLines(page)).map((line) => line.id).filter((id) => !before.some((b) => b.id === id));
    };
    for (const id of await added()) {
        await p.visit('/checkout/cart/');
        const button = page.locator(`[data-hyperion-cart-item][data-item-id="${id}"] [data-hyperion-cart-remove]`).first();
        if (!(await button.count())) continue;
        await button.click();
        const ok = page.locator('hyperion-confirm [data-hyperion-confirm-ok]');
        await ok.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/delete/.test(r.url()), { timeout: 20000 }).catch(() => null), ok.click().catch(() => {})]);
    }
    return added();
};

try {
    if (want('pages')) {
        for (const viewport of ['desktop', 'phone']) {
            const p = await openPage(viewport);
            for (const [name, target, expected, optional] of PAGES) {
                try {
                    const pagePath = typeof target === 'function' ? await target(p.page) : target;
                    if (!pagePath) {
                        check(`${name} [${viewport}]: the page prints the link that leads to it`, false);
                        continue;
                    }
                    const status = await p.visit(pagePath);
                    if (optional && status === 404) {
                        skip(`${name} [${viewport}] ${pagePath}`, 'the store has no such page (HTTP 404)');
                        continue;
                    }
                    await p.scan(name, pagePath, status, { expected });
                } catch (e) {
                    check(`${name} [${viewport}]: scan completed`, false, brief(e));
                }
            }
            await p.close();
        }
    }

    if (want('states')) {
        for (const viewport of ['desktop', 'phone']) {
            const p = await openPage(viewport);
            const { page } = p;
            // The search suggestions of the header, open with results.
            await scanState(p, 'search suggestions open', '/', 'search suggestions open', async () => {
                await page.click('#search-toggle');
                await page.locator('#header-search-input').pressSequentially('bag', { delay: 60 });
                return page.waitForFunction(() => [...document.querySelectorAll('#hyperion-suggest-listbox [role="option"]')].some((o) => o.checkVisibility()), null, { timeout: 15000 }).then(() => true).catch(() => false);
            });
            if (viewport === 'desktop') {
                await scanState(p, 'account menu open', '/', 'account menu open', async () => {
                    const trigger = page.locator('hyperion-dropdown[placement="bottom-end"] button[slot="trigger"]').filter({ visible: true }).first();
                    if (!(await trigger.count())) return { ok: false, detail: 'the header prints no visible account menu trigger (the theme prints it on every page from lg)' };
                    await trigger.click();
                    return opened(page, () => [...document.querySelectorAll('hyperion-dropdown[placement="bottom-end"] button[slot="trigger"]')].some((b) => b.getAttribute('aria-expanded') === 'true'));
                });
                // The footer store switcher lists every store view (the language switcher of core is the older
                // form of it); the currency switcher lists the currencies that have a rate. Each is expected when
                // the store's API names more than one.
                const SWITCHERS = [
                    ['store switcher open', 'details[id^="hyperion-store-switcher"], details[id^="hyperion-lang-switcher"]', 'store or language switcher', 'views', 'viewsWhy', 'store view', 'GraphQL availableStores'],
                    ['currency switcher open', 'details[id^="hyperion-currency-switcher"]', 'currency switcher', 'currencies', 'currenciesWhy', 'currency', 'REST directory/currency (codes with a rate)'],
                ];
                for (const [label, selector, what, countKey, whyKey, unit, source] of SWITCHERS) {
                    await scanState(p, label, '/', label, async () => {
                        const summary = page.locator(selector.split(', ').map((s) => `${s} > summary`).join(', ')).filter({ visible: true }).first();
                        if (!(await summary.count())) {
                            const facts = await storeFacts(page);
                            const reason = switcherSkipReason(what, facts[countKey], facts[whyKey], unit, source);
                            return reason || { ok: false, detail: `the page prints no ${what} while ${source} lists ${facts[countKey]} ${PLURAL[unit] ?? unit}` };
                        }
                        await summary.click();
                        return opened(page, (sel) => [...document.querySelectorAll(sel)].some((d) => d.open), selector);
                    });
                }
                // A mega menu panel when the store has a menu group, the first flyout of the category menu otherwise.
                // The listing the script scans is a child category, so its parent opens a panel on every install the
                // script can run against: a menu without one is a failure.
                await scanState(p, 'menu panel open', '/', 'menu panel open', async () => {
                    const item = await page.evaluate(() => (document.querySelector('header [data-hyperion-topmenu] > li[data-hyperion-mega-item]') ? 'header [data-hyperion-topmenu] > li[data-hyperion-mega-item]'
                        : document.querySelector('header [data-hyperion-topmenu] > li:has(> [data-hyperion-submenu])') ? 'header [data-hyperion-topmenu] > li:has(> [data-hyperion-submenu])' : ''));
                    if (!item) {
                        const items = await page.evaluate(() => document.querySelectorAll('header [data-hyperion-topmenu] > li').length);
                        return { ok: false, detail: `no item of the header menu has a panel (${items} top level items; ${CATEGORY} is a child category)` };
                    }
                    await page.locator(item).first().locator('a').first().hover();
                    // The hover intent class keeps the panel open whatever the pointer does next.
                    if (item.includes('mega-item')) await page.evaluate((sel) => document.querySelector(sel)?.classList.add('is-open'), item);
                    return opened(page, (sel) => {
                        const panel = document.querySelector(sel)?.querySelector(':scope > [data-hyperion-submenu], :scope > [data-hyperion-mega-panel]');
                        return !!panel && getComputedStyle(panel).display !== 'none' && panel.getBoundingClientRect().height > 0;
                    }, item);
                });
            } else {
                await scanState(p, 'navigation drawer open', '/', 'navigation drawer open', async () => {
                    const trigger = page.locator('hyperion-dropdown[placement="drawer"] button[slot="trigger"]').filter({ visible: true }).first();
                    if (!(await trigger.count())) return { ok: false, detail: 'the header prints no visible navigation drawer trigger (the theme prints it on every page below lg)' };
                    await trigger.click();
                    const open = await opened(page, () => document.querySelector('hyperion-dropdown[placement="drawer"]')?.hasAttribute('open'));
                    await sleep(600);
                    return open;
                });
                // The filter drawer of a listing on a phone.
                await scanState(p, 'filter drawer open', CATEGORY, 'filter drawer open', async () => {
                    await page.click('[data-hyperion-filter-open]');
                    const open = await opened(page, () => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open'));
                    await sleep(600);
                    return open;
                });
                await scanState(p, 'filter applied in the open filter drawer', CATEGORY, 'filter applied in the filter drawer', async () => {
                    await page.click('[data-hyperion-filter-open]');
                    if (!(await opened(page, () => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open')))) return false;
                    await sleep(600);
                    return applyFirstFilter(page, '#hyperion-filter-drawer');
                });
            }
            if (viewport === 'desktop') {
                await scanState(p, 'filter applied from the sidebar', CATEGORY, 'filter applied', () => applyFirstFilter(page, '#maincontent'));
            }
            // The quick add dialog with the options of a configurable product (a tap on a phone).
            try {
                const status = await p.visit(CATEGORY);
                const quick = await openQuickAdd(page, { tap: viewport === 'phone' });
                if (quick.skipped) {
                    skip(`quick add dialog open [${viewport}]`, quick.skipped);
                } else {
                    const loaded = quick.opened && await quickAddLoaded(page);
                    check(`quick add [${viewport}]: the "Choose options" link of a tile opens the dialog with the options of the product`, loaded, JSON.stringify(quick));
                    const facts = await quickAddFacts(page);
                    check(`quick add [${viewport}]: the focus is inside the open dialog`, !!facts?.focusInside, facts?.focused ?? '');
                    await p.scan('quick add dialog open', CATEGORY, status, { state: 'quick add dialog open' });
                    const closed = await closeQuickAdd(page);
                    check(`quick add [${viewport}]: Escape closes the dialog and the focus returns to the tile link`, closed.closed && closed.focusOnOpener, JSON.stringify(closed));
                }
            } catch (e) {
                check(`quick add [${viewport}]: completed`, false, brief(e));
            }
            // A refused sign-in (an address no account has): the form comes back with its error message.
            await scanState(p, 'sign-in refused', '/customer/account/login/', 'sign-in refused', async () => {
                await page.fill('input[name="login[username]"]', 'accessibility.no-such-account@example.com');
                await page.fill('input[name="login[password]"]', 'not-the-password-1A');
                await Promise.all([page.waitForURL(/customer\/account\/login/, { timeout: 20000 }).catch(() => {}), page.click('form[action*="loginPost"] button[type="submit"]')]);
                await page.waitForLoadState('networkidle').catch(() => {});
                await p.waitForComponents();
                return page.waitForFunction(() => [...document.querySelectorAll('hyperion-messages, [data-hyperion-messages]')].some((m) => (m.textContent ?? '').trim() !== '' || (m.shadowRoot?.textContent ?? '').trim() !== ''), null, { timeout: 15000 }).then(() => true).catch(() => false);
            });
            await p.close();
        }
    }

    // ---- a listing of a store view without reviews: every tile prints the first review link
    if (want('no-reviews')) {
        const p = await openPage('desktop');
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
                skip('listing without reviews', `no store view of the switcher has a listing whose products all lack reviews (${codes.join(', ') || 'no other store view'}); name one with --store=<code>`);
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
        const p = await openPage('desktop', { who: 'customer' });
        const { page } = p;
        const added = [];
        const toggleOf = (kind, productId, active) => page.locator(`[data-hyperion-tile] hyperion-list-toggle[kind="${kind}"]${productId ? `[product-id="${productId}"]` : ''}${active ? '[active]' : ':not([active])'}`).first();
        const LIST_POST = /\/(wishlist\/index\/(add|remove)|catalog\/product_compare\/(add|remove))/;
        try {
            const signedIn = await p.signIn();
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
                for (const [name, pagePath] of [['wish list', '/wishlist/'], ['compare', '/catalog/product_compare/']]) {
                    const status = await p.visit(pagePath);
                    const images = await page.evaluate(() => [...document.querySelectorAll('#maincontent img, main img')].filter((img) => img.checkVisibility()).length);
                    check(`${name} (customer) ${pagePath}: the page lists products with their images`, images > 0, `${images} images`);
                    await p.scan(name, pagePath, status, { state: 'one product listed' });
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
                    console.log(`NOTE  customer lists: could not remove ${added.map(([k, id]) => `${k} ${id}`).join(', ')} again: ${brief(e)}`);
                }
            }
            await p.close();
        }
    }

    // ---- the cart of a guest: the toast, the open mini-cart, the cart page and its coupon form
    if (want('cart')) {
        for (const viewport of ['desktop', 'phone']) {
            const p = await openPage(viewport);
            const { page } = p;
            try {
                // The toast after Add to Cart; the pointer rests on it, which holds it open while axe runs.
                p.pageErrors.length = 0;
                await p.addToCart(CHECKOUT_PRODUCT);
                const toast = await opened(page, () => {
                    const t = document.querySelector('#hyperion-notification');
                    return !!t && !t.hidden && (t.textContent ?? '').trim() !== '';
                });
                check(`cart [${viewport}]: Add to Cart shows the toast`, toast);
                if (toast) {
                    await page.hover('#hyperion-notification').catch(() => {});
                    await p.scan('toast after Add to Cart', CHECKOUT_PRODUCT, 200, { state: 'toast after Add to Cart' });
                    check(`cart [${viewport}]: the toast was still shown when axe finished`, await page.evaluate(() => !document.querySelector('#hyperion-notification')?.hidden));
                }
                await page.mouse.move(1, 1);
                await scanState(p, 'mini-cart open', '/', 'mini-cart open', async () => {
                    await page.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel());
                    const rendered = await page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-item]'), null, { timeout: 20000 }).then(() => true).catch(() => false);
                    await sleep(600);
                    return { ok: rendered, detail: rendered ? '' : 'the open drawer shows no line of the product the run added' };
                });
                const status = await p.visit('/checkout/cart/');
                await p.scan('cart', '/checkout/cart/', status, { state: 'one item' });
                await scanState(p, 'cart, coupon form open', '/checkout/cart/', 'coupon form open', () => openCartCoupon(page));
                {
                    const refused = await submitCartCoupon(p, REFUSED_CODE);
                    if (refused.notOpened) check(`cart [${viewport}]: the coupon form opens for a refused code`, false, refused.notOpened);
                    else {
                        check(`cart [${viewport}]: a code no rule knows is refused`, refused.applied === '' && refused.attempted !== '', JSON.stringify(refused));
                        await p.scan('cart, coupon refused', '/checkout/cart/', 200, { state: 'coupon refused' });
                    }
                }
                if (viewport === 'desktop') {
                    // An applied coupon (the product of its rule joins the cart), then canceled again.
                    await p.addToCart(COUPON_PRODUCT);
                    await p.visit('/checkout/cart/');
                    const applied = await submitCartCoupon(p, COUPON_CODE);
                    if (applied.notOpened) check(`cart [${viewport}]: the coupon form opens for the code ${COUPON_CODE}`, false, applied.notOpened);
                    else {
                        check(`cart [${viewport}]: the coupon ${COUPON_CODE} is applied`, applied.applied.toUpperCase() === COUPON_CODE.toUpperCase(), JSON.stringify(applied));
                        await p.scan('cart, coupon applied', '/checkout/cart/', 200, { state: 'coupon applied' });
                    }
                    // The remove confirmation of a line, canceled.
                    await scanState(p, 'cart, remove confirmation open', '/checkout/cart/', 'remove confirmation open', async () => {
                        const remove = page.locator('#hyperion-cart-form button[hx-confirm], [data-hyperion-cart-item] button[hx-confirm]').filter({ visible: true }).first();
                        if (!(await remove.count())) return { ok: false, detail: 'no visible cart line carries a remove button with a confirmation' };
                        await remove.click();
                        return opened(page, () => !!document.querySelector('hyperion-confirm dialog[open]'));
                    });
                    await page.click('hyperion-confirm [data-hyperion-confirm-cancel]').catch(() => {});
                }
            } catch (e) {
                check(`cart [${viewport}]: completed`, false, brief(e));
            }
            await p.close();
        }
    }

    // ---- the checkout, with a product in the cart
    if (want('checkout')) {
        for (const viewport of ['desktop', 'phone']) {
            const p = await openPage(viewport);
            const { page } = p;
            try {
                await p.addToCart(CHECKOUT_PRODUCT);
                if (viewport === 'desktop') await p.addToCart(COUPON_PRODUCT);
                p.pageErrors.length = 0;
                const status = await checkoutReady(p);
                await p.scan('checkout', '/checkout/', status, { strict: CHECKOUT_STRICT });
                if (viewport === 'desktop') {
                    const open = await openCheckoutCoupon(page);
                    // The coupon scans need the form.
                    if (check(`checkout [${viewport}]: the order summary prints the coupon form and its toggle opens it`, open, open ? '' : `${await page.locator('coupon-form').count()} coupon-form elements`)) {
                        await p.scan('checkout, coupon form open', '/checkout/', status, { state: 'coupon form open', strict: CHECKOUT_STRICT });
                        const refused = await applyCheckoutCoupon(page, REFUSED_CODE);
                        check(`checkout [${viewport}]: a code no rule knows is refused at the field`, refused.invalid && refused.applied === '', JSON.stringify(refused));
                        await p.scan('checkout, coupon refused', '/checkout/', status, { state: 'coupon refused', strict: CHECKOUT_STRICT });
                        const applied = await applyCheckoutCoupon(page, COUPON_CODE);
                        check(`checkout [${viewport}]: the coupon ${COUPON_CODE} is applied`, applied.applied.toUpperCase() === COUPON_CODE.toUpperCase(), JSON.stringify(applied));
                        if (applied.applied) await p.scan('checkout, coupon applied', '/checkout/', status, { state: 'coupon applied', strict: CHECKOUT_STRICT });
                    }
                }
                p.pageErrors.length = 0;
                const errors = await checkoutErrors(page);
                check(`checkout [${viewport}] /checkout/: the billing address form opens next to the shipping one and a press on Place Order shows the errors of the incomplete forms`, errors.ok, JSON.stringify(errors.state));
                await p.scan('checkout, both address forms and the errors of an early press', '/checkout/', status, { state: 'errors of an early press', strict: CHECKOUT_STRICT });
            } catch (e) {
                check(`checkout [${viewport}]: scans completed`, false, brief(e));
            }
            await p.close();
        }
    }

    // ---- the account of the sample customer; then one order and its success page
    if (want('customer')) {
        for (const viewport of ['desktop', 'phone']) {
            const p = await openPage(viewport, { who: 'customer' });
            const { page } = p;
            try {
                const signedIn = await p.signIn();
                check(`customer [${viewport}]: the sample customer is signed in`, signedIn, page.url().replace(base, ''));
                if (signedIn) {
                    for (const [name, pagePath] of [['dashboard', '/customer/account/'], ['address book', '/customer/address/'], ['new address form', '/customer/address/new/'], ['orders', '/sales/order/history/']]) {
                        const status = await p.visit(pagePath);
                        await p.scan(name, pagePath, status);
                    }
                    const orderView = await page.evaluate(() => document.querySelector('a[href*="/sales/order/view/order_id/"]')?.href ?? '');
                    if (!orderView) skip(`order view [${viewport}]`, 'the customer has no order');
                    else {
                        const status = await p.visit(orderView);
                        await p.scan('order view', orderView, status);
                    }
                    if (viewport === 'desktop') {
                        // The checkout with the saved address is scanned on every run. The order takes every line
                        // of the cart, so it is placed only when the cart held nothing before the run's own add.
                        // The product is not added again when the cart already holds it (that would change the
                        // quantity of a line the run does not own); a line the run added and no order took is
                        // removed in the `finally`.
                        await p.visit('/checkout/cart/');
                        const before = await cartLines(page);
                        const holdsProduct = before.some((line) => line.href.includes(CHECKOUT_PRODUCT));
                        const hold = skipOrder ? '--skip-order: the run stops before the payment method is chosen'
                            : before.length ? `the customer's cart already held ${before.length} line(s) before the run; an order would buy them too: empty that cart to run the order` : '';
                        let placed = false;
                        try {
                            if (!holdsProduct) await p.addToCart(CHECKOUT_PRODUCT);
                            p.pageErrors.length = 0;
                            const status = await checkoutReady(p);
                            const rates = await page.waitForSelector('shipping-method-row', { timeout: 40000 }).then(() => true).catch(() => false);
                            check('customer checkout: rates for the saved address', rates);
                            await page.waitForSelector('payment-method-row', { timeout: 40000 }).catch(() => {});
                            await p.scan('checkout', '/checkout/', status, { state: 'saved address', strict: CHECKOUT_STRICT });
                            if (hold) skip('customer checkout: the order with check / money order and its success page', hold);
                            else {
                                const pay = page.locator('#hc-pay-checkmo');
                                if (await pay.count()) await pay.click();
                                await sleep(1500);
                                await page.locator('[data-hyperion-place-order] button').click().catch(() => {});
                                await page.waitForURL((url) => url.toString().includes('success'), { timeout: 45000 }).catch(() => {});
                                placed = page.url().includes('success');
                                check('customer checkout: the order is placed with check / money order', placed, page.url().replace(base, ''));
                                if (placed) {
                                    p.pageErrors.length = 0;
                                    await page.waitForLoadState('networkidle').catch(() => {});
                                    await p.waitForComponents();
                                    await p.scan('success page', '/checkout/onepage/success/', 200, { state: 'after an order' });
                                }
                            }
                        } finally {
                            if (!placed && !holdsProduct) {
                                const left = await removeAddedLines(p, before).catch((e) => ({ error: brief(e) }));
                                check('customer checkout: the line the run added is removed again', Array.isArray(left) && left.length === 0, JSON.stringify(left));
                            }
                        }
                    }
                }
            } catch (e) {
                check(`customer [${viewport}]: completed`, false, brief(e));
            }
            await p.close();
        }
    }

    // ---- every other store view of the switcher: home, listing, product and the checkout (desktop)
    if (want('store-views')) {
        const probe = await openPage('desktop');
        let links = [];
        try {
            await probe.visit('/');
            links = await probe.page.evaluate(() => [...new Map([...document.querySelectorAll('[id^="hyperion-store-switcher"] a[href]:not([aria-current]), [id^="hyperion-lang-switcher"] a[href]:not([aria-current])')]
                .map((a) => [(a.getAttribute('href').match(/___store(?:=|\/)([A-Za-z0-9_]+)/) ?? [])[1] ?? '', a.href]).filter(([code]) => code !== ''))]);
        } catch (e) {
            check('store views: the switcher links were read', false, brief(e));
        }
        const defaultLang = await probe.page.evaluate(() => document.documentElement.lang).catch(() => '');
        if (!links.length) {
            // The store's API tells one store view (SKIP) from a switcher that went missing (FAIL).
            const facts = await storeFacts(probe.page);
            const reason = switcherSkipReason('store or language switcher', facts.views, facts.viewsWhy, 'store view', 'GraphQL availableStores');
            if (reason) skip('store views', reason);
            else check('store views: the page prints the store switcher with a link to every other store view', false, `GraphQL availableStores lists ${facts.views} store views`);
        }
        await probe.close();
        for (const [code, href] of links) {
            const p = await openPage('desktop', { store: code });
            const { page } = p;
            try {
                // The switcher link lands on the home page of the view: its address is the base of the view
                // (with the store code in it, or the plain base with the store cookie).
                const status = await p.visit(href);
                const viewBase = page.url().replace(/[?#].*$/, '').replace(/\/$/, '');
                const lang = await page.evaluate(() => document.documentElement.lang);
                check(`store view ${code}: the switcher link leads to the home page of the view`, status === 200 && viewBase.startsWith(base), `${page.url()} lang ${lang} (default ${defaultLang})`);
                await p.scan('home', viewBase + '/', status);
                for (const [name, pagePath] of [['listing', CATEGORY], ['product', u('/joust-duffle-bag.html')]]) {
                    const s = await p.visit(viewBase + pagePath);
                    await p.scan(name, viewBase + pagePath, s);
                }
                await p.addToCart(viewBase + u('/joust-duffle-bag.html'));
                p.pageErrors.length = 0;
                const response = await page.goto(viewBase + '/checkout/', { waitUntil: 'networkidle' });
                await page.locator('[data-hyperion-place-order] button').waitFor({ timeout: 45000 });
                await p.waitForComponents();
                await p.scan('checkout', viewBase + '/checkout/', response ? response.status() : 0, { strict: CHECKOUT_STRICT });
            } catch (e) {
                check(`store view ${code}: completed`, false, brief(e));
            }
            await p.close();
        }
    }

    // ---- forced colors: axe, then what it cannot judge
    if (want('forced-colors')) {
        const p = await openPage('desktop', { extra: { forcedColors: 'active' } });
        const { page } = p;
        for (const [name, pagePath] of [['home', '/'], ['category', CATEGORY], ['product', CONFIGURABLE], ['cart', '/checkout/cart/']]) {
            const status = await p.visit(pagePath);
            // In forced colors the system colors replace the author colors that axe's contrast rule reads.
            await p.scan(name, pagePath, status, { disabled: ['color-contrast'] });
            // The option picker of the product page renders its chips after its chunk and config arrive.
            if (name === 'product') {
                await page.waitForFunction(() => (document.querySelector('hyperion-swatches[form-id="product_addtocart_form"]')?.shadowRoot
                    ?.querySelectorAll('.color-chip[data-chip-color]').length ?? 0) > 1, null, { timeout: 15000 }).catch(() => {});
            }
            const facts = await page.evaluate(() => {
                const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
                // The color chips of the product page's option picker (its shadow root): the chip span carries the
                // option color in `data-chip-color` and the component writes it through the CSSOM.
                const host = document.querySelector('hyperion-swatches[form-id="product_addtocart_form"]');
                const chips = host?.shadowRoot ? [...host.shadowRoot.querySelectorAll('.color-chip[data-chip-color]')].filter(visible).map((c) => getComputedStyle(c).backgroundColor) : [];
                // The color dots of the tiles; an image dot draws an <img>, not a background color.
                const allDots = [...document.querySelectorAll('a[data-hyperion-tile-color]')].filter(visible);
                const dots = allDots.filter((a) => !a.querySelector('img')).map((a) => getComputedStyle(a).backgroundColor);
                const edgeless = [...document.querySelectorAll('.btn-primary, [data-hyperion-atc]')].filter(visible).filter((b) => {
                    const s = getComputedStyle(b);
                    return parseFloat(s.borderTopWidth) === 0 && (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0);
                }).map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30));
                return {
                    picker: !!host, defined: !!host && !!customElements.get('hyperion-swatches'), chips: chips.length, chipColors: [...new Set(chips)],
                    dots: dots.length, imageDots: allDots.length - dots.length, dotColors: new Set(dots).size,
                    quickAdd: !!document.querySelector('hyperion-quick-add'), tiles: document.querySelectorAll('[data-hyperion-tile]').length, edgeless,
                };
            });
            // The configurable product the script picks has a color attribute drawn as color swatches: the check
            // always runs there, and fewer than two chips is a failure.
            if (name === 'product') {
                check(`forced colors (${name}): the color swatches of the configurable product keep distinct backgrounds`, facts.chips >= 2 && facts.chipColors.length > 1,
                    JSON.stringify({ picker: facts.picker, defined: facts.defined, chips: facts.chips, colors: facts.chipColors.slice(0, 6) }));
            }
            // Tiles print color dots while the quick add is on (the option pickers otherwise), for products with a
            // color swatch: on the listing a missing dot is SKIP with the reason.
            if (facts.dots > 1) check(`forced colors (${name}): the color dots of the tiles keep distinct backgrounds`, facts.dotColors > 1, JSON.stringify({ dots: facts.dots, colors: facts.dotColors }));
            else if (name === 'category') {
                skip(`forced colors (${name}): the color dots of the tiles keep distinct backgrounds`,
                    `${facts.dots} color dot(s) and ${facts.imageDots} image dot(s) on ${facts.tiles} tiles; ${facts.quickAdd ? 'the quick add is on: no visible tile shows two color swatches' : 'the quick add is off, the tiles print the option pickers instead of dots'}`);
            }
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
            skip('forced colors: the quick add dialog', quick.skipped);
        } else {
            const loaded = quick.opened && await quickAddLoaded(page);
            check('forced colors (quick add): the "Choose options" link of a tile opens the dialog with the options of the product', loaded, JSON.stringify(quick));
            await p.scan('quick add dialog open', CATEGORY, status, { state: 'quick add dialog open', disabled: ['color-contrast'] });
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
        const p = await openPage('phone', { extra: { reducedMotion: 'reduce' } });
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
            skip('reduced motion (phone): the quick add dialog', quick.skipped);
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

        // The checkout: its stylesheet is its own, and its waiting states are the spinners and the pulsing rows of
        // the Lit application. The order request is held while the page is read, then refused: no order is placed.
        const c = await openPage('phone', { who: 'customer', extra: { reducedMotion: 'reduce' } });
        let before = null;
        try {
            const signedIn = await c.signIn();
            check('reduced motion (phone checkout): the sample customer is signed in', signedIn);
            await c.visit('/checkout/cart/');
            before = await cartLines(c.page);
            if (!before.some((line) => line.href.includes(CHECKOUT_PRODUCT))) await c.addToCart(CHECKOUT_PRODUCT);
            await checkoutReady(c);
            await c.page.waitForSelector('shipping-method-row', { timeout: 40000 });
            await c.page.waitForSelector('#hc-pay-checkmo', { timeout: 40000 });
            await c.page.locator('#hc-pay-checkmo').click();
            await sleep(1500);
            let release;
            const held = new Promise((resolve) => { release = resolve; });
            const isOrder = (url) => /\/payment-information(?:\?|$)/.test(url.href);
            const refuse = async (route) => {
                if (route.request().method() !== 'POST') return route.fallback();
                await held;
                return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: 'The order was refused.' }) });
            };
            await c.page.route(isOrder, refuse);
            await c.page.locator('[data-hyperion-place-order] button').click();
            const shown = await c.page.waitForSelector('[data-loading-overlay] .animate-spin', { timeout: 20000 }).then(() => true).catch(() => false);
            await sleep(200);
            const waiting = await c.page.evaluate(() => [...document.querySelectorAll('checkout-app .animate-spin, checkout-app .animate-pulse')]
                .filter((el) => el.checkVisibility())
                .map((el) => ({
                    el: el.closest('[data-loading-overlay]') ? 'overlay spinner' : el.classList.contains('animate-spin') ? 'spinner' : 'pulsing row',
                    running: el.getAnimations().some((animation) => animation.playState === 'running'),
                })));
            // The page behind the overlay is out of reach: the focus is on the overlay's box, and Tab finds no control
            // of the checkout, the header or the footer.
            const focusNow = () => c.page.evaluate(() => {
                const el = document.activeElement;
                if (el === null || el === document.body) return 'body';
                if (el.matches('[data-loading-overlay] [role="dialog"]')) return 'overlay';
                return `${el.localName} "${(el.textContent ?? '').trim().slice(0, 40)}"${el.closest('.page-wrapper') ? ' in the page' : ''}`;
            });
            const focusTrail = [await focusNow()];
            for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
                await c.page.keyboard.press(key);
                focusTrail.push(await focusNow());
            }
            release();
            check('order overlay (phone checkout): the focus is on its box and Tab reaches nothing of the page behind it', focusTrail[0] === 'overlay' && focusTrail.every((stop) => !stop.endsWith('in the page')), focusTrail.join(' -> '));
            check('reduced motion (phone checkout): the spinners shown while the order is sent stand still', shown && waiting.length > 0 && waiting.every((w) => !w.running), JSON.stringify({ shown, waiting }));
            await c.page.waitForSelector('[data-loading-overlay]', { state: 'detached', timeout: 20000 }).catch(() => {});
            const focusBack = await c.page.evaluate(() => document.activeElement?.closest('[data-hyperion-place-order]') !== null && document.activeElement !== document.body);
            check('order overlay (phone checkout): after the refusal the focus is back on Place Order', focusBack, await focusNow());
            await c.page.unroute(isOrder, refuse);
        } catch (e) {
            check('reduced motion (phone checkout): completed', false, brief(e));
        } finally {
            if (before) {
                const left = await removeAddedLines(c, before).catch((e) => ({ error: brief(e) }));
                check('reduced motion (phone checkout): the line the run added is removed again', Array.isArray(left) && left.length === 0, JSON.stringify(left));
            }
        }
        await c.close();
    }

    // ---- target size on a phone: 24 x 24 CSS px, or 24 px of spacing around a smaller target
    if (want('targets')) {
        const p = await openPage('phone');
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
        try {
            await p.addToCart(CHECKOUT_PRODUCT);
            for (const [name, pagePath] of [['listing', CATEGORY], ['product', CONFIGURABLE], ['cart', '/checkout/cart/']]) {
                await p.visit(pagePath);
                const found = await undersized(null);
                check(`target size (phone, ${name}): no interactive element under 24 x 24 px without 24 px of spacing`, found.targets > 0 && found.offenders.length === 0, `${found.targets} targets; ${found.offenders.slice(0, 8).join(' | ')}`);
            }
            // The drawer is judged with the line the run added: the controls of an empty drawer prove nothing
            // about the quantity stepper and the remove button of a line.
            await page.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel());
            const line = await page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-item]'), null, { timeout: 20000 }).then(() => true).catch(() => false);
            if (check('target size (phone, open mini-cart): the drawer shows the line the run added', line)) {
                await sleep(600);
                const drawer = await undersized('hyperion-mini-cart');
                check('target size (phone, open mini-cart): no control of the drawer under 24 x 24 px without 24 px of spacing', drawer.targets > 0 && drawer.offenders.length === 0, `${drawer.targets} targets; ${drawer.offenders.slice(0, 8).join(' | ')}`);
            }
        } catch (e) {
            check('target size (phone): completed', false, brief(e));
        }
        await p.close();
    }

    // ---- the text labels of the order actions, each opened by keyboard focus (signed in as the sample customer)
    if (want('tooltips')) {
        const FORCED = { forcedColors: 'active' };
        let cookies = null;
        for (const [viewport, extra] of [['desktop', {}], ['phone', {}], ['desktop', FORCED], ['phone', FORCED]]) {
            const forced = extra.forcedColors === 'active';
            const tag = `${viewport}${forced ? ', forced colors' : ''}`;
            const p = await openPage(viewport, { who: 'customer', extra });
            const { page } = p;
            try {
                if (cookies) await p.ctx.addCookies(cookies);
                else if (await p.signIn()) cookies = await p.ctx.cookies();
                else {
                    check('tooltips: the sample customer is signed in', false, page.url().replace(base, ''));
                    break;
                }
                for (const [label, pagePath] of ORDER_TOOLTIPS.pages) {
                    const status = await p.visit(pagePath);
                    const c = await page.evaluate(orderActionControls, ORDER_TOOLTIPS.table);
                    if (!c.table || c.rows === 0) {
                        skip(`tooltips ${label} [${tag}]`, 'the customer has no order in this list');
                        continue;
                    }
                    for (const kind of ORDER_TOOLTIPS.kinds) {
                        const name = `tooltips ${label} [${tag}] ${ORDER_TOOLTIPS.names[kind]}`;
                        const control = c.preferred[kind]?.selector;
                        if (!control) {
                            if (kind === 'view') check(`${name}: the list prints the View action`, false, `${c.rows} rows`);
                            else skip(name, kind === 'cancel' ? 'no order of the list can be canceled (sales/cancellation/enabled off, or no open order)' : 'no order of the list offers Reorder');
                            continue;
                        }
                        const focus = await keyboardFocus(page, control);
                        const w = await tooltipWait(page, control, 'shown', 2000);
                        const f = w.facts;
                        if (!check(`${name}: keyboard focus opens the label`, focus.focused && w.ok, `${focus.why ? focus.why + ' | ' : ''}${describeTooltip(f)}`)) continue;
                        if (forced) {
                            check(`${name}: the label keeps a visible border in forced colors`, parseFloat(f.border) >= 1 && !/\b(none|hidden)\b/.test(f.border) && (f.rgba.border?.[3] ?? 0) > 0, `border ${f.border}, color ${JSON.stringify(f.rgba.border)}`);
                        } else {
                            // The colors as painted: the label's background over what is behind the control, its text over both.
                            const behind = flattenBackgrounds(f.rgba.behind);
                            const background = flattenBackgrounds([f.rgba.background, ...f.rgba.behind]);
                            const text = flattenBackgrounds([f.rgba.text, f.rgba.background, ...f.rgba.behind]);
                            const textRatio = contrastRatio(text, background);
                            const edgeRatio = contrastRatio(background, behind);
                            check(`${name}: the label's text has 4.5:1 on its background and the label 3:1 against the row behind it`, textRatio >= 4.5 && edgeRatio >= 3,
                                `text ${textRatio}:1 (rgb ${text.join(',')} on ${background.join(',')}), label against the row ${edgeRatio}:1 (rgb ${background.join(',')} on ${behind.join(',')})`);
                        }
                        if (kind === 'view') await p.scan(`order actions, View label open (${label})`, pagePath, status, { state: 'View label open', disabled: forced ? ['color-contrast'] : [] });
                    }
                    await page.evaluate(() => document.activeElement?.blur?.());
                }
            } catch (e) {
                check(`tooltips [${tag}]: completed`, false, brief(e));
            } finally {
                await p.close();
            }
        }
    }

    // ---- the cookie notice with its two buttons (the cookie restriction mode switched on for the part)
    // The Braintree payments: the express buttons, the open rows of the checkout, the account forms. The frames of the
    // gateway are listed, never scanned.
    if (want('braintree')) {
        const missing = runConfig ? braintreeMissing(shell.sql) : 'needs the install directory';
        if (missing) skip('braintree', missing);
        else {
            try {
                for (const [configPath, value] of Object.entries(BRAINTREE_SETTINGS)) runConfig.set(configPath, value);
                shell.flushCaches();
                for (const viewport of ['desktop', 'phone']) {
                    const p = await openPage(viewport);
                    try {
                        await p.addToCart(CHECKOUT_PRODUCT);
                        for (const [placement, pagePath] of [['product', CHECKOUT_PRODUCT], ['cart', '/checkout/cart/'], ['checkout-top', '/checkout/']]) {
                            await scanState(p, `Braintree buttons, ${placement}`, pagePath, 'Braintree express buttons', async (page) => {
                                const count = await expressButtonsReady(page, placement, { touch: viewport === 'phone' });
                                return { ok: count > 0, detail: `${count} buttons` };
                            });
                        }
                        // Austria: the card, PayPal, Google Pay and the local payment methods are offered together.
                        await p.visit('/checkout/');
                        await checkoutReady(p);
                        await p.page.fill('#hc-contact-email', 'a11y.braintree@example.com');
                        for (const [field, value] of Object.entries({ firstname: 'Ada', lastname: 'Access', street_0: 'Mariahilfer Strasse 1', postcode: '1060', city: 'Wien', telephone: '015550101' })) {
                            if (field === 'firstname') await p.page.selectOption('#hc-shipping-country_id', 'AT');
                            await p.page.fill(`#hc-shipping-${field}`, value);
                        }
                        await p.page.locator('#hc-shipping-telephone').blur();
                        await p.page.waitForSelector('[id^="hc-pay-braintree"]', { timeout: 60000 });
                        await sleep(2000);
                        const rows = await p.page.evaluate(() => [...document.querySelectorAll('input[id^="hc-pay-braintree"]')].filter((i) => !i.disabled).map((i) => i.id));
                        check(`Braintree rows of the checkout [${viewport}]: offered`, rows.length > 0, rows.join(', '));
                        for (const id of rows) {
                            await p.page.check(`#${id}`);
                            await sleep(5000);
                            await p.scan(`checkout, ${id.replace('hc-pay-', '')} open`, '/checkout/', 200, { state: `${id.replace('hc-pay-', '')} open`, strict: CHECKOUT_STRICT, foreign: SDK_IDS });
                        }
                    } catch (e) {
                        check(`Braintree payments [${viewport}]: completed`, false, brief(e));
                    } finally {
                        await p.close();
                    }
                    const account = await openPage(viewport, { who: 'customer' });
                    try {
                        if (!check(`Braintree forms of the account [${viewport}]: signed in`, await account.signIn())) continue;
                        for (const mode of ['card', 'paypal']) {
                            await scanState(account, `stored payment methods, add ${mode}`, '/vault/cards/listaction/', `add ${mode} open`, (page) => openAccountForm(page, mode));
                        }
                    } finally {
                        await account.close();
                    }
                }
            } catch (e) {
                check('braintree: completed', false, brief(e));
            } finally {
                for (const configPath of Object.keys(BRAINTREE_SETTINGS)) runConfig.restore(configPath);
                shell.flushCaches();
            }
        }
    }

    if (want('consent')) {
        if (!runConfig) skip('consent', 'needs the install directory');
        else {
            try {
                await withCookieRestriction(runConfig, shell, async () => {
                    const FORCED = { forcedColors: 'active' };
                    const WEIGHT = ['height', 'padding', 'fontSize', 'fontWeight', 'backgroundColor', 'color', 'border', 'borderRadius'];
                    for (const [viewport, extra] of [['desktop', {}], ['phone', {}], ['desktop', FORCED], ['phone', FORCED]]) {
                        const forced = extra.forcedColors === 'active';
                        const tag = `${viewport}${forced ? ', forced colors' : ''}`;
                        for (const [label, pagePath] of COOKIE_NOTICE_PAGES) {
                            const name = `consent ${label} [${tag}]`;
                            // A fresh session: no consent cookie and no declined cookie.
                            const p = await openPage(viewport, { extra });
                            try {
                                const status = await p.visit(u(pagePath));
                                const { facts: f } = await noticeWait(p.page, true, 10000);
                                // The checks below are about the notice with its two buttons: without them they do not run.
                                if (!check(`${name}: the cookie notice shows with the Decline and Allow Cookies buttons, both native buttons`, f.shown && f.decline?.tag === 'button' && f.allow?.tag === 'button', describeNotice(f))) continue;
                                if (!forced) check(`${name}: the notice is a region exposed once with its name`, f.role === 'region' && f.name !== '' && f.regions === 1, `role ${f.role || 'none'}, name "${f.name}", ${f.regions} rendered region(s) with that name`);
                                if (!forced && label === 'home') {
                                    const diffs = f.allow && f.decline
                                        ? WEIGHT.filter((k) => f.allow.style[k] !== f.decline.style[k]).map((k) => `${k}: Decline ${f.decline.style[k]} / Allow Cookies ${f.allow.style[k]}`)
                                        : ['a button is missing'];
                                    check(`consent [${viewport}]: Decline and Allow Cookies have the same visual weight (height, padding, font size and weight, background, text color, border)`, diffs.length === 0, diffs.join('; '));
                                }
                                if (forced && label === 'home') {
                                    // In forced colors a filled button loses its fill, so its resting edge is a
                                    // border or an outline (_forced-colors.css draws an outline). Read at rest
                                    // (no focus, no pointer over it), then focused with the keyboard: the focus
                                    // outline must be visible and, when the resting edge is an outline too,
                                    // differ from it in width or offset.
                                    const buttons = [COOKIE_NOTICE.decline, COOKIE_NOTICE.allow].map((b) => `${COOKIE_NOTICE.notice} ${b}`);
                                    const visibleLine = (l) => !!l && l.width > 0 && l.style !== 'none' && l.style !== 'hidden';
                                    await p.page.mouse.move(0, 0);
                                    await p.page.evaluate(() => document.activeElement?.blur?.());
                                    const resting = await p.page.evaluate((list) => list.map((sel) => {
                                        const el = document.querySelector(sel);
                                        if (!el) return null;
                                        const cs = getComputedStyle(el);
                                        return {
                                            focused: el.matches(':focus'),
                                            border: { width: parseFloat(cs.borderTopWidth), style: cs.borderTopStyle, color: cs.borderTopColor },
                                            outline: { width: parseFloat(cs.outlineWidth), style: cs.outlineStyle, offset: parseFloat(cs.outlineOffset), color: cs.outlineColor },
                                        };
                                    }), buttons);
                                    const focusedLines = [];
                                    for (const sel of buttons) {
                                        const kf = await keyboardFocus(p.page, sel);
                                        focusedLines.push(kf.focused ? await p.page.evaluate(() => {
                                            const el = document.activeElement;
                                            const cs = getComputedStyle(el);
                                            return { focusVisible: el.matches(':focus-visible'), width: parseFloat(cs.outlineWidth), style: cs.outlineStyle, offset: parseFloat(cs.outlineOffset), color: cs.outlineColor };
                                        }) : { missing: kf.why || 'not focused' });
                                    }
                                    await p.page.evaluate(() => document.activeElement?.blur?.());
                                    const verdicts = buttons.map((sel, i) => {
                                        const r = resting[i];
                                        const f = focusedLines[i];
                                        const edge = !!r && !r.focused && (visibleLine(r.border) || visibleLine(r.outline));
                                        const focusVisible = !!f && !f.missing && visibleLine(f);
                                        // A resting border with a focus outline is told apart by the outline itself;
                                        // two outlines must differ in width or offset.
                                        const restingIsOutline = !!r && visibleLine(r.outline) && !visibleLine(r.border);
                                        const distinct = !restingIsOutline || (focusVisible && (f.width > r.outline.width || f.offset !== r.outline.offset));
                                        return { button: sel, edge, focusVisible, distinct, resting: r, focused: f };
                                    });
                                    check(`${name}: both buttons keep a visible edge at rest (border or outline) and a visible focus outline that differs from the resting outline`,
                                        verdicts.every((v) => v.edge && v.focusVisible && v.distinct),
                                        JSON.stringify(verdicts));
                                }
                                await p.scan(`cookie notice shown (${label})`, u(pagePath), status, { state: 'cookie notice shown', disabled: forced ? ['color-contrast'] : [] });
                            } catch (e) {
                                check(`${name}: completed`, false, brief(e));
                            } finally {
                                await p.close();
                            }
                        }
                    }
                    // Each answer in a session of its own, then the next load of the home page.
                    for (const [button, selector] of [['Decline', COOKIE_NOTICE.decline], ['Allow Cookies', COOKIE_NOTICE.allow]]) {
                        const name = `consent after ${button} [desktop]`;
                        const p = await openPage('desktop');
                        try {
                            await p.visit('/');
                            const { facts: f } = await noticeWait(p.page, true, 10000);
                            const target = p.page.locator(`${COOKIE_NOTICE.notice} ${selector}`);
                            if (!check(`${name}: the cookie notice shows with the Decline and Allow Cookies buttons`, f.shown && !!f.decline && !!f.allow && (await target.count()) > 0, describeNotice(f))) continue;
                            await target.click();
                            const gone = await noticeWait(p.page, false, 5000);
                            const status = await p.visit('/');
                            const again = await noticeWait(p.page, true, 3000);
                            check(`${name}: the notice goes and the next load of the home page shows none`, gone.ok && !again.ok, `after the press ${gone.ok ? 'gone' : 'still shown'}; next load ${again.ok ? 'shows it again' : 'shows none'}`);
                            await p.scan(`home after ${button}`, '/', status, { state: `cookie notice answered with ${button}` });
                        } catch (e) {
                            check(`${name}: completed`, false, brief(e));
                        } finally {
                            await p.close();
                        }
                    }
                });
            } catch (e) {
                check('consent: the cookie restriction mode was switched for the part and put back', false, brief(e));
            }
        }
    }
} catch (e) {
    check('script completed', false, e.message);
} finally {
    await browser.close();
    if (runConfig) {
        const notRestored = runConfig.restoreAll();
        if (notRestored.length) check('restore: settings of the run put back', false, notRestored.join(', '));
    }
}
const { stale, unjudged } = baseline.report();
for (const entry of stale) console.log(`STALE  baseline entry no longer found: ${entry.rule} ${entry.page} ${entry.target}${entry.state ? ' (' + entry.state + ')' : ''}: remove it from the file`);
if (baseline.size) console.log(`NOTE  baseline: ${known.length} known node${known.length === 1 ? '' : 's'} forgiven, ${stale.length} stale entr${stale.length === 1 ? 'y' : 'ies'}, ${unjudged} entr${unjudged === 1 ? 'y' : 'ies'} on pages this run did not scan`);
if (dumpFile) {
    writeFileSync(dumpFile, JSON.stringify(dump, null, 2));
    console.log(`violations written to ${dumpFile}`);
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
const skipped = results.filter((r) => r.skipped).length;
// `total` = passed + skipped + failed.
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length - skipped, skipped, failed, warnings: warnings.length, known: known.length, stale: stale.length, scans: scans.count, pages: scans.pages.size, states: scans.states.size, seconds: Math.round((Date.now() - started) / 1000) }, null, 2));
process.exit(failed.length ? 1 : 0);
