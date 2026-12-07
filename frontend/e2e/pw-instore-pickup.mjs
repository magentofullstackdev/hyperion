#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of in-store pickup in the Lit checkout, over the pickup locations of
// fixtures/instore-pickup-fixture.php: `hyp_pickup_a` in Milano (Italy, a province region) and `hyp_pickup_b` in
// Traverse City (Michigan, United States).
//
// WARNING: the fixture rebinds the stock of the default website for the run (the Default Source stays in it, so the
// other scripts' products remain salable). No other script may run at the same time. The fixture is ALWAYS removed
// at the end, also after a failure or an interruption, and the stock of the website's sales channel is printed
// before and after: it must be the one found at the start.
//
// Parts (`--only=<part,...>`, all of them by default, in this order):
//   off           the carrier off, then the module setting off with the carrier on: no `hyperion_store_pickup`
//                 entry in `hyperion.shippingExtensions`, no `delivery-mode` element, no pickup chunk requested, and
//                 no in-store pickup row in the method list
//   unavailable   a cart that no location can serve (an item neither location holds), then a virtual cart: no
//                 control and no pickup chunk
//   guest         a guest pickup order: the control with the rate, the address form and the method list hidden,
//                 no rate or shipping request before a store is chosen, 2 characters send nothing, a postcode sends
//                 one search after the debounce and lists A before B with distances, the same term again sends
//                 none, B is not selectable (also with "Show stores without all items": no productsInfo, the
//                 neutral note instead of a badge, A still selectable),
//                 the store description is inert, the focus on the chosen store, the billing form required without
//                 the "same as shipping" box, the totals name the store, the shipping-information request (one
//                 street line, no customer_address_id, the location code, no billing address while billing is
//                 incomplete), the order with its location code (database and GET /V1/orders/:id), the shipping
//                 address of the location and the shopper's billing address, the pickup card on the success page,
//                 the order view (Orders and Returns) and the print page
//   back          pickup and back to delivery: the delivery kits are not rendered in pickup mode, the payment
//                 methods the entry blocks and the express buttons above the checkout leave and return, the typed
//                 address, the method and "same as shipping" return, the next shipping-information request carries
//                 an empty location code, and the order placed then has none. For the part only, it switches on the
//                 express button of the development module HyperionSamplePsp when that module is enabled (the only
//                 entry above the checkout) and shows the PayPal review step when Magento_Paypal is enabled (the
//                 setting that makes the entry block PayPal Express); a check without something to hide is skipped
//   reload       no layout shift over the mode switch, a search and a choice; axe on the pickup panel (search and
//                 chosen store); a reload in pickup mode (desktop, then phone) shows the store with zero requests
//                 to the locations route and no layout shift
//   us-state      the location in a US state for a one-item cart it holds: a choice closes Place Order until its
//                 save answers, the order is placed with the region of the location
//   location-gone the location withdrawn between the choice and Place Order: no order, the kit's sentence and the
//                 search open again
//   customer      roni_cost with saved addresses: the collector prefilled from the default address, the saved
//                 billing address preselected, the order placed, the card on the order view, no new address in the
//                 address book (skipped when the login form refuses: a store with reCAPTCHA keys needs
//                 customer_login relaxed for the run). The customer's active cart is set aside first.
//   admin         "Notify Order is Ready for Pickup" on the guest pickup order (admin credentials read from the
//                 install's .env, the order view URL taken from the order grid): MailHog receives the email.
//                 Skipped when the .env has no admin credentials.
//
// node e2e/pw-instore-pickup.mjs <baseUrl> <slotDir> [--only=<part,...>]
//   <baseUrl>  the store, with or without a store code in its path
//   <slotDir>  the Magento install directory (Docker Compose project with php-fpm and db)
// Every setting is snapshotted and put back as it was found (e2e/lib/run-config.mjs over
// e2e/lib/config-snapshot.mjs, also on an interruption); the count of core_config_data rows is printed before and
// after. Orders placed by the run stay and are listed at the end. Prints a PASS / FAIL line per check and a final
// "N / M" line; exit code 1 on any failed check, page error or HTTP 5xx.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import { builtChunkPatterns } from './lib/harness.mjs';

const require = createRequire(import.meta.url);
const { chromium, request: apiRequest } = require('@playwright/test');

// ------------------------------------------------------------ command line and install
const PARTS = ['off', 'unavailable', 'guest', 'back', 'reload', 'us-state', 'location-gone', 'customer', 'admin'];
const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith('--'));
const base = (positional[0] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base) || !positional[1]) {
    console.error(`usage: node ${process.argv[1].split('/').pop()} <baseUrl> <slotDir> [--only=${PARTS.join(',')}]`);
    process.exit(2);
}
const slotDir = path.resolve(positional[1]);
if (!existsSync(path.join(slotDir, 'compose.yaml')) && !existsSync(path.join(slotDir, 'docker-compose.yml'))) {
    console.error(`${slotDir} holds no Docker Compose project (the second argument is the Magento install directory)`);
    process.exit(2);
}
const onlyArg = (args.find((a) => a.startsWith('--only=')) ?? '').slice('--only='.length);
const only = onlyArg.split(',').map((p) => p.trim()).filter(Boolean);
if (only.some((p) => !PARTS.includes(p))) {
    console.error(`--only takes: ${PARTS.join(', ')}`);
    process.exit(2);
}
const wants = (part) => only.length === 0 || only.includes(part);
const u = makeUrl(await resolveUrlSuffix(base));
const origin = new URL(base).origin;

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const FIXTURE = 'instore-pickup-fixture.php';
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 });
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const flushCaches = () => {
    magento('cache:flush > /dev/null');
    try { compose('varnish', "varnishadm ban 'req.url ~ .' > /dev/null"); } catch { /* no Varnish on this install */ }
};
const runConfig = makeRunConfig(sql, flushCaches);
const copyFixture = () => execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', path.join(FIXTURES, FIXTURE), `php-fpm:/tmp/${FIXTURE}`], { stdio: 'ignore' });
const runFixture = (fixtureArgs) => JSON.parse(compose('php-fpm', `cd /var/www/html && php /tmp/${FIXTURE} /var/www/html ${fixtureArgs}`, 'www-data').trim().split('\n').pop());
const configRows = () => Number(sql('select count(*) from core_config_data'));
const moduleEnabled = (name) => {
    try {
        return compose('php-fpm', `cd /var/www/html && php -r '$c = include "app/etc/config.php"; echo (int) ($c["modules"]["${name}"] ?? 0);'`, 'www-data').trim() === '1';
    } catch {
        return false;
    }
};

