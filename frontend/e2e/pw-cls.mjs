// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of layout stability and motion: the cumulative
// layout shift of the key page types must be 0 under a slow network and a
// slowed CPU, desktop and phone (the Layout Instability API reports every
// shift with its source); the server rendered skeletons of the swatches and
// of the gallery thumbnails measure exactly what the components render
// (chunks blocked vs upgraded); the motion knob and the view transitions are
// in place and a grid swap goes through them.
// The checkout joins as a flow, guest and customer: every step of a guest
// order (load, email, country, address, shipping method, reload) must leave
// the layout where it was, and the server rendered skeleton of the checkout
// must put the contact card, the shipping card and the summary exactly where
// the application renders them (entry script blocked vs mounted).
// The cart page joins with its coupon form, desktop and phone, throttled:
// closed (no code), open with an applied coupon (page load), still open after
// a successful Cancel and open after a refused code (the htmx answers); no
// state may shift the layout, and the Apply button keeps its width while its
// request runs.
// A page painted while its HTML still arrives (part `arriving`): the document
// is cut inside the header and inside the quantity stepper of a cart line, and
// what is there already sits where the whole page puts it.
// The cart and checkout checks pass within a tolerance, because the system font
// decides text heights there: above a shift of 0.01 or a box that differs by
// more than 2 px they FAIL, above zero they pass with a WARN line. Every other
// page has no tolerance.
// The interactions join, each measured with the layout shift observer: the
// phone add bar and its reveal, the Add to Cart morph and the toast, the
// confirm dialog, the search panel while typing, the filter drawer, the
// toolbar summary row; the drawers on a phone (closed
// panels take no box, a drawer opened while the header is hidden is laid
// out against the viewport, no sideways scrolling, also right to left); the
// checkout typed on a phone until the header hides, without the page ever
// growing wider than the screen; and, with the Magento install directory,
// the Load previous prepend of a listing (infinite loading switched to the
// button for the run and put back as found).
// The listing tiles: in every row the tiles have the same height and the
// same inner rows, with and without reviews (a tile without reviews prints
// the first review link in the rating row), with the rating row hidden on
// phones (the default) and shown (the setting switched off for the run, with
// the Magento install directory); the content-visibility estimate of the
// deferred tiles follows. The quick add dialog opened from the "Choose
// options" link of a real tile, on a throttled phone and on a desktop: no
// layout shift from the click until the product shows, the phone sheet keeps
// its fixed height, the desktop card keeps its top, closing returns the focus
// to the link; and a first click on that link opens the dialog instead of
// leaving the listing. The tile to product navigation runs the named view
// transition without a page error and leaves no named element behind, and
// runs no transition at all under reduced motion.
// The checkout kits under the shipping methods, with the Magento install
// directory and the delivery module: the courier note with its safe place
// row, the delivery date as a select of days, with time slots and a day the
// quote holds, and as a date input, each as a guest and as a customer,
// desktop and phone: the server skeleton prints a placeholder per kit, the
// placeholder keeps the box of the kits from the skeleton through the first
// frame to the mounted kits, and a load and a reload do not shift; the
// summary line a held date adds under the shipping total sits where the
// skeleton reserved it.
// The address fields a module declares, under the saved address cards, with
// the Magento install directory and the sample extension module
// (install-dev-modules.mjs): a customer whose selected address asks for one
// loads and reloads the checkout without a shift, and the skeleton reserves
// the row where the application renders it.
// In-store pickup, with the Magento install directory, the pickup modules and
// fixtures/instore-pickup-fixture.php (applied by the part and ALWAYS removed
// at its end, also after a failure or an interruption: it rebinds the stock
// of the default website, so no other script may run meanwhile), guest and
// customer, desktop and phone: a quote that ships while pickup is offered
// loads and reloads without a shift and the skeleton prints the delivery
// mode control where it renders; a quote collected in store reloads with the
// control and the pickup panel in place of the address and the method list
// (the store's details collapsed, as the skeleton prints them), without a
// shift.
// The text labels of the order actions (`tooltips`, signed in as the sample
// customer): on the dashboard and the order list, at 1366 px (table) and at
// 1024 px (cards), opening and closing the label of each action by keyboard
// focus and by hover records no layout shift.
// The cookie notice (`consent`, with the Magento install directory: the cookie
// restriction mode is switched on for the part and put back as found): the
// nine page types keep CLS 0 while the notice and its two buttons appear, in a
// fresh session each, desktop and phone, throttled; and the notice going after
// Decline and after Allow Cookies records no layout shift at all.
// The Braintree express buttons (`braintree`, with the install directory and
// the PayPal_Braintree module in sandbox mode, SKIP otherwise; every setting
// put back as found): on a product page, in the cart, in the mini cart and
// above the checkout the buttons of the gateway fill the space the server
// reserved and nothing moves.
// node e2e/pw-cls.mjs <baseUrl> [<slotDir>] [--only=<parts>] [--viewport=desktop|phone] [--dump=<file>] [--customer=<email>:<password>] [--coupon=<code>:<product path>]
//   <slotDir>   the Magento install directory (Docker Compose project): the
//               prepend part, the tiles part with the rating row shown, the
//               checkout-order-fields, the checkout-kits, the checkout-pickup
//               the consent and the braintree parts need it
//               (they switch settings for the run); skipped without it
//   --only      comma separated: pages, skeletons, motion, coupon, interactions,
//               tiles, quick-add, transition, drawers, overflow, prepend,
//               checkout-flow, checkout-parity, checkout-customer,
//               checkout-order-fields, checkout-kits, checkout-pickup, tooltips, consent, braintree (default: all
//               of them)
//   --coupon    a valid coupon code and the product its rule applies to
//               (default: the Luma sample data coupon H20 on the Affirm Water
//               Bottle, /affirm-water-bottle.html)
//   --viewport  limits the checkout parts to one viewport
//   --dump      writes every checkout measurement (layout shift entries with
//               their sources, every rectangle of the skeleton and of the
//               application) to a JSON file
//   --customer  an existing customer WITHOUT saved addresses for the customer
//               run; by default the script registers a new one
import { existsSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAINTREE_SETTINGS, braintreeMissing, expressButtonsReady, openMiniCart } from './lib/braintree-buttons.mjs';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import {
    COOKIE_NOTICE, ORDER_TOOLTIPS, describeNotice, drawerPanels, horizontalOverflow, noSidewaysScroll, noticeWait, orderActionControls, tooltipWait,
    waitForEagerComponents, withCookieRestriction,
} from './lib/page-probes.mjs';
import { CUSTOMER as SAMPLE_CUSTOMER, keyboardFocus } from './lib/keyboard-probes.mjs';
import { builtChunkPatterns } from './lib/harness.mjs';
import { QUICK_ADD_DIALOG, openQuickAddFromTile, quickAddBar, quickAddFacts, quickAddLoaded, rankQuickAddProducts, settled as dialogSettled } from './lib/quick-add.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const base = (process.argv[2] || '').replace(/\/$/, '');
const u = makeUrl(await resolveUrlSuffix(base));
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> ...');
    process.exit(2);
}
// Options are written --name=value.
const option = (name) => (process.argv.find((a) => a.startsWith(name + '=')) ?? '').slice(name.length + 1);
const PARTS = ['pages', 'skeletons', 'motion', 'coupon', 'interactions', 'tiles', 'quick-add', 'transition', 'drawers', 'overflow', 'prepend', 'checkout-flow', 'checkout-parity', 'checkout-customer', 'checkout-order-fields', 'checkout-kits', 'checkout-pickup', 'tooltips', 'arriving', 'consent', 'braintree'];
// The install, for the parts that switch a setting.
const slotArg = process.argv.slice(3).find((a) => !a.startsWith('--'));
const slotDir = slotArg ? path.resolve(slotArg) : '';
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const flushCaches = () => {
    compose('php-fpm', 'cd /var/www/html && bin/magento cache:flush > /dev/null', 'www-data');
    try { compose('varnish', "varnishadm ban 'req.url ~ .' > /dev/null"); } catch { /* no Varnish on this install */ }
};
const runConfig = slotDir ? makeRunConfig(sql, flushCaches) : null;
const only = option('--only') ? option('--only').split(',').map((p) => p.trim()) : PARTS;
if (only.some((p) => !PARTS.includes(p))) {
    console.error('--only takes: ' + PARTS.join(', '));
    process.exit(2);
}
const want = (part) => only.includes(part);
const VIEWPORTS = [false, true].filter((mobile) => !option('--viewport') || option('--viewport') === (mobile ? 'phone' : 'desktop'));
const viewportName = (mobile) => (mobile ? 'phone' : 'desktop');
const dumpFile = option('--dump');
const dump = { base, flow: {}, parity: {}, customer: {} };

const results = [];
const warnings = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 260) : ''}`);
    return !!ok;
};
// A check the install cannot run: printed with its reason and counted apart (never as passed).
const skip = (name, reason) => {
    results.push({ name, ok: true, skipped: true });
    console.log(`SKIP  ${name}  -- ${reason}`);
};
// The cart and the checkout pass within a small tolerance: text decides heights there, and the system font is another
// one on every machine. Above zero the run says WARN (a row to look at), above the limits FAIL. The other pages have
// no tolerance.
const PURCHASE_SHIFT_LIMIT = 0.01;
const PURCHASE_BOX_LIMIT = 2;
const checkStill = (name, ok, { shift = 0, pairs = [] }, detail = '') => {
    const px = pairs.reduce((most, [a, b]) => {
        const d = delta(a, b);
        if (!d) return !a && !b ? most : Infinity;
        return Math.max(most, ...Object.values(d).map(Math.abs));
    }, 0);
    const passed = check(name, ok && shift <= PURCHASE_SHIFT_LIMIT && px <= PURCHASE_BOX_LIMIT, detail);
    if (passed && (shift > 0 || px > 0)) {
        warnings.push(name);
        console.log(`WARN  ${name}  -- within the tolerance, not zero: layout shift ${shift.toFixed(4)} (limit ${PURCHASE_SHIFT_LIMIT}), boxes ${+px.toFixed(1)} px (limit ${PURCHASE_BOX_LIMIT})`);
    }
    return passed;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAGES = ['/', u('/women/tops-women.html'), u('/women/tops-women.html?product_list_mode=list'), u('/radiant-tee.html'), u('/push-it-messenger-bag.html'), '/catalogsearch/result/?q=jacket', u('/women.html'), '/checkout/cart/', '/contact/'];
const CATEGORY = u('/women/tops-women.html');
const [COUPON_CODE, COUPON_PRODUCT] = (() => {
    const [code, product] = (option('--coupon') || 'H20:/affirm-water-bottle.html').split(':');
    return [code, u(product || '/affirm-water-bottle.html')];
})();
const PDP = u('/radiant-tee.html');

// PW_HOST_RESOLVER="MAP shop.example 10.0.0.4" resolves an install's host that is not in /etc/hosts.
const browser = await chromium.launch({ headless: true, ...(process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {}) });
const context = (mobile) => browser.newContext({ ignoreHTTPSErrors: true, viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
const throttle = async (ctx, page) => {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1.5 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
};
const observeShifts = (page) => page.addInitScript(() => {
    window.__shifts = [];
    // Shifts within 500 ms of an input are not part of the score; they are kept apart for the report.
    window.__inputShifts = [];
    const describe = (n) => (n && n.tagName ? n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : '') : String(n));
    const box = (r) => (r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null);
    const detail = (s) => {
        const n = s.node && s.node.nodeType === 3 ? s.node.parentElement : s.node;
        return { tag: n && n.tagName ? n.tagName.toLowerCase() : String(n), id: (n && n.id) || '', classes: n && typeof n.className === 'string' ? n.className.trim() : '', inside: n && n.closest ? (n.closest('section[aria-labelledby], aside, details, footer, header')?.getAttribute('aria-labelledby') || n.closest('section[aria-labelledby], aside, details, footer, header')?.localName || '') : '', previous: box(s.previousRect), current: box(s.currentRect) };
    };
    new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
            const entry = { value: e.value, t: Math.round(e.startTime), sources: (e.sources || []).slice(0, 3).map((s) => describe(s.node)), detail: (e.sources || []).map(detail) };
            if (e.hadRecentInput) window.__inputShifts.push(entry);
            else window.__shifts.push(entry);
        }
    }).observe({ type: 'layout-shift', buffered: true });
});

// ---- checkout helpers
const DESKTOP_CHECKOUT = { width: 1280, height: 900 };
const checkoutContext = (mobile, storageState) => browser.newContext({ storageState, ignoreHTTPSErrors: true, viewport: mobile ? { width: 390, height: 844 } : DESKTOP_CHECKOUT, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
// One new customer for a part, registered on first use (with the address the store's form asks for); the other
// contexts of the part start from its session.
const customerSession = (prefix, label) => {
    const customer = { email: `hyperion.${prefix}.${Date.now()}@example.com`, password: `Layout-${Date.now()}-${prefix}`, state: null };
    return async (mobile) => {
        if (customer.state !== null) return checkoutContext(mobile, customer.state);
        const ctx = await checkoutContext(mobile);
        const page = await ctx.newPage();
        await page.goto(base + '/customer/account/create/', { waitUntil: 'networkidle' });
        const form = page.locator('form:has(input[name="password_confirmation"])');
        await form.locator('input[name="firstname"]').fill('Ada');
        await form.locator('input[name="lastname"]').fill('Layout');
        await form.locator('input[name="email"]').fill(customer.email);
        if (await form.locator('input[name="telephone"]').count() > 0) {
            await form.locator('input[name="telephone"]').fill('5550100');
            await form.locator('input[name="street[0]"]').fill('1 Layout Street');
            await form.locator('select[name="country_id"]').selectOption('US');
            await form.locator('select[name="region_id"]').selectOption({ label: 'Michigan' });
            await form.locator('input[name="city"]').fill('Calder');
            await form.locator('input[name="postcode"]').fill('49628');
        }
        await form.locator('input[name="password"]').fill(customer.password);
        await form.locator('input[name="password_confirmation"]').fill(customer.password);
        await Promise.all([page.waitForURL(/customer\/account\/(index\/)?$/, { timeout: 45000 }).catch(() => {}), form.locator('button[type="submit"]').first().click()]);
        await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
        const signedIn = !page.url().includes('/login');
        check(`${label}: a new customer is registered and signed in`, signedIn, customer.email);
        await page.close();
        if (!signedIn) throw new Error(`the customer of the ${label} part could not sign in`);
        customer.state = await ctx.storageState();
        return ctx;
    };
};
const CART_PRODUCT = u('/fusion-backpack.html');
const ADDRESS_IT = { firstname: 'Ada', lastname: 'Layout', country_id: 'IT', street_0: 'Via Dante 7', postcode: '20121', city: 'Milano', region: 'Milano', telephone: '0212345678' };
const ADDRESS_US = { firstname: 'Ada', lastname: 'Layout', country_id: 'US', street_0: '6146 Honey Bluff Parkway', postcode: '49628-7978', city: 'Calder', region: 'Michigan', telephone: '5552293326' };
const watch = (page, problems) => {
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
};
// Resolves when no request has been in flight for `quiet` ms (the debounced saves of the checkout included).
const trackNetwork = (page) => {
    const pending = new Set();
    let last = Date.now();
    page.on('request', (r) => { pending.add(r); last = Date.now(); });
    const done = (r) => { pending.delete(r); last = Date.now(); };
    page.on('requestfinished', done);
    page.on('requestfailed', done);
    return async (quiet = 1500, max = 30000) => {
        const start = Date.now();
        await sleep(700);
        while (Date.now() - start < max) {
            if (pending.size === 0 && Date.now() - last >= quiet) return true;
            await sleep(100);
        }
        return false;
    };
};
const addToCart = async (page) => {
    await page.goto(base + CART_PRODUCT, { waitUntil: 'networkidle' });
    await Promise.all([
        page.waitForResponse((r) => /checkout\/cart\/add/.test(r.url()), { timeout: 30000 }),
        page.click('#product_addtocart_form button[type="submit"]'),
    ]);
    await sleep(800);
};
const openCheckout = async (page, waitUntil = 'load') => {
    await page.goto(base + '/checkout/', { waitUntil });
    await page.waitForSelector('[data-hyperion-place-order] button', { timeout: 45000 });
};
// The address form of a section ("shipping" or "billing"): fields are addressed by their ids.
const fillAddress = async (page, address, { prefix = 'hc-shipping', skipCountry = false } = {}) => {
    const field = (name) => page.locator(`#${prefix}-${name}`);
    await field('firstname').fill(address.firstname);
    await field('lastname').fill(address.lastname);
    if (!skipCountry) await field('country_id').selectOption(address.country_id);
    await field('street_0').fill(address.street_0);
    await field('postcode').fill(address.postcode);
    await field('city').fill(address.city);
    if (await field('region_id').count()) {
        const picked = await field('region_id').selectOption({ label: address.region }).catch(() => []);
        if (!picked.length) await field('region_id').selectOption({ index: 1 });
    } else if (await field('region').count()) {
        await field('region').fill(address.region);
    }
    await field('telephone').fill(address.telephone);
    await field('telephone').blur();
};
const waitForRates = (page) => page.waitForSelector('shipping-method-list [data-estimate-state="ready"] input[type="radio"]', { timeout: 45000 }).then(() => true).catch(() => false);
const methodRadios = (page) => page.locator('shipping-method-list input[type="radio"]:not([disabled])');
const changeShippingMethod = async (page) => {
    const radios = methodRadios(page);
    const count = await radios.count();
    for (let i = 0; i < count; i++) {
        if (!(await radios.nth(i).isChecked())) {
            await radios.nth(i).scrollIntoViewIfNeeded();
            await sleep(700);
            await radios.nth(i).check();
            return true;
        }
    }
    return false;
};
const takeShifts = (page) => page.evaluate(() => {
    const taken = { counted: window.__shifts.slice(), input: window.__inputShifts.slice() };
    window.__shifts.length = 0;
    window.__inputShifts.length = 0;
    return taken;
});
const sumShifts = (list) => list.reduce((a, s) => a + s.value, 0);
const shiftSummary = (shifts) => shifts.map((s) => `${s.value.toFixed(4)} ${s.detail.slice(0, 2).map((d) => `${d.tag}${d.classes ? '.' + d.classes.split(/\s+/).slice(0, 2).join('.') : ''} y ${d.previous?.y}>${d.current?.y} h ${d.previous?.h}>${d.current?.h}`).join(' | ')}`).join('; ');

