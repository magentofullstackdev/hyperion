// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Deterministic screenshots of the storefront and a pixel comparison of two
// sets of them. A change that must not alter the rendering (a refactoring of
// class names or CSS properties) is captured before and after, and every pair
// must differ by 0 pixels.
//
// Capture: a fixed list of pages and states (home, listings, product types,
// cart with one item, customer pages, the 404, the open mini-cart, the open
// navigation drawer, the open filter drawer of a listing on a phone, the
// open mega menu panel and the quick add dialog opened from the first tile
// that offers it, plus the account dashboard
// and an order view of the Luma sample customer) on four viewports, one full
// page and one fold (viewport) screenshot each, named
// `<page>-<viewport>.png` and `<page>-<viewport>-fold.png`. Every page opens
// in a fresh browser context (no toast, message or history of an earlier step
// leaks into it), with reduced motion, animations and transitions zeroed, the
// autoplay of sliders and carousels stopped, the caret hidden, fonts ready,
// lazy images loaded and decoded, device scale factor 1, a fixed locale and
// time zone, and requests to other hosts aborted (third party widgets render
// differently on every load). The signed in pass empties the customer's cart,
// wish list and compare list first (it leaves them empty); text that still
// changes between runs is masked. The signed in pages need the customer login
// reCAPTCHA relaxed on a store that has reCAPTCHA keys.
//
// Compare: the PNG files of two directories are paired by name and decoded
// in the browser (canvas pixels, no image library); one line per pair with
// the number of differing pixels, a summary, exit 1 when a pair is missing,
// has another size or differs by more than the limit. A crop of each
// differing pair with the differing pixels painted red goes to the diff
// directory.
//
// node e2e/pw-snapshot.mjs <baseUrl> <outDir> [--only=<page,...>] [--viewports=<WxH,...>]
//     [--customer=<email>:<password>] [--order-id=<id>] [--allow-host=<host,...>]
// node e2e/pw-snapshot.mjs --compare <dirA> <dirB> [--max-diff 0] [--diff-dir <dir>]
//   --only        page ids of the list below (default: all of them)
//   --viewports   a subset of 1440x900, 820x1180, 390x844, 320x640
//   --customer    the signed in customer (default: the Luma sample customer)
//   --order-id    the order the order view shows (default: the customer's
//                 first order, read from the last page of the order history)
//   --allow-host  other hosts the pages may load from (a static content CDN)
//   --max-diff    differing pixels a pair may have (default 0)
//   --diff-dir    where the diff crops go (default: <dirB>/diff)
// Exit 0 when everything passed, 1 on a failure, 2 on bad arguments.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { componentState, waitForEagerComponents } from './lib/page-probes.mjs';
import { QUICK_ADD_LINK, openQuickAddFromTile, quickAddLoaded } from './lib/quick-add.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const script = process.argv[1].split('/').pop();
const USAGE = [
    `usage: node ${script} <baseUrl> <outDir> [--only=<page,...>] [--viewports=<WxH,...>] [--customer=<email>:<password>] [--order-id=<id>] [--allow-host=<host,...>]`,
    `       node ${script} --compare <dirA> <dirB> [--max-diff 0] [--diff-dir <dir>]`,
].join('\n');
const badArguments = (message) => {
    if (message) console.error(message);
    console.error(USAGE);
    process.exit(2);
};

// ------------------------------------------------------------------ arguments
const args = process.argv.slice(2);
const VALUE_FLAGS = ['--only', '--viewports', '--customer', '--order-id', '--allow-host', '--max-diff', '--diff-dir'];
const valueOf = (flag) => {
    const inline = args.find((a) => a.startsWith(flag + '='));
    if (inline) return inline.slice(flag.length + 1);
    const i = args.indexOf(flag);
    if (i < 0) return undefined;
    if (i + 1 >= args.length || args[i + 1].startsWith('--')) badArguments(`${flag} needs a value`);
    return args[i + 1];
};
const positional = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
const known = ['--compare', ...VALUE_FLAGS];
const unknownFlag = args.find((a) => a.startsWith('--') && !known.includes(a.split('=')[0]));
if (unknownFlag) badArguments(`unknown option ${unknownFlag}`);

const LG = 1024;
const MD = 768;
const VIEWPORTS = [
    { name: '1440x900', width: 1440, height: 900 },
    { name: '820x1180', width: 820, height: 1180 },
    { name: '390x844', width: 390, height: 844 },
    { name: '320x640', width: 320, height: 640 },
];

if (args.includes('--compare')) {
    await runCompare();
} else {
    await runCapture();
}