// ------------------------------------------------------------ checks
const results = [];
const check = (name, ok, detail = '') => {
    const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
    results.push({ name, ok: !!ok, detail: String(text).slice(0, 400) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(results.length).padStart(3)}  ${name}${text ? '  -- ' + String(text).slice(0, 400) : ''}`);
    return !!ok;
};
const skip = (name, reason) => console.log(`SKIP       ${name}  -- ${reason}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
const quote = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const decodeEntities = (text) => String(text)
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (match, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const restMessage = (answer) => {
    const message = String(answer?.message ?? '');
    const params = answer?.parameters ?? {};
    return message.replace(/%(\w+)/g, (match, key) => {
        const value = Array.isArray(params) ? params[Number(key) - 1] : params[key];
        return value === undefined ? match : String(value);
    });
};
const RUN = Date.now().toString(36);
const ordersPlaced = [];

// ------------------------------------------------------------ store paths
// The store's base URL as the server prints it (with the store code when `web/url/use_store` is on), read from the
// header state request of the home page; the given base URL when the page does not print it.
async function resolveStoreRoot() {
    const api = await apiRequest.newContext({ ignoreHTTPSErrors: true });
    try {
        const html = await (await api.get(base + '/', { timeout: 60000 })).text();
        const match = html.match(/hx-get="([^"]+)"[^>]*hx-trigger="hyperion:header-state"/);
        if (match) {
            const url = new URL(decodeEntities(match[1]), base + '/').href;
            const at = url.indexOf('/hyperion/header/state');
            if (at > 0) return url.slice(0, at);
        }
    } catch {
        /* the given base URL is used */
    } finally {
        await api.dispose();
    }
    return base;
}
const storeRoot = await resolveStoreRoot();
const sp = (urlPath) => storeRoot + urlPath;
console.log(`store base URL: ${storeRoot}`);

// ------------------------------------------------------------ browser journeys
const launchOptions = process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {};
const DESKTOP = { viewport: { width: 1366, height: 900 } };
const PHONE_VIEWPORT = { width: 390, height: 844 };
let browser = null;
const shortUrl = (url) => String(url).replace(origin, '').slice(0, 120);
const LOCATIONS = /\/V1\/inventory\/in-store-pickup\/pickup-locations/;
const SHIP_INFO = /\/(guest-carts\/[^/]+|carts\/mine)\/shipping-information(\?|$)/;
const PAY_INFO = /\/(guest-carts\/[^/]+|carts\/mine)\/payment-information(\?|$)/;
const ESTIMATE = /\/(guest-carts\/[^/]+|carts\/mine)\/estimate-shipping-methods/;

// Records the layout shifts of the top document from its navigation on (`hadRecentInput` kept per entry). Runs in
// every frame: only the top http(s) document observes.
const SHIFT_PROBE = `(() => {
    if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
    const describe = (node) => {
        if (!node || !node.nodeName) return '';
        const id = node.id ? '#' + node.id : '';
        const cls = typeof node.className === 'string' && node.className.trim() !== '' ? '.' + node.className.trim().split(/\\s+/).slice(0, 3).join('.') : '';
        return (node.nodeName + id + cls).slice(0, 80);
    };
    window.__e2eShifts = [];
    try {
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
                window.__e2eShifts.push({ value: e.value, recent: e.hadRecentInput, at: Math.round(e.startTime), sources: (e.sources || []).slice(0, 3).map((s) => describe(s.node)) });
            }
        }).observe({ type: 'layout-shift', buffered: true });
    } catch (e) {
        window.__e2eShiftsError = String(e);
    }
})();`;

/**
 * A fresh browser context: `problems` (page errors, HTTP 5xx), `urls` (every request), `sent` (the JSON bodies of
 * the REST POST / PUT requests as they leave), `rest` (every REST answer with its request body) and `locations`
 * (every request to the pickup locations route, with its time and body).
 */
async function journey({ shifts = false } = {}) {
    browser ??= await chromium.launch({ headless: true, ...launchOptions });
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...DESKTOP });
    if (shifts) await ctx.addInitScript({ content: SHIFT_PROBE });
    const page = await ctx.newPage();
    const j = { ctx, page, problems: [], urls: [], sent: [], rest: [], locations: [], inflight: 0, last: Date.now() };
    const parse = (text) => {
        try { return JSON.parse(text ?? 'null'); } catch { return text; }
    };
    page.on('pageerror', (e) => j.problems.push(`pageerror ${shortUrl(page.url())}: ${String(e.message).slice(0, 160)}`));
    page.on('request', (r) => {
        j.inflight++;
        j.last = Date.now();
        j.urls.push(r.url());
        if (/\/rest\//.test(r.url()) && ['POST', 'PUT'].includes(r.method())) j.sent.push({ url: r.url(), method: r.method(), body: parse(r.postData()), at: Date.now() });
        if (LOCATIONS.test(r.url())) j.locations.push({ url: r.url(), method: r.method(), body: parse(r.postData()), at: Date.now() });
    });
    page.on('response', async (r) => {
        if (r.status() >= 500) j.problems.push(`HTTP ${r.status()} ${shortUrl(r.url())}`);
        if (!/\/rest\//.test(r.url())) return;
        const request = r.request();
        const answer = await r.json().catch(() => null);
        j.rest.push({ url: r.url(), method: request.method(), status: r.status(), body: parse(request.postData()), answer, at: Date.now() });
    });
    const done = () => { j.inflight = Math.max(0, j.inflight - 1); j.last = Date.now(); };
    page.on('requestfinished', done);
    page.on('requestfailed', done);
    /** Resolves when no request ran for `quiet` ms (the debounced saves of the checkout included). */
    j.settled = async (quiet = 1500, timeout = 45000) => {
        const start = Date.now();
        await sleep(300);
        while (Date.now() - start < timeout) {
            if (j.inflight === 0 && Date.now() - Math.max(j.last, start) >= quiet) return true;
            await sleep(150);
        }
        return false;
    };
    j.close = async () => { await ctx.close().catch(() => {}); };
    return j;
}
const noProblems = (j, label) => check(`${label}: no page error or HTTP 5xx`, j.problems.length === 0, j.problems.slice(0, 4).join(' | '));

/**
 * Holds the requests of `page` whose URL matches `urlTest` and for which `requestTest` is true until `dispose()`.
 * Each route is handled once: a held one is continued after the release, inside a try because removing the last
 * route lets Playwright continue a paused request itself. `dispose()` releases, waits until every held request was
 * continued and answered (or failed), and only then removes the route with the same matcher and handler objects.
 * It is idempotent, so a `finally` may call it again.
 */
async function holdRequests(page, urlTest, requestTest) {
    let release = () => {};
    const gate = new Promise((resolve) => { release = resolve; });
    const pending = [];
    let disposed = null;
    const matcher = (url) => urlTest(url.toString());
    const handler = (route) => {
        const request = route.request();
        if (!requestTest(request)) return route.continue().catch(() => {});
        const handled = (async () => {
            await gate;
            try {
                await route.continue();
            } catch {
                return;
            }
            await Promise.race([request.response().catch(() => null), sleep(30000)]);
        })();
        pending.push(handled);
        return handled;
    };
    await page.route(matcher, handler);
    return {
        get count() { return pending.length; },
        dispose() {
            disposed ??= (async () => {
                release();
                await Promise.race([Promise.allSettled(pending), sleep(35000)]);
                await page.unroute(matcher, handler).catch(() => {});
            })();
            return disposed;
        },
    };
}

// ------------------------------------------------------------ the checkout
const SEL = {
    config: '#checkout-config',
    place: '[data-hyperion-place-order] button',
    hint: '[data-place-order-hint]',
    control: 'delivery-mode fieldset[data-delivery-mode]',
    mode: (value) => `delivery-mode input[name="delivery_mode"][value="${value}"]`,
    modePrice: 'delivery-mode [data-delivery-mode-price]',
    kit: 'hc-store-pickup',
    kitRoot: 'hc-store-pickup [data-store-pickup]',
    search: 'hc-store-pickup [data-point-search-input]',
    status: 'hc-store-pickup [data-store-pickup-status]',
    results: 'hc-store-pickup [data-store-pickup-results]',
    locations: 'hc-store-pickup [data-store-pickup-location]',
    radio: (code) => `hc-store-pickup [data-store-pickup-radio="${code}"]`,
    collect: 'hc-store-pickup [data-store-pickup-collect]',
    unfiltered: 'hc-store-pickup [data-store-pickup-unfiltered]',
    selected: 'hc-store-pickup [data-store-pickup-selected]',
    cardHeading: 'hc-store-pickup [data-point-card-heading]',
    cardName: 'hc-store-pickup [data-point-name]',
    description: 'hc-store-pickup [data-store-pickup-description]',
    contact: (field) => `hc-store-pickup [data-store-pickup-contact-field="${field}"]`,
    field: (mode, name) => `#hc-${mode}-${name}`,
    same: 'input[name="billing_same_as_shipping"]',
    pickupHint: '[data-billing-pickup-hint]',
    methodList: 'shipping-method-list',
    checkedRate: 'shipping-method-row input:checked',
    flat: '#hc-ship-flatrate-flatrate',
    instoreRow: '#hc-ship-instore-pickup',
    pay: (code) => `#hc-pay-${code}`,
    express: 'hyperion-express-slot[placement="checkout-top"]',
    shippingTotal: 'summary-totals [data-total="shipping"]',
    summary: 'summary-totals',
    deliveryKits: 'hc-delivery-date, hc-delivery-note',
    orderCard: '[data-hyperion-store-pickup]',
    savedBilling: 'address-selector[mode="billing"] input[name="saved-billing-address"]',
    banner: '[data-error-banner], hc-section-status [data-section-status]',
};
const ENTRY_ID = 'hyperion_store_pickup';
const PAYMENT = 'checkmo';
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };
const ADDRESS_IT = { firstname: 'Giulia', lastname: 'Ritiro', country: 'IT', region: 'Milano', street: 'Corso Venezia 12', city: 'Milano', postcode: '20122', telephone: '0255501234' };
const ADDRESS_MI = { firstname: 'Dana', lastname: 'Pickup', country: 'US', region: 'Michigan', street: '6146 Honey Bluff Parkway', city: 'Calder', postcode: '49628', telephone: '5552293326' };
const SEARCH_TERM = '20121';
// The kit's neutral note on a location of an unfiltered search (English source of the kit phrase).
const NOT_CONFIRMED = 'Availability of your items is not confirmed at this store.';
// Core's own refusals of a pickup quote (in-store pickup quote validation and the location lookup of the order).
const CORE_REFUSAL = /Quote does not have Pickup Location assigned|Pickup Location Address does not match|Can ?not find Pickup Location with code|for website Sales Channel/i;
const VIRTUAL_PRODUCTS = ['/hyperion-gift-wrapping-service.html', '/yoga-adventure.html'];
const guestEmail = (label) => `hyperion.e2e.pickup.${RUN}.${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}@example.com`;
const shipSent = (j, from = 0) => j.sent.slice(from).filter((s) => s.method === 'POST' && SHIP_INFO.test(s.url));
const shipAnswers = (j, from = 0) => j.rest.slice(from).filter((r) => r.method === 'POST' && SHIP_INFO.test(r.url));
const pickupCodeOf = (entry) => {
    const info = entry?.body?.addressInformation ?? {};
    return info.shipping_address?.extension_attributes?.pickup_location_code ?? info.extension_attributes?.pickup_location_code;
};

let fixture = null;
const productPath = (sku, fallback) => (fixture?.products?.[sku] ?? null) || u(fallback);
const PRODUCTS = {
    duffle: () => productPath('24-MB01', '/joust-duffle-bag.html'),
    backpack: () => productPath('24-MB02', '/fusion-backpack.html'),
    messenger: () => productPath('24-WB04', '/push-it-messenger-bag.html'),
    unstocked: () => productPath(fixture?.unstockedSku ?? '24-MB05', '/wayfarer-messenger-bag.html'),
};
const source = (key) => fixture?.sources?.[key === 'a' ? 'hyp_pickup_a' : 'hyp_pickup_b'] ?? null;

async function addToCart(j, productUrlPath) {
    const { page } = j;
    await page.goto(sp(productUrlPath), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('#product_addtocart_form button[type="submit"]', { timeout: 60000 });
    await page.waitForFunction(() => window.htmx !== undefined && document.querySelector('#product_addtocart_form input[name="form_key"]')?.value, null, { timeout: 60000 }).catch(() => {});
    const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 60000 }).catch(() => null),
        page.click('#product_addtocart_form button[type="submit"]'),
    ]);
    await sleep(1200);
    if (!response || response.status() >= 400) throw new Error(`the product ${productUrlPath} could not be added to the cart`);
}
async function openCheckout(j) {
    await j.page.goto(sp('/checkout/'), { waitUntil: 'load', timeout: 90000 });
    await j.page.waitForSelector(SEL.place, { timeout: 90000 });
    await j.settled();
}
async function fillAddress(page, mode, a) {
    const field = (name) => SEL.field(mode, name);
    await page.waitForSelector(field('firstname'), { timeout: 30000 });
    await page.fill(field('firstname'), a.firstname);
    await page.fill(field('lastname'), a.lastname);
    await page.selectOption(field('country_id'), a.country);
    await sleep(400);
    await page.fill(field('street_0'), a.street);
    await page.fill(field('postcode'), a.postcode);
    await page.fill(field('city'), a.city);
    if (await page.locator(`select${field('region_id')}`).count()) await page.selectOption(field('region_id'), { label: a.region });
    else if (await page.locator(field('region')).count()) await page.fill(field('region'), a.region);
    await page.fill(field('telephone'), a.telephone);
    await page.locator(field('telephone')).blur();
}
async function ratesReady(j) {
    await j.page.waitForFunction(() => document.querySelector('shipping-method-list [data-estimate-state="ready"]') && document.querySelector('shipping-method-row input'), null, { timeout: 60000 }).catch(() => {});
    await j.settled();
}
async function guestCheckout(j, email, address) {
    await openCheckout(j);
    await j.page.fill('#hc-contact-email', email);
    await j.page.locator('#hc-contact-email').blur();
    await fillAddress(j.page, 'shipping', address);
    await ratesReady(j);
}
async function chooseRate(j, selector) {
    await j.page.waitForSelector(selector, { timeout: 30000 });
    if (!(await j.page.isChecked(selector))) {
        await j.page.check(selector, { force: true });
        await sleep(800);
        await j.settled();
    }
}
async function payCheckmo(j) {
    const ok = await j.page.waitForSelector(SEL.pay(PAYMENT), { timeout: 45000 }).then(() => true, () => false);
    if (!ok) return false;
    if (!(await j.page.isChecked(SEL.pay(PAYMENT)))) await j.page.check(SEL.pay(PAYMENT), { force: true });
    await j.settled();
    return true;
}
const placeOrderOpen = (page, timeout = 45000) => page.waitForFunction((sel) => {
    const button = document.querySelector(sel);
    return button && button.getAttribute('aria-disabled') !== 'true' && !button.disabled;
}, SEL.place, { timeout }).then(() => true, () => false);
const placeOrderState = (page) => page.evaluate((sel) => document.querySelector(sel)?.getAttribute('aria-disabled') ?? null, SEL.place);
// Place Order is pressed like a person: a real pointer event at the center of its box (an `aria-disabled` button
// is not clickable for Playwright's `click()`).
async function pressPlaceOrder(page) {
    const button = page.locator(SEL.place);
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
const maxOrderId = () => Number(sql('select ifnull(max(entity_id), 0) from sales_order') || 0);
async function placeOrder(j, email) {
    const before = maxOrderId();
    await pressPlaceOrder(j.page);
    await j.page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 120000 }).catch(() => {});
    const row = sql(`select entity_id, increment_id, ifnull(shipping_method, '') from sales_order where customer_email = ${quote(email)} and entity_id > ${before} order by entity_id desc limit 1`);
    if (!row) return null;
    const [id, increment, method] = row.split('\t');
    ordersPlaced.push(increment);
    return { id: Number(id), increment, method, email };
}
async function login(page) {
    await page.goto(sp('/customer/account/login/'), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.fill('#email', CUSTOMER.email);
    await page.fill('#pass', CUSTOMER.password);
    await Promise.all([
        page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 60000 }).catch(() => {}),
        page.click('#login-form button[type="submit"]'),
    ]);
    return !page.url().includes('/login');
}
const pageConfig = (page) => page.evaluate((sel) => {
    try {
        return JSON.parse(document.querySelector(sel)?.textContent ?? '{}').hyperion ?? null;
    } catch {
        return null;
    }
}, SEL.config);
const pickupEntryOf = (config) => (config?.shippingExtensions ?? []).find((e) => e?.id === ENTRY_ID) ?? null;
/** Visible payment rows (developer mode adds disabled diagnostic rows of unsupported methods: left out). */
const offeredPayments = (page) => page.evaluate(() => [...document.querySelectorAll('payment-method-row input[id^="hc-pay-"]')]
    .filter((input) => input.closest('[data-payment-unsupported]') === null && input.checkVisibility())
    .map((input) => input.id.slice('hc-pay-'.length)));
