// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Reflow gate: the pages of the storefront and of the account, and the open
// drawers, in five layouts, with two checks each: the page does not scroll
// sideways (a data table or a carousel may scroll inside its own region), and
// nothing is cut off by a box with hidden overflow: no text, and no field,
// button, link or image of `main` (every cutting ancestor up to the body is
// tested; a line clamp or an ellipsis is a deliberate truncation and is not
// counted, `lib/reflow-probes.mjs` lists the other exemptions).
//
//   320        320 x 640 CSS px on a touch phone
//   200%       a 1280 x 900 window zoomed to 200% (640 x 450 CSS px)
//   landscape  a phone held sideways, 844 x 390
//   spacing    the WCAG text spacing values injected, at 1366 x 900 and on a
//   spacing-phone  390 x 844 phone; the sheet is adopted into the document
//              and into every open shadow root, and a check reads that it
//              applied in each of them
//
// Guest pages: home, a listing, a filtered listing, search results, a simple
// and a configurable product, the cart and the checkout with a product, sign
// in, registration, forgotten password, contact, two CMS pages (one with a
// table), the 404 page. The setup adds the first simple product of a list that
// can be bought to a fresh guest cart and checks that the cart holds it; the
// cart page is judged only when it shows the line and the checkout only once
// its application has mounted (a FAIL otherwise, never a pass on an empty
// page). Customer pages (roni_cost; the customer_login reCAPTCHA
// must be relaxed on an install with keys): dashboard, account information,
// address book, new address, order list, an order, wish list. At 320 px also
// the navigation drawer, the mini-cart, the search sheet and the filter drawer
// open. Then the order list between 768 and 1300 px: its View and Reorder
// links are shown, stay inside the list and under the pointer (SKIP only when
// the order list read at 1366 px had no order).
//
// node e2e/pw-reflow.mjs <baseUrl> [--only=<modes>] [--dump=<file>]
//   options are written --name=value or --name value
//   --only  comma separated modes: 320, 200%, landscape, spacing, spacing-phone, states, order-list
//   --dump  writes every check with its detail to a JSON file
// Every SKIP prints its reason; the summary counts `passed` without the SKIPs and `skipped` apart.
// Exit 0 when every check passed, 1 on a failed check, 2 on a usage error. The run adds one product to a
// guest cart (a fresh session) and reads the customer's pages; it changes nothing else.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { ON_INTENT_ELEMENTS } from './lib/page-probes.mjs';
import { CUSTOMER, componentsReady, withoutStoreCode } from './lib/keyboard-probes.mjs';
import { TEXT_SPACING_CSS, adoptTextSpacing, reachableActions, reflowFacts } from './lib/reflow-probes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2);
const VALUED = ['--only', '--dump'];
// Options are written --name=value or --name value.
const option = (name) => {
    const inline = args.find((a) => a.startsWith(name + '='));
    if (inline) return inline.slice(name.length + 1);
    const at = args.indexOf(name);
    return at >= 0 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : '';
};
const base = (args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1])) ?? '').replace(/\/$/, '');
const MODES = {
    320: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    '200%': { viewport: { width: 640, height: 450 }, deviceScaleFactor: 2 },
    landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    spacing: { viewport: { width: 1366, height: 900 } },
    'spacing-phone': { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const PARTS = [...Object.keys(MODES), 'states', 'order-list'];
const only = option('--only') ? option('--only').split(',').map((p) => p.trim()).filter(Boolean) : PARTS;
if (!/^https?:\/\//.test(base) || only.some((p) => !PARTS.includes(p))) {
    console.error(`usage: node ${process.argv[1].split('/').pop()} <baseUrl> [--only=${PARTS.join(',')}] [--dump=<file>]`);
    process.exit(2);
}
const want = (part) => only.includes(part);
const dumpFile = option('--dump');
const u = makeUrl(await resolveUrlSuffix(base));
const launchOptions = process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {};
const CATEGORY = u('/women/tops-women.html');
// Simple products of the sample catalog; the setup adds the first one that can be bought.
const SIMPLE = ['/fusion-backpack.html', '/impulse-duffle.html', '/joust-duffle-bag.html', '/push-it-messenger-bag.html', '/overnight-duffle.html', '/wayfarer-messenger-bag.html', '/rival-field-messenger.html'];
const CART_LINE = '[data-hyperion-cart-item]';
const PLACE_ORDER = 'checkout-app [data-hyperion-place-order] button';
const NOT_FOUND = '/no-such-page-for-reflow';
// [label, path, expected status]; the filtered listing and the order are found on the way.
const GUEST_PAGES = [
    ['home', '/', 200], ['listing', CATEGORY, 200], ['filtered listing', null, 200], ['search', '/catalogsearch/result/?q=jacket', 200],
    ['simple product', u('/joust-duffle-bag.html'), 200], ['configurable product', u('/radiant-tee.html'), 200],
    ['cart', '/checkout/cart/', 200], ['checkout', '/checkout/', 200],
    ['sign in', '/customer/account/login/', 200], ['registration', '/customer/account/create/', 200], ['forgotten password', '/customer/account/forgotpassword/', 200],
    ['contact', '/contact/', 200], ['cms page', '/about-us', 200], ['cms page with a table', '/customer-service', 200], ['not found', NOT_FOUND, 404],
];
const CUSTOMER_PAGES = [
    ['dashboard', '/customer/account/', 200], ['account information', '/customer/account/edit/', 200], ['address book', '/customer/address/', 200],
    ['new address', '/customer/address/new/', 200], ['order list', '/sales/order/history/', 200], ['order', null, 200], ['wish list', '/wishlist/', 200],
];
const ORDER_LINKS = 'main a[href*="/sales/order/view/"], main a[href*="/sales/order/reorder/"]';

const results = [];
const check = (name, ok, detail = '') => {
    const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
    results.push({ name, ok: !!ok, detail: text.slice(0, 1200) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(results.length).padStart(3)}  ${name}${text ? '  -- ' + text.slice(0, 500) : ''}`);
    return !!ok;
};
const skip = (name, reason) => {
    results.push({ name, ok: true, skipped: true, detail: reason });
    console.log(`SKIP       ${name}  -- ${reason}`);
};

const browser = await chromium.launch({ headless: true, ...launchOptions });
const contexts = [];
async function open(contextOptions, cookies = []) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...contextOptions });
    contexts.push(ctx);
    if (cookies.length) await ctx.addCookies(cookies);
    const page = await ctx.newPage();
    const visit = async (path) => {
        const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
        await componentsReady(page, Object.keys(ON_INTENT_ELEMENTS));
        return response?.status() ?? 0;
    };
    return { ctx, page, visit };
}
/** Waits for two frames and the end of the running finite animations, so a drawer is measured where it stops. */
const settled = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const running = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
    Promise.race([Promise.all(running.map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]).then(() => resolve());
}))));

/**
 * The two checks of one page in one layout. Rows below the fold that skip their rendering
 * (`content-visibility: auto`) are laid out at their placeholder size, which says nothing about their text:
 * they render for the measure. With `spacing` the WCAG text spacing sheet is adopted into the document and
 * every open shadow root once the components have rendered, and a check reads that it applied in each.
 */
async function judge(page, label, spacing = false) {
    await page.evaluate(() => {
        for (const el of document.querySelectorAll('*')) if (getComputedStyle(el).contentVisibility === 'auto') el.style.setProperty('content-visibility', 'visible', 'important');
    });
    await settled(page);
    if (spacing) {
        const applied = await page.evaluate(adoptTextSpacing, TEXT_SPACING_CSS);
        check(`${label}: the text spacing applies in the document and in every open shadow root`, applied.missed.length === 0, `${applied.roots} roots${applied.missed.length ? '; not applied in ' + applied.missed.slice(0, 4).join(' | ') : ''}`);
        await settled(page);
    }
    const f = await page.evaluate(reflowFacts);
    check(`${label}: no sideways scrolling`, !f.sideways, f.sideways ? `${f.scrollWidth} px wide in ${f.width}; ${f.pushers.join(' | ') || 'no single box found'}` : '');
    check(`${label}: no text or control cut off`, f.clippedCount === 0, f.clippedCount ? `${f.clippedCount} cut: ${f.clipped.slice(0, 6).join(' | ')}` : '');
    if (f.scrollers.length) console.log(`NOTE  ${label}: scrolls inside its own region: ${f.scrollers.join(' | ')}`);
}

async function signIn(s) {
    await s.page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
    await s.page.fill('input[name="login[username]"]', CUSTOMER.email);
    await s.page.fill('input[name="login[password]"]', CUSTOMER.password);
    await Promise.all([
        s.page.waitForURL((url) => /\/customer\/account\/?$/.test(withoutStoreCode(url.pathname)), { timeout: 30000 }).catch(() => {}),
        s.page.locator('form[action*="loginPost"] button[type="submit"]').first().click(),
    ]);
    return /\/customer\/account\/?$/.test(withoutStoreCode(new URL(s.page.url()).pathname));
}

const started = Date.now();
try {
    // A guest session with a product in its cart, and a signed in customer; their cookies serve every layout.
    const guest = await open(MODES.spacing);
    const tried = [];
    let added = '';
    for (const path of SIMPLE) {
        const status = await guest.visit(u(path));
        const atc = guest.page.locator('#product_addtocart_form [data-hyperion-atc]').first();
        if (status !== 200 || !(await atc.count()) || !(await atc.isVisible())) { tried.push(`${path} HTTP ${status}, no Add to Cart`); continue; }
        const [response] = await Promise.all([
            guest.page.waitForResponse((r) => /\/checkout\/cart\/add/.test(r.url()) && r.request().method() === 'POST', { timeout: 30000 }).catch(() => null),
            atc.click(),
        ]);
        await guest.visit('/checkout/cart/');
        const lines = await guest.page.locator(CART_LINE).count();
        if (response && response.status() < 400 && lines > 0) { added = path; break; }
        tried.push(`${path} add HTTP ${response?.status() ?? 'no answer'}, ${lines} cart line(s)`);
    }
    check('the guest cart holds a product for the cart and checkout pages', added !== '', added || tried.join('; '));
    await guest.visit(CATEGORY);
    const filtered = await guest.page.evaluate(() => document.querySelector('#hyperion-layered-nav details[data-hyperion-filter] a[href]')?.getAttribute('href') ?? '');
    GUEST_PAGES.find((p) => p[0] === 'filtered listing')[1] = filtered ? filtered.replace(/^https?:\/\/[^/]+/, '') : null;
    const guestCookies = await guest.ctx.cookies();
    const customer = await open(MODES.spacing);
    const signedIn = await signIn(customer);
    check('the sample customer is signed in', signedIn, withoutStoreCode(new URL(customer.page.url()).pathname));
    // Whether the customer has an order, read at 1366 px from the links in the document, shown or not.
    let hasOrder = false;
    if (signedIn) {
        await customer.visit('/sales/order/history/');
        const order = await customer.page.evaluate(() => document.querySelector('main a[href*="/sales/order/view/"]')?.getAttribute('href') ?? '');
        hasOrder = order !== '';
        CUSTOMER_PAGES.find((p) => p[0] === 'order')[1] = order ? order.replace(/^https?:\/\/[^/]+/, '') : null;
    }
    const customerCookies = signedIn ? await customer.ctx.cookies() : [];

    for (const [mode, contextOptions] of Object.entries(MODES)) {
        if (!want(mode)) continue;
        for (const [who, pages, cookies] of [['guest', GUEST_PAGES, guestCookies], ['customer', CUSTOMER_PAGES, customerCookies]]) {
            if (who === 'customer' && !signedIn) continue;
            const s = await open(contextOptions, cookies);
            for (const [label, path, expected] of pages) {
                const name = `${mode} ${label}`;
                if (!path) { skip(name, label === 'order' ? 'the customer has no order' : 'the listing offers no filter option'); continue; }
                const status = await s.visit(path);
                if (!check(`${name}: HTTP ${expected}`, status === expected, `HTTP ${status} ${path}`)) continue;
                if (label === 'cart') {
                    const lines = await s.page.locator(CART_LINE).count();
                    if (!check(`${name}: the cart shows the product line`, lines > 0, `${lines} line(s) at ${new URL(s.page.url()).pathname}`)) continue;
                }
                if (label === 'checkout') {
                    const mounted = await s.page.waitForSelector(PLACE_ORDER, { timeout: 45000 }).then(() => true).catch(() => false);
                    const at = new URL(s.page.url()).pathname;
                    if (!check(`${name}: the checkout is mounted`, mounted && /\/checkout\/?$/.test(at), `Place Order ${mounted ? 'rendered' : 'not rendered in 45 s'} at ${at}`)) continue;
                }
                await judge(s.page, name, mode.startsWith('spacing'));
            }
            await s.ctx.close();
        }
    }

    if (want('states')) {
        const s = await open(MODES[320], guestCookies);
        const states = [
            ['navigation drawer open', '/', () => document.querySelector('hyperion-dropdown[placement="drawer"]:not(#hyperion-filter-drawer)')?.show(), 'hyperion-dropdown[placement="drawer"]:not(#hyperion-filter-drawer)[open]'],
            ['mini-cart open', '/', () => document.querySelector('hyperion-mini-cart')?.openPanel(), null],
            ['search sheet open', '/', () => document.querySelector('#search-toggle')?.click(), '#search-panel:not([hidden])'],
            ['filter drawer open', CATEGORY, () => document.querySelector('#hyperion-filter-drawer')?.show(), '#hyperion-filter-drawer[open]'],
        ];
        for (const [label, path, act, shown] of states) {
            await s.visit(path);
            await s.page.evaluate(act);
            const ok = shown
                ? await s.page.waitForSelector(shown, { timeout: 10000, state: 'attached' }).then(() => true).catch(() => false)
                : await s.page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-item]'), null, { timeout: 20000 }).then(() => true).catch(() => false);
            if (!check(`320 ${label}: it opens`, ok)) continue;
            await judge(s.page, `320 ${label}`);
        }
        await s.ctx.close();
    }

    if (want('order-list')) {
        if (!signedIn) skip('order list between 768 and 1300 px', 'the customer is not signed in');
        for (const width of signedIn ? [768, 900, 1024, 1100, 1280] : []) {
            const s = await open({ viewport: { width, height: 800 } }, customerCookies);
            await s.visit('/sales/order/history/');
            const facts = await s.page.evaluate(reachableActions, ORDER_LINKS);
            const name = `order list at ${width} px: the View and Reorder links are shown, stay inside the list and under the pointer`;
            if (facts.found === 0 && !hasOrder) skip(`order list at ${width} px`, 'the customer has no order (none in the list read at 1366 px)');
            else if (facts.found === 0) check(name, false, 'the customer has an order (seen at 1366 px) and the list prints no View or Reorder link');
            else check(name, facts.unreachable.length === 0, `${facts.links} of ${facts.found} shown${facts.unreachable.length ? '; ' + facts.unreachable.slice(0, 4).join(' | ') : ''}`);
            await s.ctx.close();
        }
    }
} catch (e) {
    check('script completed', false, String(e?.stack ?? e).split('\n').slice(0, 3).join(' '));
} finally {
    for (const ctx of contexts) await ctx.close().catch(() => {});
    await browser.close();
}
const seconds = Math.round((Date.now() - started) / 1000);
if (dumpFile) writeFileSync(dumpFile, JSON.stringify({ base, seconds, results }, null, 1));
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, seconds, total: results.length, passed: results.filter((r) => r.ok && !r.skipped).length, skipped: results.filter((r) => r.skipped).length, failed: failed.map((f) => `${f.name}: ${f.detail.slice(0, 200)}`) }, null, 2));
process.exit(failed.length ? 1 : 0);