// ------------------------------------------------------------------ capture
async function runCapture() {
    const base = (positional[0] ?? '').replace(/\/$/, '');
    const outArg = positional[1];
    if (!/^https?:\/\//.test(base) || !outArg || positional.length > 2) badArguments();
    const outDir = path.resolve(outArg);
    if (existsSync(outDir) && (!statSync(outDir).isDirectory() || readdirSync(outDir).length > 0)) {
        badArguments(`${outDir} must be a new or empty directory (an older capture would pair with the next one)`);
    }
    const maxDiffGiven = valueOf('--max-diff') !== undefined || valueOf('--diff-dir') !== undefined;
    if (maxDiffGiven) badArguments('--max-diff and --diff-dir belong to --compare');

    const customerArg = valueOf('--customer');
    if (customerArg !== undefined && !/^[^:]+:.+$/.test(customerArg)) badArguments('--customer takes <email>:<password>');
    const CUSTOMER = customerArg
        ? { email: customerArg.slice(0, customerArg.indexOf(':')), password: customerArg.slice(customerArg.indexOf(':') + 1) }
        : { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };
    const orderIdArg = valueOf('--order-id');
    if (orderIdArg !== undefined && !/^\d+$/.test(orderIdArg)) badArguments('--order-id takes a number');
    const viewportArg = valueOf('--viewports');
    const viewports = viewportArg ? viewportArg.split(',').map((v) => v.trim()).filter(Boolean) : VIEWPORTS.map((v) => v.name);
    const unknownViewport = viewports.filter((v) => !VIEWPORTS.some((k) => k.name === v));
    if (unknownViewport.length || viewports.length === 0) badArguments(`--viewports takes: ${VIEWPORTS.map((v) => v.name).join(', ')}`);
    const allowedHosts = new Set([new URL(base).host, ...(valueOf('--allow-host') ?? '').split(',').map((h) => h.trim()).filter(Boolean)]);

    const u = makeUrl(await resolveUrlSuffix(base));
    // The simple product put in the cart, quantity 1, for the cart page and the open mini-cart.
    const CART_PRODUCT = u('/fusion-backpack.html');
    const CART_COUNT = '#hyperion-mini-cart-count';

    // Masks of every page: third party payment widgets (their requests are aborted, the box they
    // keep depends on how far the attempt got).
    const MASK_ALWAYS = ['hyperion-express-slot', 'hyperion-paypal-message'];
    // The customer's cart, wish list and compare list are emptied after the sign in, so the header
    // counters and the account sidebars show the same empty state on every run. What cannot be
    // pinned: the text of the dashboard's recent orders (the newest orders of the customer) is masked,
    // the "Recently Ordered" sidebar (products of the newest orders, its height follows their names)
    // is taken out of the page.
    const MASK_CUSTOMER = ['section[aria-labelledby="hyperion-dashboard-recent-orders-heading"] span.text-sm'];
    const CUSTOMER_STYLE = '[data-hyperion-reorder-sidebar] { display: none !important; }';

    /**
     * The page list. `path` is the URL path (a function when it needs a value found during the run),
     * `status` the expected status of the document, `cart` adds the cart product first, `state` opens
     * an element after the load, `signedIn` runs with the customer's session, `when` limits an entry
     * to the viewports where the state exists (with the reason printed on the skip line).
     */
    const PAGES = [
        { id: 'home', path: '/' },
        { id: 'category-grid', path: u('/women/tops-women.html') },
        { id: 'category-list', path: u('/women/tops-women.html?product_list_mode=list') },
        { id: 'search', path: '/catalogsearch/result/?q=jacket' },
        { id: 'product-simple', path: u('/push-it-messenger-bag.html') },
        { id: 'product-configurable', path: u('/radiant-tee.html') },
        { id: 'product-bundle', path: u('/sprite-yoga-companion-kit.html') },
        { id: 'cart', path: '/checkout/cart/', cart: true },
        { id: 'login', path: '/customer/account/login/' },
        { id: 'register', path: '/customer/account/create/' },
        { id: 'contact', path: '/contact/' },
        { id: 'cms', path: '/about-us' },
        { id: 'not-found', path: '/no-such-page-for-snapshots', status: 404 },
        { id: 'minicart-open', path: '/', cart: true, state: 'minicart' },
        { id: 'drawer-open', path: '/', state: 'drawer', when: (vp) => vp.width < LG, reason: 'the navigation drawer exists below 1024px only' },
        { id: 'filter-drawer-open', path: u('/women/tops-women.html'), state: 'filters', when: (vp) => vp.width < MD, reason: 'the filter drawer exists below 768px only' },
        { id: 'mega-open', path: '/', state: 'mega', when: (vp) => vp.width >= LG, reason: 'the desktop menu panels exist from 1024px only' },
        { id: 'quick-add-open', path: u('/women/tops-women.html'), state: 'quickadd' },
        { id: 'account-dashboard', path: '/customer/account/', signedIn: true },
        { id: 'order-view', path: (run) => `/sales/order/view/order_id/${run.orderId}/`, signedIn: true, needsOrder: true },
    ];
    const onlyArg = valueOf('--only');
    const only = onlyArg ? onlyArg.split(',').map((p) => p.trim()).filter(Boolean) : PAGES.map((p) => p.id);
    const unknownPage = only.filter((id) => !PAGES.some((p) => p.id === id));
    if (unknownPage.length || only.length === 0) badArguments(`--only takes: ${PAGES.map((p) => p.id).join(', ')}`);

    // Zeroes every animation and transition (finite animations end in their final state), hides the
    // caret, turns smooth scrolling off. Applied to the document by an init script and again by the
    // screenshot call, which also reaches the shadow roots.
    const FREEZE_CSS = [
        '*, *::before, *::after, ::backdrop {',
        '  animation-duration: 0s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important;',
        '  transition-duration: 0s !important; transition-delay: 0s !important;',
        '  caret-color: transparent !important; scroll-behavior: auto !important;',
        '}',
    ].join('\n');
    // Runs before any page script: the only repeating timers of the storefront are the autoplay of
    // <hyperion-slider> and <hyperion-carousel>, so an interval of a second or more never starts and
    // every slider stays on its first slide. The id returned is one no real timer has.
    const freezeInit = (css) => {
        const nativeSetInterval = window.setInterval.bind(window);
        window.setInterval = (handler, timeout, ...rest) => (Number(timeout) >= 1000 ? -1 : nativeSetInterval(handler, timeout, ...rest));
        const addStyle = () => {
            const style = document.createElement('style');
            style.setAttribute('data-snapshot-freeze', '');
            style.textContent = css;
            (document.head || document.documentElement).appendChild(style);
        };
        if (document.documentElement) addStyle();
        else document.addEventListener('readystatechange', addStyle, { once: true });
    };

    const results = [];
    const check = (name, ok, detail = '') => {
        results.push({ name, ok: !!ok });
        console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 300) : ''}`);
        return !!ok;
    };
    const run = { orderId: orderIdArg ?? null, menuPanel: null, files: [], skipped: [] };

    // Rasterization in one pass on the CPU: partial and GPU rasterization anti-alias the edges of
    // rounded borders a little differently from one run to the next.
    const launchArgs = ['--force-color-profile=srgb', '--font-render-hinting=none', '--disable-gpu', '--disable-gpu-rasterization',
        '--disable-partial-raster', '--disable-skia-runtime-opts', '--disable-checker-imaging', '--run-all-compositor-stages-before-draw'];
    if (process.env.PW_HOST_RESOLVER) launchArgs.push(`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`);
    const browser = await chromium.launch({ headless: true, args: launchArgs });
    const contextOptions = (vp) => ({
        ignoreHTTPSErrors: true,
        viewport: { width: vp.width, height: vp.height },
        screen: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        isMobile: false,
        hasTouch: false,
        locale: 'en-US',
        timezoneId: 'UTC',
        colorScheme: 'light',
        reducedMotion: 'reduce',
        forcedColors: 'none',
    });

    /** A fresh context for one capture: frozen motion, other hosts aborted, problems and requests tracked. */
    const newCaptureContext = async (vp, storageState) => {
        const ctx = await browser.newContext({ ...contextOptions(vp), ...(storageState ? { storageState } : {}) });
        await ctx.addInitScript(freezeInit, FREEZE_CSS);
        await ctx.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (!/^https?:$/.test(url.protocol) || allowedHosts.has(url.host)) return route.continue();
            return route.abort('blockedbyclient');
        });
        const page = await ctx.newPage();
        const problems = [];
        let inflight = 0;
        let lastActivity = Date.now();
        page.on('pageerror', (e) => problems.push(`page error on ${page.url().replace(base, '')}: ${String(e.message).slice(0, 160)}`));
        page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 120)}`); });
        page.on('request', () => { inflight++; lastActivity = Date.now(); });
        const done = () => { inflight = Math.max(0, inflight - 1); lastActivity = Date.now(); };
        page.on('requestfinished', done);
        page.on('requestfailed', done);
        /** Resolves true when no request ran for `quiet` ms, counted from this call at the earliest. */
        const quiet = async (quietMs = 1000, timeout = 30000) => {
            const start = Date.now();
            while (Date.now() - start < timeout) {
                if (inflight === 0 && Date.now() - Math.max(lastActivity, start) >= quietMs) return true;
                await sleep(100);
            }
            return false;
        };
        return { ctx, page, problems, quiet };
    };

    /**
     * Brings a loaded page to a still state: network quiet, every <hyperion-*> element defined and
     * rendered, lazy images switched to eager and decoded (in shadow roots too), fonts ready, two
     * frames painted. Returns the reasons it could not.
     */
    const settle = async (page, quiet) => {
        const issues = [];
        if (!(await quiet(1000))) issues.push('the network never went quiet');
        // The elements that load on intent (lib/page-probes.mjs) stay undefined until their trigger is used.
        const upgraded = await waitForEagerComponents(page, 20000);
        if (!upgraded) {
            const { undefined: missing } = await componentState(page);
            issues.push(`elements never defined: ${missing.join(', ')}`);
        }
        const images = await page.evaluate(async () => {
            const roots = [document];
            for (let i = 0; i < roots.length; i++) {
                for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
            }
            const imgs = roots.flatMap((root) => [...root.querySelectorAll('img')]);
            for (const img of imgs) if (img.loading === 'lazy') img.loading = 'eager';
            const decoded = Promise.all(imgs.map((img) => img.decode().catch(() => {})));
            const limit = new Promise((resolve) => setTimeout(resolve, 20000));
            await Promise.race([decoded, limit]);
            return { total: imgs.length, broken: imgs.filter((img) => img.complete && img.naturalWidth === 0 && img.currentSrc).map((img) => img.currentSrc).slice(0, 3) };
        });
        if (images.broken.length) console.log(`NOTE  images that did not load (they render the same broken box every run): ${images.broken.join(' ')}`);
        if (!(await quiet(500))) issues.push('the network never went quiet after the images loaded');
        await page.evaluate(async () => {
            const roots = [document];
            for (let i = 0; i < roots.length; i++) {
                for (const el of roots[i].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
            }
            const pending = roots.flatMap((root) => [...root.querySelectorAll('*')]).filter((el) => el.updateComplete instanceof Promise).map((el) => el.updateComplete);
            await Promise.all(pending);
            await document.fonts.ready;
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        });
        return issues;
    };

    /** Adds the cart product, quantity 1, in the context's own fresh quote. */
    const addCartProduct = async (page, quiet) => {
        await page.goto(base + CART_PRODUCT, { waitUntil: 'load' });
        await quiet(800);
        const qty = page.locator('#product_addtocart_form input[name="qty"]');
        if (await qty.isVisible().catch(() => false)) await qty.fill('1');
        const [response] = await Promise.all([
            page.waitForResponse((r) => /\/checkout\/cart\/add/.test(r.url()), { timeout: 30000 }).catch(() => null),
            page.click('#product_addtocart_form button[type="submit"]'),
        ]);
        await quiet(800);
        return response !== null && response.status() < 400;
    };

    /** Opens the state an entry names; returns a reason when it could not. */
    const openState = async (entry, page, quiet) => {
        if (entry.state === 'minicart') {
            await page.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel());
            const rendered = await page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-item]'), null, { timeout: 20000 }).then(() => true).catch(() => false);
            await quiet(800);
            return rendered ? null : 'the mini-cart opened without its item';
        }
        if (entry.state === 'drawer') {
            await page.click('hyperion-dropdown[placement="drawer"] button[slot="trigger"]');
            const open = await page.waitForFunction(() => document.querySelector('hyperion-dropdown[placement="drawer"]')?.hasAttribute('open'), null, { timeout: 10000 }).then(() => true).catch(() => false);
            await quiet(500);
            return open ? null : 'the navigation drawer did not open';
        }
        if (entry.state === 'filters') {
            await page.click('[data-hyperion-filter-open]');
            const open = await page.waitForFunction(() => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open'), null, { timeout: 10000 }).then(() => true).catch(() => false);
            await quiet(500);
            return open ? null : 'the filter drawer did not open';
        }
        if (entry.state === 'mega') {
            // A mega menu panel when the store has a menu group, the first flyout of the category menu otherwise.
            const kind = await page.evaluate(() => (document.querySelector('header [data-hyperion-topmenu] > li[data-hyperion-mega-item]') ? 'mega'
                : document.querySelector('header [data-hyperion-topmenu] > li:has(> [data-hyperion-submenu])') ? 'flyout' : null));
            if (!kind) return 'the header menu has no item with a panel';
            if (run.menuPanel && run.menuPanel !== kind) return `the menu showed a ${kind} panel here and a ${run.menuPanel} panel on an earlier viewport`;
            run.menuPanel = kind;
            const item = kind === 'mega' ? 'header [data-hyperion-topmenu] > li[data-hyperion-mega-item]' : 'header [data-hyperion-topmenu] > li:has(> [data-hyperion-submenu])';
            await page.locator(item).first().locator('a').first().hover();
            // The hover intent class keeps the panel open whatever the pointer does next.
            if (kind === 'mega') await page.evaluate((sel) => document.querySelector(sel)?.classList.add('is-open'), item);
            const open = await page.waitForFunction((sel) => {
                const panel = document.querySelector(sel)?.querySelector(':scope > [data-hyperion-submenu], :scope > [data-hyperion-mega-panel]');
                return !!panel && getComputedStyle(panel).display !== 'none' && panel.getBoundingClientRect().height > 0;
            }, item, { timeout: 10000 }).then(() => true).catch(() => false);
            await quiet(500);
            return open ? null : 'the menu panel did not open';
        }
        if (entry.state === 'quickadd') {
            const productId = await page.evaluate((link) => (document.querySelector('hyperion-quick-add') ? document.querySelector(link)?.getAttribute('data-hyperion-quick-add') ?? '' : null), QUICK_ADD_LINK);
            if (productId === null) return 'the listing prints no quick add dialog (the quick add is off)';
            if (productId === '') return 'no tile of the listing carries a quick add link';
            const open = await openQuickAddFromTile(page, productId);
            const loaded = open.opened && await quickAddLoaded(page, 20000);
            await quiet(800);
            return loaded ? null : `the quick add dialog of product ${productId} did not show the product`;
        }
        return null;
    };

    /** One entry at one viewport: a fresh context, the page, its state, two screenshots. */
    const capture = async (entry, vp, storageState) => {
        const label = `${entry.id} ${vp.name}`;
        const { ctx, page, problems, quiet } = await newCaptureContext(vp, storageState);
        try {
            if (entry.cart && !check(`${label}: the cart product was added`, await addCartProduct(page, quiet), CART_PRODUCT)) return;
            // A message queued by an earlier request (the add to cart, the sign in) would show as a toast.
            await ctx.clearCookies({ name: 'mage-messages' });
            const target = typeof entry.path === 'function' ? entry.path(run) : entry.path;
            const response = await page.goto(base + target, { waitUntil: 'load', timeout: 60000 });
            const status = response?.status() ?? 0;
            check(`${label}: ${target} answers ${entry.status ?? 200}`, status === (entry.status ?? 200), `status ${status}`);
            if (entry.signedIn) {
                await page.addStyleTag({ content: CUSTOMER_STYLE });
                check(`${label}: the session is signed in`, !page.url().includes('/customer/account/login'), page.url().replace(base, ''));
            }
            const issues = await settle(page, quiet);
            if (entry.cart) {
                const count = await page.evaluate((sel) => (document.querySelector(sel)?.textContent ?? '').trim(), CART_COUNT);
                check(`${label}: the header shows one item in the cart`, count === '1', `count "${count}"`);
            }
            const stateIssue = await openState(entry, page, quiet);
            if (entry.state) check(`${label}: the ${entry.state} state is open`, stateIssue === null, stateIssue ?? '');
            if (entry.state) issues.push(...(await settle(page, quiet)));
            check(`${label}: the page came to rest (network quiet, components upgraded, images decoded)`, issues.length === 0, issues.join('; '));
            const masks = [...MASK_ALWAYS, ...(entry.signedIn ? MASK_CUSTOMER : [])].map((sel) => page.locator(sel));
            const style = entry.signedIn ? `${FREEZE_CSS}\n${CUSTOMER_STYLE}` : FREEZE_CSS;
            const options = { animations: 'disabled', caret: 'hide', scale: 'css', mask: masks, maskColor: '#ff00ff', style, timeout: 60000 };
            const fold = `${entry.id}-${vp.name}-fold.png`;
            const full = `${entry.id}-${vp.name}.png`;
            await page.screenshot({ ...options, path: path.join(outDir, fold), fullPage: false });
            await page.screenshot({ ...options, path: path.join(outDir, full), fullPage: true });
            run.files.push(fold, full);
            check(`${label}: no page error or HTTP 5xx`, problems.length === 0, problems.slice(0, 4).join(' | '));
        } catch (e) {
            check(`${label}: captured`, false, String(e?.message ?? e).split('\n')[0]);
        } finally {
            await ctx.close().catch(() => {});
        }
    };

    /**
     * Empties the signed in customer's cart, wish list and compare list through the storefront's own
     * actions, then reads the header state to confirm it. The success messages these actions queue
     * are consumed by that page load (the captures clear the message cookie).
     */
    const emptyCustomerLists = async (ctx, page) => {
        await page.goto(base + '/wishlist/', { waitUntil: 'load' });
        const formKey = (await ctx.cookies(base)).find((c) => c.name === 'form_key')?.value
            ?? await page.evaluate(() => document.querySelector('input[name="form_key"]')?.value ?? '');
        const removeUrls = await page.evaluate(() => [...document.querySelectorAll('[data-hyperion-wishlist-remove]')].map((b) => b.getAttribute('formaction')).filter(Boolean));
        for (const url of removeUrls) await page.request.post(url, { form: { form_key: formKey } });
        await page.request.post(base + '/catalog/product_compare/clear/', { form: { form_key: formKey } });
        await page.request.post(base + '/checkout/cart/updatePost/', { form: { form_key: formKey, update_cart_action: 'empty_cart' } });
        await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
        await sleep(500);
        const state = await page.evaluate(() => ({
            cart: (document.querySelector('#hyperion-mini-cart-count')?.textContent ?? '').trim(),
            wishlist: document.querySelector('#hyperion-wishlist-count')?.getAttribute('data-hyperion-wishlist-items') ?? '',
            compare: document.querySelector('#hyperion-compare-count')?.getAttribute('data-hyperion-compare-ids') ?? '',
        }));
        const empty = ['', '0'].includes(state.cart) && ['', '{}', '[]'].includes(state.wishlist) && ['', '[]'].includes(state.compare);
        if (!empty) console.log(`NOTE  header state after the clean up: ${JSON.stringify(state)}`);
        return empty;
    };

    /** Signs the customer in once and returns the session for the signed in captures. */
    const signIn = async () => {
        const ctx = await browser.newContext(contextOptions(VIEWPORTS[0]));
        const page = await ctx.newPage();
        try {
            await page.goto(base + '/customer/account/login/', { waitUntil: 'load' });
            await page.fill('#email', CUSTOMER.email);
            await page.fill('#pass', CUSTOMER.password);
            await page.click('#login-form button[type="submit"]');
            await page.waitForURL((url) => !url.toString().includes('/customer/account/login'), { timeout: 30000 }).catch(() => {});
            const signedIn = !page.url().includes('/customer/account/login');
            check(`the customer ${CUSTOMER.email} signs in`, signedIn, signedIn ? '' : 'still on the login page: is the customer login reCAPTCHA relaxed for this run?');
            if (!signedIn) return null;
            if (!run.orderId) {
                // The last page of the history holds the oldest orders: the first order never changes
                // when the customer places new ones. The pager shows a window of pages, so the
                // highest page it links to is followed until there is no higher one.
                const historyPage = async (p) => {
                    await page.goto(`${base}/sales/order/history/?limit=50&p=${p}`, { waitUntil: 'load' });
                    return page.evaluate(() => ({
                        ids: [...document.querySelectorAll('a[href*="/sales/order/view/order_id/"]')]
                            .map((a) => Number((a.getAttribute('href').match(/order_id\/(\d+)/) || [])[1])).filter((n) => n > 0),
                        last: Math.max(0, ...[...document.querySelectorAll('a[href*="/sales/order/history/"]')]
                            .map((a) => Number(new URL(a.href).searchParams.get('p') || 0))),
                    }));
                };
                let current = 1;
                let listed = await historyPage(current);
                for (let hops = 0; hops < 50 && listed.last > current; hops++) {
                    current = listed.last;
                    listed = await historyPage(current);
                }
                const { ids } = listed;
                run.orderId = ids.length ? String(Math.min(...ids)) : null;
                check('the customer has an order for the order view', run.orderId !== null, run.orderId ? `order id ${run.orderId}` : 'no order link in the order history');
            }
            check('the customer\'s cart, wish list and compare list are empty', await emptyCustomerLists(ctx, page));
            return await ctx.storageState();
        } catch (e) {
            check('the customer signs in', false, String(e?.message ?? e).split('\n')[0]);
            return null;
        } finally {
            await ctx.close().catch(() => {});
        }
    };

    mkdirSync(outDir, { recursive: true });
    try {
        const wanted = PAGES.filter((p) => only.includes(p.id));
        const session = wanted.some((p) => p.signedIn) ? await signIn() : null;
        for (const vp of VIEWPORTS.filter((v) => viewports.includes(v.name))) {
            for (const entry of wanted) {
                if (entry.when && !entry.when(vp)) {
                    console.log(`SKIP  ${entry.id} ${vp.name}  -- ${entry.reason}`);
                    run.skipped.push(`${entry.id}-${vp.name}`);
                    continue;
                }
                if (entry.signedIn && !session) {
                    check(`${entry.id} ${vp.name}: captured`, false, 'no signed in session');
                    continue;
                }
                if (entry.needsOrder && !run.orderId) {
                    check(`${entry.id} ${vp.name}: captured`, false, 'no order to show');
                    continue;
                }
                await capture(entry, vp, entry.signedIn ? session : undefined);
            }
        }
    } catch (e) {
        check('the capture ran to its end', false, String(e?.message ?? e).split('\n')[0]);
    } finally {
        await browser.close();
    }
    // What a comparison needs to know beside the images: an order view of another order or another
    // kind of menu panel is not the same page.
    writeFileSync(path.join(outDir, 'snapshot.json'), JSON.stringify({ base, orderId: run.orderId, menuPanel: run.menuPanel, viewports, pages: only, skipped: run.skipped, files: run.files.sort() }, null, 2) + '\n');
    const failed = results.filter((r) => !r.ok).map((r) => r.name);
    console.log(JSON.stringify({ base, outDir, screenshots: run.files.length, skipped: run.skipped.length, orderId: run.orderId, menuPanel: run.menuPanel, checks: results.length, failed }, null, 2));
    process.exit(failed.length ? 1 : 0);
}