// Every rectangle of the checkout the skeleton models, in page coordinates, from the
// skeleton (while the application is not mounted) or from the application. The same
// keys in both, so the two can be laid side by side; a key without a box is null.
const collectCheckoutRects = () => {
    const n = (v) => Math.round(v * 10) / 10;
    const rect = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) return null;
        return { x: n(r.x + window.scrollX), y: n(r.y + window.scrollY), w: n(r.width), h: n(r.height) };
    };
    const union = (els) => {
        const boxes = els.map(rect).filter(Boolean);
        if (!boxes.length) return null;
        const x = Math.min(...boxes.map((b) => b.x));
        const y = Math.min(...boxes.map((b) => b.y));
        return { x, y, w: n(Math.max(...boxes.map((b) => b.x + b.w)) - x), h: n(Math.max(...boxes.map((b) => b.y + b.h)) - y) };
    };
    const rects = {};
    const labels = {};
    const put = (key, el, label) => {
        rects[key] = Array.isArray(el) ? union(el.filter(Boolean)) : rect(el);
        if (label) labels[key] = label;
    };
    const list = (key, els, label) => els.forEach((el, i) => put(`${key}-${i + 1}`, el, label ? label(el) : ''));
    const app = document.querySelector('#checkout-root > checkout-app');
    const skeleton = document.querySelector('#checkout-root > [data-hyperion-checkout-skeleton]');
    const structure = [];
    // The Place Order bar sticks to the bottom of the viewport below the desktop layout: it is measured where it sits in the flow.
    const stickyBar = app?.querySelector('[data-hyperion-place-order-bar]');
    const stickyBefore = stickyBar ? stickyBar.style.position : '';
    if (stickyBar) stickyBar.style.position = 'static';
    if (app) {
        const q = (s, root = app) => root.querySelector(s);
        const all = (s, root = app) => [...root.querySelectorAll(s)];
        const contact = q('section[aria-labelledby="hc-email-heading"]');
        const shipping = q('section[aria-labelledby="hc-shipping-heading"]');
        const payment = q('section[aria-labelledby="hc-payment-heading"]');
        put('grid', q(':scope > div.grid'));
        put('summary-bar', q('[data-hyperion-summary-bar]')?.closest('details'));
        put('heading', q('[data-hyperion-checkout-sections] > h1'));
        put('contact', contact);
        put('contact-heading', contact && q('h2', contact));
        put('contact-body', q('checkout-email'));
        put('contact-field', q('checkout-email hc-text-input[name="email"]'));
        put('contact-login-line', q('[data-hyperion-login-slot]'));
        put('shipping', shipping);
        put('shipping-heading', shipping && q('h2', shipping));
        // The delivery mode control, or the server's placeholder the first frame draws until the control renders.
        put('delivery-mode', q('delivery-mode fieldset') || q('[data-hyperion-skeleton-part="delivery-mode"]'));
        // The pickup panel: the store pickup kit, or the server's node drawn in its place until the kit is mounted.
        put('pickup-panel', q('hc-store-pickup') || q('[data-hyperion-skeleton-kit="store-pickup"]'));
        const addressHost = shipping || payment;
        const addressHeading = addressHost && q('checkout-shipping h3, checkout-payment address-form, checkout-payment address-selector', addressHost);
        const addressBody = addressHost && (q('address-selector', addressHost) || q('address-form', addressHost));
        put('address', [addressHeading, addressBody]);
        put('address-heading', addressHeading && addressHeading.localName === 'h3' ? addressHeading : null);
        const form = addressHost && q('address-form', addressHost);
        const names = (el) => (el.getAttribute('name') ? [el.getAttribute('name')] : [...el.querySelectorAll('hc-text-input, hc-select-input, [data-hyperion-region-placeholder]')].map((f) => f.getAttribute('name') || 'region placeholder')).join(' + ');
        list('address-row', form ? [...(q('.hc-fields', form) || form).children].filter((el) => el.getBoundingClientRect().height > 0) : [], names);
        list('address-card', addressHost ? all('[data-hyperion-address-card]', addressHost) : []);
        put('address-order-fields', addressHost && q('[data-hyperion-address-order-fields]', addressHost));
        put('address-new', addressHost && q('[data-hyperion-address-new]', addressHost));
        put('address-save', addressHost && q('hc-checkbox[name="save_in_address_book"]', addressHost));
        const methods = q('shipping-method-list');
        put('shipping-methods', methods?.parentElement);
        put('shipping-methods-heading', methods?.parentElement && q('h3', methods.parentElement));
        put('shipping-methods-list', methods && q(':scope > div', methods));
        const rows = methods ? all('shipping-method-row', methods) : [];
        list('shipping-method-row', rows.length ? rows : methods ? [...(q(':scope > div', methods)?.children || [])].filter((el) => el.getBoundingClientRect().height > 0) : [], (el) => el.localName + (el.getAttributeNames().filter((a) => a.startsWith('data-')).map((a) => ' ' + a).join('')));
        if (methods) labels['shipping-methods-list'] = 'state ' + (q('[data-estimate-state]', methods)?.getAttribute('data-estimate-state') || '?');
        // The kits under the rates: the host's wrapper, or the server's part the first frame still draws there.
        put('shipping-extensions', q('[data-shipping-extensions="after-methods"]') || q('[data-hyperion-skeleton-part="shipping-extensions"]'));
        put('gift-options', q('checkout-gift-message'));
        put('payment', payment);
        put('payment-heading', payment && q('h2', payment));
        put('billing-same', q('hc-checkbox[name="billing_same_as_shipping"]'));
        const paymentList = q('payment-method-list');
        put('payment-methods', paymentList?.parentElement);
        put('payment-methods-heading', paymentList?.parentElement && q('h3', paymentList.parentElement));
        put('payment-methods-list', paymentList, paymentList ? `${all('payment-method-row', paymentList).length} method rows` : '');
        list('payment-method-row', paymentList ? all('payment-method-row', paymentList) : [], (el) => el.textContent.trim().replace(/\s+/g, ' ').slice(0, 48));
        put('agreements', q('checkout-agreements'));
        put('recaptcha-badge', q('hc-recaptcha-badge'));
        put('order-captcha', q('hc-order-captcha'));
        put('place-order', q('[data-hyperion-place-order-bar]'));
        put('place-order-total', q('[data-hyperion-place-order-total]'));
        put('place-order-button', q('[data-hyperion-place-order] button'));
        const rail = q('[data-hyperion-summary-rail]');
        put('summary', rail);
        put('summary-heading', rail && q('section > div', rail));
        list('summary-item', rail ? all('summary-item', rail) : []);
        put('totals', rail && q('summary-totals', rail)?.parentElement);
        list('total-row', rail ? all('[data-hyperion-totals] > [data-total]:not([data-total="grand_total"])', rail) : [], (el) => el.getAttribute('data-total'));
        list('summary-line', rail ? all('[data-hyperion-totals] > [data-shipping-extension-summary]', rail) : [], (el) => el.textContent.trim().replace(/\s+/g, ' ').slice(0, 48));
        put('grand-total', rail && q('[data-total="grand_total"]', rail));
        put('coupon', rail && q('coupon-form', rail));
        // What the sections really hold, one line per child: the boxes the skeleton has no key for show up here.
        for (const [name, host] of [['contact', contact], ['shipping', q('checkout-shipping > div')], ['address-selector', q('address-selector > *') ? q('address-selector') : null], ['shipping-methods', methods?.parentElement], ['shipping-method-list', methods], ['payment', payment], ['checkout-payment', q('checkout-payment > section')], ['sections', q('[data-hyperion-checkout-sections]')]]) {
            if (!host) continue;
            for (const child of host.children) {
                const box = rect(child);
                if (box) structure.push({ parent: name, tag: child.localName, classes: typeof child.className === 'string' ? child.className : '', hooks: child.getAttributeNames().filter((a) => a.startsWith('data-') || a === 'name' || a === 'aria-labelledby').map((a) => `${a}=${child.getAttribute(a)}`).join(' '), ...box });
            }
        }
    } else if (skeleton) {
        const part = (name, root = skeleton) => root.querySelector(`[data-hyperion-skeleton-part="${name}"]`);
        const all = (s, root = skeleton) => (root ? [...root.querySelectorAll(s)] : []);
        const contact = part('contact');
        const shipping = part('shipping');
        const payment = part('payment');
        const address = part('address');
        put('grid', skeleton);
        put('summary-bar', part('summary-bar'));
        put('heading', part('heading'));
        put('contact', contact);
        put('contact-heading', contact?.children[0]);
        put('contact-body', contact?.children[1]);
        put('contact-field', contact?.querySelector('[data-hyperion-skeleton-field]'));
        put('contact-login-line', contact?.querySelector('[data-hyperion-skeleton-login-line]'));
        put('shipping', shipping);
        put('shipping-heading', shipping?.children[0]);
        put('delivery-mode', part('delivery-mode'));
        put('pickup-panel', skeleton.querySelector('[data-hyperion-skeleton-kit="store-pickup"]'));
        put('address', address);
        put('address-heading', address?.children[0]);
        list('address-row', all('[data-hyperion-skeleton-row]', address), (el) => el.getAttribute('data-hyperion-skeleton-row'));
        list('address-card', all('[data-hyperion-skeleton-address-card]', address));
        put('address-order-fields', address?.querySelector('[data-hyperion-skeleton-address-order-fields]'));
        put('address-new', address?.querySelector('[data-hyperion-skeleton-address-new]'));
        put('address-save', address?.querySelector('[data-hyperion-skeleton-row="save_in_address_book"]'));
        const methods = part('shipping-methods');
        put('shipping-methods', methods);
        put('shipping-methods-heading', methods?.children[0]);
        put('shipping-methods-list', methods?.children[1]);
        list('shipping-method-row', methods?.children[1] ? [...methods.children[1].children] : []);
        put('shipping-extensions', part('shipping-extensions'));
        put('gift-options', part('gift-options'));
        put('payment', payment);
        put('payment-heading', payment?.children[0]);
        put('billing-same', payment ? part('billing-same', payment) : null);
        const paymentMethods = part('payment-methods');
        put('payment-methods', paymentMethods);
        put('payment-methods-heading', paymentMethods?.children[0]);
        put('payment-methods-list', paymentMethods?.children[1]);
        list('payment-method-row', all('[data-hyperion-skeleton-payment-row]', paymentMethods));
        put('agreements', null);
        put('recaptcha-badge', null);
        put('order-captcha', null);
        const placeOrder = part('place-order');
        put('place-order', placeOrder);
        put('place-order-total', placeOrder && placeOrder.children.length > 1 ? placeOrder.children[0] : null);
        put('place-order-button', placeOrder?.lastElementChild);
        const summary = part('summary');
        put('summary', summary);
        put('summary-heading', summary?.firstElementChild?.children[0]);
        list('summary-item', all('[data-hyperion-skeleton-item]', summary));
        const totals = part('totals');
        put('totals', totals);
        list('total-row', all('[data-hyperion-skeleton-total]', totals));
        list('summary-line', all('[data-hyperion-skeleton-summary-line]', totals));
        put('grand-total', totals?.firstElementChild?.lastElementChild);
        put('coupon', part('coupon'));
    }
    put('footer', document.querySelector('footer[role="contentinfo"]') || document.querySelector('footer'));
    if (stickyBar) stickyBar.style.position = stickyBefore;
    return { mode: app ? 'application' : skeleton ? 'skeleton' : 'none', scrollY: Math.round(window.scrollY), rects, labels, structure };
};
// Keeps the rectangles of the application's first frame: one animation frame after
// <checkout-app> has rendered its sections, before any answer of the server arrives.
const captureFirstFrame = (page) => page.addInitScript(`(() => {
    const collect = ${collectCheckoutRects.toString()};
    window.__checkoutFirstFrame = null;
    const observer = new MutationObserver(() => {
        if (!document.querySelector('#checkout-root > checkout-app [data-hyperion-checkout-sections]')) return;
        observer.disconnect();
        requestAnimationFrame(() => { window.__checkoutFirstFrame = collect(); });
    });
    observer.observe(document, { childList: true, subtree: true });
})();`);
const delta = (a, b) => (a && b ? { dx: +(b.x - a.x).toFixed(1), dy: +(b.y - a.y).toFixed(1), dw: +(b.w - a.w).toFixed(1), dh: +(b.h - a.h).toFixed(1) } : null);
const same = (a, b) => { const d = delta(a, b); return !!d && d.dx === 0 && d.dy === 0 && d.dw === 0 && d.dh === 0; };
const box = (r) => (r ? `${r.x},${r.y} ${r.w}x${r.h}` : 'none');
// One measurement of the checkout in a session: the skeleton (entry script blocked), the
// application's first frame and the settled application, same cookies, same viewport.
const measureCheckoutParity = async (ctx, problems) => {
    const mounted = await ctx.newPage();
    watch(mounted, problems);
    await captureFirstFrame(mounted);
    const settle = trackNetwork(mounted);
    await openCheckout(mounted, 'load');
    await mounted.evaluate(() => window.scrollTo(0, 0));
    await settle();
    const first = await mounted.evaluate(() => window.__checkoutFirstFrame);
    const settled = await mounted.evaluate(collectCheckoutRects);
    const entry = await mounted.evaluate(() => document.querySelector('#checkout-config ~ script[type="module"][src]')?.src || '');
    await mounted.close();
    const blocked = await ctx.newPage();
    // The entry script only: the stylesheet and the preloaded chunks still load, the application never mounts.
    await blocked.route((url) => entry !== '' && url.href.split('?')[0] === entry.split('?')[0], (r) => r.abort());
    await blocked.goto(base + '/checkout/', { waitUntil: 'load' });
    await sleep(1500);
    const skeleton = await blocked.evaluate(collectCheckoutRects);
    const skeletonKits = await blocked.evaluate(() => [...document.querySelectorAll('[data-hyperion-skeleton-kit]')].map((n) => n.getAttribute('data-hyperion-skeleton-kit')));
    // The express buttons above the checkout as the server printed them: null without the slot.
    const expressTop = await blocked.evaluate(() => {
        const slot = document.querySelector('hyperion-express-slot[placement="checkout-top"]');
        return slot ? getComputedStyle(slot).display : null;
    });
    const footerBelow = await blocked.evaluate(() => {
        const s = document.querySelector('[data-hyperion-checkout-skeleton]');
        const f = document.querySelector('footer[role="contentinfo"]') || document.querySelector('footer');
        return !!s && !!f && f.getBoundingClientRect().top >= s.getBoundingClientRect().bottom;
    });
    await blocked.close();
    return { entry: entry.replace(base, ''), skeleton, first, settled, footerBelow, skeletonKits, expressTop };
};
const GATED = (mobile) => ['contact', 'shipping', mobile ? 'summary-bar' : 'summary'];
const reportParity = (scenario, mobile, m) => {
    const keys = [...new Set([...Object.keys(m.skeleton.rects), ...Object.keys(m.first?.rects || {}), ...Object.keys(m.settled.rects)])];
    const rows = keys.map((key) => ({ key, skeleton: m.skeleton.rects[key] ?? null, first: m.first?.rects[key] ?? null, settled: m.settled.rects[key] ?? null, label: [m.skeleton.labels[key], m.settled.labels[key]].filter(Boolean).join(' / ') }))
        .filter((r) => r.skeleton || r.first || r.settled);
    for (const r of rows) {
        r.mountDelta = delta(r.skeleton, r.first);
        r.settleDelta = delta(r.first, r.settled);
        if (!same(r.skeleton, r.first) || !same(r.first, r.settled)) console.log(`  RECT   ${scenario} ${viewportName(mobile)} ${r.key}: skeleton ${box(r.skeleton)} | first frame ${box(r.first)} | settled ${box(r.settled)}`);
    }
    const gated = GATED(mobile);
    const off = gated.filter((key) => !same(m.skeleton.rects[key], m.first?.rects[key]));
    checkStill(`checkout skeleton (${scenario}, ${viewportName(mobile)}): the contact card, the shipping card and the summary sit where the application's first frame puts them`, m.skeleton.mode === 'skeleton' && m.first?.mode === 'application', { pairs: gated.map((key) => [m.skeleton.rects[key] ?? null, m.first?.rects[key] ?? null]) }, off.length ? off.map((key) => `${key} ${box(m.skeleton.rects[key])} -> ${box(m.first?.rects[key])}`).join('; ') : gated.map((key) => `${key} ${box(m.skeleton.rects[key])}`).join('; '));
    const moved = gated.concat(['payment', 'footer']).filter((key) => m.first?.rects[key] && !same(m.first.rects[key], m.settled.rects[key]));
    checkStill(`checkout application (${scenario}, ${viewportName(mobile)}): the cards of the first frame do not move or resize while the page settles`, m.first?.mode === 'application', { pairs: moved.map((key) => [m.first.rects[key], m.settled.rects[key] ?? null]) }, moved.map((key) => `${key} ${box(m.first.rects[key])} -> ${box(m.settled.rects[key])}`).join('; '));
    check(`checkout skeleton (${scenario}, ${viewportName(mobile)}): with the entry script blocked the skeleton stays and the footer is below it`, m.skeleton.mode === 'skeleton' && m.footerBelow, `entry ${m.entry}`);
    return { ...m, rows };
};
// The summary lines of the shipping extensions under the shipping total (the rail only: the phone's summary is closed):
// as many in the skeleton as in the first frame and the settled page, each in the same place.
const summaryLineKeys = (rects) => Object.keys(rects).filter((key) => key.startsWith('summary-line-'));
const checkSummaryLines = (label, m) => {
    const keys = [...new Set([...summaryLineKeys(m.skeleton.rects), ...summaryLineKeys(m.first?.rects ?? {}), ...summaryLineKeys(m.settled.rects)])].sort();
    // A line in a closed summary has no box in any of the three: that is the same place too.
    const sameOrNone = (a, b) => (!a && !b) || same(a, b);
    const off = keys.filter((key) => !sameOrNone(m.skeleton.rects[key], m.first?.rects[key]) || !sameOrNone(m.first?.rects[key], m.settled.rects[key]));
    checkStill(`${label}: the summary lines under the shipping total sit where the skeleton reserved them, from the first frame on (${keys.length} line${keys.length === 1 ? '' : 's'})`, true, { pairs: off.flatMap((key) => [[m.skeleton.rects[key], m.first?.rects[key]], [m.first?.rects[key], m.settled.rects[key]]]) },
        (off.length ? off : keys).map((key) => `${key} skeleton ${box(m.skeleton.rects[key])} | first frame ${box(m.first?.rects[key])} | settled ${box(m.settled.rects[key])}`).join('; '));
    return keys.length;
};