const visibleCount = (page, selector) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => el.isConnected && el.checkVisibility()).length, selector);
const textOf = (page, selector) => page.evaluate((s) => (document.querySelector(s)?.textContent ?? '').replace(/\s+/g, ' ').trim(), selector);

async function switchMode(j, mode) {
    await j.page.locator(SEL.mode(mode)).waitFor({ timeout: 30000 });
    await j.page.locator(SEL.mode(mode)).check();
    await sleep(600);
    await j.settled();
}
/** Waits until the kit is drawn and its result region is not busy. */
async function kitIdle(j) {
    await j.page.waitForSelector(SEL.kitRoot, { timeout: 30000 });
    await j.page.waitForFunction((sel) => {
        const region = document.querySelector(sel);
        return region === null || region.getAttribute('aria-busy') === 'false';
    }, SEL.results, { timeout: 30000 }).catch(() => {});
    await j.settled(1000);
}
/** The location rows of the kit in document order. */
const locationRows = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((row) => {
    const radio = row.querySelector('input[type="radio"]');
    return {
        code: row.getAttribute('data-store-pickup-location'),
        disabled: radio ? radio.disabled : null,
        distance: (row.querySelector('[id$="-distance"]')?.textContent ?? '').trim(),
        availability: (row.querySelector('[data-store-pickup-availability]')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        text: row.textContent.replace(/\s+/g, ' ').trim(),
    };
}), SEL.locations);
async function waitForRow(j, code, timeout = 30000) {
    return j.page.waitForSelector(SEL.radio(code), { timeout }).then(() => true, () => false);
}
/** Checks the store's radio and presses "Collect here". */
async function chooseStore(j, code) {
    await j.page.locator(SEL.radio(code)).check();
    await j.page.locator(SEL.collect).first().waitFor({ timeout: 15000 });
    await j.page.locator(SEL.collect).first().click();
}
const lastNewSave = async (j, mark, timeout = 20000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
        if (shipSent(j, mark).length > 0) break;
        await sleep(200);
    }
    await j.settled();
    return shipSent(j, mark).at(-1) ?? null;
};
/** Sum of the layout shifts recorded since `mark` that no recent input explains. */
const shiftsSince = (page, mark = 0) => page.evaluate((m) => (window.__e2eShifts ?? []).slice(m).filter((e) => !e.recent), mark);
const shiftMark = (page) => page.evaluate(() => (window.__e2eShifts ?? []).length);
const shiftTotal = (list) => list.reduce((sum, e) => sum + e.value, 0);

// ------------------------------------------------------------ order reads
const orderPickupCode = (orderId) => sql(`select ifnull(max(pickup_location_code), '') from inventory_pickup_location_order where order_id = ${Number(orderId)}`);
const orderAddress = (orderId, type) => {
    const row = sql(`select concat_ws('|', ifnull(street, ''), ifnull(city, ''), ifnull(postcode, ''), ifnull(country_id, ''), ifnull(region_id, ''), ifnull(firstname, ''), ifnull(lastname, '')) from sales_order_address where parent_id = ${Number(orderId)} and address_type = '${type}' limit 1`);
    const [street, city, postcode, country, regionId, firstname, lastname] = row.split('|');
    return { street, city, postcode, country, regionId, firstname, lastname };
};