// ------------------------------------------------------------------ compare
async function runCompare() {
    const dirs = positional.map((d) => path.resolve(d));
    if (dirs.length !== 2) badArguments('--compare takes two directories');
    for (const dir of dirs) if (!existsSync(dir) || !statSync(dir).isDirectory()) badArguments(`${dir} is not a directory`);
    const [dirA, dirB] = dirs;
    const maxDiffArg = valueOf('--max-diff') ?? '0';
    if (!/^\d+$/.test(maxDiffArg)) badArguments('--max-diff takes a whole number of pixels');
    const maxDiff = Number(maxDiffArg);
    const diffDir = path.resolve(valueOf('--diff-dir') ?? path.join(dirB, 'diff'));
    for (const flag of ['--only', '--viewports', '--customer', '--order-id', '--allow-host']) {
        if (valueOf(flag) !== undefined) badArguments(`${flag} belongs to the capture`);
    }

    const pngs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.png') && statSync(path.join(dir, f)).isFile()).sort();
    const inA = pngs(dirA);
    const inB = pngs(dirB);
    const names = [...new Set([...inA, ...inB])].sort();
    let failures = 0;
    const lines = { identical: 0, differing: 0, overLimit: 0, missing: 0, sizes: 0 };
    let worst = { name: '', pixels: 0 };

    // The two captures must describe the same pages.
    const manifest = (dir) => { try { return JSON.parse(readFileSync(path.join(dir, 'snapshot.json'), 'utf8')); } catch { return null; } };
    const [ma, mb] = [manifest(dirA), manifest(dirB)];
    if (ma && mb) {
        for (const key of ['orderId', 'menuPanel']) {
            if (ma[key] !== mb[key]) {
                failures++;
                console.log(`FAIL  the captures show a different ${key === 'orderId' ? 'order' : 'menu panel'}: ${ma[key]} and ${mb[key]}`);
            }
        }
    }
    if (names.length === 0) {
        console.log('FAIL  no PNG file in either directory');
        process.exit(1);
    }

    const launchArgs = process.env.PW_HOST_RESOLVER ? [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] : [];
    const browser = await chromium.launch({ headless: true, args: launchArgs });
    try {
        const page = await browser.newPage();
        // The images are served to the page from the two directories under a made up origin.
        const ORIGIN = 'http://snapshot-compare.invalid';
        await page.route(`${ORIGIN}/**`, (route) => {
            const { pathname } = new URL(route.request().url());
            const [, side, file] = pathname.split('/');
            if (!side) return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>compare</title>' });
            const name = decodeURIComponent(file ?? '');
            const dir = side === 'a' ? dirA : dirB;
            if (path.basename(name) !== name || !existsSync(path.join(dir, name))) return route.fulfill({ status: 404, body: '' });
            return route.fulfill({ status: 200, contentType: 'image/png', path: path.join(dir, name) });
        });
        await page.goto(`${ORIGIN}/`);

        for (const name of names) {
            if (!inA.includes(name) || !inB.includes(name)) {
                failures++;
                lines.missing++;
                console.log(`FAIL  ${name}  -- missing in ${inA.includes(name) ? dirB : dirA}`);
                continue;
            }
            const result = await page.evaluate(comparePair, { a: `/a/${encodeURIComponent(name)}`, b: `/b/${encodeURIComponent(name)}` });
            if (result.error) {
                failures++;
                console.log(`FAIL  ${name}  -- ${result.error}`);
                continue;
            }
            if (result.size) {
                failures++;
                lines.sizes++;
                console.log(`FAIL  ${name}  -- different sizes: ${result.size.a} in A, ${result.size.b} in B`);
                continue;
            }
            const over = result.pixels > maxDiff;
            if (over) failures++;
            if (result.pixels === 0) lines.identical++;
            else lines.differing++;
            if (over) lines.overLimit++;
            if (result.pixels > worst.pixels) worst = { name, pixels: result.pixels };
            let diffNote = '';
            if (result.diffPng) {
                mkdirSync(diffDir, { recursive: true });
                const file = path.join(diffDir, name.replace(/\.png$/, '-diff.png'));
                writeFileSync(file, Buffer.from(result.diffPng, 'base64'));
                diffNote = `, differing pixels in red: ${file}`;
            }
            const where = result.pixels ? ` within x ${result.box.x0}-${result.box.x1}, y ${result.box.y0}-${result.box.y1}` : '';
            console.log(`${over ? 'FAIL' : 'PASS'}  ${name}  ${result.pixels} differing pixels of ${result.width}x${result.height}${where}${diffNote}`);
        }
    } finally {
        await browser.close();
    }
    console.log(JSON.stringify({ dirA, dirB, maxDiff, pairs: names.length, ...lines, worst: worst.pixels ? worst : null, failures }, null, 2));
    process.exit(failures ? 1 : 0);
}