try {
    if (want('pages')) {
        // ---- CLS of every page type, desktop and phone, throttled
        for (const mobile of [false, true]) {
            const ctx = await context(mobile);
            const page = await ctx.newPage();
            await throttle(ctx, page);
            await observeShifts(page);
            const report = [];
            let worst = 0;
            for (const p of PAGES) {
                await ctx.clearCookies();
                await page.goto('about:blank');
                await page.goto(base + p, { waitUntil: 'load' });
                await sleep(5000);
                const shifts = await page.evaluate(() => window.__shifts);
                const cls = shifts.reduce((a, s) => a + s.value, 0);
                worst = Math.max(worst, cls);
                if (cls > 0) report.push(`${p} ${cls.toFixed(4)} (${shifts.map((s) => s.sources.join('|')).join('; ').slice(0, 120)})`);
            }
            check(`cls: no layout shift on ${PAGES.length} page types (${mobile ? 'phone' : 'desktop'}, slow network, 4x slower CPU)`, worst === 0, report.length ? report.join(' || ') : 'every page 0');
            await ctx.close();
        }
    }

    if (want('skeletons')) {
        // ---- skeleton parity: swatches on tiles and on the product page, gallery thumbnails
        // `block` aborts the registration chunks of the swatches, the gallery and the tabs: the server skeletons stay.
        const measure = async (url, block, mobile = false) => {
            const ctx = await context(mobile);
            const page = await ctx.newPage();
            const chunks = [];
            page.on('request', (r) => { const m = r.url().match(/\/(hyperion-[a-z-]+)\.[A-Za-z0-9_-]{8}\.js(\?|$)/); if (m) chunks.push(m[1]); });
            if (block) await page.route(/\/hyperion-(swatches|gallery|tabs)\.[^/]*\.js/, (r) => r.abort());
            await page.goto(base + url, { waitUntil: 'networkidle' });
            await sleep(1500);
            const data = await page.evaluate(() => {
                const height = (el) => Math.round(el?.getBoundingClientRect().height || 0);
                const tabs = document.querySelector('hyperion-tabs');
                return {
                    swatches: [...document.querySelectorAll('hyperion-swatches')].slice(0, 8).map(height),
                    tileSwatches: document.querySelectorAll('[data-hyperion-tile] hyperion-swatches').length,
                    tileColors: document.querySelectorAll('[data-hyperion-tile]:has([data-hyperion-tile-color])').length,
                    tiles: [...document.querySelectorAll('[data-hyperion-tile]')].slice(0, 8).map(height),
                    gallery: height(document.querySelector('hyperion-gallery')),
                    galleryWidth: Math.round(document.querySelector('hyperion-gallery')?.getBoundingClientRect().width || 0),
                    column: height(document.querySelector('[data-product-gallery] ~ div')),
                    tabs: height(tabs),
                    accordionHeaders: tabs?.shadowRoot?.querySelectorAll('[part="accordion-header"]').length ?? 0,
                    tablist: !!tabs?.shadowRoot?.querySelector('[role="tablist"]'),
                    skeletons: document.querySelectorAll('[data-hyperion-swatch-skeleton], [data-hyperion-gallery-skeleton]').length,
                    defined: !!customElements.get('hyperion-swatches'),
                    galleryDefined: !!customElements.get('hyperion-gallery'),
                    tabsDefined: !!customElements.get('hyperion-tabs'),
                };
            });
            await ctx.close();
            return { ...data, chunks };
        };
        const tilesBefore = await measure(CATEGORY, true);
        const tilesAfter = await measure(CATEGORY, false);
        if (tilesAfter.tileSwatches > 0) {
            // The quick add is off on this store: the tiles carry the option pickers and their skeleton.
            check('skeleton: the tile swatches skeleton has the height of the upgraded component (first 8 tiles)', tilesBefore.swatches.length > 0 && !tilesBefore.defined && tilesAfter.defined && tilesBefore.swatches.join() === tilesAfter.swatches.join() && tilesBefore.tiles.join() === tilesAfter.tiles.join() && tilesBefore.skeletons > 0, `swatches ${tilesBefore.swatches.join(',')} -> ${tilesAfter.swatches.join(',')}; tiles ${tilesBefore.tiles.join(',')} -> ${tilesAfter.tiles.join(',')}`);
        } else {
            check('skeleton: the tiles carry color links instead of option pickers, the swatches chunk is not requested, and the first 8 tiles keep their heights when the component chunks load',
                tilesAfter.tileColors > 0 && !tilesAfter.chunks.includes('hyperion-swatches') && tilesBefore.tiles.length > 0 && tilesBefore.tiles.join() === tilesAfter.tiles.join(),
                `color tiles ${tilesAfter.tileColors}, chunks ${tilesAfter.chunks.join(',')}; tiles ${tilesBefore.tiles.join(',')} -> ${tilesAfter.tiles.join(',')}`);
        }
        const pdpBefore = await measure(PDP, true);
        const pdpAfter = await measure(PDP, false);
        check('skeleton: the product page swatches and the gallery thumbnails hold the final heights', pdpBefore.swatches[0] > 0 && pdpBefore.swatches[0] === pdpAfter.swatches[0] && pdpBefore.gallery > 0 && pdpBefore.gallery === pdpAfter.gallery && pdpBefore.column === pdpAfter.column, `swatches ${pdpBefore.swatches[0]} -> ${pdpAfter.swatches[0]}, gallery ${pdpBefore.gallery} -> ${pdpAfter.gallery}, column ${pdpBefore.column} -> ${pdpAfter.column}`);
        // Phone: the gallery is a 4:5 stage plus the 44 px row of dots, skeleton and component alike.
        const phoneBefore = await measure(PDP, true, true);
        const phoneAfter = await measure(PDP, false, true);
        const stageFits = (m) => m.galleryWidth > 0 && Math.abs(m.gallery - (m.galleryWidth * 1.25 + 44)) <= 2;
        check('skeleton (phone): the product gallery skeleton is the 4:5 stage plus the 44 px dots row, as tall as the upgraded gallery, and the swatches keep their height',
            !phoneBefore.galleryDefined && phoneAfter.galleryDefined && phoneBefore.gallery > 0 && phoneBefore.gallery === phoneAfter.gallery && stageFits(phoneBefore) && phoneBefore.swatches[0] === phoneAfter.swatches[0],
            `gallery ${phoneBefore.gallery} -> ${phoneAfter.gallery} at width ${phoneAfter.galleryWidth} (4:5 + 44 = ${Math.round(phoneAfter.galleryWidth * 1.25 + 44)}), swatches ${phoneBefore.swatches[0]} -> ${phoneAfter.swatches[0]}`);
        // The details tabs: a strip from md, an accordion below it; the server markup reserves both footprints.
        const TABS_PDP = u('/joust-duffle-bag.html');
        for (const mobile of [false, true]) {
            const tabsBefore = await measure(TABS_PDP, true, mobile);
            const tabsAfter = await measure(TABS_PDP, false, mobile);
            const shape = mobile ? tabsAfter.accordionHeaders > 1 && !tabsAfter.tablist : tabsAfter.tablist;
            check(`skeleton (${viewportName(mobile)}): the details ${mobile ? 'accordion' : 'tab strip'} before the tabs component upgrades has the height of the upgraded one`,
                !tabsBefore.tabsDefined && tabsAfter.tabsDefined && tabsBefore.tabs > 0 && tabsBefore.tabs === tabsAfter.tabs && shape,
                `tabs ${tabsBefore.tabs} -> ${tabsAfter.tabs}, accordion headers ${tabsAfter.accordionHeaders}, tablist ${tabsAfter.tablist}`);
        }
        // Desktop: the filter rail is plain markup inside the drawer element: visible before the dropdown component
        // defines (its chunk held back 2 s), and nothing moves when it does.
        {
            const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } });
            const page = await ctx.newPage();
            await observeShifts(page);
            // The chunk that holds the dropdown, read from the build manifest (it may be shared with other modules).
            const dropdownChunk = builtChunkPatterns({ dropdown: ['theme', 'src/js/components/hyperion-dropdown.js'] }).dropdown;
            if (dropdownChunk) await page.route(dropdownChunk, async (route) => { await sleep(2000); await route.continue(); });
            await page.goto(base + CATEGORY, { waitUntil: 'domcontentloaded' });
            await sleep(300);
            const rail = () => page.evaluate(() => {
                const box = (el) => { const r = el?.getBoundingClientRect(); return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null; };
                const nav = document.querySelector('#hyperion-layered-nav');
                return { rail: box(nav), visible: !!nav && nav.getBoundingClientRect().height > 0 && nav.checkVisibility(), grid: box(document.querySelector('#hyperion-product-grid')), defined: !!customElements.get('hyperion-dropdown') };
            });
            const early = await rail();
            await page.waitForFunction(() => !!customElements.get('hyperion-dropdown'), null, { timeout: 20000 }).catch(() => {});
            await sleep(800);
            const late = await rail();
            const shifts = await page.evaluate(() => window.__shifts);
            check('skeleton (desktop 1440): the filter rail is visible before the dropdown component defines (chunk held 2 s), and the rail and the grid keep their boxes when it does',
                !!dropdownChunk && !early.defined && early.visible && late.defined && JSON.stringify(early.rail) === JSON.stringify(late.rail) && JSON.stringify(early.grid) === JSON.stringify(late.grid) && shifts.length === 0,
                JSON.stringify({ chunk: dropdownChunk ? String(dropdownChunk) : 'the theme manifest has no entry for the dropdown module', early, late, shifts: shiftSummary(shifts) }));
            await ctx.close();
        }
    }

    if (want('motion')) {
        // ---- motion: the knob, the view transitions and a grid swap through them
        const ctx = await context(false);
        const page = await ctx.newPage();
        const pageErrors = [];
        page.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 100)));
        await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
        const motion = await page.evaluate(() => {
            const cfg = JSON.parse(document.querySelector('meta[name="htmx-config"]')?.getAttribute('content') || '{}');
            const root = getComputedStyle(document.documentElement);
            const prop = (name) => root.getPropertyValue(name).trim();
            const ms = (t) => (/ms$/.test(t) ? parseFloat(t) : parseFloat(t) * 1000); // the minifier writes 120ms as .12s
            const curve = (t) => t.replace(/\s+/g, '').replace(/(^|[(,])0\./g, '$1.');
            const durations = Object.fromEntries(['instant', 'fast', 'base', 'slow'].map((k) => [k, ms(prop(`--hyperion-motion-${k}`))]));
            const easings = Object.fromEntries(['standard', 'out', 'in', 'drawer'].map((k) => [k, curve(prop(`--hyperion-ease-${k}`))]));
            let viewTransitionRule = false, navigationRule = false, addedRule = false;
            for (const sheet of document.styleSheets) {
                try { for (const rule of sheet.cssRules) { const t = rule.cssText; if (/::view-transition-old\(root\)/.test(t)) viewTransitionRule = true; if (/@view-transition/.test(t) && /navigation:\s*auto/.test(t)) navigationRule = true; if (/\.htmx-added\s*\{\s*opacity:\s*0/.test(t)) addedRule = true; } } catch { /* cross origin */ }
            }
            const drawerStops = easings.drawer.startsWith('linear(') ? easings.drawer.slice(7, -1).split(',').map((s) => parseFloat(s)) : [];
            return { swapsWithoutViewTransitions: cfg.globalViewTransitions !== true, knob: prop('--hyperion-motion-fast'), knobMs: durations.fast, durations, easings, drawerMax: Math.max(...drawerStops), viewTransitionRule, navigationRule, addedRule };
        });
        const CURVES = { standard: 'cubic-bezier(.4,0,.2,1)', out: 'cubic-bezier(.2,0,0,1)', in: 'cubic-bezier(.4,0,1,1)' };
        const tokensOk = motion.durations.instant === 80 && motion.durations.fast === 120 && motion.durations.base === 200 && motion.durations.slow === 320
            && Object.entries(CURVES).every(([k, v]) => motion.easings[k] === v)
            && motion.easings.drawer.startsWith('linear(') && motion.drawerMax > 1 && motion.drawerMax < 1.02;
        check('motion: the four duration tokens are 80/120/200/320ms, the standard/out/in curves and the linear() drawer curve (overshoot under 2%) parse to their values, the page cross-fade rules and the swap fade-in rule are present, htmx swaps stay off the View Transitions API', motion.swapsWithoutViewTransitions && tokensOk && motion.viewTransitionRule && motion.navigationRule && motion.addedRule, JSON.stringify(motion));
        const reduceCtx = await browser.newContext({ ignoreHTTPSErrors: true, reducedMotion: 'reduce', viewport: { width: 1366, height: 900 } });
        const reducePage = await reduceCtx.newPage();
        await reducePage.goto(base + CATEGORY, { waitUntil: 'networkidle' });
        const reduced = await reducePage.evaluate(() => {
            const root = getComputedStyle(document.documentElement);
            return ['instant', 'fast', 'base', 'slow'].map((k) => root.getPropertyValue(`--hyperion-motion-${k}`).trim());
        });
        const reducedMs = reduced.map((t) => (/ms$/.test(t) ? parseFloat(t) : parseFloat(t) * 1000));
        check('motion: under reduced motion every duration token computes to 0.01ms', reducedMs.every((v) => Math.abs(v - 0.01) < 1e-9), reduced.join(', '));
        await reduceCtx.close();
        const gridId = '#hyperion-product-grid';
        const dimming = [];
        const poll = setInterval(async () => { try { dimming.push(await page.evaluate((id) => document.querySelector(id)?.classList.contains('htmx-request') ? getComputedStyle(document.querySelector(id)).opacity : null, gridId)); } catch { /* navigating */ } }, 40);
        await page.route(/hyperion\/category\/filter/, async (route) => { await sleep(600); await route.continue(); });
        await page.selectOption('[data-hyperion-toolbar] select[name="product_list_order"]', 'name');
        await page.waitForResponse((r) => /hyperion\/category\/filter/.test(r.url()));
        await sleep(800);
        clearInterval(poll);
        const dimmed = dimming.filter((o) => o !== null);
        // The opacity eases over the knob's 120ms: the first samples sit on the way down, the rest at 0.6.
        const settled = dimmed.filter((o) => Number(o) <= 0.61);
        check('motion: a grid swap dims the grid while loading and raises no page error', dimmed.length > 0 && settled.length >= dimmed.length / 2 && pageErrors.length === 0, `dimmed samples ${dimmed.length}, at 0.6: ${settled.length}, errors ${pageErrors.join(' | ')}`);
        await ctx.close();
    }

    if (want('coupon')) {
        const lostClicks = [];
        // ---- cart page, coupon form closed, open with an applied coupon, after a Cancel, open after a refused code;
        // the Apply button keeps its width while its request runs
        for (const mobile of [false, true]) {
            const name = viewportName(mobile);
            const ctx = await context(mobile);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            await observeShifts(page);
            const couponState = () => page.evaluate(() => {
                const host = document.querySelector('hyperion-coupon-form');
                return { applied: host?.getAttribute('applied-coupon') ?? '', attempted: host?.getAttribute('attempted-code') ?? '' };
            });
            const loadCart = async () => {
                await page.goto('about:blank');
                await page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
                await sleep(5000);
                return takeShifts(page);
            };
            const couponPost = () => page.waitForResponse((r) => r.url().includes('/checkout/cart/couponPost') && r.request().method() === 'POST', { timeout: 45000 }).catch(() => null);
            const FORM = 'hyperion-coupon-form form[data-hyperion-coupon-form]';
            // The submit button: its width and the busy state the component gives it while a request runs.
            const buttonState = () => page.evaluate((form) => {
                const button = document.querySelector(`${form} button[type="submit"]`);
                return { width: button?.getBoundingClientRect().width ?? 0, unavailable: button?.getAttribute('aria-disabled') === 'true' || button?.disabled === true, busy: button?.getAttribute('aria-busy') ?? '' };
            }, FORM);
            const fieldShown = () => page.evaluate((form) => document.querySelector(`${form} input[name="coupon_code"]`)?.closest('details')?.open === true, FORM);
            // Clicks the submit button of the rendered form and waits for its answer; returns the time from the click to
            // the answer in ms (a shift later than 500 ms after the click counts). With `holdMs` the answer is held
            // back that long and the button is read while the request runs.
            const submitForm = async ({ holdMs = 0 } = {}) => {
                const hold = async (route) => { await sleep(holdMs); await route.continue(); };
                if (holdMs) await page.route(/\/checkout\/cart\/couponPost/, hold);
                await upgraded();
                const before = await buttonState();
                const answer = couponPost();
                const clicked = Date.now();
                await page.click(`${FORM} button[type="submit"]`);
                let during = before;
                if (holdMs) { await sleep(Math.min(300, holdMs / 2)); during = await buttonState(); }
                await answer;
                const elapsed = Date.now() - clicked;
                if (holdMs) await page.unroute(/\/checkout\/cart\/couponPost/, hold);
                await sleep(3000);
                return { elapsed, before, during };
            };
            // The rendered form, not the server skeleton (removed when the component upgrades, a slow network delays it).
            const upgraded = () => page.waitForSelector(FORM, { state: 'attached', timeout: 45000 });
            const submitCode = async (code, options) => {
                await upgraded();
                if (!(await fieldShown())) {
                    await page.click('hyperion-coupon-form summary');
                    const opened = await page.waitForFunction((form) => document.querySelector(`${form} input[name="coupon_code"]`)?.closest('details')?.open === true, FORM, { timeout: 5000 }).then(() => true).catch(() => false);
                    if (!opened) {
                        // Reported, then opened by the script so the states after it are still measured.
                        lostClicks.push(name);
                        console.log(`NOTE  coupon form (${name}): a click on the summary did not open the form, opened by the script`);
                        await page.evaluate(() => { const d = document.querySelector('hyperion-coupon-form details'); if (d) d.open = true; });
                    }
                }
                // An opened form that closes again before the field can be typed into is reported too.
                for (let attempt = 0; ; attempt++) {
                    const filled = await page.fill(`${FORM} input[name="coupon_code"]`, code, { timeout: 5000 }).then(() => true).catch(() => false);
                    if (filled) break;
                    if (attempt === 2) throw new Error('the coupon field never became visible');
                    lostClicks.push(name);
                    console.log(`NOTE  coupon form (${name}): the open form closed before the field could be typed into: ${JSON.stringify(await page.evaluate(() => ({ open: document.querySelector('hyperion-coupon-form details')?.open, attrs: [...(document.querySelector('hyperion-coupon-form')?.attributes ?? [])].map((a) => a.name).join(' ') })))}`);
                    await page.evaluate(() => { const d = document.querySelector('hyperion-coupon-form details'); if (d) d.open = true; });
                }
                return submitForm(options);
            };
            const score = (taken) => `counted ${taken.counted.reduce((a, e) => a + e.value, 0).toFixed(4)}, within the input window ${taken.input.reduce((a, e) => a + e.value, 0).toFixed(4)}`;
            // The product of the coupon rule, added before the throttling starts.
            await page.goto(base + COUPON_PRODUCT, { waitUntil: 'networkidle' });
            await Promise.all([
                page.waitForResponse((r) => /checkout\/cart\/add/.test(r.url()), { timeout: 30000 }),
                page.click('#product_addtocart_form button[type="submit"]'),
            ]);
            await sleep(800);
            await throttle(ctx, page);
            const closed = await loadCart();
            const closedState = await couponState();
            checkStill(`cls: cart page with the coupon form closed (${name}): no layout shift`, closedState.applied === '', { shift: sumShifts(closed.counted) }, `${score(closed)}${closed.counted.length ? ' ' + shiftSummary(closed.counted) : ''}`);
            // The apply of the valid code is not measured for shifts: its answer is held back 1.5 s to read the width.
            const widths = await submitCode(COUPON_CODE, { holdMs: 1500 });
            // The reading counts only when the button shows the request running (aria-busy only: never disabled or aria-disabled under the focus), so a request
            // that has not started yet (a reCAPTCHA token, a slow chunk) cannot pass it.
            check(`coupon form: the Apply button keeps its width while its request runs (${name})`, widths.before.width > 0 && widths.before.busy !== 'true' && !widths.during.unavailable && widths.during.busy === 'true' && Math.abs(widths.during.width - widths.before.width) < 0.5, JSON.stringify({ before: widths.before, during: widths.during }));
            const applied = await loadCart();
            const appliedState = await couponState();
            checkStill(`cls: cart page loaded with the applied coupon ${COUPON_CODE}, form open (${name}): no layout shift`, appliedState.applied.toUpperCase() === COUPON_CODE.toUpperCase(), { shift: sumShifts(applied.counted) }, appliedState.applied === '' ? `the coupon was not applied: ${JSON.stringify(appliedState)}` : `${score(applied)}${applied.counted.length ? ' ' + shiftSummary(applied.counted) : ''}`);
            // Cancel the coupon (the submit button of the applied form): the form stays open, nothing moves.
            if (appliedState.applied !== '') {
                await takeShifts(page);
                const cancel = await submitForm();
                const canceled = await takeShifts(page);
                const canceledState = await couponState();
                const open = await fieldShown();
                checkStill(`cls: coupon form after a successful Cancel (${name}): the form stays open, no layout shift`, canceledState.applied === '' && open, { shift: sumShifts(canceled.counted) }, `${score(canceled)}, answer after ${cancel.elapsed} ms, open ${open}${canceled.counted.length ? ' ' + shiftSummary(canceled.counted) : ''}`);
            }
            // Then a code the store refuses.
            await takeShifts(page);
            const { elapsed: answerMs } = await submitCode('HYPERION-CLS-BOGUS');
            const refused = await takeShifts(page);
            const refusedState = await couponState();
            checkStill(`cls: coupon form open after a refused code (${name}): no layout shift outside the input window`, refusedState.attempted !== '', { shift: sumShifts(refused.counted) }, `${score(refused)}, answer after ${answerMs} ms${refused.counted.length ? ' ' + shiftSummary(refused.counted) : ''}`);
            check(`cls: coupon states (${name}): no page errors, no HTTP 5xx`, problems.length === 0, problems.slice(0, 4).join(' | '));
            check(`coupon form (${name}): a click on the summary opens the form and it stays open`, !lostClicks.includes(name), lostClicks.includes(name) ? 'the form was closed again, see the NOTE lines' : '');
            await ctx.close();
        }
    }

    // ---- interactions: each one measured from a settled page; shifts within 500 ms of an input are kept apart
    if (want('interactions')) {
        const viewportBox = (page, selector) => page.evaluate((sel) => {
            const r = document.querySelector(sel)?.getBoundingClientRect();
            return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(',') : '';
        }, selector);

        // A listing tile: the Add to Cart button always shows a text (busy, "Added", the label again).
        {
            const ctx = await context(false);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            try {
                await page.goto(base + u('/gear/bags.html'), { waitUntil: 'networkidle' });
                await sleep(1000);
                const TILE_ATC = '[data-hyperion-tile] button[data-hyperion-tile-cart]';
                // The text of the button's parts that are painted (visible and opaque), and its own box.
                const shown = () => page.evaluate((sel) => {
                    const button = document.querySelector(sel);
                    if (!button) return null;
                    const r = button.getBoundingClientRect();
                    return {
                        text: [...button.children].filter((el) => { const cs = getComputedStyle(el); return cs.visibility === 'visible' && Number(cs.opacity) > 0.9 && cs.display !== 'none'; })
                            .map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '),
                        added: button.hasAttribute('data-hyperion-added'),
                        box: [Math.round(r.width), Math.round(r.height)].join('x'),
                    };
                }, TILE_ATC);
                const idle = await shown();
                if (!idle) {
                    console.log('SKIP  tile add to cart states  -- the listing prints no tile with an Add to Cart button');
                } else {
                    const holdAdd = async (route) => { await sleep(600); await route.continue(); };
                    await page.route(/\/checkout\/cart\/add(\/|\?|$)/, holdAdd);
                    await page.locator(TILE_ATC).first().scrollIntoViewIfNeeded();
                    await page.locator(TILE_ATC).first().click();
                    await sleep(350);
                    const busy = await shown();
                    const marked = await page.waitForFunction((sel) => document.querySelector(sel)?.hasAttribute('data-hyperion-added'), TILE_ATC, { timeout: 30000 }).then(() => true).catch(() => false);
                    await sleep(400);
                    const added = await shown();
                    await page.waitForFunction((sel) => !document.querySelector(sel)?.hasAttribute('data-hyperion-added'), TILE_ATC, { timeout: 10000 }).catch(() => {});
                    await sleep(400);
                    const back = await shown();
                    await page.unroute(/\/checkout\/cart\/add(\/|\?|$)/, holdAdd);
                    check('tile add to cart (desktop): the button is never blank: its busy text while the request runs, a text of its own in the "Added" state, the label again, the same box throughout',
                        idle.text !== '' && !!busy && busy.text !== '' && busy.text !== idle.text && marked && !!added && added.added && added.text !== '' && added.text !== busy.text
                        && !!back && !back.added && back.text === idle.text && [busy, added, back].every((state) => state.box === idle.box),
                        JSON.stringify({ idle, busy, added, back }));
                }
            } catch (e) {
                check('tile add to cart states run completed', false, e.message);
            } finally {
                check('tile add to cart states: no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
                await ctx.close();
            }
        }

        // Product page on a phone: the add bar, the Add to Cart morph, the toast, the confirm dialog.
        {
            const ctx = await context(true);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            await observeShifts(page);
            await page.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'networkidle' });
            await sleep(1500);
            await takeShifts(page);
            const ATC = '#product-addtocart-button';
            const barFacts = () => page.evaluate(() => {
                const bar = document.querySelector('[data-hyperion-sticky-atc]');
                const r = bar?.getBoundingClientRect();
                return { present: !!bar, visibility: bar ? getComputedStyle(bar).visibility : '', height: Math.round(r?.height ?? 0), bottom: Math.round(r?.bottom ?? 0), screen: window.innerHeight, padding: Math.round(parseFloat(getComputedStyle(document.body).paddingBlockEnd) || 0) };
            });
            const scrollAndWait = async (fn) => { await page.evaluate(fn); await sleep(500); };
            await scrollAndWait(() => document.querySelector('#product-addtocart-button')?.scrollIntoView({ block: 'center' }));
            const mainOnScreen = await barFacts();
            await scrollAndWait(() => window.scrollTo(0, document.documentElement.scrollHeight));
            const pastMain = await barFacts();
            await scrollAndWait(() => window.scrollTo(0, 0));
            const barShifts = await takeShifts(page);
            check('sticky add bar (phone): hidden while the main Add to Cart button is on screen, shown past it at the bottom of the screen, its height reserved by the page, no layout shift',
                mainOnScreen.present && mainOnScreen.visibility === 'hidden' && pastMain.visibility === 'visible' && Math.abs(pastMain.bottom - pastMain.screen) <= 1 && pastMain.height > 0 && Math.abs(pastMain.padding - pastMain.height) <= 1 && sumShifts(barShifts.counted) === 0,
                JSON.stringify({ mainOnScreen, pastMain, shifts: shiftSummary(barShifts.counted) }));

            // The morph: busy while the request runs (held 600 ms), "Added" after it, the label again; the toast.
            await scrollAndWait(() => document.querySelector('#product-addtocart-button')?.scrollIntoView({ block: 'center' }));
            await takeShifts(page);
            const morph = () => Promise.all([viewportBox(page, ATC), page.evaluate((sel) => {
                const r = document.querySelector(sel)?.parentElement?.getBoundingClientRect();
                return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(',') : '';
            }, ATC)]);
            const holdAdd = async (route) => { await sleep(600); await route.continue(); };
            await page.route(/\/checkout\/cart\/add(\/|\?|$)/, holdAdd);
            const idle = await morph();
            await page.click(ATC);
            await sleep(80);
            const busy = await morph();
            const addedState = await page.waitForFunction((sel) => document.querySelector(sel)?.hasAttribute('data-hyperion-added'), ATC, { timeout: 30000 }).then(() => true).catch(() => false);
            await sleep(250);
            const added = await morph();
            const toastBox = await page.evaluate(() => {
                const n = document.querySelector('#hyperion-notification');
                const r = n?.getBoundingClientRect();
                return n && !n.hidden && r && r.width > 0 ? { bottom: Math.round(r.bottom), startGap: Math.round(r.left), endGap: Math.round(window.innerWidth - r.right), screen: window.innerHeight } : null;
            });
            await sleep(1500);
            const back = await morph();
            await page.unroute(/\/checkout\/cart\/add(\/|\?|$)/, holdAdd);
            const morphShifts = await takeShifts(page);
            const steady = [busy, added, back].every(([b, row]) => b === idle[0] && row === idle[1]);
            check('add to cart morph (phone): the button and its row keep their boxes through busy, "Added" and back, no layout shift',
                idle[0] !== '' && addedState && steady && sumShifts(morphShifts.counted) === 0,
                JSON.stringify({ idle, busy, added, back, shifts: shiftSummary(morphShifts.counted) }));
            check('toast (phone): the success toast shows at least 5.5rem above the bottom edge, centered',
                !!toastBox && toastBox.bottom <= toastBox.screen - 88 + 1 && Math.abs(toastBox.startGap - toastBox.endGap) <= 1, JSON.stringify(toastBox));

            // The confirm dialog of an hx-confirm control (a fixed trigger added for the check: no box in the flow).
            await page.evaluate(() => {
                const b = document.createElement('button');
                b.type = 'button';
                b.id = 'hyperion-e2e-confirm';
                b.textContent = 'Confirm';
                b.setAttribute('hx-get', location.pathname);
                b.setAttribute('hx-swap', 'none');
                b.setAttribute('hx-confirm', 'Layout check');
                b.style.cssText = 'position: fixed; inset-block-start: 0; inset-inline-start: 0;';
                document.body.appendChild(b);
                window.htmx?.process(b);
            });
            await sleep(300);
            await takeShifts(page);
            const rootWidth = () => page.evaluate(() => document.documentElement.getBoundingClientRect().width);
            const widthClosed = await rootWidth();
            await page.evaluate(() => document.getElementById('hyperion-e2e-confirm').click());
            const asked = await page.waitForSelector('hyperion-confirm dialog[open]', { timeout: 5000 }).then(() => true).catch(() => false);
            await sleep(400);
            const widthOpen = await rootWidth();
            await page.evaluate(() => document.querySelector('hyperion-confirm dialog[open] [data-hyperion-confirm-cancel]')?.click());
            await sleep(400);
            const confirmShifts = await takeShifts(page);
            check('confirm dialog (phone): opening and canceling it shifts nothing and keeps the page width',
                asked && widthOpen === widthClosed && sumShifts(confirmShifts.counted) === 0, JSON.stringify({ asked, widthClosed, widthOpen, shifts: shiftSummary(confirmShifts.counted) }));
            check('interactions (phone product page): no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
            await ctx.close();
        }

        // Listing on a phone: the toolbar summary row, the filter drawer.
        {
            const ctx = await context(true);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            await observeShifts(page);
            await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
            await sleep(1500);
            await takeShifts(page);
            // The row relative to the grid: scripting off adds the plain navigation to the header.
            const summaryBox = (p) => p.evaluate(() => {
                const row = document.querySelector('[data-hyperion-toolbar-summary]')?.getBoundingClientRect();
                const grid = document.querySelector('#hyperion-product-grid')?.getBoundingClientRect();
                return row && grid ? { dy: Math.round(row.top - grid.top), x: Math.round(row.x), w: Math.round(row.width), h: Math.round(row.height) } : null;
            });
            const upgraded = await summaryBox(page);
            const plainCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, javaScriptEnabled: false });
            const plain = await plainCtx.newPage();
            await plain.goto(base + CATEGORY, { waitUntil: 'load' });
            const plainRow = await summaryBox(plain);
            await plainCtx.close();
            check('toolbar summary row (phone): at least 48 px high, the same box in the grid with scripting off and after the components upgrade',
                !!upgraded && upgraded.h >= 48 && JSON.stringify(upgraded) === JSON.stringify(plainRow), JSON.stringify({ upgraded, plain: plainRow }));

            const widthAt = [await horizontalOverflow(page)];
            await page.click('[data-hyperion-filter-open]');
            const opened = await page.waitForFunction(() => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open'), null, { timeout: 10000 }).then(() => true).catch(() => false);
            await sleep(600);
            widthAt.push(await horizontalOverflow(page));
            await page.keyboard.press('Escape');
            const closed = await page.waitForFunction(() => !document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open'), null, { timeout: 10000 }).then(() => true).catch(() => false);
            await sleep(600);
            widthAt.push(await horizontalOverflow(page));
            const panels = await drawerPanels(page);
            const drawerShifts = await takeShifts(page);
            check('filter drawer (phone): opens and closes (Escape) without a layout shift, the page never scrolls sideways, the closed panel computes display none',
                opened && closed && sumShifts(drawerShifts.counted) === 0 && widthAt.every((w) => noSidewaysScroll(w, 390)) && panels.filters?.display === 'none',
                JSON.stringify({ opened, closed, widths: widthAt.map((w) => `${w.scrollWidth}/${w.clientWidth}/${w.innerWidth}`), filters: panels.filters, shifts: shiftSummary(drawerShifts.counted) }));
            check('interactions (phone listing): no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
            await ctx.close();
        }

        // Desktop: the search panel while typing.
        {
            const ctx = await context(false);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            await observeShifts(page);
            await page.goto(base + '/', { waitUntil: 'networkidle' });
            await sleep(1000);
            await takeShifts(page);
            await page.click('#search-toggle');
            const shown = await page.waitForSelector('[data-hyperion-search-panel]:not([hidden])', { timeout: 10000 }).then(() => true).catch(() => false);
            await page.locator('#header-search-input').pressSequentially('bag', { delay: 60 });
            const suggested = await page.waitForFunction(() => [...document.querySelectorAll('#hyperion-suggest-listbox [role="option"]')].some((o) => o.checkVisibility()), null, { timeout: 15000 }).then(() => true).catch(() => false);
            await sleep(1200);
            const searchShifts = await takeShifts(page);
            await page.keyboard.press('Escape');
            check('search panel (desktop): opening it and typing until the suggestions show produces no layout shift',
                shown && suggested && sumShifts(searchShifts.counted) === 0, JSON.stringify({ shown, suggested, shifts: shiftSummary(searchShifts.counted) }));
            check('interactions (desktop): no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
            await ctx.close();
        }
    }

    // ---- listing tiles: one height per row with and without reviews, the rating row on phones, the deferred estimate
    if (want('tiles')) {
        const RATING_SETTING = 'hyperion/catalog/tile_hide_rating_mobile';
        const measureTiles = async (mobile) => {
            const ctx = await context(mobile);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
            await sleep(1000);
            // Every tile rendered once: a deferred tile skips its rendering until it comes near the viewport.
            await page.evaluate(async () => {
                for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
                    window.scrollTo(0, y);
                    await new Promise((r) => setTimeout(r, 150));
                }
                window.scrollTo(0, 0);
            });
            await sleep(500);
            const facts = await page.evaluate(() => {
                const round = (v) => Math.round(v * 10) / 10;
                const grid = document.querySelector('[data-hyperion-tiles]');
                const items = [...(grid?.children ?? [])].filter((li) => li.querySelector(':scope > [data-hyperion-tile]'));
                const tiles = items.map((li) => {
                    const article = li.querySelector(':scope > [data-hyperion-tile]');
                    const a = article.getBoundingClientRect();
                    const rating = article.querySelector('[data-hyperion-tile-rating]');
                    const shown = !!rating && getComputedStyle(rating).display !== 'none';
                    const r = rating?.getBoundingClientRect();
                    // Both the stars and the first review link carry the review link marker; only the stars draw `hyperion-stars`.
                    const link = rating?.querySelector('[data-hyperion-review-link]');
                    const firstReview = !!link && !link.querySelector('.hyperion-stars');
                    const l = link?.getBoundingClientRect();
                    return {
                        id: article.getAttribute('data-product-id'),
                        top: Math.round(li.getBoundingClientRect().top + window.scrollY),
                        height: round(a.height),
                        marker: article.hasAttribute('data-hyperion-tile-rating-md'),
                        rating: rating ? getComputedStyle(rating).display : 'missing',
                        ratingHeight: shown ? round(r.height) : 0,
                        ratingOffset: shown ? round(r.top - a.top) : null,
                        priceOffset: round((article.querySelector('[data-hyperion-tile-price]')?.getBoundingClientRect().top ?? a.top) - a.top),
                        firstReview,
                        stars: !!rating?.querySelector('.hyperion-stars'),
                        linkInRow: !shown || !link || (l.height <= r.height + 0.5 && l.top >= r.top - 0.5 && l.bottom <= r.bottom + 0.5),
                        estimate: li.hasAttribute('data-hyperion-tile-deferred') ? getComputedStyle(li).containIntrinsicBlockSize : '',
                    };
                });
                // The heights the tiles ask for: the stretch of the row item turned off for the measurement.
                items.forEach((li) => { li.style.alignItems = 'flex-start'; });
                tiles.forEach((t, i) => { t.natural = round(items[i].querySelector(':scope > [data-hyperion-tile]').getBoundingClientRect().height); });
                items.forEach((li) => li.style.removeProperty('align-items'));
                return { mode: grid?.getAttribute('data-hyperion-list-mode') ?? '', tiles };
            });
            await ctx.close();
            return { ...facts, problems };
        };
        const spread = (values) => (values.length ? Math.max(...values) - Math.min(...values) : 0);
        const judge = (label, m, { hidden, marker, estimate }) => {
            const rows = [...m.tiles.reduce((map, t) => map.set(t.top, [...(map.get(t.top) ?? []), t]), new Map()).values()];
            const uneven = rows.filter((row) => row.length > 1 && (spread(row.map((t) => t.natural)) > 0.5
                || spread(row.map((t) => t.priceOffset)) > 0.5
                || spread(row.filter((t) => t.ratingOffset !== null).map((t) => t.ratingOffset)) > 0.5));
            const mixed = rows.filter((row) => row.some((t) => t.firstReview) && row.some((t) => t.stars)).length;
            const tallest = Math.max(0, ...m.tiles.map((t) => t.natural));
            check(`tiles (${label}): every row of tiles has one height and the same inner rows, tiles with and without reviews alike`,
                m.mode === 'grid' && rows.length > 1 && uneven.length === 0,
                JSON.stringify({ tiles: m.tiles.length, rows: rows.length, tallest, firstReviewTiles: m.tiles.filter((t) => t.firstReview).length, rowsWithBoth: mixed, uneven: uneven.slice(0, 2).map((row) => row.map((t) => `${t.id}:${t.natural}/${t.priceOffset}/${t.ratingOffset}`)) }));
            const rowState = hidden
                ? m.tiles.every((t) => t.rating === 'none')
                : m.tiles.every((t) => t.rating !== 'none' && t.rating !== 'missing' && Math.abs(t.ratingHeight - 16) <= 0.5);
            check(`tiles (${label}): the rating row is ${hidden ? 'hidden on every tile' : 'shown 16 px high on every tile'}, the tiles ${marker ? 'carry' : 'do not carry'} the phone marker, a first review link stays on one line inside the row`,
                m.tiles.length > 0 && rowState && m.tiles.every((t) => t.marker === marker && t.linkInRow),
                JSON.stringify(m.tiles.slice(0, 4).map((t) => ({ id: t.id, rating: t.rating, h: t.ratingHeight, marker: t.marker, firstReview: t.firstReview, linkInRow: t.linkInRow }))));
            const estimates = [...new Set(m.tiles.map((t) => t.estimate).filter(Boolean))];
            check(`tiles (${label}): the deferred tiles estimate their block size as ${estimate} (measured tallest tile ${tallest} px)`,
                estimates.length === 1 && estimates[0] === estimate, JSON.stringify({ estimates, tallest }));
            check(`tiles (${label}): no page errors, no HTTP 5xx`, m.problems.length === 0, m.problems.slice(0, 4).join(' | '));
        };
        if (runConfig) {
            try {
                runConfig.set(RATING_SETTING, '1');
                flushCaches();
                judge('phone, rating hidden on phones', await measureTiles(true), { hidden: true, marker: true, estimate: 'auto 380px' });
                judge('desktop, rating hidden on phones', await measureTiles(false), { hidden: false, marker: true, estimate: 'auto 460px' });
                runConfig.set(RATING_SETTING, '0');
                flushCaches();
                judge('phone, rating shown on phones', await measureTiles(true), { hidden: false, marker: false, estimate: 'auto 400px' });
                judge('desktop, rating shown on phones', await measureTiles(false), { hidden: false, marker: false, estimate: 'auto 460px' });
            } catch (e) {
                check('tiles run completed', false, e.message);
            } finally {
                runConfig.restore(RATING_SETTING);
                flushCaches();
            }
        } else {
            // The store as found: the phone marker tells which way the setting is.
            const phone = await measureTiles(true);
            const on = phone.tiles.length > 0 && phone.tiles.every((t) => t.marker);
            judge(`phone, rating ${on ? 'hidden' : 'shown'} on phones as found`, phone, { hidden: on, marker: on, estimate: on ? 'auto 380px' : 'auto 400px' });
            judge(`desktop, rating ${on ? 'hidden' : 'shown'} on phones as found`, await measureTiles(false), { hidden: false, marker: on, estimate: 'auto 460px' });
            console.log(`SKIP  tiles with the rating row ${on ? 'shown' : 'hidden'} on phones  -- no <slotDir> argument (the check switches ${RATING_SETTING} for the run)`);
        }
    }

    // ---- the quick add dialog opened from the "Choose options" link of a real tile
    if (want('quick-add')) {
        // The product with the largest dialog of the listing (most option groups, then most options).
        let product = null;
        let hosts = 0;
        {
            const ctx = await context(false);
            const page = await ctx.newPage();
            await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
            await sleep(1000);
            const host = await page.evaluate((dialog) => ({
                hosts: document.querySelectorAll('hyperion-quick-add').length,
                open: !!document.querySelector(dialog)?.open,
                definedAtLoad: !!customElements.get('hyperion-quick-add'),
                links: document.querySelectorAll('[data-hyperion-tile] a[data-hyperion-quick-add]').length,
            }), QUICK_ADD_DIALOG);
            hosts = host.hosts;
            if (hosts > 0) {
                check('quick add: one dialog host per page, closed and not yet defined at load (its chunk loads on intent), and the tiles offer it', host.hosts === 1 && !host.open && !host.definedAtLoad && host.links > 0, JSON.stringify(host));
                const ranked = await rankQuickAddProducts(page);
                product = ranked[0] ?? null;
                console.log(`NOTE  quick add product: ${product ? `${product.name} (id ${product.id}), ${product.groups} option groups, ${product.options} options; ${ranked.filter((p) => p.groups >= 3).length} of ${ranked.length} tile products have three or more groups` : 'none of the tile links answered'}`);
            }
            await ctx.close();
        }
        if (hosts === 0) {
            console.log('SKIP  quick add: the dialog opened from a tile  -- the listing prints no quick add dialog (the quick add is off)');
        } else if (!product) {
            check('quick add: a tile link of the listing leads to a dialog fragment', false, 'no tile link, or no fragment answered 200');
        } else {
            for (const mobile of [false, true]) {
                const name = mobile ? 'phone, slow network, 4x slower CPU' : 'desktop';
                const ctx = await context(mobile);
                const page = await ctx.newPage();
                const problems = [];
                watch(page, problems);
                if (mobile) await throttle(ctx, page);
                await observeShifts(page);
                try {
                    await page.goto(base + CATEGORY, { waitUntil: 'load' });
                    await page.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => {});
                    await sleep(1500);
                    await takeShifts(page);
                    const open = await openQuickAddFromTile(page, product.id, { tap: mobile, timeout: 30000 });
                    // The box is read once the open transition has finished (the card slides into place), the
                    // body shown right after the click is read at once.
                    const opening = await quickAddFacts(page);
                    const openMotion = open.opened ? await dialogSettled(page) : null;
                    const first = await quickAddFacts(page);
                    const loaded = open.opened && await quickAddLoaded(page, 60000);
                    await sleep(800);
                    if (open.opened) await dialogSettled(page);
                    const ready = await quickAddFacts(page);
                    // Every shift from the click until the product shows counts, the ones inside the input window too.
                    const shifts = await takeShifts(page);
                    const all = [...shifts.counted, ...shifts.input];
                    check(`quick add (${name}): the "Choose options" link of a tile opens the dialog, the product's options replace the skeleton and nothing shifts on the way`,
                        open.opened && !open.navigated && loaded && sumShifts(all) === 0,
                        JSON.stringify({ product: product.id, groups: product.groups, open, skeletonFirst: opening?.skeleton, shifts: shiftSummary(all) }));
                    const bar = await quickAddBar(page);
                    // A body that scrolls lets its content pass under the bar; one that does not must show the row whole.
                    if (ready?.bodyScrolls) {
                        console.log(`NOTE  quick add (${name}): the dialog body scrolls, the bar over the quantity row is not judged`);
                    } else {
                        check(`quick add (${name}): the Add to Cart bar starts under the quantity row when the content fits`,
                            bar.present && bar.qtyBottom !== null && bar.barTop >= bar.qtyBottom - 0.5,
                            JSON.stringify(bar));
                    }
                    if (mobile) {
                        const expected = Math.min(0.85 * (first?.innerHeight ?? 0), 544);
                        check(`quick add (${name}): the sheet is min(85dvh, 34rem) high with the skeleton and with the product`,
                            !!first && !!ready && Math.abs(first.height - expected) <= 1 && Math.abs(ready.height - expected) <= 1,
                            JSON.stringify({ expected, skeleton: first?.height, product: ready?.height }));
                        check(`quick add (${name}): the Add to Cart button can be pressed with the body at its top${ready?.bodyScrolls ? ' (the body scrolls: the bar sticks to its bottom edge)' : ''}`,
                            bar.present && bar.hitTestable && (!ready?.bodyScrolls || Math.abs(bar.barBottom - bar.bodyBottom) <= 1),
                            JSON.stringify({ bodyScrolls: ready?.bodyScrolls, ...bar }));
                    } else {
                        // Both boxes are settled ones. When the skeleton is still shown once the card is in place, its
                        // top is the one the product must keep; when the product already replaced it, the settled
                        // top is held to the fixed 64 px and the later sample must not move up or shrink.
                        check(`quick add (${name}): the card keeps its top (64 px) and only grows downward when the product arrives`,
                            !!first && !!ready && Math.abs(first.top - 64) <= 1 && Math.abs(ready.top - first.top) <= 0.5 && ready.height >= first.height - 0.5,
                            JSON.stringify({ openMotion, skeletonWhenSettled: first?.skeleton, loading: first, product: ready }));
                    }
                    check(`quick add (${name}): the focus moves into the dialog`, !!ready?.focusInside, ready?.focused ?? '');
                    await page.keyboard.press('Escape');
                    const closed = await page.waitForFunction((dialog) => !document.querySelector(dialog)?.open, QUICK_ADD_DIALOG, { timeout: 10000 }).then(() => true).catch(() => false);
                    await sleep(400);
                    const after = await quickAddFacts(page);
                    check(`quick add (${name}): Escape closes the dialog and the focus returns to the tile link`, closed && !!after?.focusOnOpener, JSON.stringify({ closed, focused: after?.focused }));
                } catch (e) {
                    check(`quick add run completed (${name})`, false, e.message);
                } finally {
                    check(`quick add (${name}): no page errors, no HTTP 5xx`, problems.length === 0, problems.slice(0, 4).join(' | '));
                    await ctx.close();
                }
            }
            // The first intent of a page: the chunk is requested by this very click or tap, the shopper stays on the listing.
            for (const mobile of [false, true]) {
                const ctx = await context(mobile);
                const page = await ctx.newPage();
                const problems = [];
                watch(page, problems);
                try {
                    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
                    await sleep(1000);
                    const open = await openQuickAddFromTile(page, product.id, { tap: mobile, warm: false, timeout: 20000 });
                    await sleep(500);
                    check(`quick add (${viewportName(mobile)}): a first ${mobile ? 'tap' : 'click'} on "Choose options", before the dialog chunk is loaded, opens the dialog and keeps the listing`,
                        !open.defined && open.opened && !open.navigated && page.url().startsWith(base + CATEGORY),
                        JSON.stringify({ ...open, url: page.url().replace(base, '') }));
                } catch (e) {
                    check(`quick add first intent run completed (${viewportName(mobile)})`, false, e.message);
                } finally {
                    check(`quick add first intent (${viewportName(mobile)}): no page errors, no HTTP 5xx`, problems.length === 0, problems.slice(0, 4).join(' | '));
                    await ctx.close();
                }
            }
        }
    }

    // ---- tile to product navigation: the shared image transition
    if (want('transition')) {
        // Written into sessionStorage (window globals do not survive the navigation): the reveal of each document.
        const revealProbe = () => {
            // Top frame only: a cross-origin frame of the page (a payment iframe) denies sessionStorage.
            if (window !== window.top) return;
            // The initial empty document of a tab has no storage either.
            if (!/^https?:$/.test(location.protocol)) return;
            const write = (patch) => {
                const key = 'e2e-vt-reveal:' + location.pathname;
                sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(key) || '{}'), ...patch }));
            };
            addEventListener('pagereveal', (event) => {
                const vt = event.viewTransition;
                write({ vt: !!vt, active: 'activeViewTransition' in document ? !!document.activeViewTransition : null, ready: vt ? 'pending' : 'none' });
                vt?.ready.then(() => write({ ready: 'ok' }), (e) => write({ ready: `rejected: ${e?.name ?? e}` }));
            });
            addEventListener('pageshow', (event) => { window.__e2ePersisted = event.persisted; });
        };
        const namedInline = (page) => page.evaluate(() => [...document.querySelectorAll('[style*="view-transition-name"]')].map((el) => `${el.localName}=${el.style.viewTransitionName}`));
        for (const [mobile, reduced] of [[false, false], [true, false], [false, true]]) {
            const name = `${viewportName(mobile)}${reduced ? ', reduced motion' : ''}`;
            const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile, reducedMotion: reduced ? 'reduce' : 'no-preference' });
            await ctx.addInitScript(revealProbe);
            const page = await ctx.newPage();
            const problems = [];
            watch(page, problems);
            try {
                await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
                await sleep(1000);
                // A listener registered after the listing's own: it sees the name the listing gave in the same event.
                const setup = await page.evaluate(() => {
                    addEventListener('pageswap', (event) => {
                        const named = [...document.querySelectorAll('img[data-tile-image]')].filter((img) => img.style.viewTransitionName === 'hyperion-product-image').length;
                        sessionStorage.setItem('e2e-vt-swap', JSON.stringify({ vt: !!event.viewTransition, named, target: event.activation?.entry?.url ?? '' }));
                    });
                    const link = document.querySelector('[data-hyperion-tile] h2 a[href]');
                    link?.closest('[data-hyperion-tile]')?.scrollIntoView({ block: 'center' });
                    return { bodyClass: document.body.classList.contains('hyperion-vt-product'), pageswap: 'onpageswap' in window, href: link?.href ?? '' };
                });
                await sleep(400);
                const link = page.locator('[data-hyperion-tile] h2 a[href]').first();
                await Promise.all([page.waitForURL((url) => url.href === setup.href, { timeout: 30000 }), mobile ? link.tap() : link.click()]);
                await page.waitForLoadState('networkidle').catch(() => {});
                await sleep(1200);
                const product = await page.evaluate(() => {
                    const main = document.querySelector('img[data-hyperion-gallery-main]');
                    return {
                        swap: JSON.parse(sessionStorage.getItem('e2e-vt-swap') || 'null'),
                        reveal: JSON.parse(sessionStorage.getItem('e2e-vt-reveal:' + location.pathname) || 'null'),
                        mainName: main ? getComputedStyle(main).viewTransitionName : 'no main image',
                    };
                });
                const productNamed = await namedInline(page);
                if (reduced) {
                    check(`product transition (${name}): a tile click names no image and runs no view transition, the product image is not named`,
                        setup.pageswap && product.swap?.vt === false && product.swap?.named === 0 && product.reveal?.vt === false && product.mainName === 'none' && productNamed.length === 0,
                        JSON.stringify({ setup, ...product, productNamed }));
                } else {
                    check(`product transition (${name}): tile to product navigation runs a named transition (one tile image named at the swap, the product image named, the transition ready) and raises no page error`,
                        setup.bodyClass && setup.pageswap && product.swap?.vt === true && product.swap?.named === 1 && product.swap?.target === setup.href
                            && product.reveal?.vt === true && product.reveal?.ready === 'ok' && product.mainName === 'hyperion-product-image' && productNamed.length === 0 && problems.length === 0,
                        JSON.stringify({ setup, ...product, productNamed, problems: problems.slice(0, 2) }));
                }
                await page.goBack({ waitUntil: 'load' });
                await page.waitForLoadState('networkidle').catch(() => {});
                await sleep(800);
                const back = { persisted: await page.evaluate(() => window.__e2ePersisted ?? null), named: await namedInline(page), path: new URL(page.url()).pathname };
                check(`product transition (${name}): after Back no element of the listing keeps a view transition name`,
                    back.path === new URL(base + CATEGORY).pathname && back.named.length === 0, JSON.stringify(back));
            } catch (e) {
                check(`product transition run completed (${name})`, false, e.message);
            } finally {
                check(`product transition (${name}): no page errors, no HTTP 5xx`, problems.length === 0, problems.slice(0, 4).join(' | '));
                await ctx.close();
            }
        }
    }

    // ---- drawers on a phone: closed panels take no box; one opened while the header is hidden is laid out against the viewport
    if (want('drawers')) {
        const ctx = await context(true);
        const page = await ctx.newPage();
        const problems = [];
        watch(page, problems);
        await observeShifts(page);
        try {
            await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
            await sleep(1500);
            await takeShifts(page);
            const autohide = await page.evaluate(() => !!document.querySelector('[data-hyperion-header-autohide~="mobile"]'));
            // The header never hides while the focus is inside it: a drawer that closed gave the focus back to its trigger.
            const scrollDown = async () => {
                await page.evaluate(() => document.activeElement?.blur?.());
                for (let i = 0; i < 8; i++) {
                    await page.evaluate(() => window.scrollBy(0, 60));
                    await sleep(60);
                }
                await sleep(400);
                return (await horizontalOverflow(page)).headerHidden;
            };
            const MENU = '.page-header hyperion-dropdown[placement="drawer"], header hyperion-dropdown[placement="drawer"]';
            const closedFacts = async () => ({ facts: await horizontalOverflow(page), panels: await drawerPanels(page) });
            const allClosed = (panels) => ['menu', 'filters', 'minicart'].every((k) => panels[k] === null || panels[k].display === 'none');
            const hidden = await scrollDown();
            const closed = await closedFacts();
            check('drawers (phone): with the header hidden by the scroll, every closed drawer panel computes display none and the page does not scroll sideways',
                (!autohide || hidden) && closed.panels.menu !== null && closed.panels.minicart !== null && allClosed(closed.panels) && noSidewaysScroll(closed.facts, 390),
                JSON.stringify({ autohide, hidden, ...closed }));
            const fitsViewport = (p) => !!p && p.display !== 'none' && Math.abs(p.rect.top) <= 1 && Math.abs(p.rect.bottom - 844) <= 1 && Math.abs(p.rect.right - 390) <= 1 && p.rect.left >= -1;
            const openWhileHidden = async (open, close, key) => {
                const wasHidden = await scrollDown();
                await page.evaluate(open, MENU);
                await sleep(600);
                const facts = await horizontalOverflow(page);
                const panel = (await drawerPanels(page))[key];
                const translate = await page.evaluate(() => getComputedStyle(document.querySelector('.page-header') ?? document.body).translate);
                await page.evaluate(close, MENU);
                await sleep(600);
                const after = await closedFacts();
                return { wasHidden, facts, panel, translate, closedAfter: after.panels[key]?.display ?? null, sidewaysAfter: !noSidewaysScroll(after.facts, 390) };
            };
            for (const [label, key, open, close] of [
                ['the mini-cart', 'minicart', () => document.querySelector('hyperion-mini-cart').openPanel(), () => document.querySelector('hyperion-mini-cart').close()],
                ['the navigation drawer', 'menu', (sel) => document.querySelector(sel).show(), (sel) => document.querySelector(sel).close()],
            ]) {
                const run = await openWhileHidden(open, close, key);
                check(`drawers (phone): ${label} opened while the header was hidden is laid out against the viewport (top 0, bottom 844, inline end 390), the header carries no translate, and closed again it takes no box`,
                    (!autohide || run.wasHidden) && fitsViewport(run.panel) && run.translate === 'none' && noSidewaysScroll(run.facts, 390) && run.closedAfter === 'none' && !run.sidewaysAfter,
                    JSON.stringify(run));
            }
            const sheetHidden = await scrollDown();
            await page.keyboard.press('Control+k');
            await sleep(600);
            const sheet = await page.evaluate(() => {
                const p = document.querySelector('[data-hyperion-search-panel]');
                const r = p?.getBoundingClientRect();
                return p && !p.hidden && r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) } : null;
            });
            const sheetFacts = await horizontalOverflow(page);
            await page.keyboard.press('Escape');
            await sleep(500);
            check('drawers (phone): the search sheet opened with Ctrl+K while the header was hidden covers the viewport (0..390 x 0..844) and the page does not scroll sideways',
                (!autohide || sheetHidden) && !!sheet && Math.abs(sheet.top) <= 1 && Math.abs(sheet.bottom - 844) <= 1 && Math.abs(sheet.left) <= 1 && Math.abs(sheet.right - 390) <= 1 && noSidewaysScroll(sheetFacts, 390),
                JSON.stringify({ sheetHidden, sheet, sheetFacts }));
            const passShifts = await takeShifts(page);
            check('drawers (phone): no layout shift across the header hide, the drawers and the search sheet', sumShifts(passShifts.counted) === 0, shiftSummary(passShifts.counted) || 'none');
            // Right to left (no store view needs it here: the direction is set on the root for the check).
            const dir = await page.evaluate(() => { const before = document.documentElement.getAttribute('dir'); document.documentElement.setAttribute('dir', 'rtl'); window.scrollTo(0, 0); return before; });
            await sleep(400);
            await scrollDown();
            const rtl = await closedFacts();
            await page.evaluate((before) => { if (before === null) document.documentElement.removeAttribute('dir'); else document.documentElement.setAttribute('dir', before); }, dir);
            check('drawers (phone, right to left): the closed panels take no box and the page does not scroll sideways', allClosed(rtl.panels) && noSidewaysScroll(rtl.facts, 390), JSON.stringify(rtl));
        } catch (e) {
            check('drawers run completed (phone)', false, e.message);
        } finally {
            check('drawers (phone): no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
            await ctx.close();
        }
    }

    // ---- the checkout typed on a phone until the header hides: the page must never grow wider than the screen
    if (want('overflow')) {
        const problems = [];
        let ctx;
        try {
            ctx = await checkoutContext(true);
            const page = await ctx.newPage();
            watch(page, problems);
            await addToCart(page);
            await openCheckout(page);
            const autohide = await page.evaluate(() => !!document.querySelector('[data-hyperion-header-autohide~="mobile"]'));
            const samples = [];
            const sample = async (label) => samples.push({ label, ...(await horizontalOverflow(page)) });
            await sample('load');
            // Each field gets the focus (the browser scrolls it into view, clear of the fixed Place Order bar) and is
            // typed into, as a shopper moving from field to field does.
            const type = async (selector, text) => {
                const field = page.locator(selector);
                await field.focus();
                await sleep(150);
                await field.pressSequentially(text, { delay: 30 });
            };
            await type('#hc-contact-email', `hyperion.overflow.${Date.now()}@example.com`);
            await sample('email');
            await type('#hc-shipping-firstname', ADDRESS_US.firstname);
            await type('#hc-shipping-lastname', ADDRESS_US.lastname);
            await page.locator('#hc-shipping-country_id').selectOption(ADDRESS_US.country_id);
            await sample('name and country');
            await type('#hc-shipping-street_0', ADDRESS_US.street_0);
            await sample('street');
            await type('#hc-shipping-city', ADDRESS_US.city);
            if (await page.locator('#hc-shipping-region_id').count()) await page.locator('#hc-shipping-region_id').selectOption({ label: ADDRESS_US.region }).catch(() => {});
            await sample('city and region');
            await type('#hc-shipping-postcode', ADDRESS_US.postcode);
            await sample('postcode');
            await type('#hc-shipping-telephone', ADDRESS_US.telephone);
            await page.locator('#hc-shipping-telephone').blur();
            await sample('telephone');
            if (!samples.some((s) => s.headerHidden)) {
                // The fields fit above the fold of this store: scroll on until the header hides.
                for (let i = 0; i < 6; i++) {
                    await page.evaluate(() => window.scrollBy(0, 80));
                    await sleep(80);
                }
                await sleep(400);
                await sample('scrolled');
            }
            const rates = await waitForRates(page);
            await sleep(800);
            await sample('rates');
            const radios = methodRadios(page);
            const count = await radios.count();
            let picked = false;
            let error = '';
            if (count > 0) {
                try {
                    await radios.nth(count - 1).check({ timeout: 10000 });
                    picked = true;
                } catch (e) {
                    error = String(e.message).split('\n')[0];
                }
            }
            await sleep(800);
            await sample('method chosen');
            const wider = samples.filter((s) => !noSidewaysScroll(s, 390));
            check('checkout on a phone: the page never scrolls sideways while the address is typed, after the header hid and after the rates arrived (scroll width equals client width, layout viewport 390 px)',
                (!autohide || samples.some((s) => s.headerHidden)) && wider.length === 0,
                JSON.stringify({ autohide, wider, samples: samples.map((s) => `${s.label} ${s.scrollWidth}/${s.clientWidth}/${s.innerWidth}${s.headerHidden ? ' hidden' : ''}`) }));
            check('checkout on a phone: a shipping method below the first screen is chosen with a plain check (nothing intercepts the tap)', rates && picked, error || `${count} methods`);
            const panels = await drawerPanels(page);
            check('checkout on a phone: the closed navigation drawer and mini-cart panels compute display none', [panels.menu, panels.minicart].every((p) => p === null || p.display === 'none'), JSON.stringify(panels));
        } catch (e) {
            check('checkout overflow run completed (phone)', false, e.message);
        } finally {
            check('checkout overflow (phone): no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
            await ctx?.close();
        }
    }

    // ---- Load previous: page 2 prepended above the tiles, the view anchored (infinite loading on the button for the run)
    if (want('prepend')) {
        if (!runConfig) {
            console.log('SKIP  prepend: Load previous keeps the first visible tile in place  -- no <slotDir> argument (the check switches infinite loading to the button)');
        } else {
            const problems = [];
            let ctx;
            try {
                runConfig.set('hyperion/catalog/infinite_scroll', 'button');
                flushCaches();
                ctx = await context(false);
                const page = await ctx.newPage();
                watch(page, problems);
                await observeShifts(page);
                await page.goto(base + CATEGORY + (CATEGORY.includes('?') ? '&' : '?') + 'p=3', { waitUntil: 'networkidle' });
                await sleep(1500);
                const hasPrevious = await page.locator('[data-hyperion-load-previous-button]').count() > 0;
                check('prepend: landing on page 3 of a listing with the Load more button shows "Load previous products"', hasPrevious);
                if (hasPrevious) {
                    await page.evaluate(() => document.querySelector('[data-hyperion-load-previous-button]').scrollIntoView({ block: 'center' }));
                    await sleep(600);
                    const anchor = (id) => page.evaluate((wanted) => {
                        const list = [...document.querySelectorAll('[data-hyperion-tile]')];
                        const tile = wanted ? list.find((t) => t.getAttribute('data-product-id') === wanted) : list.find((t) => { const r = t.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; });
                        return { id: tile?.getAttribute('data-product-id') ?? '', top: Math.round((tile?.getBoundingClientRect().top ?? 0) * 10) / 10, tiles: list.length, url: location.href };
                    }, id);
                    const before = await anchor(null);
                    await takeShifts(page);
                    // Every shift from the click until the grid settled counts, the ones inside the input window too.
                    await Promise.all([
                        page.waitForResponse((r) => /[?&]append=prev(&|$)/.test(r.url()), { timeout: 30000 }).catch(() => null),
                        page.click('[data-hyperion-load-previous-button]'),
                    ]);
                    await page.waitForFunction(() => !document.querySelector('#hyperion-product-grid .htmx-request, #hyperion-product-grid.htmx-request, #hyperion-load-previous.htmx-request, .htmx-settling, .htmx-swapping'), null, { timeout: 15000 }).catch(() => {});
                    await page.waitForLoadState('networkidle').catch(() => {});
                    await sleep(500);
                    const after = await anchor(before.id);
                    const prependShifts = await takeShifts(page);
                    check('prepend (desktop): Load previous puts page 2 before the tiles, the first visible tile keeps its place within 2 px, the address stays on page 3 and nothing shifts',
                        before.id !== '' && after.tiles > before.tiles && Math.abs(after.top - before.top) <= 2 && after.url === before.url && sumShifts(prependShifts.counted) + sumShifts(prependShifts.input) === 0,
                        JSON.stringify({ before, after, shifts: shiftSummary([...prependShifts.counted, ...prependShifts.input]) }));
                }
            } catch (e) {
                check('prepend run completed', false, e.message);
            } finally {
                runConfig.restore('hyperion/catalog/infinite_scroll');
                flushCaches();
                check('prepend: no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
                await ctx?.close();
            }
        }
    }

    // ---- checkout: the guest flow, step by step, desktop and phone, throttled
    if (want('checkout-flow')) {
        for (const mobile of VIEWPORTS) {
            const name = viewportName(mobile);
            const problems = [];
            const steps = [];
            let ctx;
            try {
                ctx = await checkoutContext(mobile);
                const page = await ctx.newPage();
                watch(page, problems);
                await observeShifts(page);
                await addToCart(page);
                await throttle(ctx, page);
                const settle = trackNetwork(page);
                const step = async (title, action) => {
                    await takeShifts(page);
                    const note = await action();
                    await settle();
                    const { counted, input } = await takeShifts(page);
                    const cls = counted.reduce((a, s) => a + s.value, 0);
                    steps.push({ step: title, cls, note: note || '', shifts: counted, inputShifts: input });
                    console.log(`  STEP   ${name} ${title}: ${cls.toFixed(4)}${counted.length ? '  ' + shiftSummary(counted).slice(0, 600) : ''}${input.length ? `  (within 500 ms of an input, not counted: ${input.reduce((a, s) => a + s.value, 0).toFixed(4)})` : ''}${note ? '  [' + note + ']' : ''}`);
                };
                const email = page.locator('#hc-contact-email');
                // The load is measured from the navigation: the observer is buffered and installed before any script.
                await page.goto('about:blank');
                await openCheckout(page);
                await settle();
                {
                    const { counted, input } = await takeShifts(page);
                    const cls = counted.reduce((a, s) => a + s.value, 0);
                    steps.push({ step: 'load', cls, note: '', shifts: counted, inputShifts: input });
                    console.log(`  STEP   ${name} load: ${cls.toFixed(4)}${counted.length ? '  ' + shiftSummary(counted).slice(0, 600) : ''}`);
                }
                await step('email typed, invalid', async () => { await email.pressSequentially('not-an-email', { delay: 40 }); });
                await step('email typed, valid', async () => { await email.fill(''); await email.pressSequentially(`hyperion.cls.${Date.now()}@example.com`, { delay: 25 }); });
                // Later than the input window: a shift caused by the blur or by the availability answer is counted.
                await step('email blur', async () => { await sleep(700); await email.blur(); });
                await step('country United States', async () => { await page.locator('#hc-shipping-country_id').selectOption('US'); });
                await step('country United States to Italy', async () => { await page.locator('#hc-shipping-country_id').selectOption('IT'); });
                await step('address completed', async () => {
                    await fillAddress(page, ADDRESS_IT, { skipCountry: true });
                    return (await waitForRates(page)) ? `${await methodRadios(page).count()} usable shipping methods` : 'no shipping method arrived';
                });
                // The method change needs two usable methods; a store may ship abroad with one only.
                if (await methodRadios(page).count() < 2) {
                    await step('address changed to the United States', async () => {
                        await fillAddress(page, ADDRESS_US);
                        await page.waitForFunction(() => document.querySelectorAll('shipping-method-list [data-estimate-state="ready"] input[type="radio"]:not([disabled])').length > 1, null, { timeout: 45000 }).catch(() => {});
                        return `${await methodRadios(page).count()} usable shipping methods`;
                    });
                }
                let changed = false;
                await step('shipping method changed', async () => { changed = await changeShippingMethod(page); return changed ? '' : 'no second usable shipping method for this address'; });
                await step('reload', async () => {
                    await page.reload({ waitUntil: 'load' });
                    await page.waitForSelector('[data-hyperion-place-order] button', { timeout: 45000 });
                });
                const dirty = steps.filter((s) => s.cls > 0);
                checkStill(`checkout flow: no layout shift through ${steps.length} steps of a guest (${name}, slow network, 4x slower CPU)`, true, { shift: Math.max(0, ...steps.map((s) => s.cls)) }, dirty.length ? dirty.map((s) => `${s.step} ${s.cls.toFixed(4)}`).join(' || ') : steps.map((s) => s.step).join(', '));
                check(`checkout flow: the address gets shipping methods and a second one can be chosen (${name})`, changed, steps.filter((s) => s.note).map((s) => `${s.step}: ${s.note}`).join('; '));
            } catch (e) {
                check(`checkout flow completed (${name})`, false, e.message);
            } finally {
                dump.flow[name] = steps;
                check(`checkout flow: no page errors, no HTTP 5xx (${name})`, problems.length === 0, problems.slice(0, 4).join(' | '));
                await ctx?.close();
            }
        }
    }

    // ---- checkout: skeleton against the application, guest, fresh quote and hydrated quote
    if (want('checkout-parity')) {
        for (const mobile of VIEWPORTS) {
            const name = viewportName(mobile);
            const problems = [];
            let ctx;
            try {
                ctx = await checkoutContext(mobile);
                const page = await ctx.newPage();
                await addToCart(page);
                dump.parity[`guest ${name}`] = reportParity('guest', mobile, await measureCheckoutParity(ctx, problems));
                // The same guest with an address and a shipping method saved on the quote: what a reload shows.
                const settle = trackNetwork(page);
                await openCheckout(page);
                await page.locator('#hc-contact-email').fill(`hyperion.cls.${Date.now()}@example.com`);
                await page.locator('#hc-contact-email').blur();
                await fillAddress(page, ADDRESS_IT);
                const rates = await waitForRates(page);
                await settle();
                await page.close();
                check(`checkout skeleton (guest with a saved quote, ${name}): the address was saved with a shipping method`, rates);
                dump.parity[`guest with a saved quote ${name}`] = reportParity('guest with a saved quote', mobile, await measureCheckoutParity(ctx, problems));
            } catch (e) {
                check(`checkout skeleton completed (guest, ${name})`, false, e.message);
            } finally {
                check(`checkout skeleton: no page errors, no HTTP 5xx (guest, ${name})`, problems.length === 0, problems.slice(0, 4).join(' | '));
                await ctx?.close();
            }
        }
    }

    // ---- checkout: a customer, first with an address typed in the checkout, then with a saved address
    if (want('checkout-customer')) {
        const given = option('--customer');
        const customer = given ? { email: given.slice(0, given.indexOf(':')), password: given.slice(given.indexOf(':') + 1), registered: false } : { email: `hyperion.cls.${Date.now()}@example.com`, password: `Cls-${Date.now()}-layout`, registered: true };
        dump.customer.email = customer.email;
        const sessions = [];
        const problems = [];
        const signIn = async (page) => {
            if (customer.registered && !customer.created) {
                await page.goto(base + '/customer/account/create/', { waitUntil: 'networkidle' });
                const form = page.locator('form:has(input[name="password_confirmation"])');
                await form.locator('input[name="firstname"]').fill('Ada');
                await form.locator('input[name="lastname"]').fill('Layout');
                await form.locator('input[name="email"]').fill(customer.email);
                // A store can ask for an address on the registration form.
                if (await form.locator('input[name="telephone"]').count() > 0) {
                    customer.addressAtRegistration = true;
                    await form.locator('input[name="telephone"]').fill('5550100');
                    await form.locator('input[name="street[0]"]').fill('1 Layout Street');
                    await form.locator('select[name="country_id"]').selectOption('US');
                    await form.locator('select[name="region_id"]').selectOption({ label: 'Michigan' });
                    await form.locator('input[name="city"]').fill('Calder');
                    await form.locator('input[name="postcode"]').fill('49628');
                }
                await form.locator('input[name="password"]').fill(customer.password);
                await form.locator('input[name="password_confirmation"]').fill(customer.password);
                await Promise.all([page.waitForURL(/customer\/account\/(index\/)?$/, { timeout: 45000 }).catch(() => {}), form.locator('button[type="submit"]').first().click()]);
                customer.created = true;
            } else {
                await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
                const form = page.locator('form:has(input[name="login[username]"])');
                await form.locator('input[name="login[username]"]').fill(customer.email);
                await form.locator('input[name="login[password]"]').fill(customer.password);
                await Promise.all([page.waitForURL(/customer\/account\/(index\/)?$/, { timeout: 45000 }).catch(() => {}), form.locator('button[type="submit"]').first().click()]);
            }
            await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
            return !page.url().includes('/login');
        };
        // The reload of a customer whose quote already carries an address and a method, throttled.
        const reloadShift = async (ctx, scenario, mobile) => {
            const page = await ctx.newPage();
            watch(page, problems);
            await observeShifts(page);
            await throttle(ctx, page);
            const settle = trackNetwork(page);
            await openCheckout(page);
            await settle();
            const load = await takeShifts(page);
            await page.reload({ waitUntil: 'load' });
            await page.waitForSelector('[data-hyperion-place-order] button', { timeout: 45000 });
            await settle();
            const reload = await takeShifts(page);
            await page.close();
            const sum = (list) => list.reduce((a, s) => a + s.value, 0);
            for (const [title, taken] of [['load', load], ['reload', reload]]) console.log(`  STEP   ${viewportName(mobile)} ${scenario}, ${title}: ${sum(taken.counted).toFixed(4)}${taken.counted.length ? '  ' + shiftSummary(taken.counted).slice(0, 600) : ''}`);
            checkStill(`checkout flow: no layout shift when a ${scenario} loads and reloads the checkout (${viewportName(mobile)}, slow network, 4x slower CPU)`, true, { shift: Math.max(sum(load.counted), sum(reload.counted)) }, `load ${sum(load.counted).toFixed(4)}, reload ${sum(reload.counted).toFixed(4)}${load.counted.length + reload.counted.length ? '  ' + shiftSummary([...load.counted, ...reload.counted]).slice(0, 300) : ''}`);
            return [{ step: 'load', cls: sum(load.counted), shifts: load.counted, inputShifts: load.input }, { step: 'reload', cls: sum(reload.counted), shifts: reload.counted, inputShifts: reload.input }];
        };
        try {
            for (const mobile of VIEWPORTS) {
                // One sign in: the second viewport reuses the session cookies of the first.
                const ctx = await checkoutContext(mobile, sessions.length ? await sessions[0].ctx.storageState() : undefined);
                sessions.push({ mobile, ctx });
                const page = await ctx.newPage();
                let signedIn;
                if (sessions.length === 1) {
                    signedIn = await signIn(page);
                } else {
                    await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
                    signedIn = !page.url().includes('/login');
                }
                check(`checkout customer: ${customer.registered && sessions.length === 1 ? 'a new customer is registered and' : 'the customer is'} signed in (${viewportName(mobile)})`, signedIn, customer.email);
                await page.close();
            }
            // 1. No saved address: the customer types one in the checkout, the quote keeps it with the method.
            {
                const page = await sessions[0].ctx.newPage();
                const settle = trackNetwork(page);
                await addToCart(page);
                await openCheckout(page);
                const cards = await page.locator('[data-hyperion-address-card]').count();
                if (customer.addressAtRegistration) {
                    check('checkout customer: the address the registration form asked for is offered as a saved address', cards >= 1, `${cards} saved address cards`);
                } else {
                    check('checkout customer: the customer starts without a saved address (the address form is offered)', cards === 0 && await page.locator('#hc-shipping-firstname').count() === 1, `${cards} saved address cards`);
                }
                if (cards === 0) await fillAddress(page, ADDRESS_US);
                const rates = await waitForRates(page);
                await settle();
                await page.close();
                check('checkout customer: the typed address was saved with a shipping method', rates);
            }
            for (const { mobile, ctx } of sessions) {
                const scenario = 'customer with a typed address on the quote';
                dump.customer[`${scenario} ${viewportName(mobile)}`] = await reloadShift(ctx, scenario, mobile);
                dump.parity[`${scenario} ${viewportName(mobile)}`] = reportParity(scenario, mobile, await measureCheckoutParity(ctx, problems));
            }
            // 2. A saved address: added in the address book, then selected in the checkout.
            {
                const page = await sessions[0].ctx.newPage();
                await page.goto(base + '/customer/address/new/', { waitUntil: 'networkidle' });
                const form = page.locator('form:has(input[name="street[0]"])');
                await form.locator('input[name="telephone"]').fill(ADDRESS_US.telephone);
                await form.locator('input[name="street[0]"]').fill(ADDRESS_US.street_0);
                await form.locator('select[name="country_id"]').selectOption('US');
                await form.locator('input[name="city"]').fill(ADDRESS_US.city);
                await form.locator('select[name="region_id"]').selectOption({ label: ADDRESS_US.region });
                await form.locator('input[name="postcode"]').fill(ADDRESS_US.postcode);
                await Promise.all([page.waitForURL(/customer\/address\/(index\/)?$/, { timeout: 45000 }).catch(() => {}), form.locator('button[type="submit"]').first().click()]);
                const settle = trackNetwork(page);
                await openCheckout(page);
                await settle();
                const cards = await page.locator('[data-hyperion-address-card]').count();
                check('checkout customer: the saved address is offered as a card', cards > 0, `${cards} cards`);
                if (cards > 0) {
                    const radio = page.locator('[data-hyperion-address-card] input[type="radio"]').first();
                    if (await radio.count() && !(await radio.isChecked())) await radio.check();
                }
                const rates = await waitForRates(page);
                await settle();
                await page.close();
                check('checkout customer: the saved address has a shipping method on the quote', rates);
            }
            for (const { mobile, ctx } of sessions) {
                const scenario = 'customer with a saved address';
                dump.customer[`${scenario} ${viewportName(mobile)}`] = await reloadShift(ctx, scenario, mobile);
                dump.parity[`${scenario} ${viewportName(mobile)}`] = reportParity(scenario, mobile, await measureCheckoutParity(ctx, problems));
            }
        } catch (e) {
            check('checkout customer run completed', false, e.message);
        } finally {
            check('checkout customer: no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
            for (const { ctx } of sessions) await ctx.close();
        }
    }

    // ---- checkout: the address fields a module declares, under the saved address cards of a customer
    if (want('checkout-order-fields')) {
        const TITLE = 'checkout order fields: the declared address fields under the saved address cards';
        const MODULE = 'Magentofullstackdev_HyperionSampleExtension';
        const FIELD_SWITCH = 'hyperion_sample_extension/general/delivery_field';
        const moduleEnabled = () => {
            try {
                return compose('php-fpm', `cd /var/www/html && php -r '$c = include "app/etc/config.php"; echo (int) ($c["modules"]["${MODULE}"] ?? 0);'`, 'www-data').trim() === '1';
            } catch {
                return false;
            }
        };
        if (!runConfig) {
            console.log(`SKIP  ${TITLE}  -- no <slotDir> argument (the part switches the sample field on for the run)`);
        } else if (!moduleEnabled()) {
            console.log(`SKIP  ${TITLE}  -- ${MODULE} is not enabled on this install (node e2e/install-dev-modules.mjs <slotDir>)`);
        } else {
            const problems = [];
            const contexts = [];
            const customerContext = customerSession('fields', 'checkout order fields');
            try {
                runConfig.set(FIELD_SWITCH, '1');
                flushCaches();
                for (const mobile of VIEWPORTS) contexts.push({ mobile, ctx: await customerContext(mobile) });
                // The quote: a saved address in the country of the field, selected, with a shipping method.
                {
                    const page = await contexts[0].ctx.newPage();
                    watch(page, problems);
                    await page.goto(base + '/customer/address/new/', { waitUntil: 'networkidle' });
                    const form = page.locator('form:has(input[name="street[0]"])');
                    await form.locator('input[name="telephone"]').fill(ADDRESS_IT.telephone);
                    await form.locator('input[name="street[0]"]').fill(ADDRESS_IT.street_0);
                    await form.locator('select[name="country_id"]').selectOption('IT');
                    await form.locator('input[name="city"]').fill(ADDRESS_IT.city);
                    await form.locator('select[name="region_id"]').selectOption({ label: ADDRESS_IT.region });
                    await form.locator('input[name="postcode"]').fill(ADDRESS_IT.postcode);
                    await Promise.all([page.waitForURL(/customer\/address\/(index\/)?$/, { timeout: 45000 }).catch(() => {}), form.locator('button[type="submit"]').first().click()]);
                    const settle = trackNetwork(page);
                    await addToCart(page);
                    await openCheckout(page);
                    await settle();
                    const card = page.locator('[data-hyperion-address-card]', { hasText: ADDRESS_IT.city }).first();
                    check('checkout order fields: the saved Italian address is offered as a card', await card.count() === 1);
                    const radio = card.locator('input[type="radio"]');
                    if (!(await radio.isChecked())) await radio.check();
                    const rates = await waitForRates(page);
                    await settle();
                    const shown = await page.locator('[data-hyperion-address-order-fields] input').count();
                    await page.close();
                    check('checkout order fields: the declared field shows under the cards and the quote has a shipping method', rates && shown === 1, `${shown} fields`);
                }
                for (const { mobile, ctx } of contexts) {
                    const name = `checkout order fields (${viewportName(mobile)})`;
                    const page = await ctx.newPage();
                    watch(page, problems);
                    await observeShifts(page);
                    await throttle(ctx, page);
                    const settle = trackNetwork(page);
                    await openCheckout(page);
                    await settle();
                    const load = await takeShifts(page);
                    await page.reload({ waitUntil: 'load' });
                    await page.waitForSelector('[data-hyperion-place-order] button', { timeout: 45000 });
                    await settle();
                    const reload = await takeShifts(page);
                    await page.close();
                    const all = [...load.counted, ...reload.counted];
                    checkStill(`${name}: no layout shift when the checkout loads and reloads (slow network, 4x slower CPU)`, true, { shift: Math.max(sumShifts(load.counted), sumShifts(reload.counted)) },
                        `load ${sumShifts(load.counted).toFixed(4)}, reload ${sumShifts(reload.counted).toFixed(4)}${all.length ? '  ' + shiftSummary(all).slice(0, 300) : ''}`);
                    const m = await measureCheckoutParity(ctx, problems);
                    dump.parity[`order fields ${viewportName(mobile)}`] = reportParity('customer with a declared address field', mobile, m);
                    const [sk, first, settled] = [m.skeleton.rects['address-order-fields'], m.first?.rects['address-order-fields'], m.settled.rects['address-order-fields']];
                    checkStill(`${name}: the field keeps the box the skeleton reserved, from the first frame on`, !!sk, { pairs: [[sk, first], [first, settled]] },
                        `skeleton ${box(sk)} | first frame ${box(first)} | settled ${box(settled)}`);
                }
                // The field dropped from the page's configuration: the skeleton reserves nothing for it.
                runConfig.set(FIELD_SWITCH, '0');
                flushCaches();
                const m = await measureCheckoutParity(contexts[0].ctx, problems);
                check('checkout order fields: with the field switched off neither the skeleton nor the application keeps a row for it',
                    m.skeleton.mode === 'skeleton' && !m.skeleton.rects['address-order-fields'] && !m.settled.rects['address-order-fields'],
                    `skeleton ${box(m.skeleton.rects['address-order-fields'])} | settled ${box(m.settled.rects['address-order-fields'])}`);
            } catch (e) {
                check('checkout order fields run completed', false, e.message);
            } finally {
                runConfig.restore(FIELD_SWITCH);
                flushCaches();
                check('checkout order fields: no page errors, no HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
                for (const { ctx } of contexts) await ctx.close();
            }
        }
    }

    // ---- checkout kits: the server placeholders of the courier note and of the delivery date, guest and customer
    if (want('checkout-kits')) {
        const deliveryInstalled = () => {
            try {
                return compose('php-fpm', 'cd /var/www/html && php -r \'$c = include "app/etc/config.php"; echo (int) ($c["modules"]["Magentofullstackdev_HyperionDelivery"] ?? 0);\'', 'www-data').trim() === '1';
            } catch {
                return false;
            }
        };
        if (!runConfig) {
            console.log('SKIP  checkout kits: the placeholders of the courier note and of the delivery date  -- no <slotDir> argument (the part switches the delivery settings for the run)');
        } else if (!deliveryInstalled()) {
            console.log('SKIP  checkout kits: the placeholders of the courier note and of the delivery date  -- Magentofullstackdev_HyperionDelivery is not enabled on this install');
        } else {
            const SLOT_ROWS = JSON.stringify({
                _1: { code: 'morning', label: 'Morning', from: '09:00', to: '13:00', weekdays: '', methods: '' },
                _2: { code: 'afternoon', label: 'Afternoon', from: '14:00', to: '18:00', weekdays: '', methods: '' },
            });
            const DATE_OFF = { 'hyperion_delivery/date/enabled': '0' };
            const DATE_ON = { 'hyperion_delivery/date/enabled': '1', 'hyperion_delivery/date/required': '0', 'hyperion_delivery/slots/enabled': '0' };
            const NOTE_ON = { 'hyperion_delivery/note/enabled': '1', 'hyperion_delivery/note/leave_safe': '0' };
            // What the settled page shows of the kits.
            const kitFacts = (page) => page.evaluate(() => ({
                kits: [...document.querySelectorAll('hc-delivery-date, hc-delivery-note')].map((el) => el.localName.replace(/^hc-/, '')),
                leaveSafe: document.querySelectorAll('hc-delivery-note input[name="hyperion_leave_safe"]').length,
                dayOptions: document.querySelectorAll('hc-delivery-date [data-delivery-date-days] select option').length,
                dayChosen: document.querySelector('hc-delivery-date [data-delivery-date-days] select')?.selectedIndex ?? -1,
                dateInput: document.querySelectorAll('hc-delivery-date input[type="date"]').length,
                slotRadios: document.querySelectorAll('hc-delivery-date [data-delivery-date-slots] input[type="radio"]').length,
            }));
            const KIT_SCENARIOS = [
                {
                    name: 'the courier note with the safe place row',
                    settings: { ...DATE_OFF, ...NOTE_ON, 'hyperion_delivery/note/leave_safe': '1' },
                    kits: ['delivery-note'],
                    shows: (f) => f.leaveSafe === 1,
                },
                {
                    name: 'the delivery date as a select of days',
                    settings: { ...NOTE_ON, ...DATE_ON, 'hyperion_delivery/date/horizon_days': '5' },
                    kits: ['delivery-date', 'delivery-note'],
                    shows: (f) => f.dayOptions >= 2 && f.dateInput === 0 && f.slotRadios === 0,
                },
                {
                    name: 'the delivery date with time slots and a day the quote holds',
                    settings: { ...NOTE_ON, ...DATE_ON, 'hyperion_delivery/date/horizon_days': '5', 'hyperion_delivery/slots/enabled': '1', 'hyperion_delivery/slots/rows': SLOT_ROWS },
                    kits: ['delivery-date', 'delivery-note'],
                    pickDay: true,
                    shows: (f) => f.dayChosen > 0 && f.slotRadios === 3,
                },
                {
                    name: 'the delivery date as a date input',
                    settings: { ...NOTE_ON, ...DATE_ON, 'hyperion_delivery/date/horizon_days': '20' },
                    kits: ['delivery-date', 'delivery-note'],
                    shows: (f) => f.dateInput === 1 && f.dayOptions === 0,
                },
            ];
            const customerContext = customerSession('kits', 'checkout kits');
            const measureKits = async (scenario, who, mobile) => {
                const name = `${scenario.name}, ${who}, ${viewportName(mobile)}`;
                const problems = [];
                let ctx;
                try {
                    ctx = who === 'guest' ? await checkoutContext(mobile) : await customerContext(mobile);
                    // 1. The quote: an address with a shipping method (and, when asked, a day and a time slot).
                    const page = await ctx.newPage();
                    watch(page, problems);
                    const settle = trackNetwork(page);
                    await addToCart(page);
                    await openCheckout(page);
                    if (who === 'guest') {
                        await page.locator('#hc-contact-email').fill(`hyperion.kits.${Date.now()}@example.com`);
                        await page.locator('#hc-contact-email').blur();
                    }
                    // A customer of an earlier scenario already has the address on the quote; a saved card is picked as it is.
                    const street = page.locator('#hc-shipping-street_0');
                    // The guest of the date scenarios ships to a taxed address too: with a tax row the totals list has
                    // no free room left, so the summary line of the date must be reserved, not absorbed.
                    if (await street.count() && (await street.inputValue()) === '') await fillAddress(page, who === 'guest' && !scenario.kits.includes('delivery-date') ? ADDRESS_IT : ADDRESS_US);
                    const rates = await waitForRates(page);
                    await settle();
                    let picked = !scenario.pickDay;
                    if (scenario.pickDay) {
                        const days = page.locator('hc-delivery-date [data-delivery-date-days] select');
                        await days.waitFor({ timeout: 15000 }).catch(() => {});
                        if (await days.locator('option').count() > 1) {
                            await days.selectOption({ index: 1 });
                            const slots = page.locator('hc-delivery-date [data-delivery-date-slots] input[type="radio"]');
                            await slots.nth(1).waitFor({ timeout: 10000 }).catch(() => {});
                            if (await slots.count() > 1) {
                                await slots.nth(1).check();
                                picked = true;
                            }
                        }
                        await settle();
                    }
                    await page.close();
                    check(`checkout kits (${name}): the quote has an address and a shipping method${scenario.pickDay ? ', a day and a time slot' : ''}`, rates && picked);
                    // 2. Load and reload, throttled: no shift at all.
                    const shifts = await ctx.newPage();
                    watch(shifts, problems);
                    await observeShifts(shifts);
                    await throttle(ctx, shifts);
                    const settleShifts = trackNetwork(shifts);
                    await openCheckout(shifts);
                    await settleShifts();
                    const load = await takeShifts(shifts);
                    await shifts.reload({ waitUntil: 'load' });
                    await shifts.waitForSelector('[data-hyperion-place-order] button', { timeout: 45000 });
                    await settleShifts();
                    const reload = await takeShifts(shifts);
                    const facts = await kitFacts(shifts);
                    await shifts.close();
                    for (const [title, taken] of [['load', load], ['reload', reload]]) console.log(`  STEP   kits ${name}, ${title}: ${sumShifts(taken.counted).toFixed(4)}${taken.counted.length ? '  ' + shiftSummary(taken.counted).slice(0, 600) : ''}`);
                    checkStill(`checkout kits (${name}): no layout shift when the checkout loads and reloads (slow network, 4x slower CPU)`, true, { shift: Math.max(sumShifts(load.counted), sumShifts(reload.counted)) },
                        `load ${sumShifts(load.counted).toFixed(4)}, reload ${sumShifts(reload.counted).toFixed(4)}${load.counted.length + reload.counted.length ? '  ' + shiftSummary([...load.counted, ...reload.counted]).slice(0, 300) : ''}`);
                    check(`checkout kits (${name}): the reloaded checkout shows the kits as set (${scenario.kits.join(', ')})`, JSON.stringify(facts.kits) === JSON.stringify(scenario.kits) && scenario.shows(facts), JSON.stringify(facts));
                    // 3. The skeleton (entry script blocked), the first frame and the settled application.
                    const m = await measureCheckoutParity(ctx, problems);
                    dump.parity[`kits ${name}`] = reportParity(`kits: ${scenario.name}, ${who}`, mobile, m);
                    check(`checkout kits (${name}): the skeleton prints one placeholder per kit, in the order of the application`, JSON.stringify(m.skeletonKits) === JSON.stringify(scenario.kits), JSON.stringify(m.skeletonKits));
                    const [sk, first, settled] = [m.skeleton.rects['shipping-extensions'], m.first?.rects['shipping-extensions'], m.settled.rects['shipping-extensions']];
                    checkStill(`checkout kits (${name}): the kits keep the box of their placeholder from the skeleton through the first frame to the mounted elements`, !!sk, { pairs: [[sk, first], [first, settled]] },
                        `skeleton ${box(sk)} | first frame ${box(first)} | settled ${box(settled)}`);
                    checkSummaryLines(`checkout kits (${name})`, m);
                } catch (e) {
                    check(`checkout kits run completed (${name})`, false, e.message);
                } finally {
                    check(`checkout kits: no page errors, no HTTP 5xx (${name})`, problems.length === 0, problems.slice(0, 4).join(' | '));
                    await ctx?.close();
                }
            };
            for (const scenario of KIT_SCENARIOS) {
                try {
                    for (const [configPath, value] of Object.entries(scenario.settings)) runConfig.set(configPath, value);
                    flushCaches();
                    for (const who of ['guest', 'customer']) {
                        for (const mobile of VIEWPORTS) await measureKits(scenario, who, mobile);
                    }
                } catch (e) {
                    check(`checkout kits run completed (${scenario.name})`, false, e.message);
                } finally {
                    for (const configPath of Object.keys(scenario.settings)) runConfig.restore(configPath);
                    flushCaches();
                }
            }
        }
    }

    // ---- in-store pickup: the delivery mode control and the pickup panel of the skeleton, guest and customer
    if (want('checkout-pickup')) {
        const FIXTURE = 'instore-pickup-fixture.php';
        const fixtureFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', FIXTURE);
        const PICKUP_MODULES = ['Magentofullstackdev_HyperionStorePickup', 'Magento_InventoryInStorePickup', 'Magento_InventoryInStorePickupShipping', 'Magento_InventoryDistanceBasedSourceSelection'];
        const TITLE = 'checkout pickup: the delivery mode control and the pickup panel of the skeleton';
        const moduleEnabled = (name) => {
            try {
                return compose('php-fpm', `cd /var/www/html && php -r '$c = include "app/etc/config.php"; echo (int) ($c["modules"]["${name}"] ?? 0);'`, 'www-data').trim() === '1';
            } catch {
                return false;
            }
        };
        const missing = runConfig && existsSync(fixtureFile) ? PICKUP_MODULES.filter((name) => !moduleEnabled(name)) : [];
        if (!runConfig) {
            console.log(`SKIP  ${TITLE}  -- no <slotDir> argument (the part applies the pickup fixture and switches the pickup settings for the run)`);
        } else if (!existsSync(fixtureFile)) {
            console.log(`SKIP  ${TITLE}  -- fixtures/${FIXTURE} is not there`);
        } else if (missing.length > 0) {
            console.log(`SKIP  ${TITLE}  -- not enabled on this install: ${missing.join(', ')}`);
        } else {
            // The store of the check: in Milano, it holds the product of the cart (the other location does not).
            const STORE = 'hyp_pickup_a';
            const SEARCH_TERM = '20121';
            const PICKUP_SETTINGS = {
                'carriers/instore/active': '1',
                'hyperion_checkout/store_pickup/enabled': '1',
                'cataloginventory/source_selection_distance_based/provider': 'offline',
                'carriers/instore/search_radius': '20000',
                'hyperion_checkout/store_pickup/name_on_address': 'collector',
                'hyperion_checkout/store_pickup/map_adapter': 'none',
            };
            const COLLECTOR = { firstname: 'Ada', lastname: 'Layout', telephone: '5552293326' };
            const SEL = {
                mode: (value) => `delivery-mode input[name="delivery_mode"][value="${value}"]`,
                search: 'hc-store-pickup [data-point-search-input]',
                radio: `hc-store-pickup [data-store-pickup-radio="${STORE}"]`,
                collect: 'hc-store-pickup [data-store-pickup-collect]',
                selected: 'hc-store-pickup [data-store-pickup-selected]',
                contact: (field) => `hc-store-pickup [data-store-pickup-contact-field="${field}"]`,
            };
            const runFixture = (args) => JSON.parse(compose('php-fpm', `cd /var/www/html && php /tmp/${FIXTURE} /var/www/html ${args}`, 'www-data').trim().split('\n').pop());
            const customerContext = customerSession('pickup', 'checkout pickup');
            // A page with the layout shift observer, throttled: the checkout opened, then reloaded.
            const loadAndReload = async (ctx, problems, facts) => {
                const page = await ctx.newPage();
                watch(page, problems);
                await observeShifts(page);
                await throttle(ctx, page);
                const settle = trackNetwork(page);
                await openCheckout(page);
                await settle();
                const load = await takeShifts(page);
                await page.reload({ waitUntil: 'load' });
                await page.waitForSelector('[data-hyperion-place-order] button', { timeout: 45000 });
                await settle();
                const reload = await takeShifts(page);
                const seen = await page.evaluate(facts);
                await page.close();
                return { load, reload, seen };
            };
            const shiftLine = (label, taken) => console.log(`  STEP   pickup ${label}: ${sumShifts(taken.counted).toFixed(4)}${taken.counted.length ? '  ' + shiftSummary(taken.counted).slice(0, 600) : ''}`);
            const controlInPlace = (label, m) => {
                const [sk, first, settled] = [m.skeleton.rects['delivery-mode'], m.first?.rects['delivery-mode'], m.settled.rects['delivery-mode']];
                checkStill(`${label}: the delivery mode control sits where the skeleton printed it, from the first frame on`, !!sk, { pairs: [[sk, first], [first, settled]] },
                    `skeleton ${box(sk)} | first frame ${box(first)} | settled ${box(settled)}`);
            };
            const measurePickup = async (who, mobile) => {
                const name = `${who}, ${viewportName(mobile)}`;
                const problems = [];
                let ctx;
                try {
                    ctx = who === 'guest' ? await checkoutContext(mobile) : await customerContext(mobile);
                    // 1. A quote that ships while pickup is offered (back to delivery when an earlier run left it in pickup mode).
                    const page = await ctx.newPage();
                    watch(page, problems);
                    const settle = trackNetwork(page);
                    await addToCart(page);
                    await openCheckout(page);
                    const ship = page.locator(SEL.mode('ship'));
                    await ship.waitFor({ timeout: 30000 }).catch(() => {});
                    const offered = await ship.count() > 0;
                    if (offered && !(await ship.isChecked())) {
                        await ship.check();
                        await settle();
                    }
                    if (who === 'guest') {
                        await page.locator('#hc-contact-email').fill(`hyperion.pickup.${Date.now()}@example.com`);
                        await page.locator('#hc-contact-email').blur();
                    }
                    const street = page.locator('#hc-shipping-street_0');
                    if (await street.count() && (await street.inputValue()) === '') await fillAddress(page, ADDRESS_US);
                    const rates = await waitForRates(page);
                    await settle();
                    await page.close();
                    check(`checkout pickup (${name}): the quote ships with an address and a shipping method, and the checkout offers pickup`, offered && rates);

                    // 2. Ship mode: no shift on a load and a reload; the control where the skeleton printed it.
                    const shipRun = await loadAndReload(ctx, problems, () => ({
                        ship: document.querySelector('delivery-mode input[name="delivery_mode"][value="ship"]')?.checked ?? null,
                        panel: document.querySelectorAll('hc-store-pickup').length,
                    }));
                    shiftLine(`ship mode ${name}, load`, shipRun.load);
                    shiftLine(`ship mode ${name}, reload`, shipRun.reload);
                    checkStill(`checkout pickup (${name}): a quote that ships loads and reloads without a layout shift while pickup is offered (slow network, 4x slower CPU)`,
                        shipRun.seen.ship === true && shipRun.seen.panel === 0, { shift: Math.max(sumShifts(shipRun.load.counted), sumShifts(shipRun.reload.counted)) },
                        `load ${sumShifts(shipRun.load.counted).toFixed(4)}, reload ${sumShifts(shipRun.reload.counted).toFixed(4)} ${JSON.stringify(shipRun.seen)}`);
                    const shipM = await measureCheckoutParity(ctx, problems);
                    dump.parity[`pickup offered, ship mode ${name}`] = reportParity(`pickup offered, ship mode, ${who}`, mobile, shipM);
                    controlInPlace(`checkout pickup, ship mode (${name})`, shipM);
                    checkSummaryLines(`checkout pickup, ship mode (${name})`, shipM);

                    // 3. Collected in store: the store chosen, the collector complete.
                    const pick = await ctx.newPage();
                    watch(pick, problems);
                    const settlePick = trackNetwork(pick);
                    await openCheckout(pick);
                    await pick.locator(SEL.mode('pickup')).check();
                    await pick.waitForSelector(`${SEL.selected}, ${SEL.search}`, { timeout: 30000 });
                    if (await pick.locator(SEL.selected).count() === 0) {
                        if (!(await pick.locator(SEL.radio).isVisible().catch(() => false))) {
                            await pick.locator(SEL.search).fill('');
                            await pick.locator(SEL.search).pressSequentially(SEARCH_TERM, { delay: 80 });
                        }
                        await pick.locator(SEL.radio).waitFor({ timeout: 30000 });
                        await pick.locator(SEL.radio).check();
                        await pick.locator(SEL.collect).first().click();
                        await pick.waitForSelector(SEL.selected, { timeout: 15000 });
                    }
                    for (const [field, value] of Object.entries(COLLECTOR)) {
                        const input = pick.locator(SEL.contact(field));
                        if (await input.count() && (await input.inputValue()) === '') {
                            await input.fill(value);
                            await input.blur();
                        }
                    }
                    await settlePick();
                    const chosen = await pick.locator(SEL.selected).count() > 0;
                    await pick.close();
                    check(`checkout pickup (${name}): the quote is collected in store, the store chosen`, chosen);

                    // 4. Reload in pickup mode: the store restored, its details collapsed, no shift.
                    const pickRun = await loadAndReload(ctx, problems, () => ({
                        pickup: document.querySelector('delivery-mode input[name="delivery_mode"][value="pickup"]')?.checked ?? null,
                        selected: document.querySelectorAll('hc-store-pickup [data-store-pickup-selected]').length,
                        detailsOpen: [...document.querySelectorAll('hc-store-pickup [data-store-pickup-details]')].map((details) => details.open),
                        addressForm: document.querySelectorAll('checkout-shipping address-form, checkout-shipping address-selector, shipping-method-list').length,
                    }));
                    shiftLine(`pickup mode ${name}, load`, pickRun.load);
                    shiftLine(`pickup mode ${name}, reload`, pickRun.reload);
                    checkStill(`checkout pickup (${name}): a quote collected in store loads and reloads with the store, its details collapsed, without a layout shift (slow network, 4x slower CPU)`,
                        pickRun.seen.pickup === true && pickRun.seen.selected === 1 && pickRun.seen.addressForm === 0 && !pickRun.seen.detailsOpen.includes(true),
                        { shift: Math.max(sumShifts(pickRun.load.counted), sumShifts(pickRun.reload.counted)) },
                        `load ${sumShifts(pickRun.load.counted).toFixed(4)}, reload ${sumShifts(pickRun.reload.counted).toFixed(4)} ${JSON.stringify(pickRun.seen)}`);
                    const pickM = await measureCheckoutParity(ctx, problems);
                    console.log(`  STEP   pickup ${name}: express buttons above the checkout in the skeleton: ${pickM.expressTop ?? 'no slot'}`);
                    dump.parity[`pickup reload ${name}`] = reportParity(`pickup reload, ${who}`, mobile, pickM);
                    check(`checkout pickup (${name}): the skeleton prints the control and the pickup panel, no address form, no method list`,
                        !!pickM.skeleton.rects['delivery-mode'] && !!pickM.skeleton.rects['pickup-panel'] && !pickM.skeleton.rects.address && !pickM.skeleton.rects['shipping-methods']
                            && JSON.stringify(pickM.skeletonKits) === JSON.stringify(['store-pickup']),
                        JSON.stringify({ kits: pickM.skeletonKits, address: box(pickM.skeleton.rects.address), methods: box(pickM.skeleton.rects['shipping-methods']) }));
                    controlInPlace(`checkout pickup, pickup mode (${name})`, pickM);
                    const [sk, first, settled] = [pickM.skeleton.rects['pickup-panel'], pickM.first?.rects['pickup-panel'], pickM.settled.rects['pickup-panel']];
                    checkStill(`checkout pickup (${name}): the pickup panel keeps the box of its placeholder from the skeleton through the first frame to the mounted kit`,
                        !!sk, { pairs: [[sk, first], [first, settled]] }, `skeleton ${box(sk)} | first frame ${box(first)} | settled ${box(settled)}`);
                    checkSummaryLines(`checkout pickup, pickup mode (${name})`, pickM);
                    check(`checkout pickup (${name}): the express buttons above the checkout are hidden from the first byte in pickup mode`, pickM.expressTop === null || pickM.expressTop === 'none', `${pickM.expressTop ?? 'no slot printed'}`);
                } catch (e) {
                    check(`checkout pickup run completed (${name})`, false, e.message);
                } finally {
                    check(`checkout pickup: no page errors, no HTTP 5xx (${name})`, problems.length === 0, problems.slice(0, 4).join(' | '));
                    await ctx?.close();
                }
            };
            // The fixture rebinds the stock of the default website: it is removed at the end of the part, and on an interruption.
            execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', fixtureFile, `php-fpm:/tmp/${FIXTURE}`], { stdio: 'ignore' });
            const unregisterFixture = runConfig.onAbort('in-store pickup fixture removed', () => console.log('fixture removed:', JSON.stringify(runFixture('--remove'))));
            try {
                const fixture = runFixture('--apply');
                check('checkout pickup: the fixture binds the website to the pickup stock', String(fixture.channelStockId) === String(fixture.stockId) && !!fixture.sources?.[STORE],
                    JSON.stringify({ stockId: fixture.stockId, channelStockId: fixture.channelStockId, previousStockId: fixture.previousStockId }));
                for (const [configPath, value] of Object.entries(PICKUP_SETTINGS)) runConfig.set(configPath, value);
                flushCaches();
                for (const who of ['guest', 'customer']) {
                    for (const mobile of VIEWPORTS) await measurePickup(who, mobile);
                }
            } catch (e) {
                check('checkout pickup run completed', false, e.message);
            } finally {
                for (const configPath of Object.keys(PICKUP_SETTINGS)) runConfig.restore(configPath);
                try {
                    console.log('fixture removed:', JSON.stringify(runFixture('--remove')));
                } catch (e) {
                    check('checkout pickup: the in-store pickup fixture is removed', false, e.message);
                }
                unregisterFixture();
                flushCaches();
            }
        }
    }

    if (want('tooltips')) {
        // The sample customer and its orders: one sign in, its cookies in every context.
        let cookies = [];
        const signCtx = await context(false);
        try {
            const page = await signCtx.newPage();
            await page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
            await page.fill('input[name="login[username]"]', SAMPLE_CUSTOMER.email);
            await page.fill('input[name="login[password]"]', SAMPLE_CUSTOMER.password);
            const signedIn = /customer\/account\/?(index\/)?(\?.*)?$/;
            await Promise.all([page.waitForURL(signedIn, { timeout: 30000 }).catch(() => {}), page.click('form[action*="loginPost"] button[type="submit"]')]);
            if (signedIn.test(page.url())) cookies = await signCtx.cookies();
            else check('tooltips: the sample customer is signed in', false, page.url().replace(base, ''));
        } catch (e) {
            check('tooltips: the sample customer is signed in', false, e.message);
        } finally {
            await signCtx.close();
        }
        for (const [layout, viewport] of cookies.length ? [['1366 table', { width: 1366, height: 900 }], ['1024 cards', { width: 1024, height: 768 }]] : []) {
            for (const [label, pagePath] of ORDER_TOOLTIPS.pages) {
                const name = `tooltips ${label} (${layout}): opening and closing the labels by keyboard focus and by hover records no layout shift`;
                const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport });
                try {
                    await ctx.addCookies(cookies);
                    const page = await ctx.newPage();
                    await observeShifts(page);
                    await page.goto(base + pagePath, { waitUntil: 'networkidle' });
                    await waitForEagerComponents(page, 15000);
                    const c = await page.evaluate(orderActionControls, ORDER_TOOLTIPS.table);
                    if (!c.table || c.rows === 0) {
                        skip(`tooltips ${label} (${layout})`, 'the customer has no order in this list');
                        continue;
                    }
                    if (!c.preferred.cancel) skip(`tooltips ${label} (${layout}) Cancel`, 'no order of the list can be canceled (sales/cancellation/enabled off, or no open order)');
                    await takeShifts(page);
                    const steps = [];
                    let ok = true;
                    for (const kind of ORDER_TOOLTIPS.kinds) {
                        const control = c.preferred[kind]?.selector;
                        if (!control) continue;
                        const focus = await keyboardFocus(page, control);
                        const byFocus = focus.focused && (await tooltipWait(page, control, 'shown', 2000)).ok;
                        await page.keyboard.press('Tab');
                        const focusGone = (await tooltipWait(page, control, 'hidden', 2000)).ok;
                        await page.evaluate(() => document.activeElement?.blur?.());
                        await page.hover(control);
                        const byHover = (await tooltipWait(page, control, 'shown', 2000)).ok;
                        await page.mouse.move(0, 0);
                        const hoverGone = (await tooltipWait(page, control, 'hidden', 2000)).ok;
                        ok = ok && byFocus && focusGone && byHover && hoverGone;
                        steps.push(`${ORDER_TOOLTIPS.names[kind]}: focus ${byFocus ? 'opened' : 'did not open'} it${byFocus ? (focusGone ? ', Tab closed it' : ', Tab left it open') : ''}, hover ${byHover ? 'opened' : 'did not open'} it${byHover ? (hoverGone ? ', leaving closed it' : ', leaving left it open') : ''}`);
                    }
                    // Two frames for a shift of the last closing to be reported.
                    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
                    const taken = await takeShifts(page);
                    const all = [...taken.counted, ...taken.input];
                    check(name, ok && steps.length > 0 && all.length === 0, `${steps.join('; ')}${all.length ? ' | shifts ' + shiftSummary(all) : ''}`);
                } catch (e) {
                    check(name, false, e.message);
                } finally {
                    await ctx.close();
                }
            }
        }
    }

    // A page on a slow line is painted while its HTML still arrives. The document is cut in the middle of a control
    // that has siblings after it: what is already there sits where the whole page puts it.
    if (want('arriving')) {
        for (const mobile of VIEWPORTS) {
            const name = viewportName(mobile);
            const ctx = await context(mobile);
            const page = await ctx.newPage();
            try {
                await addToCart(page);
                const url = base + '/checkout/cart/';
                const boxes = () => page.evaluate(() => {
                    const rect = (el) => {
                        const r = el?.getBoundingClientRect();
                        return r && r.width > 0 ? { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) } : null;
                    };
                    return {
                        search: rect(document.querySelector('[data-hyperion-search-toggle]')),
                        menu: rect(document.querySelector('header[data-hyperion-header] nav li')),
                        stepper: rect(document.querySelector('[data-hyperion-qty-control]')),
                    };
                });
                const response = await page.goto(url, { waitUntil: 'networkidle' });
                const html = await response.text();
                const whole = await boxes();
                const cutAfter = async (marker, end) => {
                    // From the header on: the critical styles before it name the same attributes.
                    const start = html.indexOf(marker, html.indexOf('<header'));
                    const at = html.indexOf(end, start);
                    if (start < 0 || at < 0) return null;
                    const serve = (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=UTF-8', body: html.slice(0, at + end.length) });
                    await page.route(url, serve);
                    await page.goto(url, { waitUntil: 'load' });
                    const part = await boxes();
                    await page.unroute(url, serve);
                    return part;
                };
                const header = await cutAfter('data-hyperion-search-toggle', '</button>');
                check(`page still arriving (${name}): the search button sits at its place before the other header controls are there`,
                    !!header?.search && same(header.search, whole.search), `${box(header?.search)} -> ${box(whole.search)}`);
                if (!mobile) {
                    const menu = await cutAfter('</nav>', '</nav>');
                    check(`page still arriving (${name}): the main menu sits at its place before the header controls are there`,
                        !!menu?.menu && same(menu.menu, whole.menu), `${box(menu?.menu)} -> ${box(whole.menu)}`);
                }
                const stepper = await cutAfter('data-hyperion-qty-control', '</button>');
                check(`page still arriving (${name}): the quantity stepper of a cart line has its final box from its first button on`,
                    !!stepper?.stepper && same(stepper.stepper, whole.stepper), `${box(stepper?.stepper)} -> ${box(whole.stepper)}`);
            } catch (e) {
                check(`page still arriving (${name}): completed`, false, e.message);
            }
            await ctx.close();
        }
    }

    // The Braintree express buttons: the place the server reserves is the place the gateway fills.
    if (want('braintree')) {
        const missing = runConfig ? braintreeMissing(sql) : 'needs the install directory';
        if (missing) skip('braintree', missing);
        else {
            try {
                for (const [configPath, value] of Object.entries(BRAINTREE_SETTINGS)) runConfig.set(configPath, value);
                flushCaches();
                for (const mobile of VIEWPORTS) {
                    const ctx = await context(mobile);
                    const page = await ctx.newPage();
                    await observeShifts(page);
                    await addToCart(page);
                    for (const [placement, url] of [['product', CART_PRODUCT], ['cart', '/checkout/cart/'], ['minicart', '/'], ['checkout-top', '/checkout/']]) {
                        const name = `braintree buttons (${viewportName(mobile)}), ${placement}`;
                        await page.goto(base + url, { waitUntil: 'load' });
                        if (placement === 'minicart') {
                            await openMiniCart(page);
                            await sleep(1500);
                            await takeShifts(page);
                        }
                        const count = await expressButtonsReady(page, placement, { touch: mobile });
                        await sleep(1500);
                        const taken = await takeShifts(page);
                        const all = [...taken.counted, ...taken.input];
                        check(`${name}: every button is ready and nothing moves`, count > 0 && all.length === 0, `${count} buttons${all.length ? '; ' + shiftSummary(all) : ''}`);
                    }
                    await ctx.close();
                }
            } catch (e) {
                check('braintree: completed', false, e.message);
            } finally {
                for (const configPath of Object.keys(BRAINTREE_SETTINGS)) runConfig.restore(configPath);
                flushCaches();
            }
        }
    }

    if (want('consent')) {
        if (!runConfig) skip('consent', 'needs the install directory');
        else {
            try {
                await withCookieRestriction(runConfig, { sql, flushCaches }, async () => {
                    // The notice appearing on every page type, throttled, each page in a fresh session.
                    for (const mobile of [false, true]) {
                        const ctx = await context(mobile);
                        const page = await ctx.newPage();
                        await throttle(ctx, page);
                        await observeShifts(page);
                        const report = [];
                        const missing = [];
                        let worst = 0;
                        for (const p of PAGES) {
                            await ctx.clearCookies();
                            await page.goto('about:blank');
                            await page.goto(base + p, { waitUntil: 'load' });
                            const { facts: f } = await noticeWait(page, true, 20000);
                            if (!(f.shown && f.decline && f.allow)) missing.push(`${p}: ${describeNotice(f)}`);
                            // The observation window of the pages part, counted from the notice's arrival.
                            await sleep(3000);
                            const shifts = await page.evaluate(() => window.__shifts);
                            const cls = sumShifts(shifts);
                            worst = Math.max(worst, cls);
                            if (cls > 0) report.push(`${p} ${cls.toFixed(4)} (${shifts.map((s) => s.sources.join('|')).join('; ').slice(0, 120)})`);
                        }
                        check(`consent: no layout shift on ${PAGES.length} page types while the cookie notice and its two buttons appear (${viewportName(mobile)}, slow network, 4x slower CPU)`, missing.length === 0 && worst === 0,
                            [missing.length ? `the notice did not show its two buttons on ${missing.join(' | ')}` : '', report.length ? report.join(' || ') : 'every page 0'].filter(Boolean).join('; '));
                        await ctx.close();
                    }
                    // The notice going after each button, every shift counted (also within 500 ms of the press).
                    for (const mobile of [false, true]) {
                        for (const [button, selector] of [['Decline', COOKIE_NOTICE.decline], ['Allow Cookies', COOKIE_NOTICE.allow]]) {
                            const name = `consent: the cookie notice goes after ${button} without any layout shift (${viewportName(mobile)}, slow network, 4x slower CPU)`;
                            const ctx = await context(mobile);
                            try {
                                const page = await ctx.newPage();
                                await throttle(ctx, page);
                                await observeShifts(page);
                                await page.goto(base + '/', { waitUntil: 'load' });
                                const { facts: f } = await noticeWait(page, true, 20000);
                                if (!check(`${name}: the notice shows with its two buttons`, f.shown && !!f.decline && !!f.allow, describeNotice(f))) continue;
                                await sleep(3000);
                                await takeShifts(page);
                                await page.click(`${COOKIE_NOTICE.notice} ${selector}`);
                                const gone = await noticeWait(page, false, 10000);
                                // The window in which the page answers the closed notice (the room it reserved goes).
                                await sleep(1500);
                                const taken = await takeShifts(page);
                                const all = [...taken.counted, ...taken.input];
                                check(name, gone.ok && all.length === 0, `${gone.ok ? 'gone' : 'still shown'}${all.length ? '; ' + shiftSummary(all) : ''}`);
                            } catch (e) {
                                check(name, false, e.message);
                            } finally {
                                await ctx.close();
                            }
                        }
                    }
                });
            } catch (e) {
                check('consent: the cookie restriction mode was switched for the part and put back', false, e.message);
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
if (dumpFile) {
    writeFileSync(dumpFile, JSON.stringify(dump, null, 2));
    console.log(`measurements written to ${dumpFile}`);
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
const skipped = results.filter((r) => r.skipped).length;
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length - skipped, skipped, warnings, failed }, null, 2));
process.exit(failed.length ? 1 : 0);