// The admin credentials of the install, read by the script itself from the install's .env; never printed.
function adminCredentials() {
    try {
        const text = readFileSync(path.join(slotDir, '.env'), 'utf8');
        const value = (key) => {
            const match = text.match(new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=\\s*(.*)$`, 'm'));
            if (!match) return '';
            const raw = match[1].trim();
            const quoted = raw.match(/^(['"])(.*)\1$/);
            return quoted ? quoted[2] : raw.replace(/\s+#.*$/, '');
        };
        const user = value('ADMIN_USER');
        const password = value('ADMIN_PASSWORD');
        return user && password ? { user, password } : null;
    } catch {
        return null;
    }
}
const admin = { credentials: undefined, token: null };
const credentials = () => {
    if (admin.credentials === undefined) admin.credentials = adminCredentials();
    return admin.credentials;
};
/** `GET /V1/orders/:id` with an admin token; `{ skip }` when the install gives none. */
async function orderOverRest(orderId) {
    const creds = credentials();
    if (!creds) return { skip: 'the install .env holds no ADMIN_USER / ADMIN_PASSWORD' };
    const api = await apiRequest.newContext({ ignoreHTTPSErrors: true });
    try {
        if (!admin.token) {
            const answer = await api.post(`${origin}/rest/V1/integration/admin/token`, { data: { username: creds.user, password: creds.password }, timeout: 60000 });
            const body = await answer.json().catch(() => null);
            if (answer.status() !== 200 || typeof body !== 'string') {
                const reason = `admin token: HTTP ${answer.status()} ${restMessage(body)}`;
                return /two.?factor|2fa|tfa/i.test(reason) ? { skip: reason } : { error: reason };
            }
            admin.token = body;
        }
        const response = await api.get(`${origin}/rest/V1/orders/${orderId}`, { headers: { Authorization: `Bearer ${admin.token}`, Accept: 'application/json' }, timeout: 60000 });
        return { status: response.status(), body: await response.json().catch(() => null) };
    } finally {
        await api.dispose();
    }
}
async function checkOrderOverRest(label, order, wanted) {
    const rest = await orderOverRest(order.id);
    if (rest.skip) {
        skip(`${label}: GET /V1/orders/:id`, rest.skip);
        return;
    }
    const code = rest.body?.extension_attributes?.pickup_location_code ?? null;
    check(`${label}: GET /V1/orders/:id ${wanted === null ? 'carries no' : 'carries'} extension_attributes.pickup_location_code`,
        rest.status === 200 && (wanted === null ? code === null || code === '' : code === wanted),
        rest.error ?? JSON.stringify({ status: rest.status, pickup_location_code: code }));
}
/** The text of the pickup card on the current page and whether it holds anything executable. */
const cardFacts = (page) => page.evaluate((sel) => {
    const card = document.querySelector(sel);
    return {
        present: card !== null,
        text: (card?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
        executable: card ? card.querySelectorAll('script, [onerror], [onload], [onclick]').length : 0,
        ran: window.__hyperionE2ePickupScript ?? null,
    };
}, SEL.orderCard);
async function guestOrderView(page, order, lastname) {
    await page.goto(sp('/sales/guest/form/'), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.fill('form[name="guest_post"] [name="oar_order_id"]', order.increment);
    await page.fill('form[name="guest_post"] [name="oar_billing_lastname"]', lastname);
    await page.selectOption('form[name="guest_post"] [name="oar_type"]', 'email').catch(() => {});
    await page.fill('form[name="guest_post"] [name="oar_email"]', order.email);
    await Promise.all([
        page.waitForURL((url) => url.toString().includes('/sales/guest/view'), { timeout: 60000 }).catch(() => {}),
        page.click('form[name="guest_post"] button[type="submit"]'),
    ]);
    return page.url();
}

// ------------------------------------------------------------ axe
let axePath = null;
try {
    axePath = require.resolve('axe-core/axe.min.js');
} catch {
    axePath = null;
}
async function axeOn(page, include) {
    if (!(await page.evaluate(() => !!window.axe))) {
        await page.addScriptTag({ path: axePath }).catch(() => page.evaluate(readFileSync(axePath, 'utf8')));
    }
    return page.evaluate(async (selectors) => {
        const present = selectors.filter((s) => document.querySelector(s) !== null);
        if (present.length === 0) return null;
        const r = await window.axe.run({ include: present.map((s) => [s]) }, { resultTypes: ['violations'] });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, target: String(v.nodes[0]?.target ?? '') }));
    }, include);
}
async function axeCheck(label, page) {
    if (!axePath) {
        skip(`${label}: axe`, 'axe-core is not installed (pnpm install --frozen-lockfile in frontend/)');
        return;
    }
    const violations = await axeOn(page, ['delivery-mode', SEL.kit, 'checkout-payment']);
    const failing = (violations ?? []).filter((v) => v.impact === 'serious' || v.impact === 'critical');
    check(`${label}: no serious or critical axe violation`, violations !== null && failing.length === 0,
        violations === null ? 'nothing to scan' : JSON.stringify({ failing, warnings: violations.length - failing.length }));
}

// ------------------------------------------------------------ part "off"
const CHUNKS = builtChunkPatterns({
    kit: ['checkout', 'src/components/kits/store-pickup.ts'],
    control: ['checkout', 'src/components/delivery-mode.ts'],
});
const pickupChunkRequests = (j) => j.urls.filter((url) => (CHUNKS.kit && CHUNKS.kit.test(url)) || (CHUNKS.control && CHUNKS.control.test(url)));

async function noPickupJourney(label, { withInstoreRow = false } = {}) {
    const j = await journey();
    try {
        await addToCart(j, PRODUCTS.duffle());
        await guestCheckout(j, guestEmail(label), ADDRESS_IT);
        await sleep(1500);
        await j.settled();
        const config = await pageConfig(j.page);
        const facts = await j.page.evaluate((sel) => ({
            control: document.querySelectorAll('delivery-mode').length,
            kit: document.querySelectorAll(sel.kit).length,
            instoreRow: document.querySelectorAll(sel.instoreRow).length,
            rates: [...document.querySelectorAll('shipping-method-row input[type="radio"]')].map((i) => i.id),
        }), { kit: SEL.kit, instoreRow: SEL.instoreRow });
        const ids = (config?.shippingExtensions ?? []).map((e) => e?.id);
        check(`${label}: no ${ENTRY_ID} entry in hyperion.shippingExtensions`, config !== null && !ids.includes(ENTRY_ID), JSON.stringify(ids));
        check(`${label}: no delivery-mode element and no hc-store-pickup element`, facts.control === 0 && facts.kit === 0, JSON.stringify(facts));
        const chunks = pickupChunkRequests(j);
        check(`${label}: no pickup chunk is requested`, chunks.length === 0, chunks.map(shortUrl).join(', '));
        if (withInstoreRow) check(`${label}: instore_pickup is not in the method list`, facts.instoreRow === 0 && facts.rates.length > 0, JSON.stringify(facts.rates));
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        noProblems(j, label);
        await j.close();
    }
}
async function partOff() {
    check('off: the pickup chunks are in the checkout manifest', CHUNKS.kit !== null && CHUNKS.control !== null, JSON.stringify({ kit: String(CHUNKS.kit), control: String(CHUNKS.control) }));
    setAll({ 'carriers/instore/active': '0' });
    await noPickupJourney('off 1, carrier off');
    setAll({ 'carriers/instore/active': '1', 'hyperion_checkout/store_pickup/enabled': '0' });
    await noPickupJourney('off 2, module setting off with the carrier on', { withInstoreRow: true });
    setAll({ 'hyperion_checkout/store_pickup/enabled': '1' });
}

// ------------------------------------------------------------ part "unavailable"
async function partUnavailable() {
    {
        const label = 'unavailable, a cart no location can serve';
        const j = await journey();
        try {
            await addToCart(j, PRODUCTS.unstocked());
            await guestCheckout(j, guestEmail(label), ADDRESS_IT);
            await sleep(1500);
            await j.settled();
            const entry = pickupEntryOf(await pageConfig(j.page));
            const controls = await j.page.locator('delivery-mode').count();
            check(`${label}: the pickup entry says the cart cannot be collected (options.available false)`, entry !== null && entry.options?.available === false,
                JSON.stringify(entry ? { available: entry.options?.available, skus: entry.options?.skus } : null));
            check(`${label}: no delivery-mode control`, controls === 0, `${controls} delivery-mode elements`);
            const chunks = pickupChunkRequests(j);
            check(`${label}: no pickup chunk is requested`, chunks.length === 0, chunks.map(shortUrl).join(', '));
        } catch (e) {
            check(`${label}: ran to its end`, false, firstLine(e));
        } finally {
            noProblems(j, label);
            await j.close();
        }
    }
    {
        const label = 'unavailable, a virtual cart';
        const j = await journey();
        try {
            let added = null;
            for (const candidate of VIRTUAL_PRODUCTS) {
                try {
                    await addToCart(j, u(candidate));
                    added = candidate;
                    break;
                } catch (e) {
                    console.log(`note: ${candidate} could not be added (${firstLine(e)})`);
                }
            }
            if (added === null) {
                skip(label, `none of ${VIRTUAL_PRODUCTS.join(', ')} could be added to the cart`);
            } else {
                await openCheckout(j);
                await sleep(1500);
                const config = await pageConfig(j.page);
                const ids = (config?.shippingExtensions ?? []).map((e) => e?.id);
                const controls = await j.page.locator('delivery-mode, hc-store-pickup').count();
                check(`${label} (${added}): no pickup entry and no control`, config !== null && !ids.includes(ENTRY_ID) && controls === 0, JSON.stringify({ ids, controls }));
                const chunks = pickupChunkRequests(j);
                check(`${label}: no pickup chunk is requested`, chunks.length === 0, chunks.map(shortUrl).join(', '));
            }
        } catch (e) {
            check(`${label}: ran to its end`, false, firstLine(e));
        } finally {
            noProblems(j, label);
            await j.close();
        }
    }
}

// ------------------------------------------------------------ part "guest"
let guestOrder = null;

async function partGuest() {
    const label = 'guest';
    const A = source('a');
    const B = source('b');
    const j = await journey();
    const { page } = j;
    try {
        const email = guestEmail(label);
        await addToCart(j, PRODUCTS.duffle());
        await addToCart(j, PRODUCTS.backpack());
        await guestCheckout(j, email, ADDRESS_IT);
        await page.waitForSelector(SEL.control, { timeout: 30000 }).catch(() => {});
        const entry = pickupEntryOf(await pageConfig(page));
        const price = await textOf(page, SEL.modePrice);
        check(`${label}: the control shows with the pickup rate`, (await page.locator(SEL.control).count()) === 1 && price !== '' && entry?.options?.available === true,
            JSON.stringify({ price, available: entry?.options?.available ?? null, rate: entry?.options?.rate ?? null }));

        // Pickup mode.
        const markSwitch = j.sent.length;
        const markSwitchRest = j.urls.length;
        await switchMode(j, 'pickup');
        await kitIdle(j);
        const hidden = await page.evaluate((sel) => ({
            kit: document.querySelectorAll(sel.kit).length,
            addressForm: [...document.querySelectorAll(`${sel.street}, address-form[mode="shipping"]`)].filter((el) => el.checkVisibility()).length,
            methodList: document.querySelectorAll(sel.methodList).length,
        }), { kit: SEL.kit, street: SEL.field('shipping', 'street_0'), methodList: SEL.methodList });
        check(`${label}: switching to pickup hides the address form and the method list and shows the kit`, hidden.kit === 1 && hidden.addressForm === 0 && hidden.methodList === 0, JSON.stringify(hidden));
        const estimates = j.urls.slice(markSwitchRest).filter((url) => ESTIMATE.test(url));
        check(`${label}: no rate estimate and no shipping save before a store is chosen`, estimates.length === 0 && shipSent(j, markSwitch).length === 0,
            JSON.stringify({ estimates: estimates.length, saves: shipSent(j, markSwitch).length }));

        // Typing.
        const input = page.locator(SEL.search);
        await input.waitFor({ timeout: 15000 });
        await input.fill('');
        const markTwo = j.locations.length;
        await input.pressSequentially(SEARCH_TERM.slice(0, 2), { delay: 80 });
        await sleep(1200);
        check(`${label}: typing 2 characters sends no search`, j.locations.length === markTwo, `${j.locations.length - markTwo} requests`);
        const markTerm = j.locations.length;
        await input.pressSequentially(SEARCH_TERM.slice(2), { delay: 80 });
        const lastKeyAt = Date.now();
        await page.waitForResponse((r) => LOCATIONS.test(r.url()), { timeout: 15000 }).catch(() => null);
        await kitIdle(j);
        const termRequests = j.locations.slice(markTerm);
        const searchTerm = termRequests[0]?.body?.searchRequest?.area?.searchTerm ?? null;
        const productsInfo = (termRequests[0]?.body?.searchRequest?.extension_attributes?.products_info ?? []).map((p) => `${p.sku}:${p.extension_attributes?.hyperion_qty}`);
        check(`${label}: a postcode sends one search after the debounce, with the cart's SKUs and quantities`,
            // The last key is read when typing returns (up to one key delay after the keystroke): 200 ms tells a
            // debounced search from one sent on the keystroke.
            termRequests.length === 1 && termRequests[0].at - lastKeyAt >= 200 && String(searchTerm).startsWith(`${SEARCH_TERM}${entry?.options?.delimiter ?? ':'}`)
                && productsInfo.some((p) => p.startsWith('24-MB01:')) && productsInfo.some((p) => p.startsWith('24-MB02:')),
            JSON.stringify({ requests: termRequests.length, afterLastKeyMs: termRequests[0] ? termRequests[0].at - lastKeyAt : null, searchTerm, productsInfo }));
        let rows = await locationRows(page);
        const indexA = rows.findIndex((r) => r.code === A.code);
        const indexB = rows.findIndex((r) => r.code === B.code);
        check(`${label}: the search lists A before B, both with a distance`, indexA >= 0 && indexB > indexA && rows[indexA].distance !== '' && rows[indexB].distance !== '',
            JSON.stringify(rows.map((r) => ({ code: r.code, distance: r.distance }))));
        const rowB = rows[indexB];
        check(`${label}: B cannot be chosen for this cart and says why`, rowB !== undefined && rowB.disabled === true && rowB.availability !== '', JSON.stringify(rowB ?? null));
        await input.fill('');
        const markSame = j.locations.length;
        await input.pressSequentially(SEARCH_TERM, { delay: 80 });
        await sleep(1500);
        await j.settled(800);
        check(`${label}: the same term again sends no search`, j.locations.length === markSame, `${j.locations.length - markSame} requests`);

        // Stores without all items.
        const unfiltered = page.locator(SEL.unfiltered);
        if (await unfiltered.count()) {
            const markUnfiltered = j.locations.length;
            await unfiltered.check();
            await page.waitForResponse((r) => LOCATIONS.test(r.url()), { timeout: 15000 }).catch(() => null);
            await kitIdle(j);
            rows = await locationRows(page);
            const openB = rows.find((r) => r.code === B.code);
            check(`${label}: with "Show stores without all items" B is listed and cannot be chosen`, openB !== undefined && openB.disabled === true && openB.availability !== '', JSON.stringify(openB ?? null));
            // Core's productsInfo is a filter: without it no availability is known, so B shows the kit's neutral
            // note instead of a badge and stays closed, while A, found by the filtered search, stays selectable.
            const unfilteredBodies = j.locations.slice(markUnfiltered).map((r) => r.body?.searchRequest ?? null);
            const notes = await page.evaluate((codes) => Object.fromEntries(codes.map((code) => {
                const row = document.querySelector(`hc-store-pickup [data-store-pickup-location="${code}"]`);
                return [code, row ? [...row.querySelectorAll('[data-store-pickup-availability]')].map((n) => n.textContent.replace(/\s+/g, ' ').trim()) : null];
            })), [A.code, B.code]);
            const openA = rows.find((r) => r.code === A.code);
            const lang = await page.evaluate(() => document.documentElement.lang || 'en');
            const english = /^en\b/i.test(lang);
            check(`${label}: with "Show stores without all items" the search sends no productsInfo, B shows only the neutral availability note and cannot be chosen, A stays selectable`,
                unfilteredBodies.length > 0 && unfilteredBodies.every((body) => body !== null && body.extension_attributes?.products_info === undefined)
                    && openB !== undefined && openB.disabled === true
                    && Array.isArray(notes[B.code]) && notes[B.code].length === 1 && (!english || notes[B.code][0] === NOT_CONFIRMED)
                    && openA !== undefined && openA.disabled === false,
                JSON.stringify({ requests: unfilteredBodies.length, productsInfo: unfilteredBodies.map((body) => body?.extension_attributes?.products_info ?? null), notes, a: openA ?? null, b: openB ?? null, lang }));
            await unfiltered.uncheck();
            await kitIdle(j);
        } else {
            check(`${label}: the kit offers "Show stores without all items"`, false, 'no [data-store-pickup-unfiltered] box');
        }

        // The choice of A.
        if (!(await waitForRow(j, A.code))) throw new Error('store A is not listed');
        const markChoice = j.sent.length;
        const markChoiceAnswers = j.rest.length;
        await chooseStore(j, A.code);
        await page.waitForSelector(SEL.selected, { timeout: 15000 }).catch(() => {});
        await sleep(400);
        const focus = await page.evaluate(() => document.activeElement?.matches?.('[data-point-card-heading]') ?? false);
        check(`${label}: the focus lands on the heading of the chosen store`, focus, await page.evaluate(() => document.activeElement?.outerHTML?.slice(0, 120) ?? 'none'));
        const save = await lastNewSave(j, markChoice);
        const facts = await page.evaluate((sel) => {
            const description = document.querySelector(sel.description);
            return {
                card: (document.querySelector(sel.cardName)?.textContent ?? '').trim(),
                description: (description?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120),
                executable: description ? description.querySelectorAll('script, [onerror], [onload], [onclick]').length : -1,
                ran: window.__hyperionE2ePickupScript ?? null,
                billingForm: document.querySelector(sel.billingFirst)?.checkVisibility() ?? false,
                sameBox: [...document.querySelectorAll(sel.same)].filter((el) => el.checkVisibility()).length,
                hint: document.querySelector(sel.pickupHint)?.checkVisibility() ?? false,
            };
        }, { description: SEL.description, cardName: SEL.cardName, billingFirst: SEL.field('billing', 'firstname'), same: SEL.same, pickupHint: SEL.pickupHint });
        check(`${label}: the store description is shown and inert (no script element, no handler, nothing ran)`,
            facts.description.includes('Open Monday') && facts.executable === 0 && facts.ran === null, JSON.stringify(facts));
        check(`${label}: the billing form is required (shown with its hint) and the "same as shipping" box is hidden`, facts.billingForm && facts.hint && facts.sameBox === 0, JSON.stringify(facts));
        const shippingRow = (await textOf(page, SEL.shippingTotal)) || (await textOf(page, SEL.summary));
        check(`${label}: the shipping row of the totals names the store`, shippingRow.includes(A.name), shippingRow.slice(0, 200));
        const info = save?.body?.addressInformation ?? {};
        const shipping = info.shipping_address ?? {};
        const bodyFacts = {
            carrier: `${info.shipping_carrier_code}_${info.shipping_method_code}`,
            street: shipping.street,
            customerAddressId: Object.prototype.hasOwnProperty.call(shipping, 'customer_address_id'),
            code: pickupCodeOf(save),
            billing: Object.prototype.hasOwnProperty.call(info, 'billing_address'),
            city: shipping.city,
            postcode: shipping.postcode,
            country: shipping.country_id,
            regionId: shipping.region_id ?? null,
        };
        check(`${label}: the shipping-information request: one street line of the store, no customer_address_id, the location code, no billing address while billing is incomplete`,
            save !== null && bodyFacts.carrier === 'instore_pickup' && Array.isArray(shipping.street) && shipping.street.length === 1 && shipping.street[0] === A.street
                && !bodyFacts.customerAddressId && bodyFacts.code === A.code && !bodyFacts.billing
                && shipping.city === A.city && shipping.postcode === A.postcode && shipping.country_id === A.country
                && (A.regionId === null || Number(shipping.region_id) === Number(A.regionId)),
            JSON.stringify(bodyFacts));
        const answers = shipAnswers(j, markChoiceAnswers);
        check(`${label}: the pickup save is accepted`, answers.length > 0 && answers.every((r) => r.status === 200), answers.map((r) => `${r.status} ${restMessage(r.answer)}`).join(' | '));

        // Billing, payment, order.
        await fillAddress(page, 'billing', ADDRESS_IT);
        await j.settled();
        await payCheckmo(j);
        const open = await placeOrderOpen(page);
        check(`${label}: Place Order opens with the store, the billing address and the payment`, open, `aria-disabled ${await placeOrderState(page)}, hint "${await textOf(page, SEL.hint)}"`);
        if (!open) return;
        const order = await placeOrder(j, email);
        check(`${label}: the pickup order is placed`, order !== null && order.method === 'instore_pickup', order ? `${order.increment} ${order.method}` : page.url().replace(origin, ''));
        if (!order) return;
        guestOrder = { ...order, lastname: ADDRESS_IT.lastname };
        check(`${label}: the order holds the location code`, orderPickupCode(order.id) === A.code, orderPickupCode(order.id) || 'no row');
        const shippingAddress = orderAddress(order.id, 'shipping');
        const billingAddress = orderAddress(order.id, 'billing');
        check(`${label}: the order's shipping address is the location's`,
            shippingAddress.street === A.street && shippingAddress.city === A.city && shippingAddress.postcode === A.postcode && shippingAddress.country === A.country
                && (A.regionId === null || Number(shippingAddress.regionId) === Number(A.regionId)), JSON.stringify(shippingAddress));
        check(`${label}: the order's billing address is the shopper's`, billingAddress.street === ADDRESS_IT.street && billingAddress.lastname === ADDRESS_IT.lastname, JSON.stringify(billingAddress));
        await checkOrderOverRest(label, order, A.code);

        const success = await cardFacts(page);
        check(`${label}: the success page shows the pickup card of the store`, success.present && success.text.includes(A.name) && success.executable === 0 && success.ran === null, JSON.stringify(success));
        const viewUrl = await guestOrderView(page, order, ADDRESS_IT.lastname);
        const view = await cardFacts(page);
        check(`${label}: the order view (Orders and Returns) shows the pickup card`, view.present && view.text.includes(A.name) && view.executable === 0, `${shortUrl(viewUrl)} ${JSON.stringify(view)}`);
        await page.goto(sp(`/sales/guest/print/order_id/${order.id}/`), { waitUntil: 'domcontentloaded', timeout: 90000 });
        const print = await cardFacts(page);
        check(`${label}: the print page shows the pickup card`, print.present && print.text.includes(A.name), `${shortUrl(page.url())} ${JSON.stringify(print)}`);
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        noProblems(j, label);
        await j.close();
    }
}

// ------------------------------------------------------------ part "back"
/** What delivery mode holds: the typed address, the chosen rate, "same as shipping", the express buttons. */
const deliveryState = (page) => page.evaluate((sel) => ({
    street: document.querySelector(sel.street)?.value ?? null,
    postcode: document.querySelector(sel.postcode)?.value ?? null,
    city: document.querySelector(sel.city)?.value ?? null,
    rate: document.querySelector(sel.checkedRate)?.id ?? null,
    same: document.querySelector(sel.same)?.checked ?? null,
    kit: document.querySelectorAll(sel.kit).length,
    expressShown: [...document.querySelectorAll(sel.express)].filter((el) => el.checkVisibility()).length,
    expressCount: document.querySelectorAll(sel.express).length,
}), {
    street: SEL.field('shipping', 'street_0'),
    postcode: SEL.field('shipping', 'postcode'),
    city: SEL.field('shipping', 'city'),
    checkedRate: SEL.checkedRate,
    same: SEL.same,
    kit: SEL.kit,
    express: SEL.express,
});

/**
 * Settings that give part "back" something to hide, set for the part only and restored after it:
 * - the express button of the development module HyperionSamplePsp (e2e/install-dev-modules.mjs) is the only
 *   entry placed above the checkout; it needs the module's master switch, its hosted payment method and its
 *   express switch;
 * - the pickup entry blocks PayPal Express (and its Pay Later button) while the PayPal review step is shown,
 *   which only matters when PayPal Express is offered (API credentials of the install).
 */
function backPartSettings() {
    const settings = {};
    if (moduleEnabled('Magentofullstackdev_HyperionSamplePsp')) {
        Object.assign(settings, {
            'hyperion_sample/general/enabled': '1',
            'payment/hyperion_sample_redirect/active': '1',
            'hyperion_sample/express/enabled': '1',
        });
    }
    if (moduleEnabled('Magento_Paypal')) settings['payment/paypal_express/skip_order_review_step'] = '0';
    return settings;
}

async function partBack() {
    const label = 'back';
    const A = source('a');
    const settings = backPartSettings();
    const samplePsp = 'hyperion_sample/express/enabled' in settings;
    if (Object.keys(settings).length) setAll(settings);
    const j = await journey();
    const { page } = j;
    try {
        const email = guestEmail(label);
        await addToCart(j, PRODUCTS.duffle());
        await guestCheckout(j, email, ADDRESS_IT);
        await chooseRate(j, SEL.flat);
        await payCheckmo(j);
        await j.settled();
        const entry = pickupEntryOf(await pageConfig(page));
        const blocked = (entry?.options?.blockedPaymentMethods ?? []).map(String);
        const before = await deliveryState(page);
        const kitsBefore = await visibleCount(page, SEL.deliveryKits);
        const paymentsBefore = await offeredPayments(page);

        await switchMode(j, 'pickup');
        await kitIdle(j);
        if (!(await waitForRow(j, A.code))) throw new Error('store A is not listed');
        await chooseStore(j, A.code);
        await page.waitForSelector(SEL.selected, { timeout: 15000 }).catch(() => {});
        await j.settled();
        await sleep(800);
        const kitsPickup = await visibleCount(page, SEL.deliveryKits);
        if (kitsBefore === 0) skip(`${label}: the delivery kits in delivery mode`, 'no delivery kit showed for the flat rate either (delivery module off or its kits off): the next check proves little here');
        check(`${label}: the delivery kits (courier note, delivery date) are not rendered in pickup mode`, kitsPickup === 0, JSON.stringify({ kitsBefore, kitsPickup }));
        const paymentsPickup = await offeredPayments(page);
        const blockedBefore = blocked.filter((code) => paymentsBefore.includes(code));
        if (blocked.length === 0) {
            skip(`${label}: blocked payment methods`, 'the pickup entry blocks no payment method on this install (Magento_Paypal disabled and no code in the `always` argument of PickupRestrictions)');
        } else if (blockedBefore.length === 0) {
            skip(`${label}: blocked payment methods`, `none of the blocked methods (${blocked.join(', ')}) is offered in delivery mode (PayPal Express needs its API credentials and payment/paypal_express/active)`);
        } else {
            check(`${label}: the payment methods the entry blocks are not offered in pickup mode`, !paymentsPickup.some((code) => blocked.includes(code)), JSON.stringify({ blocked, paymentsBefore, paymentsPickup }));
        }
        const expressPickup = await visibleCount(page, SEL.express);
        if (before.expressShown === 0) {
            skip(`${label}: express buttons above the checkout`, `no visible ${SEL.express} in delivery mode (${before.expressCount} in the page; `
                + (samplePsp ? 'the sample express button was switched on and did not show)' : 'the development module HyperionSamplePsp is not enabled: e2e/install-dev-modules.mjs installs it)'));
        }
        else check(`${label}: the express buttons above the checkout are not shown in pickup mode`, expressPickup === 0, JSON.stringify({ before: before.expressShown, pickup: expressPickup }));

        // Back to delivery.
        const mark = j.sent.length;
        await switchMode(j, 'ship');
        await ratesReady(j);
        await sleep(800);
        await j.settled();
        const after = await deliveryState(page);
        check(`${label}: the typed address returns`, after.street === before.street && after.postcode === before.postcode && after.city === before.city, JSON.stringify({ before, after }));
        check(`${label}: the shipping method returns`, before.rate !== null && after.rate === before.rate, JSON.stringify({ before: before.rate, after: after.rate }));
        check(`${label}: the "same as shipping" choice returns`, before.same !== null && after.same === before.same, JSON.stringify({ before: before.same, after: after.same }));
        const next = shipSent(j, mark).at(-1) ?? null;
        const info = next?.body?.addressInformation ?? {};
        // An EMPTY code, not an absent one: core removes the quote's location row only when the saved address
        // carries the attribute with no value.
        check(`${label}: the next shipping-information request carries an empty location code, the method and the typed address`,
            next !== null && pickupCodeOf(next) === '' && info.shipping_carrier_code === 'flatrate' && info.shipping_address?.street?.[0] === ADDRESS_IT.street,
            JSON.stringify({ saves: shipSent(j, mark).length, carrier: info.shipping_carrier_code ?? null, code: pickupCodeOf(next) ?? null, street: info.shipping_address?.street ?? null }));
        if (blockedBefore.length > 0) {
            const paymentsBack = await offeredPayments(page);
            check(`${label}: back in delivery mode the blocked payment methods are offered again`, blockedBefore.every((code) => paymentsBack.includes(code)), JSON.stringify({ blockedBefore, paymentsBack }));
        }
        if (before.expressShown > 0) check(`${label}: back in delivery mode the express buttons above the checkout show again`, after.expressShown === before.expressShown, JSON.stringify({ before: before.expressShown, after: after.expressShown }));

        await payCheckmo(j);
        const open = await placeOrderOpen(page);
        check(`${label}: Place Order opens in delivery mode`, open, `aria-disabled ${await placeOrderState(page)}, hint "${await textOf(page, SEL.hint)}"`);
        if (!open) return;
        const order = await placeOrder(j, email);
        check(`${label}: the order is placed with the delivery method`, order !== null && order.method === 'flatrate_flatrate', order ? `${order.increment} ${order.method}` : page.url().replace(origin, ''));
        if (!order) return;
        check(`${label}: the order has no location code`, orderPickupCode(order.id) === '', orderPickupCode(order.id) || 'no row');
        const shippingAddress = orderAddress(order.id, 'shipping');
        check(`${label}: the order ships to the typed address`, shippingAddress.street === ADDRESS_IT.street && shippingAddress.postcode === ADDRESS_IT.postcode && shippingAddress.city === ADDRESS_IT.city, JSON.stringify(shippingAddress));
        await checkOrderOverRest(label, order, null);
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        noProblems(j, label);
        await j.close();
        if (Object.keys(settings).length) {
            for (const configPath of Object.keys(settings)) runConfig.restore(configPath);
            flushCaches();
        }
    }
}

// ------------------------------------------------------------ part "reload"
async function partReload() {
    const label = 'reload';
    const A = source('a');
    const j = await journey({ shifts: true });
    const { page } = j;
    try {
        await addToCart(j, PRODUCTS.duffle());
        await guestCheckout(j, guestEmail(label), ADDRESS_IT);
        await j.settled();
        await sleep(1000);

        // Layout shift over the mode switch, a search and a choice.
        const mark = await shiftMark(page);
        await switchMode(j, 'pickup');
        await kitIdle(j);
        const input = page.locator(SEL.search);
        await input.fill('');
        await input.pressSequentially(SEARCH_TERM, { delay: 80 });
        await page.waitForResponse((r) => LOCATIONS.test(r.url()), { timeout: 15000 }).catch(() => null);
        await kitIdle(j);
        await sleep(800);
        await axeCheck(`${label}: the pickup panel with the search results`, page);
        if (!(await waitForRow(j, A.code))) throw new Error('store A is not listed');
        await chooseStore(j, A.code);
        await page.waitForSelector(SEL.selected, { timeout: 15000 }).catch(() => {});
        await j.settled();
        await sleep(1500);
        const flowShifts = await shiftsSince(page, mark);
        check(`${label}: no layout shift over the mode switch, a search and a choice (entries without recent input)`, shiftTotal(flowShifts) === 0,
            JSON.stringify({ total: shiftTotal(flowShifts), entries: flowShifts.slice(0, 4) }));
        await axeCheck(`${label}: the pickup panel with the chosen store`, page);

        // Reloads in pickup mode.
        for (const [viewport, size] of [['desktop', null], ['phone', PHONE_VIEWPORT]]) {
            if (size) await page.setViewportSize(size);
            const markLocations = j.locations.length;
            await page.reload({ waitUntil: 'load', timeout: 90000 });
            await page.waitForSelector(SEL.place, { timeout: 90000 });
            await page.waitForSelector(SEL.selected, { timeout: 30000 }).catch(() => {});
            await j.settled();
            await sleep(1500);
            const state = await page.evaluate((sel) => ({
                pickupChecked: document.querySelector(sel.pickup)?.checked ?? null,
                card: (document.querySelector(sel.cardName)?.textContent ?? '').trim(),
                searchShown: document.querySelector(sel.search) !== null,
            }), { pickup: SEL.mode('pickup'), cardName: SEL.cardName, search: SEL.search });
            check(`${label}, ${viewport}: a reload starts in pickup mode with the chosen store`, state.pickupChecked === true && state.card === A.name && !state.searchShown, JSON.stringify(state));
            check(`${label}, ${viewport}: the reload sends no request to the locations route`, j.locations.length === markLocations, `${j.locations.length - markLocations} requests`);
            const loadShifts = await shiftsSince(page, 0);
            check(`${label}, ${viewport}: no layout shift over the load (the control and the pickup panel drawn in place of their placeholders)`, shiftTotal(loadShifts) === 0,
                JSON.stringify({ total: shiftTotal(loadShifts), entries: loadShifts.slice(0, 4), error: await page.evaluate(() => window.__e2eShiftsError ?? null) }));
        }
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        noProblems(j, label);
        await j.close();
    }
}

// ------------------------------------------------------------ part "us-state"
async function partUsState() {
    const label = 'us-state';
    const B = source('b');
    const j = await journey();
    const { page } = j;
    let hold = null;
    try {
        const email = guestEmail(label);
        await addToCart(j, PRODUCTS.duffle());
        await guestCheckout(j, email, ADDRESS_MI);
        await payCheckmo(j);
        await switchMode(j, 'pickup');
        await kitIdle(j);
        if (!(await waitForRow(j, B.code))) throw new Error('store B is not listed');
        const rowB = (await locationRows(page)).find((r) => r.code === B.code);
        check(`${label}: B can be chosen for a one-item cart it holds`, rowB?.disabled === false, JSON.stringify(rowB ?? null));
        await fillAddress(page, 'billing', ADDRESS_MI);
        await j.settled();
        await payCheckmo(j);

        // The save of the choice is held until the gate was read.
        hold = await holdRequests(page, (url) => SHIP_INFO.test(url), (request) => request.method() === 'POST');
        await chooseStore(j, B.code);
        const start = Date.now();
        while (hold.count === 0 && Date.now() - start < 15000) await sleep(100);
        await sleep(300);
        const whileHeld = await placeOrderState(page);
        const heldCount = hold.count;
        await hold.dispose();
        await j.settled();
        await payCheckmo(j);
        const open = await placeOrderOpen(page);
        check(`${label}: choosing a store closes Place Order until its save answers, then it opens`, heldCount > 0 && whileHeld === 'true' && open,
            JSON.stringify({ heldSaves: heldCount, whileHeld, openAfter: open, hint: await textOf(page, SEL.hint) }));
        if (!open) return;
        const order = await placeOrder(j, email);
        check(`${label}: the order at the US-state location is placed`, order !== null && order.method === 'instore_pickup', order ? `${order.increment} ${order.method}` : page.url().replace(origin, ''));
        if (!order) return;
        const shippingAddress = orderAddress(order.id, 'shipping');
        check(`${label}: the order holds B's code and B's state as the shipping region`,
            orderPickupCode(order.id) === B.code && shippingAddress.country === 'US' && Number(shippingAddress.regionId) === Number(B.regionId),
            JSON.stringify({ code: orderPickupCode(order.id), shippingAddress, wantedRegionId: B.regionId }));
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        if (hold) await hold.dispose();
        noProblems(j, label);
        await j.close();
    }
}

// ------------------------------------------------------------ part "location-gone"
async function partLocationGone() {
    const label = 'location-gone';
    // What the kit shows when the order is refused because the chosen store stopped being a pickup location: its
    // status sentence (English source of the kit phrase, compared on an English page only), the selected card
    // gone and the search shown again.
    const GONE = {
        sentence: 'The store can no longer fulfill the order.',
        status: SEL.status,
        selected: SEL.selected,
        search: SEL.search,
    };
    const A = source('a');
    const j = await journey();
    const { page } = j;
    let unregister = null;
    try {
        const email = guestEmail(label);
        await addToCart(j, PRODUCTS.duffle());
        await guestCheckout(j, email, ADDRESS_IT);
        await switchMode(j, 'pickup');
        await kitIdle(j);
        if (!(await waitForRow(j, A.code))) throw new Error('store A is not listed');
        await chooseStore(j, A.code);
        await page.waitForSelector(SEL.selected, { timeout: 15000 }).catch(() => {});
        await j.settled();
        await fillAddress(page, 'billing', ADDRESS_IT);
        await j.settled();
        await payCheckmo(j);
        const open = await placeOrderOpen(page);
        check(`${label}: Place Order opens with the store chosen`, open, `aria-disabled ${await placeOrderState(page)}`);
        if (!open) return;

        unregister = runConfig.onAbort('pickup flag of hyp_pickup_a set again', () => runFixture(`--set-pickup=${A.code}:1`));
        console.log('location withdrawn:', JSON.stringify(runFixture(`--set-pickup=${A.code}:0`)));
        const before = maxOrderId();
        const markRest = j.rest.length;
        await pressPlaceOrder(page);
        const kitSel = { selected: GONE.selected, search: GONE.search, status: GONE.status, kit: SEL.kit };
        await page.waitForFunction((sel) => document.querySelector(sel.selected) === null && document.querySelector(sel.search) !== null, kitSel, { timeout: 30000 }).catch(() => {});
        await j.settled();
        const placed = Number(sql(`select count(*) from sales_order where customer_email = ${quote(email)} and entity_id > ${before}`) || 0);
        const refusal = j.rest.slice(markRest).filter((r) => PAY_INFO.test(r.url) && r.method === 'POST').map((r) => `${r.status} ${restMessage(r.answer)}`);
        const facts = await page.evaluate((sel) => {
            const texts = (selector) => [...document.querySelectorAll(selector)].map((n) => (n.innerText ?? n.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
            return {
                status: (document.querySelector(sel.status)?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                selected: document.querySelector(sel.selected) !== null,
                search: document.querySelector(sel.search)?.checkVisibility() ?? false,
                lang: document.documentElement.lang,
                banner: texts('[data-error-banner]'),
                sections: texts('hc-section-status [data-section-status]'),
                kit: texts(sel.kit),
                body: document.body.innerText,
            };
        }, kitSel);
        const english = /^en\b/i.test(facts.lang || 'en');
        check(`${label}: no order is created`, placed === 0 && !page.url().includes('/checkout/onepage/success'), JSON.stringify({ placed, refusal }));
        check(`${label}: the kit says the store can no longer fulfill the order and opens the search again`,
            facts.status !== '' && (!english || facts.status === GONE.sentence) && !facts.selected && facts.search,
            JSON.stringify({ status: facts.status, wanted: english ? GONE.sentence : '(any, not an English page)', selected: facts.selected, search: facts.search, refusal }));
        const leaks = { banner: facts.banner.filter((t) => CORE_REFUSAL.test(t)), sections: facts.sections.filter((t) => CORE_REFUSAL.test(t)), kit: facts.kit.filter((t) => CORE_REFUSAL.test(t)) };
        check(`${label}: core's refusal text is not shown to the shopper (banner, section status, kit, page)`,
            leaks.banner.length === 0 && leaks.sections.length === 0 && leaks.kit.length === 0 && !CORE_REFUSAL.test(facts.body),
            JSON.stringify({ leaks, inPage: CORE_REFUSAL.test(facts.body), banner: facts.banner, sections: facts.sections }).slice(0, 400));
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        if (unregister) {
            try {
                runFixture(`--set-pickup=${A.code}:1`);
            } catch (e) {
                check(`${label}: the pickup flag of A is set again`, false, firstLine(e));
            }
            unregister();
        }
        noProblems(j, label);
        await j.close();
    }
}

// ------------------------------------------------------------ part "customer"
async function partCustomer() {
    const label = 'customer';
    const A = source('a');
    const row = sql(`select entity_id, ifnull(default_billing, ''), ifnull(default_shipping, '') from customer_entity where email = ${quote(CUSTOMER.email)} limit 1`);
    if (!row) {
        skip(label, `no customer ${CUSTOMER.email} on this install`);
        return;
    }
    const [customerId, defaultBilling, defaultShipping] = row.split('\t');
    const addressCount = () => Number(sql(`select count(*) from customer_address_entity where parent_id = ${Number(customerId)}`) || 0);
    const shippingNames = defaultShipping ? sql(`select concat_ws('|', firstname, lastname) from customer_address_entity where entity_id = ${Number(defaultShipping)}`).split('|') : ['', ''];
    // The customer's cart may hold items of other scripts that no location serves: it is set aside before the
    // login, so the session starts a new, empty one.
    const setAside = sql(`select count(*) from quote where customer_id = ${Number(customerId)} and is_active = 1`);
    sql(`update quote set is_active = 0 where customer_id = ${Number(customerId)} and is_active = 1`);
    console.log(`customer: ${setAside} active cart(s) of ${CUSTOMER.email} set aside`);
    const j = await journey();
    const { page } = j;
    try {
        if (!(await login(page))) {
            skip(`${label}: the whole journey`, 'the login form refused roni_cost (a store with reCAPTCHA keys needs customer_login relaxed for the run)');
            return;
        }
        const addressesBefore = addressCount();
        await addToCart(j, PRODUCTS.messenger());
        await openCheckout(j);
        await ratesReady(j);
        await page.waitForSelector(SEL.control, { timeout: 30000 }).catch(() => {});
        await switchMode(j, 'pickup');
        await kitIdle(j);
        const contact = await page.evaluate((sel) => ({
            firstname: document.querySelector(sel.firstname)?.value ?? null,
            lastname: document.querySelector(sel.lastname)?.value ?? null,
            telephone: document.querySelector(sel.telephone)?.value ?? null,
        }), { firstname: SEL.contact('firstname'), lastname: SEL.contact('lastname'), telephone: SEL.contact('telephone') });
        check(`${label}: the collector is prefilled from the default address of the account`,
            defaultShipping !== '' && contact.firstname === shippingNames[0] && contact.lastname === shippingNames[1], JSON.stringify({ contact, wanted: shippingNames }));
        if (!(await waitForRow(j, A.code))) throw new Error('store A is not listed');
        await chooseStore(j, A.code);
        await page.waitForSelector(SEL.selected, { timeout: 15000 }).catch(() => {});
        await j.settled();
        await page.waitForSelector(SEL.savedBilling, { timeout: 20000 }).catch(() => {});
        const billing = await page.evaluate((savedBilling) => {
            const checked = document.querySelector(`${savedBilling}:checked`);
            return { cards: document.querySelectorAll(savedBilling).length, checkedCard: checked?.closest('[data-hyperion-address-card]')?.getAttribute('data-hyperion-address-card') ?? null };
        }, SEL.savedBilling);
        check(`${label}: the saved billing address is preselected`, defaultBilling !== '' && billing.checkedCard === defaultBilling, JSON.stringify({ ...billing, defaultBilling }));
        await payCheckmo(j);
        const open = await placeOrderOpen(page);
        check(`${label}: Place Order opens`, open, `aria-disabled ${await placeOrderState(page)}, hint "${await textOf(page, SEL.hint)}"`);
        if (!open) return;
        const order = await placeOrder(j, CUSTOMER.email);
        check(`${label}: the customer's pickup order is placed`, order !== null && order.method === 'instore_pickup', order ? `${order.increment} ${order.method}` : page.url().replace(origin, ''));
        if (!order) return;
        check(`${label}: the order holds the location code`, orderPickupCode(order.id) === A.code, orderPickupCode(order.id) || 'no row');
        await checkOrderOverRest(label, order, A.code);
        const success = await cardFacts(page);
        check(`${label}: the success page shows the pickup card`, success.present && success.text.includes(A.name), JSON.stringify(success));
        await page.goto(sp(`/sales/order/view/order_id/${order.id}/`), { waitUntil: 'domcontentloaded', timeout: 90000 });
        const view = await cardFacts(page);
        check(`${label}: the order view shows the pickup card`, view.present && view.text.includes(A.name), `${shortUrl(page.url())} ${JSON.stringify(view)}`);
        const addressesAfter = addressCount();
        check(`${label}: the address book has no new address`, addressesAfter === addressesBefore, `${addressesBefore} before, ${addressesAfter} after`);
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        noProblems(j, label);
        await j.close();
    }
}

// ------------------------------------------------------------ part "admin"
function decodeMimeWords(text) {
    return String(text ?? '').replace(/=\?([^?]+)\?([QqBb])\?([^?]*)\?=/g, (match, charset, kind, data) => {
        try {
            if (kind.toUpperCase() === 'B') return Buffer.from(data, 'base64').toString('utf8');
            return Buffer.from(data.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (m, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1').toString('utf8');
        } catch {
            return match;
        }
    });
}
/** MailHog's messages to an address: through the mail service of the install, then the host's port. */
async function mailTo(email) {
    const query = `kind=to&query=${encodeURIComponent(email)}&limit=50`;
    try {
        const out = compose('php-fpm', `php -r 'echo @file_get_contents("http://mailhog:8025/api/v2/search?${query}");'`, 'www-data').trim();
        if (out.startsWith('{')) return JSON.parse(out);
    } catch {
        /* the host's port is tried */
    }
    try {
        const response = await fetch(`http://127.0.0.1:8025/api/v2/search?${query}`);
        if (response.ok) return await response.json();
    } catch {
        /* no MailHog reachable */
    }
    return null;
}
async function partAdmin() {
    const label = 'admin';
    const creds = credentials();
    if (!creds) {
        skip(label, 'the install .env holds no ADMIN_USER / ADMIN_PASSWORD');
        return;
    }
    let order = guestOrder;
    if (!order) {
        const row = sql("select o.entity_id, o.increment_id, o.customer_email from sales_order o join inventory_pickup_location_order p on p.order_id = o.entity_id where o.customer_is_guest = 1 and o.shipping_method = 'instore_pickup' order by o.entity_id desc limit 1");
        if (!row) {
            skip(label, 'no guest pickup order to notify (run the guest part first)');
            return;
        }
        const [id, increment, email] = row.split('\t');
        order = { id: Number(id), increment, email };
    }
    const mailBefore = await mailTo(order.email);
    if (mailBefore === null) {
        skip(label, 'MailHog is not reachable (neither the mailhog service nor port 8025 of the host)');
        return;
    }
    const front = compose('php-fpm', 'cd /var/www/html && php -r \'$c = include "app/etc/env.php"; echo $c["backend"]["frontName"] ?? "admin";\'', 'www-data').trim() || 'admin';
    browser ??= await chromium.launch({ headless: true, ...launchOptions });
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror ${shortUrl(page.url())}: ${String(e.message).slice(0, 160)}`));
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${shortUrl(r.url())}`); });
    page.on('dialog', (dialog) => { dialog.accept().catch(() => {}); });
    try {
        await page.goto(`${origin}/${front}/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.fill('input[name="login[username]"]', creds.user);
        await page.fill('input[name="login[password]"]', creds.password);
        await Promise.all([
            page.waitForLoadState('domcontentloaded', { timeout: 60000 }).catch(() => {}),
            page.click('button.action-login, .action-login'),
        ]);
        await page.waitForSelector('.admin__menu, #menu-magento-backend-dashboard', { timeout: 60000 }).catch(() => {});
        const signedIn = (await page.locator('.admin__menu').count()) > 0;
        check(`${label}: signed in to the admin with the install's credentials`, signedIn, signedIn ? '' : `${shortUrl(page.url())} (the login form is still shown)`);
        if (!signedIn) return;
        const gridUrl = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href).find((href) => /\/sales\/order\/(index\/)?(key\/[0-9a-z]+\/)?$/i.test(href)) ?? null);
        if (!gridUrl) {
            check(`${label}: the menu links the order grid`, false, 'no link to sales/order in the admin menu');
            return;
        }
        await page.goto(gridUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.waitForSelector('a[href*="/sales/order/view/order_id/"]', { timeout: 90000 }).catch(() => {});
        const rowLink = await page.evaluate(() => document.querySelector('a[href*="/sales/order/view/order_id/"]')?.href ?? null);
        check(`${label}: the order grid links an order view`, rowLink !== null, shortUrl(gridUrl));
        if (!rowLink) return;
        // The secret key of an admin URL covers the route, not its parameters: the grid's link opens any order.
        const viewUrl = rowLink.replace(/\/order_id\/\d+\//, `/order_id/${order.id}/`);
        await page.goto(viewUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
        const button = page.locator('#ready_for_pickup');
        const shown = await button.waitFor({ timeout: 60000 }).then(() => true, () => false);
        check(`${label}: the order view offers "Notify Order is Ready for Pickup"`, shown, `order ${order.increment}`);
        if (!shown) return;
        await page.keyboard.press('Escape').catch(() => {});
        const countBefore = Number(mailBefore.total ?? mailBefore.count ?? 0);
        await button.click({ timeout: 15000 });
        const accept = page.locator('.modal-popup._show .action-accept, .modal-popup._show .action-primary').first();
        if (await accept.waitFor({ timeout: 3000 }).then(() => true, () => false)) await accept.click().catch(() => {});
        await page.waitForLoadState('domcontentloaded', { timeout: 60000 }).catch(() => {});
        await page.waitForSelector('.message-success, .message-error', { timeout: 60000 }).catch(() => {});
        const messages = await page.evaluate(() => ({
            success: [...document.querySelectorAll('.message-success')].map((m) => m.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
            error: [...document.querySelectorAll('.message-error')].map((m) => m.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
        }));
        check(`${label}: the admin confirms the notification`, messages.success !== '' && messages.error === '', JSON.stringify(messages).slice(0, 300));
        let mail = null;
        const start = Date.now();
        while (Date.now() - start < 40000) {
            mail = await mailTo(order.email);
            if (Number(mail?.total ?? mail?.count ?? 0) > countBefore) break;
            await sleep(2000);
        }
        const newest = (mail?.items ?? [])[0] ?? null;
        const subject = decodeMimeWords(newest?.Content?.Headers?.Subject?.[0] ?? '');
        const body = String(newest?.Content?.Body ?? '');
        const notification = sql(`select concat_ws('|', send_notification, notification_sent) from inventory_order_notification where order_id = ${order.id}`);
        check(`${label}: MailHog receives the ready for pickup email`, Number(mail?.total ?? mail?.count ?? 0) > countBefore && /pick/i.test(subject + ' ' + body),
            JSON.stringify({ before: countBefore, after: Number(mail?.total ?? mail?.count ?? 0), subject, notification: notification || 'no row' }));
        check(`${label}: no page error or HTTP 5xx`, problems.length === 0, problems.slice(0, 4).join(' | '));
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        await ctx.close().catch(() => {});
    }
}

// ------------------------------------------------------------ run
const BASE_SETTINGS = {
    'carriers/instore/active': '1',
    'hyperion_checkout/store_pickup/enabled': '1',
    'cataloginventory/source_selection_distance_based/provider': 'offline',
    // Wide enough for one search from Milano to list both locations, the one in Michigan included.
    'carriers/instore/search_radius': '20000',
    'hyperion_checkout/store_pickup/show_availability': '1',
    'hyperion_checkout/store_pickup/name_on_address': 'collector',
    'hyperion_checkout/store_pickup/map_adapter': 'none',
    'sales_email/general/async_sending': '0',
};
function setAll(values) {
    for (const [configPath, value] of Object.entries(values)) runConfig.set(configPath, value);
    flushCaches();
}
const websiteCode = sql('select code from store_website where is_default = 1 limit 1');
const channelStock = () => sql(`select ifnull(max(stock_id), '') from inventory_stock_sales_channel where type = 'website' and code = ${quote(websiteCode)}`);
const stockAtStart = channelStock();
console.log(`website ${websiteCode}: sales channel stock at the start: ${stockAtStart || 'none'}`);
const rowsBefore = configRows();
console.log(`core_config_data rows before the run: ${rowsBefore}`);
// The products the pickup orders hold, as the catalog finds them: their rows in the price index and their tile in
// the search results. A shipment on the pickup stock can take both away (the fixture rebuilds them on removal).
const ORDERED_SKUS = ['24-MB01', '24-MB02'];
const priceIndexRows = () => sql(`select group_concat(concat(e.sku, ':', (select count(*) from catalog_product_index_price p where p.entity_id = e.entity_id)) order by e.sku separator ' ') from catalog_product_entity e where e.sku in (${ORDERED_SKUS.map(quote).join(', ')})`);
const searchListsDuffle = async () => {
    const api = await apiRequest.newContext({ ignoreHTTPSErrors: true });
    try {
        const html = decodeEntities(await (await api.get(base + u('/catalogsearch/result/?q=joust+duffle'))).text());
        return /"sku":"24-MB01"/.test(html);
    } finally { await api.dispose(); }
};
const priceRowsAtStart = priceIndexRows();
const duffleFoundAtStart = await searchListsDuffle().catch(() => false);
console.log(`price index rows at the start: ${priceRowsAtStart}; the search lists the duffle bag: ${duffleFoundAtStart}`);

const required = ['Magentofullstackdev_HyperionStorePickup', 'Magento_InventoryInStorePickup', 'Magento_InventoryInStorePickupShipping', 'Magento_InventoryDistanceBasedSourceSelection'];
const missingModules = required.filter((name) => !moduleEnabled(name));
let unregisterFixture = null;
try {
    if (!check('the pickup modules are enabled', missingModules.length === 0, missingModules.join(', '))) throw new Error('modules missing');
    const overrides = sql(`select concat(scope, ':', scope_id, ' ', path) from core_config_data where scope <> 'default' and path in (${Object.keys(BASE_SETTINGS).map(quote).join(', ')})`);
    check('no setting of the run is stored for a website or a store view', overrides === '', overrides.replace(/\n/g, ', '));

    copyFixture();
    unregisterFixture = runConfig.onAbort('in-store pickup fixture removed', () => console.log('fixture removed:', JSON.stringify(runFixture('--remove'))));
    fixture = runFixture('--apply');
    console.log('fixture:', JSON.stringify(fixture));
    check('the fixture binds the website to the pickup stock', String(fixture.channelStockId) === String(fixture.stockId) && fixture.sources?.hyp_pickup_a && fixture.sources?.hyp_pickup_b,
        JSON.stringify({ stockId: fixture.stockId, channelStockId: fixture.channelStockId, previousStockId: fixture.previousStockId }));
    setAll(BASE_SETTINGS);

    const parts = {
        off: partOff,
        unavailable: partUnavailable,
        guest: partGuest,
        back: partBack,
        reload: partReload,
        'us-state': partUsState,
        'location-gone': partLocationGone,
        customer: partCustomer,
        admin: partAdmin,
    };
    for (const [name, run] of Object.entries(parts)) {
        if (!wants(name)) continue;
        await run().catch((e) => check(`${name}: the part ran to its end`, false, firstLine(e)));
    }
} catch (e) {
    if (firstLine(e) !== 'modules missing') check('the run ran to its end', false, firstLine(e));
} finally {
    await browser?.close().catch(() => {});
    if (unregisterFixture) {
        try {
            console.log('fixture removed:', JSON.stringify(runFixture('--remove')));
        } catch (e) {
            check('the in-store pickup fixture is removed', false, firstLine(e));
        }
        unregisterFixture();
    }
    const failedRestore = runConfig.restoreAll();
    if (failedRestore.length) check('restore: every setting of the run is put back', false, failedRestore.join(', '));
    flushCaches();
}
const stockAtEnd = channelStock();
console.log(`website ${websiteCode}: sales channel stock at the end: ${stockAtEnd || 'none'} (at the start: ${stockAtStart || 'none'})`);
check('restore: the website sells from the stock found at the start', stockAtEnd === stockAtStart, `${stockAtStart} at the start, ${stockAtEnd} at the end`);
const rowsAfter = configRows();
console.log(`core_config_data rows after the run: ${rowsAfter}`);
check('restore: core_config_data holds as many rows as before the run', rowsAfter === rowsBefore, `${rowsBefore} before, ${rowsAfter} after`);
const priceRowsAtEnd = priceIndexRows();
const rowCounts = (text) => Object.fromEntries(text.split(' ').filter(Boolean).map((pair) => { const [sku, count] = pair.split(':'); return [sku, Number(count)]; }));
const [countsAtStart, countsAtEnd] = [rowCounts(priceRowsAtStart), rowCounts(priceRowsAtEnd)];
check('restore: the ordered products keep their price index rows', ORDERED_SKUS.every((sku) => countsAtEnd[sku] > 0 && countsAtEnd[sku] >= (countsAtStart[sku] ?? 0)), `${priceRowsAtStart} at the start, ${priceRowsAtEnd} at the end`);
if (duffleFoundAtStart) check('restore: the search still lists the duffle bag', await searchListsDuffle().catch(() => false), 'results of "joust duffle"');
else skip('restore: the search still lists the duffle bag', 'the search did not list it before the run');
console.log(`orders placed by the run (they stay): ${ordersPlaced.length ? ordersPlaced.join(', ') : 'none'}`);
const failed = results.filter((r) => !r.ok);
for (const f of failed) console.log(`FAILED: ${f.name}${f.detail ? '  -- ' + f.detail : ''}`);
console.log(`${results.length - failed.length} / ${results.length}`);
process.exit(failed.length ? 1 : 0);