/**
 * Runs in the comparison page: decodes both PNGs, counts the pixels where any channel differs, and
 * when some do returns a PNG crop of B around them (at most 4000 rows) with those pixels in red.
 * The images are read in strips so that a tall full page screenshot stays under the canvas limits.
 */
async function comparePair({ a, b }) {
    const load = async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`${url} answered ${response.status}`);
        return createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    };
    let ia;
    let ib;
    try {
        [ia, ib] = await Promise.all([load(a), load(b)]);
    } catch (e) {
        return { error: `could not decode: ${e.message}` };
    }
    if (ia.width !== ib.width || ia.height !== ib.height) return { size: { a: `${ia.width}x${ia.height}`, b: `${ib.width}x${ib.height}` } };
    const w = ia.width;
    const h = ia.height;
    const strip = Math.max(1, Math.min(h, Math.floor(16_000_000 / Math.max(1, w))));
    const surface = () => {
        const canvas = new OffscreenCanvas(w, strip);
        const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
        g.globalCompositeOperation = 'copy';
        g.imageSmoothingEnabled = false;
        return g;
    };
    const ga = surface();
    const gb = surface();
    const rows = (g, img, y0, height) => {
        g.clearRect(0, 0, w, strip);
        g.drawImage(img, 0, y0, w, height, 0, 0, w, height);
        return g.getImageData(0, 0, w, height).data;
    };
    let pixels = 0;
    const box = { x0: w, y0: h, x1: -1, y1: -1 };
    for (let y0 = 0; y0 < h; y0 += strip) {
        const height = Math.min(strip, h - y0);
        const da = rows(ga, ia, y0, height);
        const db = rows(gb, ib, y0, height);
        for (let i = 0; i < da.length; i += 4) {
            if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2] || da[i + 3] !== db[i + 3]) {
                pixels++;
                const p = i / 4;
                const x = p % w;
                const y = y0 + Math.floor(p / w);
                if (x < box.x0) box.x0 = x;
                if (x > box.x1) box.x1 = x;
                if (y < box.y0) box.y0 = y;
                if (y > box.y1) box.y1 = y;
            }
        }
    }
    if (pixels === 0) return { pixels, width: w, height: h };

    const margin = 24;
    const cx = Math.max(0, box.x0 - margin);
    const cy = Math.max(0, box.y0 - margin);
    const cw = Math.min(w, box.x1 + margin + 1) - cx;
    const ch = Math.min(h - cy, Math.min(4000, box.y1 + margin + 1 - cy));
    const crop = (img) => {
        const canvas = new OffscreenCanvas(cw, ch);
        const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
        g.globalCompositeOperation = 'copy';
        g.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);
        return { canvas, g, data: g.getImageData(0, 0, cw, ch) };
    };
    const ca = crop(ia);
    const cb = crop(ib);
    const pa = ca.data.data;
    const out = cb.data;
    const pb = out.data;
    for (let i = 0; i < pb.length; i += 4) {
        if (pa[i] !== pb[i] || pa[i + 1] !== pb[i + 1] || pa[i + 2] !== pb[i + 2] || pa[i + 3] !== pb[i + 3]) {
            pb[i] = 255; pb[i + 1] = 0; pb[i + 2] = 0; pb[i + 3] = 255;
        }
    }
    cb.g.putImageData(out, 0, 0);
    const blob = await cb.canvas.convertToBlob({ type: 'image/png' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { pixels, width: w, height: h, box, diffPng: btoa(binary) };
}
