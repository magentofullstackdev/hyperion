#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the delivery module and of the shipping rates, in three parts
// (`--only=options,estimate,rates`, all of them by default).
//
// options: the delivery options of the Lit checkout.
//   1. Everything off: no `hc-delivery-date` or `hc-delivery-note` element, no
//      kit chunk requested.
//   2. Date, time slots and note on, not required (guest): a day, a slot, a
//      note and the safe place box travel in the shipping-information request
//      under `addressInformation.extension_attributes`; a reload restores them
//      without a save; the order is placed and the order row, `GET
//      /V1/orders/:id` (`extension_attributes.hyperion_delivery`), the success
//      page, the admin order view, the storefront order view (Orders and
//      Returns) and the print page show them.
//   A courier note with markup: the kit's own sentence at the field,
//      `aria-invalid`, no shipping-information request while it is invalid, a
//      press on Place Order held by the kit (no order, focus on the field);
//      without the markup one save carries the note and the order is placed.
//   3. Date required: Place Order stays closed with the hint until a day is
//      chosen; a REST order without a date is refused.
//   4. Crafted REST saves (a past date, an unknown slot, a note of 600
//      characters) are refused and the quote's row is unchanged.
//   5. A method outside `date/methods`: the date kit goes and the next save
//      deletes the quote's row.
//   6. Check 2 for a customer (roni_cost; skipped when the login form refuses,
//      a store with reCAPTCHA keys needs it relaxed for the run).
//   7. In-store pickup mode (only when the pickup fixture of
//      `pw-instore-pickup.mjs` is applied): the kits are not rendered.
// estimate: the delivery estimate of the product page, under a clock the
//   script controls (`page.clock`), in a browser time zone that is not the
//   store's: off means no element; on, two requests with `X-Magento-Debug: 1`
//   (the second a cache HIT, the HTML with `data-estimate` under 2 KB); the
//   static sentence without scripts; the countdown and the dates at 11:45,
//   13:59 and 14:00 of a Tuesday, on a Friday after the cutoff, on a Saturday
//   and on the day before the holiday of the fixture; the same text in two
//   visitor time zones; one minute of the clock moves the countdown by one;
//   no layout shift (throttled, desktop and phone) and the same box height
//   with the element's chunk blocked and upgraded; a changed setting reaches
//   the next request.
// rates: the method list of the checkout and the cart estimator with table
//   rates (fixtures/shipping-rates-fixture.php): the price of every row in the
//   three shipping tax display modes ("Free" for zero, both amounts in one
//   phrase and in the radio's name), carrier error rows as notices that are
//   never selectable, preselected or saved, the table rate following the state
//   and then the postcode of the address, and a coupon that moves the subtotal
//   under a bracket changing the table rate.
//
// node e2e/pw-delivery.mjs <baseUrl> <slotDir> [--only=options,estimate,rates]
//   <baseUrl>  the store, with or without a store code in its path
//   <slotDir>  the Magento install directory (Docker Compose project)
// Every setting is snapshotted and put back as it was found (e2e/lib/run-config.mjs
// over e2e/lib/config-snapshot.mjs, also on an interruption); the fixtures (fixtures/delivery-fixture.php,
// fixtures/shipping-rates-fixture.php) are removed at the end; the temporary
// admin user is deleted. Orders placed by the run stay and are listed at the
// end. Exit code 1 on any failed check, page error or HTTP 5xx.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import { builtChunkPatterns } from './lib/harness.mjs';

const require = createRequire(import.meta.url);
const { chromium, request: apiRequest } = require('@playwright/test');

// ------------------------------------------------------------ command line and install
const PARTS = ['options', 'estimate', 'rates'];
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
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const flushCaches = () => {
    magento('cache:flush > /dev/null');
    try { compose('varnish', "varnishadm ban 'req.url ~ .' > /dev/null"); } catch { /* no Varnish on this install */ }
};
const runConfig = makeRunConfig(sql, flushCaches);
const copyFixture = (name) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', path.join(FIXTURES, name), `php-fpm:/tmp/${name}`], { stdio: 'ignore' });
const runFixture = (name, fixtureArgs) => JSON.parse(compose('php-fpm', `cd /var/www/html && php /tmp/${name} /var/www/html ${fixtureArgs}`, 'www-data').trim().split('\n').pop());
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
const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
// The amount of a formatted price as a number, whatever the symbols of the store view.
const amountOf = (text) => {
    const digits = String(text).replace(/[^\d.,]/g, '');
    const decimal = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
    return decimal === -1 ? Number(digits) : Number(digits.slice(0, decimal).replace(/[.,]/g, '') + '.' + digits.slice(decimal + 1));
};
const near = (a, b) => Math.abs(Number(a) - Number(b)) < 0.005;
const decodeEntities = (text) => String(text)
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (match, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// A REST answer's message with its `%name` / `%1` placeholders filled from `parameters`.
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
// Settings stored for a website or a store view win over the default scope the script sets.
const scopedOverrides = (paths) => {
    const rows = sql(`select concat(scope, ':', scope_id, ' ', path) from core_config_data where scope <> 'default' and path in (${paths.map((p) => `'${p}'`).join(', ')})`);
    return rows === '' ? [] : rows.split('\n');
};
const setAll = (values) => {
    for (const [configPath, value] of Object.entries(values)) runConfig.set(configPath, value);
    flushCaches();
};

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
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
let browser = null;
const shortUrl = (url) => String(url).replace(origin, '').slice(0, 120);

/**
 * A fresh browser context: `problems` (page errors, HTTP 5xx), `urls` (every request), `sent` (the JSON bodies of the
 * REST POST / PUT requests as they leave) and `rest` (every REST answer with its request body).
 */
async function journey({ phone = false, ...contextOptions } = {}) {
    browser ??= await chromium.launch({ headless: true, ...launchOptions });
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? PHONE : DESKTOP), ...contextOptions });
    const page = await ctx.newPage();
    const j = { ctx, page, problems: [], urls: [], sent: [], rest: [], inflight: 0, last: Date.now() };
    const parse = (text) => {
        try { return JSON.parse(text ?? 'null'); } catch { return text; }
    };
    page.on('pageerror', (e) => j.problems.push(`pageerror ${shortUrl(page.url())}: ${String(e.message).slice(0, 160)}`));
    page.on('request', (r) => {
        j.inflight++;
        j.last = Date.now();
        j.urls.push(r.url());
        if (/\/rest\//.test(r.url()) && ['POST', 'PUT'].includes(r.method())) j.sent.push({ url: r.url(), method: r.method(), body: parse(r.postData()), at: Date.now() });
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

// ------------------------------------------------------------ the checkout
const SEL = {
    place: '[data-hyperion-place-order] button',
    hint: '[data-place-order-hint]',
    days: 'hc-delivery-date [data-delivery-date-days] input[type="radio"]',
    slots: 'hc-delivery-date [data-delivery-date-slots] input[type="radio"]',
    dayError: 'hc-delivery-date [data-delivery-date-error]',
    note: 'hc-delivery-note textarea[name="hyperion_courier_note"]',
    noteError: 'hc-delivery-note [data-delivery-note-error]',
    leaveSafe: 'hc-delivery-note input[name="hyperion_leave_safe"]',
    flat: '#hc-ship-flatrate-flatrate',
    table: '#hc-ship-tablerate-bestway',
    free: '#hc-ship-freeshipping-freeshipping',
    checkmo: '#hc-pay-checkmo',
    // The delivery preferences of the storefront order view and print page (one `div > dt + dd` per row), and the
    // box of the admin order view.
    orderDelivery: 'dl[data-hyperion-order-delivery]',
    adminDelivery: 'section.hyperion-order-delivery',
};
const SHIP_INFO = /\/(guest-carts\/[^/]+|carts\/mine)\/shipping-information(\?|$)/;
const PAY_INFO = /\/(guest-carts\/[^/]+|carts\/mine)\/payment-information(\?|$)/;
const ESTIMATE = /\/(guest-carts\/[^/]+|carts\/mine)\/estimate-shipping-methods/;
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };
const ADDRESS_MI = { firstname: 'Dana', lastname: 'Delivery', country: 'US', region: 'Michigan', street: '6146 Honey Bluff Parkway', city: 'Calder', postcode: '49628', telephone: '5552293326' };
const OPTIONS_PRODUCT = '/push-it-messenger-bag.html';
const RATES_PRODUCT = '/fusion-backpack.html';
const ESTIMATE_PRODUCT = '/fusion-backpack.html';
// A guest address per journey: a local part above 64 characters is refused by the address save ("Invalid email
// format"), so the label part is cut and the script stops on a local part that is still too long.
const guestEmail = (label) => {
    const local = `hyp.dlv.${RUN}.${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-+|-+$/g, '').slice(0, 32)}`;
    if (local.length > 64) throw new Error(`the guest email local part "${local}" is longer than 64 characters`);
    return `${local}@example.com`;
};
const extOf = (entry) => entry?.body?.addressInformation?.extension_attributes ?? {};
const shipSent = (j, from = 0) => j.sent.slice(from).filter((s) => s.method === 'POST' && SHIP_INFO.test(s.url));
const shipAnswers = (j, from = 0) => j.rest.slice(from).filter((r) => r.method === 'POST' && SHIP_INFO.test(r.url));
const maskedOf = (j) => j.sent.map((s) => s.url.match(/guest-carts\/([^/]+)\//)?.[1]).find(Boolean) ?? null;
const guestQuoteId = (masked) => Number(sql(`select quote_id from quote_id_mask where masked_id = '${masked}'`) || 0);
const quoteRow = (quoteId) => sql(`select concat_ws('|', ifnull(delivery_date, 'NULL'), ifnull(slot_code, 'NULL'), ifnull(courier_note, 'NULL'), leave_safe) from hyperion_delivery_quote where quote_id = ${Number(quoteId)}`);

async function addToCart(j, productPath) {
    const { page } = j;
    await page.goto(sp(u(productPath)), { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('#product_addtocart_form button[type="submit"]', { timeout: 60000 });
    await page.waitForFunction(() => window.htmx !== undefined && document.querySelector('#product_addtocart_form input[name="form_key"]')?.value, null, { timeout: 60000 }).catch(() => {});
    const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 60000 }).catch(() => null),
        page.click('#product_addtocart_form button[type="submit"]'),
    ]);
    await sleep(1200);
    if (!response || response.status() >= 400) throw new Error(`the product ${productPath} could not be added to the cart`);
}
async function openCheckout(j) {
    await j.page.goto(sp('/checkout/'), { waitUntil: 'load', timeout: 90000 });
    await j.page.waitForSelector(SEL.place, { timeout: 90000 });
    await j.settled();
}
async function fillAddress(page, a) {
    const field = (name) => `#hc-shipping-${name}`;
    await page.fill(field('firstname'), a.firstname);
    await page.fill(field('lastname'), a.lastname);
    await page.selectOption(field('country_id'), a.country);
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
async function guestCheckout(j, email, address = ADDRESS_MI) {
    await openCheckout(j);
    await j.page.fill('#hc-contact-email', email);
    await j.page.locator('#hc-contact-email').blur();
    await fillAddress(j.page, address);
    await ratesReady(j);
}
/** A customer with a saved address gets its card; one without fills the form. */
async function customerCheckout(j) {
    await openCheckout(j);
    const street = j.page.locator('#hc-shipping-street_0');
    if (await street.count() && (await street.inputValue()) === '') await fillAddress(j.page, ADDRESS_MI);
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
    await j.page.waitForSelector(SEL.checkmo, { timeout: 45000 });
    await j.page.check(SEL.checkmo, { force: true });
    await j.settled();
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
async function placeOrder(j, email) {
    const before = Number(sql('select ifnull(max(entity_id), 0) from sales_order') || 0);
    await pressPlaceOrder(j.page);
    await j.page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 120000 }).catch(() => {});
    const row = sql(`select entity_id, increment_id from sales_order where customer_email = '${email}' and entity_id > ${before} order by entity_id desc limit 1`);
    if (!row) return null;
    const [id, increment] = row.split('\t');
    ordersPlaced.push(increment);
    return { id: Number(id), increment };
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
const postJson = (page, url, body) => page.evaluate(async ([target, payload]) => {
    const response = await fetch(target, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json', 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
    });
    const answer = await response.json().catch(() => null);
    return { status: response.status, answer };
}, [url, body]);
/** Civil dates as the shopper reads them in a locale, formatted by the browser's own Intl data. */
const formatDays = (page, locale, isos) => page.evaluate(([tag, list]) => list.map((iso) => {
    try {
        return new Intl.DateTimeFormat(tag || 'en-US', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
    } catch {
        return iso;
    }
}), [locale, isos]);
const pageLocale = (page) => page.evaluate(() => document.documentElement.lang || 'en-US');

// ------------------------------------------------------------ admin user and REST reads of orders
const admin = { user: `hyperion_e2e_delivery_${RUN}`, password: `E2e${Math.random().toString(36).slice(2, 10)}Aa1`, created: false, front: '', ctx: null, page: null, token: null, unregister: null };
function ensureAdmin() {
    if (admin.created) return;
    admin.unregister = runConfig.onAbort('temporary admin user deleted', () => sql(`delete from admin_user where username = '${admin.user}'`));
    magento(`admin:user:create --admin-user=${admin.user} --admin-password=${admin.password} --admin-email=${admin.user}@example.com --admin-firstname=Hyperion --admin-lastname=Delivery > /dev/null`);
    admin.created = true;
    admin.front = compose('php-fpm', 'cd /var/www/html && php -r \'$c = include "app/etc/env.php"; echo $c["backend"]["frontName"] ?? "admin";\'', 'www-data').trim() || 'admin';
    // The order view is opened by its URL: the admin form key in the URL is switched off for the run.
    runConfig.set('admin/security/use_form_key', '0');
    flushCaches();
}
function removeAdmin() {
    if (!admin.created) return;
    sql(`delete from admin_user where username = '${admin.user}'`);
    admin.unregister?.();
    admin.created = false;
    runConfig.restore('admin/security/use_form_key');
}
/** `GET /V1/orders/:id` with an admin token; null with the reason when no token can be had. */
async function orderOverRest(orderId) {
    ensureAdmin();
    const api = await apiRequest.newContext({ ignoreHTTPSErrors: true });
    try {
        if (!admin.token) {
            const answer = await api.post(`${origin}/rest/V1/integration/admin/token`, { data: { username: admin.user, password: admin.password }, timeout: 60000 });
            const body = await answer.json().catch(() => null);
            if (answer.status() !== 200 || typeof body !== 'string') return { error: `admin token: HTTP ${answer.status()} ${restMessage(body)}` };
            admin.token = body;
        }
        const response = await api.get(`${origin}/rest/V1/orders/${orderId}`, { headers: { Authorization: `Bearer ${admin.token}`, Accept: 'application/json' }, timeout: 60000 });
        return { status: response.status(), body: await response.json().catch(() => null) };
    } finally {
        await api.dispose();
    }
}
/** The text of the "Delivery preferences" box of the admin order view, '' when the page has none. */
async function adminOrderBox(orderId) {
    ensureAdmin();
    if (!admin.page) {
        browser ??= await chromium.launch({ headless: true, ...launchOptions });
        admin.ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1000 } });
        admin.page = await admin.ctx.newPage();
        await admin.page.goto(`${origin}/${admin.front}/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await admin.page.fill('input[name="login[username]"]', admin.user);
        await admin.page.fill('input[name="login[password]"]', admin.password);
        await admin.page.click('button.action-login, .action-login');
        await admin.page.waitForSelector('#menu-magento-backend-dashboard, .admin__menu', { timeout: 60000 }).catch(() => {});
    }
    await admin.page.goto(`${origin}/${admin.front}/sales/order/view/order_id/${orderId}/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await admin.page.waitForSelector('#sales_order_view_tabs, .order-information, .admin__page-section', { timeout: 60000 }).catch(() => {});
    return { url: admin.page.url().replace(origin, ''), text: clean(await admin.page.evaluate((sel) => document.querySelector(sel)?.innerText ?? '', SEL.adminDelivery)) };
}
async function closeAdminPage() {
    await admin.ctx?.close().catch(() => {});
    admin.ctx = null;
    admin.page = null;
}

// ------------------------------------------------------------ part "options"
const DELIVERY_ON = {
    'hyperion_delivery/date/enabled': '1',
    'hyperion_delivery/date/required': '0',
    'hyperion_delivery/date/first_day_offset': '1',
    'hyperion_delivery/date/horizon_days': '10',
    'hyperion_delivery/date/methods': null,
    'hyperion_delivery/slots/enabled': '1',
    'hyperion_delivery/note/enabled': '1',
    'hyperion_delivery/note/max_length': '250',
    'hyperion_delivery/note/leave_safe': '1',
};
// The sentence of the courier note kit for a note with markup (English source of the kit phrase).
const NOTE_MARKUP_SENTENCE = 'The note cannot contain HTML tags. Remove the characters < and > around words.';
const SERVER_MARKUP_SENTENCE = 'HTML tags are not allowed in the courier note.';

/** The day, slot, note and safe place box the controls hold. */
const heldChoices = (page) => page.evaluate((sel) => ({
    day: [...document.querySelectorAll(sel.days)].find((r) => r.checked)?.value ?? null,
    slot: [...document.querySelectorAll(sel.slots)].find((r) => r.checked)?.value ?? null,
    note: document.querySelector(sel.note)?.value ?? null,
    leaveSafe: document.querySelector(sel.leaveSafe)?.checked ?? null,
}), SEL);
const offeredDays = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((r) => r.value).filter(Boolean), SEL.days);

/** Check 2 (guest) and check 6 (customer): the four choices from the checkout to every page that shows the order. */
async function deliveryJourney(label, who, slots) {
    const j = await journey();
    const { page } = j;
    try {
        let email;
        if (who === 'customer') {
            if (!(await login(page))) {
                skip(`${label}: the whole journey`, 'the login form refused roni_cost (a store with reCAPTCHA keys needs customer_login relaxed for the run)');
                return;
            }
            email = CUSTOMER.email;
            await addToCart(j, OPTIONS_PRODUCT);
            await customerCheckout(j);
        } else {
            email = guestEmail(label);
            await addToCart(j, OPTIONS_PRODUCT);
            await guestCheckout(j, email);
        }
        await chooseRate(j, SEL.flat);
        await page.locator(SEL.days).first().waitFor({ timeout: 30000 });
        const offered = await offeredDays(page);
        const day = offered[Math.min(2, offered.length - 1)];
        const slot = slots[0];
        const note = `Ring twice, ${label} ${RUN}`;
        const mark = j.sent.length;
        const markAnswers = j.rest.length;
        await page.locator(`${SEL.days}[value="${day}"]`).check();
        await page.locator(`${SEL.slots}[value="${slot.code}"]`).waitFor({ timeout: 15000 });
        await page.locator(`${SEL.slots}[value="${slot.code}"]`).check();
        await page.fill(SEL.note, note);
        await page.locator(SEL.note).blur();
        await page.locator(SEL.leaveSafe).check();
        await sleep(1500);
        await j.settled();
        const last = shipSent(j, mark).at(-1);
        const ext = extOf(last);
        check(`${label}: the shipping-information request carries the day, the time slot, the note and the safe place flag under addressInformation.extension_attributes`,
            ext.hyperion_delivery_date === day && ext.hyperion_delivery_slot === slot.code && ext.hyperion_courier_note === note && ext.hyperion_leave_safe === true,
            JSON.stringify({ wanted: { day, slot: slot.code, note }, sent: ext, saves: shipSent(j, mark).length }));
        const answered = shipAnswers(j, markAnswers);
        check(`${label}: every save of the choices is accepted`, answered.length > 0 && answered.every((r) => r.status === 200), answered.map((r) => `${r.status} ${restMessage(r.answer)}`).join(' | '));

        const markReload = j.sent.length;
        await page.reload({ waitUntil: 'load' });
        await page.waitForSelector(SEL.place, { timeout: 90000 });
        await page.locator(SEL.days).first().waitFor({ timeout: 30000 }).catch(() => {});
        await sleep(2500);
        await j.settled();
        const held = await heldChoices(page);
        check(`${label}: a reload restores the day, the time slot, the note and the safe place box`,
            held.day === day && held.slot === slot.code && held.note === note && held.leaveSafe === true, JSON.stringify(held));
        check(`${label}: the reload sends no shipping save`, shipSent(j, markReload).length === 0, `${shipSent(j, markReload).length} saves`);

        await chooseRate(j, SEL.flat);
        await payCheckmo(j);
        const open = await placeOrderOpen(page);
        check(`${label}: Place Order opens with the choices made`, open, `aria-disabled ${await placeOrderState(page)}`);
        if (!open) return;
        const order = await placeOrder(j, email);
        check(`${label}: the order is placed`, order !== null, page.url().replace(origin, ''));
        if (!order) return;

        const storeLocale = await pageLocale(page);
        const [dayText] = await formatDays(page, storeLocale, [day]);
        const success = clean(await page.evaluate(() => (document.querySelector('#maincontent, main') ?? document.body).innerText));
        check(`${label}: the success page names the requested day and the time slot`, success.includes(dayText) && success.includes(slot.label), `${dayText}, ${slot.label} | ${success.slice(0, 200)}`);

        const row = sql(`select concat_ws('|', ifnull(delivery_date, 'NULL'), ifnull(slot_code, 'NULL'), ifnull(slot_label, 'NULL'), ifnull(courier_note, 'NULL'), leave_safe) from hyperion_delivery_order where order_id = ${order.id}`);
        check(`${label}: the order row holds the four choices and the time slot label`, row === [day, slot.code, slot.label, note, '1'].join('|'), row || 'no row');

        const rest = await orderOverRest(order.id);
        const delivery = rest.body?.extension_attributes?.hyperion_delivery ?? null;
        if (rest.error && /two.?factor|2fa|tfa/i.test(rest.error)) skip(`${label}: GET /V1/orders/:id`, `no admin token without two-factor authentication: ${rest.error}`);
        else check(`${label}: GET /V1/orders/:id carries extension_attributes.hyperion_delivery`,
            rest.status === 200 && delivery?.delivery_date === day && delivery?.slot_code === slot.code && delivery?.slot_label === slot.label
                && delivery?.courier_note === note && (delivery?.leave_safe === true || delivery?.leave_safe === 1 || delivery?.leave_safe === '1'),
            rest.error ?? JSON.stringify({ status: rest.status, delivery }));

        const box = await adminOrderBox(order.id);
        const [adminDay] = await formatDays(page, 'en-US', [day]);
        check(`${label}: the admin order view shows the Delivery preferences box`, box.text.includes(adminDay) && box.text.includes(slot.label) && box.text.includes(note),
            `${adminDay}, ${slot.label} | ${box.url} | ${box.text.slice(0, 200)}`);

        // The storefront order view and the print page: Orders and Returns for a guest, the account for a customer.
        let viewUrl;
        let printUrl;
        if (who === 'guest') {
            await page.goto(sp('/sales/guest/form/'), { waitUntil: 'domcontentloaded', timeout: 90000 });
            await page.fill('form[name="guest_post"] [name="oar_order_id"]', order.increment);
            await page.fill('form[name="guest_post"] [name="oar_billing_lastname"]', ADDRESS_MI.lastname);
            await page.selectOption('form[name="guest_post"] [name="oar_type"]', 'email').catch(() => {});
            await page.fill('form[name="guest_post"] [name="oar_email"]', email);
            await Promise.all([
                page.waitForURL((url) => url.toString().includes('/sales/guest/view'), { timeout: 60000 }).catch(() => {}),
                page.click('form[name="guest_post"] button[type="submit"]'),
            ]);
            viewUrl = page.url();
            printUrl = sp(`/sales/guest/print/order_id/${order.id}/`);
        } else {
            viewUrl = sp(`/sales/order/view/order_id/${order.id}/`);
            await page.goto(viewUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
            printUrl = sp(`/sales/order/print/order_id/${order.id}/`);
        }
        const sectionText = () => page.evaluate((sel) => document.querySelector(sel)?.innerText ?? '', SEL.orderDelivery).then(clean);
        const viewText = await sectionText();
        const viewDay = (await formatDays(page, await pageLocale(page), [day]))[0];
        check(`${label}: the storefront order view shows the delivery preferences`, viewText.includes(viewDay) && viewText.includes(slot.label) && viewText.includes(note),
            `${viewUrl.replace(origin, '')} | ${viewText.slice(0, 200)}`);
        await page.goto(printUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
        const printText = await sectionText();
        check(`${label}: the print page shows the delivery preferences`, printText.includes(viewDay) && printText.includes(slot.label) && printText.includes(note),
            `${printUrl.replace(origin, '')} | ${printText.slice(0, 200)}`);
    } catch (e) {
        check(`${label}: ran to its end`, false, firstLine(e));
    } finally {
        noProblems(j, label);
        await j.close();
    }
}

async function partOptions() {
    if (!moduleEnabled('Magentofullstackdev_HyperionDelivery')) {
        skip('options', 'Magentofullstackdev_HyperionDelivery is not enabled on this install');
        return;
    }
    const overrides = scopedOverrides([...Object.keys(DELIVERY_ON), 'hyperion_delivery/slots/rows']);
    check('options: no delivery setting of the check is stored for a website or a store view', overrides.length === 0, overrides.join(', '));
    const chunks = builtChunkPatterns({
        date: ['checkout', 'src/components/kits/delivery-date.ts'],
        note: ['checkout', 'src/components/kits/delivery-note.ts'],
    });
    check('options: the kit chunks are in the checkout manifest', chunks.date !== null && chunks.note !== null, JSON.stringify({ date: String(chunks.date), note: String(chunks.note) }));

    // 1. Everything off.
    setAll({ 'hyperion_delivery/note/enabled': '0', 'hyperion_delivery/date/enabled': '0' });
    {
        const label = 'options 1, everything off';
        const j = await journey();
        try {
            await addToCart(j, OPTIONS_PRODUCT);
            await guestCheckout(j, guestEmail(label));
            await chooseRate(j, SEL.flat);
            await sleep(2000);
            await j.settled();
            const facts = await j.page.evaluate(() => ({
                elements: document.querySelectorAll('hc-delivery-date, hc-delivery-note').length,
                entries: (JSON.parse(document.querySelector('#checkout-config')?.textContent ?? '{}').hyperion?.shippingExtensions ?? []).map((e) => e.id),
            }));
            const kitRequests = j.urls.filter((url) => (chunks.date && chunks.date.test(url)) || (chunks.note && chunks.note.test(url)));
            check(`${label}: no hc-delivery-date or hc-delivery-note element`, facts.elements === 0, JSON.stringify(facts));
            check(`${label}: no delivery entry in the shipping extensions of the page`, !facts.entries.some((id) => /^hyperion_delivery_/.test(id)), JSON.stringify(facts.entries));
            check(`${label}: no kit chunk is requested`, kitRequests.length === 0, kitRequests.map(shortUrl).join(', '));
        } catch (e) {
            check(`${label}: ran to its end`, false, firstLine(e));
        } finally {
            noProblems(j, label);
            await j.close();
        }
    }

    // The slot rows of the fixture, then date, slots and note on for checks 2 to 7.
    copyFixture('delivery-fixture.php');
    const unregisterFixture = runConfig.onAbort('delivery fixture removed', () => runFixture('delivery-fixture.php', '--remove'));
    try {
        const fixture = runFixture('delivery-fixture.php', '--apply --slots');
        console.log('delivery fixture:', JSON.stringify(fixture));
        setAll(DELIVERY_ON);
        const slots = fixture.slots;

        // 2. Guest, not required.
        await deliveryJourney('options 2, guest', 'guest', slots);

        // A courier note with markup: the kit refuses it before any save, with its own translated sentence at the
        // field (aria-invalid, tied with aria-describedby), and its validate() holds the order; the platform's
        // technical sentence never reaches the page. Every action is a real key or pointer press.
        {
            const label = 'options, a courier note with markup';
            const j = await journey();
            const { page } = j;
            const noteState = () => page.evaluate((sel) => {
                const area = document.querySelector(sel.note);
                const error = document.querySelector(sel.noteError);
                return {
                    ariaInvalid: area?.getAttribute('aria-invalid') ?? null,
                    describedBy: (area?.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean),
                    errorId: error?.id ?? null,
                    errorText: (error?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                    errorVisible: error ? error.checkVisibility() : false,
                    focusOnArea: document.activeElement === area,
                    serverSentence: document.body.innerText.includes(sel.serverSentence),
                    lang: document.documentElement.lang,
                };
            }, { ...SEL, serverSentence: SERVER_MARKUP_SENTENCE });
            try {
                const email = guestEmail(label);
                await addToCart(j, OPTIONS_PRODUCT);
                await guestCheckout(j, email);
                await chooseRate(j, SEL.flat);
                await page.locator(SEL.note).waitFor({ timeout: 30000 });
                await payCheckmo(j);
                check(`${label}: Place Order is open before the note is typed`, await placeOrderOpen(page), `aria-disabled ${await placeOrderState(page)}`);

                // Typed key by key; the kit checks the value when its debounce flushes.
                const mark = j.sent.length;
                await page.locator(SEL.note).click();
                await page.keyboard.type('<b>x</b>');
                await sleep(1500);
                const shown = await noteState();
                const english = /^en\b/i.test(shown.lang || 'en');
                check(`${label}: the kit's own sentence shows at the field`,
                    shown.errorVisible && shown.errorText !== '' && !shown.errorText.includes('hyperion_courier_note')
                        && (!english || shown.errorText === NOTE_MARKUP_SENTENCE), JSON.stringify(shown));
                check(`${label}: the text area is aria-invalid and described by the error line`, shown.ariaInvalid === 'true' && shown.errorId !== null && shown.describedBy.includes(shown.errorId), JSON.stringify(shown));
                check(`${label}: the error does not take the focus from the text area`, shown.focusOnArea, JSON.stringify(shown));
                await page.keyboard.press('Tab');
                await sleep(1000);
                await j.settled();
                check(`${label}: no shipping-information request leaves while the note holds markup`, shipSent(j, mark).length === 0,
                    JSON.stringify(shipSent(j, mark).map((s) => extOf(s).hyperion_courier_note ?? null)));

                // The press is held by the kit: no order, the focus on the text area, the error line kept.
                const markPress = j.sent.length;
                await pressPlaceOrder(page);
                await sleep(1500);
                await j.settled(800, 15000);
                const afterPress = await noteState();
                const paySent = j.sent.slice(markPress).filter((s) => PAY_INFO.test(s.url)).length;
                check(`${label}: a press on Place Order sends no order and moves the focus to the text area`,
                    paySent === 0 && afterPress.focusOnArea && afterPress.errorVisible && afterPress.ariaInvalid === 'true' && page.url().includes('/checkout') && !page.url().includes('/success'),
                    JSON.stringify({ paySent, url: page.url().replace(origin, ''), ...afterPress }));
                check(`${label}: no shipping-information request leaves after the press either`, shipSent(j, mark).length === 0, `${shipSent(j, mark).length} saves`);
                check(`${label}: the server's sentence is nowhere on the page`, !shown.serverSentence && !afterPress.serverSentence, SERVER_MARKUP_SENTENCE);

                // Without the markup: the error goes, one save carries the note, the order is placed.
                const note = `Ring twice ${RUN}`;
                const markFix = j.sent.length;
                const markFixAnswers = j.rest.length;
                await page.locator(SEL.note).click();
                await page.keyboard.press('ControlOrMeta+A');
                await page.keyboard.type(note);
                await page.keyboard.press('Tab');
                await sleep(1500);
                await j.settled();
                const fixed = await page.evaluate((sel) => ({
                    ariaInvalid: document.querySelector(sel.note)?.getAttribute('aria-invalid') ?? null,
                    describedBy: document.querySelector(sel.note)?.getAttribute('aria-describedby') ?? '',
                    errorLines: document.querySelectorAll(sel.noteError).length,
                }), SEL);
                check(`${label}: without the markup the error line goes and the text area is valid`, fixed.ariaInvalid === 'false' && fixed.errorLines === 0, JSON.stringify(fixed));
                const saves = shipSent(j, markFix);
                const cleanAnswer = shipAnswers(j, markFixAnswers).at(-1);
                check(`${label}: one save carries the clean note`,
                    saves.length === 1 && extOf(saves[0]).hyperion_courier_note === note && cleanAnswer?.status === 200,
                    JSON.stringify({ saves: saves.map((s) => extOf(s).hyperion_courier_note ?? null), status: cleanAnswer?.status ?? null }));
                const open = await placeOrderOpen(page, 20000);
                check(`${label}: Place Order is open with the clean note`, open, `aria-disabled ${await placeOrderState(page)}`);
                if (open) {
                    const order = await placeOrder(j, email);
                    const row = order ? sql(`select ifnull(courier_note, 'NULL') from hyperion_delivery_order where order_id = ${order.id}`) : '';
                    check(`${label}: the order is placed with the clean note`, order !== null && row === note, JSON.stringify({ order, row, url: page.url().replace(origin, '') }));
                }
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }

        // 3. The date required.
        setAll({ 'hyperion_delivery/date/required': '1' });
        {
            const label = 'options 3, date required';
            const j = await journey();
            const { page } = j;
            try {
                const email = guestEmail(label);
                await addToCart(j, OPTIONS_PRODUCT);
                await guestCheckout(j, email);
                await chooseRate(j, SEL.flat);
                await page.locator(SEL.days).first().waitFor({ timeout: 30000 });
                await sleep(1000);
                const before = { held: (await heldChoices(page)).day, state: await placeOrderState(page) };
                const markPress = j.sent.length;
                await pressPlaceOrder(page);
                await sleep(1500);
                const after = await page.evaluate((sel) => ({
                    hint: (document.querySelector(sel.hint)?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                    dayError: (document.querySelector(sel.dayError)?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                    state: document.querySelector(sel.place)?.getAttribute('aria-disabled') ?? null,
                }), SEL);
                const paySent = j.sent.slice(markPress).filter((s) => PAY_INFO.test(s.url)).length;
                check(`${label}: Place Order stays closed with the hint while no day is chosen`,
                    before.held === null && before.state === 'true' && after.state === 'true' && after.hint !== '' && after.dayError !== '' && paySent === 0,
                    JSON.stringify({ before, after, paySent }));
                const [first] = await offeredDays(page);
                await page.locator(`${SEL.days}[value="${first}"]`).check();
                await sleep(1500);
                await j.settled();
                await payCheckmo(j);
                check(`${label}: choosing a day opens Place Order`, await placeOrderOpen(page), `aria-disabled ${await placeOrderState(page)}`);

                // The quote loses its date through a REST save, then a REST order is refused.
                const template = shipSent(j).at(-1);
                if (!template) throw new Error('no shipping-information request was captured');
                const body = structuredClone(template.body);
                const ext = body.addressInformation.extension_attributes ?? {};
                delete ext.hyperion_delivery_date;
                delete ext.hyperion_delivery_slot;
                body.addressInformation.extension_attributes = ext;
                const cleared = await postJson(page, template.url, body);
                const billingAddress = structuredClone(body.addressInformation.shipping_address);
                for (const key of ['customer_address_id', 'same_as_billing', 'save_in_address_book', 'extension_attributes']) delete billingAddress[key];
                const ordersBefore = Number(sql('select count(*) from sales_order'));
                const refused = await postJson(page, template.url.replace('shipping-information', 'payment-information'), {
                    email, paymentMethod: { method: 'checkmo' }, billingAddress,
                });
                const ordersAfter = Number(sql('select count(*) from sales_order'));
                check(`${label}: a REST order without a date is refused and no order is created`,
                    cleared.status === 200 && refused.status === 400 && /delivery date/i.test(restMessage(refused.answer)) && ordersAfter === ordersBefore,
                    JSON.stringify({ clearedStatus: cleared.status, refused: refused.status, message: restMessage(refused.answer), ordersBefore, ordersAfter }));
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }
        runConfig.set('hyperion_delivery/date/required', '0');
        flushCaches();

        // 4. Crafted REST saves.
        {
            const label = 'options 4, crafted saves';
            const j = await journey();
            const { page } = j;
            try {
                await addToCart(j, OPTIONS_PRODUCT);
                await guestCheckout(j, guestEmail(label));
                await chooseRate(j, SEL.flat);
                await page.locator(SEL.days).first().waitFor({ timeout: 30000 });
                const offered = await offeredDays(page);
                await page.locator(`${SEL.days}[value="${offered[1] ?? offered[0]}"]`).check();
                await page.locator(`${SEL.slots}[value="${fixture.slots[0].code}"]`).waitFor({ timeout: 15000 });
                await page.locator(`${SEL.slots}[value="${fixture.slots[0].code}"]`).check();
                await page.fill(SEL.note, `Gate code ${RUN}`);
                await page.locator(SEL.note).blur();
                await sleep(1500);
                await j.settled();
                const template = shipSent(j).at(-1);
                const quoteId = guestQuoteId(maskedOf(j));
                const rowBefore = quoteRow(quoteId);
                check(`${label}: the quote holds a row before the crafted saves`, rowBefore !== '' && template !== undefined, rowBefore || 'no row');
                if (!template) throw new Error('no shipping-information request was captured');
                const past = new Date(Date.parse(`${offered[0]}T00:00:00Z`) - 30 * 86400000).toISOString().slice(0, 10);
                for (const [name, change] of [
                    ['a past date', { hyperion_delivery_date: past }],
                    ['an unknown time slot', { hyperion_delivery_slot: 'e2e_no_such_slot' }],
                    ['a note of 600 characters', { hyperion_courier_note: 'n'.repeat(600) }],
                ]) {
                    const body = structuredClone(template.body);
                    body.addressInformation.extension_attributes = { ...(body.addressInformation.extension_attributes ?? {}), ...change };
                    const answer = await postJson(page, template.url, body);
                    check(`${label}: ${name} is refused with a message`, answer.status === 400 && restMessage(answer.answer) !== '', `${answer.status} ${restMessage(answer.answer)}`);
                }
                const rowAfter = quoteRow(quoteId);
                check(`${label}: the quote row is unchanged`, rowAfter === rowBefore, JSON.stringify({ rowBefore, rowAfter }));
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }

        // 5. A method outside the date scope: dates only for the flat rate, free shipping (from a subtotal of 1)
        // offered beside it.
        setAll({
            'hyperion_delivery/date/methods': JSON.stringify({ _e2e_flat: { pattern: 'flatrate_flatrate', first_day_offset: '', horizon_days: '' } }),
            'carriers/freeshipping/active': '1',
            'carriers/freeshipping/free_shipping_subtotal': '1',
        });
        {
            const label = 'options 5, a method without dates';
            const j = await journey();
            const { page } = j;
            try {
                await addToCart(j, OPTIONS_PRODUCT);
                await guestCheckout(j, guestEmail(label));
                await chooseRate(j, SEL.flat);
                await page.locator(SEL.days).first().waitFor({ timeout: 30000 });
                const [first] = await offeredDays(page);
                await page.locator(`${SEL.days}[value="${first}"]`).check();
                await sleep(1500);
                await j.settled();
                const quoteId = guestQuoteId(maskedOf(j));
                const rowBefore = quoteRow(quoteId);
                check(`${label}: the flat rate with a day leaves a row on the quote`, rowBefore.startsWith(`${first}|`), rowBefore || 'no row');
                if (!(await page.locator(SEL.free).count())) throw new Error('free shipping is not offered for the address');
                const mark = j.sent.length;
                const markAnswers = j.rest.length;
                await page.check(SEL.free, { force: true });
                await sleep(1500);
                await j.settled();
                const days = await page.locator(SEL.days).count();
                check(`${label}: the date kit is gone for free shipping`, days === 0, `${days} day radios`);
                const save = shipSent(j, mark).at(-1);
                const answer = shipAnswers(j, markAnswers).at(-1);
                check(`${label}: the next save carries no date and is accepted`,
                    save !== undefined && save.body?.addressInformation?.shipping_carrier_code === 'freeshipping' && extOf(save).hyperion_delivery_date === undefined && answer?.status === 200,
                    JSON.stringify({ carrier: save?.body?.addressInformation?.shipping_carrier_code ?? null, ext: extOf(save), status: answer?.status ?? null }));
                check(`${label}: the save deletes the quote row`, quoteRow(quoteId) === '', quoteRow(quoteId) || 'no row');
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }
        runConfig.set('hyperion_delivery/date/methods', null);
        runConfig.restore('carriers/freeshipping/active');
        runConfig.restore('carriers/freeshipping/free_shipping_subtotal');
        flushCaches();

        // 6. Check 2 for a customer.
        await deliveryJourney('options 6, customer', 'customer', slots);

        // 7. In-store pickup mode.
        {
            const label = 'options 7, in-store pickup';
            let applied = false;
            try {
                applied = Number(sql("select count(*) from inventory_source where source_code = 'hyp_pickup_a' and enabled = 1") || 0) > 0
                    && moduleEnabled('Magentofullstackdev_HyperionStorePickup');
            } catch {
                applied = false;
            }
            if (!applied) {
                skip(label, 'the pickup fixture of pw-instore-pickup.mjs is not applied (no enabled source hyp_pickup_a)');
            } else {
                const j = await journey();
                const { page } = j;
                try {
                    await addToCart(j, OPTIONS_PRODUCT);
                    await guestCheckout(j, guestEmail(label));
                    await page.locator(SEL.days).first().waitFor({ timeout: 30000 }).catch(() => {});
                    const kits = () => page.evaluate(() => [...document.querySelectorAll('hc-delivery-date, hc-delivery-note')].filter((el) => el.isConnected && el.checkVisibility()).map((el) => el.localName));
                    const shownBefore = await kits();
                    const radios = page.locator('delivery-mode input[type="radio"]');
                    await radios.first().waitFor({ timeout: 30000 });
                    const values = await radios.evaluateAll((list) => list.map((r) => `${r.value}|${(r.closest('label')?.textContent ?? '').replace(/\s+/g, ' ').trim()}`));
                    let index = values.findIndex((v) => /pick/i.test(v));
                    if (index < 0) index = 1;
                    await radios.nth(index).check();
                    await sleep(1500);
                    await j.settled();
                    const shownAfter = await kits();
                    check(`${label}: the delivery kits show in delivery mode and are not rendered in pickup mode`, shownBefore.length > 0 && shownAfter.length === 0, JSON.stringify({ shownBefore, shownAfter, values }));
                } catch (e) {
                    check(`${label}: ran to its end`, false, firstLine(e));
                } finally {
                    noProblems(j, label);
                    await j.close();
                }
            }
        }
    } finally {
        await closeAdminPage();
        removeAdmin();
        try {
            console.log('delivery fixture removed:', JSON.stringify(runFixture('delivery-fixture.php', '--remove')));
        } catch (e) {
            check('options: the delivery fixture is removed', false, firstLine(e));
        }
        unregisterFixture();
        for (const configPath of [...Object.keys(DELIVERY_ON), 'hyperion_delivery/note/enabled', 'hyperion_delivery/date/enabled']) runConfig.restore(configPath);
        flushCaches();
    }
}

// ------------------------------------------------------------ part "estimate"
const ESTIMATE_ON = {
    'hyperion_delivery/estimate/enabled': '1',
    'hyperion_delivery/calendar/cutoff': '14:00',
    'hyperion_delivery/calendar/handling_days': '1',
    'hyperion_delivery/calendar/dispatch_weekdays': '1,2,3,4,5',
    'hyperion_delivery/calendar/delivery_weekdays': '1,2,3,4,5',
    'hyperion_delivery/estimate/transit_min': '1',
    'hyperion_delivery/estimate/transit_max': '2',
    'hyperion_delivery/estimate/show_countdown': '1',
    'hyperion_delivery/estimate/backorder_extra_days': '0',
};
const CALENDAR = { cutoffMinutes: 14 * 60, handling: 1, dispatch: [1, 2, 3, 4, 5], deliver: [1, 2, 3, 4, 5], min: 1, max: 2 };

const addDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const weekdayOf = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay() || 7;
/** The wall clock of a zone at an instant. */
function wallTime(tz, instant) {
    const parts = {};
    for (const part of new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(instant))) parts[part.type] = part.value;
    return { iso: `${parts.year}-${parts.month}-${parts.day}`, h: Number(parts.hour) % 24, m: Number(parts.minute), s: Number(parts.second) };
}
/** The UTC instant whose wall time in the zone is `hh:mm` on the civil date. */
function instantAt(tz, iso, hh, mm) {
    const [y, mo, d] = iso.split('-').map(Number);
    const wanted = Date.UTC(y, mo - 1, d, hh, mm);
    let candidate = wanted;
    for (let i = 0; i < 3; i++) {
        const wall = wallTime(tz, candidate);
        const [wy, wmo, wd] = wall.iso.split('-').map(Number);
        candidate += wanted - Date.UTC(wy, wmo - 1, wd, wall.h, wall.m, wall.s);
    }
    return candidate;
}
/**
 * The dates of an order placed at a wall time of the store, worked out here from the settings of the run: the
 * order starts today on a dispatch day before the cutoff, else on the next dispatch day; it is dispatched after
 * the handling days and delivered `min` to `max` delivery days later. Holidays are neither.
 */
function expectedEstimate(holidays, iso, minutes) {
    const isDispatch = (day) => CALENDAR.dispatch.includes(weekdayOf(day)) && !holidays.includes(day);
    const isDeliver = (day) => CALENDAR.deliver.includes(weekdayOf(day)) && !holidays.includes(day);
    const next = (day, qualifies) => {
        let at = addDays(day, 1);
        while (!qualifies(at)) at = addDays(at, 1);
        return at;
    };
    const advance = (day, count, qualifies) => {
        let at = day;
        for (let i = 0; i < count; i++) at = next(at, qualifies);
        return at;
    };
    const countdown = isDispatch(iso) && minutes < CALENDAR.cutoffMinutes;
    const start = countdown ? iso : next(iso, isDispatch);
    const dispatch = advance(start, CALENDAR.handling, isDispatch);
    const earliest = advance(dispatch, CALENDAR.min, isDeliver);
    const latest = advance(earliest, CALENDAR.max - CALENDAR.min, isDeliver);
    return { countdown, left: countdown ? CALENDAR.cutoffMinutes - minutes : 0, start, dispatch, earliest, latest };
}
const fillPhrase = (phrase, ...values) => String(phrase).replace(/%(\d)/g, (match, index) => (values[Number(index) - 1] === undefined ? match : String(values[Number(index) - 1])));

/** One request of the product page with the cache verdict, from a client without cookies. */
async function fetchProduct(url) {
    const api = await apiRequest.newContext({ ignoreHTTPSErrors: true, extraHTTPHeaders: { 'X-Magento-Debug': '1' } });
    try {
        const response = await api.get(url, { timeout: 90000 });
        return { status: response.status(), verdict: response.headers()['x-magento-cache-debug'] ?? '', html: await response.text() };
    } finally {
        await api.dispose();
    }
}
/** The estimate element of a product page: the raw attribute, the payload, the phrases and the static sentence. */
function parseEstimate(html) {
    const tag = html.match(/<hyperion-delivery-estimate\b[^>]*>/);
    if (!tag) return null;
    const attribute = (name) => tag[0].match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;
    const raw = attribute('data-estimate');
    const json = (text) => {
        try { return JSON.parse(decodeEntities(text ?? '')); } catch { return null; }
    };
    const staticText = html.match(/<hyperion-delivery-estimate\b[^>]*>\s*<span data-hyperion-estimate-text>([^<]*)<\/span>/)?.[1] ?? null;
    return { raw, bytes: raw === null ? 0 : Buffer.byteLength(raw, 'utf8'), payload: json(raw), l10n: json(attribute('data-l10n')), staticText: staticText === null ? null : clean(decodeEntities(staticText)) };
}
/** The sentence the element should show for an expected estimate, in the page's phrases and the browser's date format. */
async function expectedSentence(page, l10n, locale, expected) {
    const [earliest, latest] = await formatDays(page, locale, [expected.earliest, expected.latest]);
    const single = expected.earliest === expected.latest;
    if (expected.countdown && expected.left > 0) {
        const hours = Math.floor(expected.left / 60);
        const remaining = hours > 0 ? fillPhrase(l10n.hm, hours, expected.left % 60) : fillPhrase(l10n.m, expected.left);
        return single ? fillPhrase(l10n.single, remaining, earliest) : fillPhrase(l10n.range, remaining, earliest, latest);
    }
    return single ? fillPhrase(l10n.laterSingle, earliest) : fillPhrase(l10n.laterRange, earliest, latest);
}
/** Waits for the element to be defined and its sentence to leave the static one; returns the shown sentence. */
async function upgradedText(page, staticText) {
    await page.waitForFunction(() => customElements.get('hyperion-delivery-estimate') !== undefined, null, { timeout: 30000 }).catch(() => {});
    await page.waitForFunction((text) => {
        const node = document.querySelector('hyperion-delivery-estimate [data-hyperion-estimate-text]');
        return node && node.textContent.replace(/\s+/g, ' ').trim() !== text;
    }, staticText, { timeout: 15000 }).catch(() => {});
    return clean(await page.evaluate(() => document.querySelector('hyperion-delivery-estimate [data-hyperion-estimate-text]')?.textContent ?? ''));
}
/** A regular expression of a phrase whose `%1`, `%2` placeholders capture numbers. */
const phrasePattern = (phrase) => new RegExp(String(phrase).split(/%\d/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(\\d+)'));
/** The minutes left that a sentence shows, or null when it shows no countdown. */
const minutesOfCountdown = (text, l10n) => {
    const both = text.match(phrasePattern(l10n.hm));
    if (both) return Number(both[1]) * 60 + Number(both[2]);
    const minutesOnly = text.match(phrasePattern(l10n.m));
    return minutesOnly ? Number(minutesOnly[1]) : null;
};

async function partEstimate() {
    if (!moduleEnabled('Magentofullstackdev_HyperionDelivery')) {
        skip('estimate', 'Magentofullstackdev_HyperionDelivery is not enabled on this install');
        return;
    }
    const overrides = scopedOverrides([...Object.keys(ESTIMATE_ON), 'hyperion_delivery/calendar/holidays']);
    check('estimate: no estimate setting of the check is stored for a website or a store view', overrides.length === 0, overrides.join(', '));
    const productUrl = sp(u(ESTIMATE_PRODUCT));
    copyFixture('delivery-fixture.php');
    const unregisterFixture = runConfig.onAbort('delivery fixture removed', () => runFixture('delivery-fixture.php', '--remove'));
    try {
        // 1. Off.
        setAll({ 'hyperion_delivery/estimate/enabled': '0' });
        const off = await fetchProduct(productUrl);
        check('estimate 1: with the estimate off the product page has no element', off.status === 200 && !off.html.includes('<hyperion-delivery-estimate'), `HTTP ${off.status}`);

        // The store zone and a Tuesday at least a week ahead in it; the holiday is the Wednesday of the week after.
        setAll(ESTIMATE_ON);
        const probe = parseEstimate((await fetchProduct(productUrl)).html);
        const tz = probe?.payload?.tz;
        if (!tz) throw new Error('the product page prints no estimate payload with the estimate on');
        const today = wallTime(tz, Date.now()).iso;
        let tuesday = addDays(today, 7);
        while (weekdayOf(tuesday) !== 2) tuesday = addDays(tuesday, 1);
        const holiday = addDays(tuesday, 8);
        console.log(`store zone ${tz}, today ${today}, the clock's Tuesday ${tuesday}, holiday ${holiday}`);
        console.log('delivery fixture:', JSON.stringify(runFixture('delivery-fixture.php', `--apply --holiday=${holiday}`)));
        flushCaches();
        const visitorZone = tz === 'Pacific/Auckland' ? 'America/Los_Angeles' : 'Pacific/Auckland';

        // 2. Cached, with the payload.
        const first = await fetchProduct(productUrl);
        const second = await fetchProduct(productUrl);
        const estimate = parseEstimate(second.html);
        check('estimate 2: the second request is a cache HIT and the HTML carries data-estimate', /HIT/i.test(second.verdict) && estimate?.raw != null,
            `first ${first.verdict || 'no verdict'}, second ${second.verdict || 'no verdict'}`);
        check('estimate 2: the data-estimate attribute is under 2 KB', estimate !== null && estimate.bytes > 0 && estimate.bytes < 2048, `${estimate?.bytes ?? 0} bytes`);
        const payload = estimate?.payload ?? {};
        check('estimate 2: the payload holds the calendar of the settings and the holiday',
            payload.v === 1 && payload.cutoff === '14:00' && payload.handling === 1 && JSON.stringify(payload.dispatch) === '[1,2,3,4,5]' && JSON.stringify(payload.deliver) === '[1,2,3,4,5]'
                && payload.min === 1 && payload.max === 2 && Array.isArray(payload.holidays) && payload.holidays.includes(holiday) && payload.state === 'in_stock',
            JSON.stringify({ ...payload, holidays: payload.holidays?.length }));
        const l10n = estimate?.l10n ?? {};
        const staticText = estimate?.staticText ?? '';
        const holidays = [holiday];

        // 3. Scripting disabled.
        {
            const j = await journey({ javaScriptEnabled: false, timezoneId: visitorZone });
            try {
                await j.page.goto(productUrl, { waitUntil: 'load', timeout: 90000 });
                const text = j.page.locator('hyperion-delivery-estimate [data-hyperion-estimate-text]');
                const shown = (await text.count()) ? clean(await text.textContent()) : '';
                check('estimate 3: without scripts the static sentence is visible', (await text.count()) > 0 && (await text.isVisible()) && shown === staticText && shown !== '', `${shown} | server: ${staticText}`);
            } catch (e) {
                check('estimate 3: ran to its end', false, firstLine(e));
            } finally {
                await j.close();
            }
        }

        // 4 and 5. A fixed clock at store wall times.
        const moments = [
            ['estimate 4: a Tuesday at 11:45, countdown "2 h 15 min" and the dates', tuesday, 11, 45],
            ['estimate 4: a Tuesday at 13:59, countdown "1 min"', tuesday, 13, 59],
            ['estimate 4: a Tuesday at 14:00, the "order now" sentence and dates one dispatch day later', tuesday, 14, 0],
            ['estimate 5: a Friday after the cutoff, the weekend skipped', addDays(tuesday, 3), 15, 0],
            ['estimate 5: a Saturday, the weekend skipped', addDays(tuesday, 4), 10, 0],
            ['estimate 5: the day before the holiday, the holiday skipped', addDays(tuesday, 7), 10, 0],
        ];
        const shownAt = async (instant, timezoneId) => {
            const j = await journey({ timezoneId });
            try {
                await j.page.clock.setFixedTime(new Date(instant));
                await j.page.goto(productUrl, { waitUntil: 'load', timeout: 90000 });
                const text = await upgradedText(j.page, staticText);
                return { text, page: j.page, j };
            } catch (e) {
                await j.close();
                throw e;
            }
        };
        let elevenFortyFive = null;
        for (const [name, iso, hh, mm] of moments) {
            let j = null;
            try {
                const instant = instantAt(tz, iso, hh, mm);
                const result = await shownAt(instant, visitorZone);
                j = result.j;
                const expected = expectedEstimate(holidays, iso, hh * 60 + mm);
                const wanted = await expectedSentence(result.page, l10n, payload.locale, expected);
                if (hh === 11 && mm === 45) elevenFortyFive = { instant, text: result.text };
                const marker = hh === 11 && mm === 45 ? fillPhrase(l10n.hm, 2, 15) : hh === 13 && mm === 59 ? fillPhrase(l10n.m, 1) : '';
                check(name, result.text === wanted && (marker === '' || result.text.includes(marker)), `shown "${result.text}", wanted "${wanted}" (dispatch ${expected.dispatch}, ${expected.earliest} to ${expected.latest})`);
            } catch (e) {
                check(`${name}: ran to its end`, false, firstLine(e));
            } finally {
                if (j) {
                    noProblems(j, name);
                    await j.close();
                }
            }
        }

        // 6. Two visitor time zones at the same instant.
        try {
            const instant = elevenFortyFive?.instant ?? instantAt(tz, tuesday, 11, 45);
            const texts = [];
            for (const zone of ['Pacific/Auckland', 'America/Los_Angeles']) {
                const result = await shownAt(instant, zone);
                texts.push(result.text);
                await result.j.close();
            }
            check('estimate 6: Pacific/Auckland and America/Los_Angeles show the same sentence at the same instant', texts[0] === texts[1] && texts[0] !== '' && texts[0] !== staticText, JSON.stringify(texts));
        } catch (e) {
            check('estimate 6: ran to its end', false, firstLine(e));
        }

        // 7. One minute of the clock.
        {
            const j = await journey({ timezoneId: visitorZone });
            try {
                const at = instantAt(tz, tuesday, 11, 45);
                await j.page.clock.install({ time: new Date(at - 60000) });
                await j.page.goto(productUrl, { waitUntil: 'load', timeout: 90000 });
                await upgradedText(j.page, staticText);
                await j.page.clock.pauseAt(new Date(at));
                const before = await upgradedText(j.page, staticText);
                await j.page.clock.runFor(60000);
                await sleep(300);
                const after = clean(await j.page.evaluate(() => document.querySelector('hyperion-delivery-estimate [data-hyperion-estimate-text]')?.textContent ?? ''));
                const [minutesBefore, minutesAfter] = [minutesOfCountdown(before, l10n), minutesOfCountdown(after, l10n)];
                check('estimate 7: one minute of the clock lowers the countdown by one minute', minutesBefore !== null && minutesAfter === minutesBefore - 1, JSON.stringify({ before, after }));
            } catch (e) {
                check('estimate 7: ran to its end', false, firstLine(e));
            } finally {
                noProblems(j, 'estimate 7');
                await j.close();
            }
        }

        // 8. Layout shift and the box of the element.
        const chunk = builtChunkPatterns({ estimate: ['theme', 'src/js/components/hyperion-delivery-estimate.js'] }).estimate;
        check('estimate 8: the chunk of the element is in the theme manifest', chunk !== null);
        for (const phone of [false, true]) {
            const viewport = phone ? 'phone' : 'desktop';
            const at = instantAt(tz, tuesday, 11, 45);
            const hostBox = (page) => page.evaluate(() => {
                const host = document.querySelector('hyperion-delivery-estimate');
                return host ? { height: Math.round(host.getBoundingClientRect().height * 10) / 10, text: (host.textContent ?? '').replace(/\s+/g, ' ').trim() } : null;
            });
            let blocked = null;
            const jb = await journey({ phone, timezoneId: visitorZone });
            try {
                await jb.page.clock.setFixedTime(new Date(at));
                if (chunk) await jb.page.route((url) => chunk.test(url.toString()), (route) => route.abort());
                await jb.page.goto(productUrl, { waitUntil: 'load', timeout: 90000 });
                await sleep(1500);
                blocked = await hostBox(jb.page);
            } catch (e) {
                check(`estimate 8 (${viewport}): the page with the chunk blocked loads`, false, firstLine(e));
            } finally {
                await jb.close();
            }
            const j = await journey({ phone, timezoneId: visitorZone });
            try {
                await j.page.clock.setFixedTime(new Date(at));
                await j.page.addInitScript(() => {
                    window.__shifts = [];
                    new PerformanceObserver((list) => {
                        for (const entry of list.getEntries()) {
                            if (entry.hadRecentInput) continue;
                            const node = entry.sources?.[0]?.node;
                            const element = node && node.nodeType === 3 ? node.parentElement : node;
                            window.__shifts.push({ value: entry.value, source: element?.localName ? `${element.localName}${element.id ? '#' + element.id : ''}` : '' });
                        }
                    }).observe({ type: 'layout-shift', buffered: true });
                });
                const cdp = await j.ctx.newCDPSession(j.page);
                await cdp.send('Network.enable');
                await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1.5 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
                await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
                await j.page.goto(productUrl, { waitUntil: 'load', timeout: 120000 });
                await upgradedText(j.page, staticText);
                await j.settled(2000, 60000);
                const shifts = await j.page.evaluate(() => window.__shifts);
                const total = shifts.reduce((sum, s) => sum + s.value, 0);
                const upgraded = await hostBox(j.page);
                check(`estimate 8 (${viewport}): no layout shift over the load and the upgrade (slow network, 4x slower CPU)`, total === 0, `${total.toFixed(4)} ${shifts.slice(0, 4).map((s) => `${s.value.toFixed(4)} ${s.source}`).join(', ')}`);
                check(`estimate 8 (${viewport}): the element keeps the height of the server box when its script upgrades it`,
                    blocked !== null && upgraded !== null && blocked.height === upgraded.height && blocked.text !== upgraded.text,
                    JSON.stringify({ blocked, upgraded }));
            } catch (e) {
                check(`estimate 8 (${viewport}): ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, `estimate 8 (${viewport})`);
                await j.close();
            }
        }

        // 9. A setting reaches the next request.
        setAll({ 'hyperion_delivery/estimate/transit_max': '4' });
        const changed = parseEstimate((await fetchProduct(productUrl)).html);
        check('estimate 9: a changed setting (slowest transit 4) reaches the attribute of the next request', changed?.payload?.max === 4 && changed.raw !== estimate?.raw, JSON.stringify({ max: changed?.payload?.max ?? null }));
    } finally {
        try {
            console.log('delivery fixture removed:', JSON.stringify(runFixture('delivery-fixture.php', '--remove')));
        } catch (e) {
            check('estimate: the delivery fixture is removed', false, firstLine(e));
        }
        unregisterFixture();
        for (const configPath of Object.keys(ESTIMATE_ON)) runConfig.restore(configPath);
        flushCaches();
    }
}

// ------------------------------------------------------------ part "rates"
const RATES_BASE = {
    'carriers/flatrate/active': '1',
    'carriers/freeshipping/active': '1',
    'carriers/freeshipping/free_shipping_subtotal': '1000000',
    'carriers/freeshipping/showmethod': '1',
};
const TAX_ON = {
    'carriers/flatrate/price': '0',
    'carriers/flatrate/sallowspecific': '0',
    'tax/classes/shipping_tax_class': '2',
    // The shipping price including tax is converted only when the catalog shows prices including tax.
    'tax/display/type': '2',
};
const FLAT_ELSEWHERE = {
    'carriers/flatrate/sallowspecific': '1',
    'carriers/flatrate/specificcountry': 'CA',
    'carriers/flatrate/showmethod': '1',
    'tax/display/shipping': '1',
};
const lastEstimate = (j, from = 0) => j.rest.slice(from).filter((r) => ESTIMATE.test(r.url) && r.status === 200 && Array.isArray(r.answer)).at(-1) ?? null;
const methodRows = (page) => page.evaluate(() => [...document.querySelectorAll('shipping-method-row')].map((row) => {
    const radio = row.querySelector('input[type="radio"]');
    const text = (selector) => (row.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const messageId = radio?.getAttribute('aria-describedby') ?? '';
    return {
        id: radio?.id ?? '',
        error: row.querySelector('[data-shipping-method-error]') !== null,
        title: text('[data-shipping-method-title]'),
        price: row.querySelector('[data-shipping-method-price]') ? text('[data-shipping-method-price]') : null,
        message: messageId ? (document.getElementById(messageId)?.textContent ?? '').replace(/\s+/g, ' ').trim() : '',
        checked: radio?.checked ?? false,
        disabled: radio?.disabled ?? false,
    };
}));
const accessibleName = async (page, id) => clean((await page.locator(`#${id}`).ariaSnapshot().catch(() => '')).replace(/^-\s*radio\s*/, ''));

async function partRates() {
    const settingPaths = [...new Set([...Object.keys(RATES_BASE), ...Object.keys(TAX_ON), ...Object.keys(FLAT_ELSEWHERE), 'tax/display/shipping'])];
    const overrides = scopedOverrides(settingPaths);
    check('rates: no carrier or tax setting of the check is stored for a website or a store view', overrides.length === 0, overrides.join(', '));
    copyFixture('shipping-rates-fixture.php');
    const unregisterFixture = runConfig.onAbort('shipping rates fixture removed', () => runFixture('shipping-rates-fixture.php', '--remove'));
    // The cart price rules that grant free shipping (the sample "Spend $50 or more" rule among them) are switched off
    // by the fixture for the run, so free shipping set out of reach stays an error row for the cart of 59 above the
    // postcode bracket; the fixture switches exactly those rules on again.
    let deactivatedRules = [];
    try {
        const fixture = runFixture('shipping-rates-fixture.php', '--apply');
        console.log('shipping rates fixture:', JSON.stringify(fixture));
        deactivatedRules = fixture.deactivatedRules ?? [];
        const stillActive = sql("select count(*) from salesrule where is_active = 1 and simple_free_shipping > 0");
        check('rates: no active cart price rule grants free shipping during the run', stillActive === '0', `${stillActive} active, switched off: ${JSON.stringify(deactivatedRules)}`);
        const regionId = { MI: fixture.regions.MI, TX: fixture.regions.TX };
        setAll({ ...RATES_BASE, ...TAX_ON });

        // The tax display of the rates.
        for (const mode of [1, 2, 3]) {
            setAll({ 'tax/display/shipping': String(mode) });
            const label = `rates, tax display ${mode} (${['excluding', 'including', 'both'][mode - 1]})`;
            const j = await journey();
            const { page } = j;
            try {
                await addToCart(j, RATES_PRODUCT);
                await guestCheckout(j, guestEmail(label));
                await page.waitForSelector('shipping-method-row', { timeout: 30000 });
                await j.settled();
                const answer = lastEstimate(j);
                const table = answer?.answer?.find((r) => r.carrier_code === 'tablerate' && r.available !== false) ?? null;
                const freeAnswer = answer?.answer?.find((r) => r.carrier_code === 'freeshipping') ?? null;
                const rows = await methodRows(page);
                const tableRow = rows.find((r) => r.id === 'hc-ship-tablerate-bestway');
                const flatRow = rows.find((r) => r.id === 'hc-ship-flatrate-flatrate');
                const errorRow = rows.find((r) => r.id === 'hc-ship-freeshipping-unavailable');
                const excl = Number(table?.price_excl_tax);
                const incl = Number(table?.price_incl_tax);
                check(`${label}: the estimate answers the table rate with a taxed shipping price`, table !== null && incl > excl && excl > 0, JSON.stringify(table));
                if (tableRow) {
                    const name = await accessibleName(page, tableRow.id);
                    let ok;
                    if (mode === 1) ok = near(amountOf(tableRow.price), excl) && !/incl/i.test(tableRow.price);
                    else if (mode === 2) ok = near(amountOf(tableRow.price), incl) && !/excl/i.test(tableRow.price);
                    else {
                        const both = tableRow.price.match(/^(.+) excl\. tax, (.+) incl\. tax$/);
                        ok = both !== null && near(amountOf(both[1]), excl) && near(amountOf(both[2]), incl);
                    }
                    check(`${label}: the table rate row shows ${['the amount excluding tax only', 'the amount including tax only', 'both amounts in one phrase'][mode - 1]}`, ok, `"${tableRow.price}" (excl ${excl}, incl ${incl})`);
                    check(`${label}: the radio's accessible name carries the price as shown`, name.includes(tableRow.price) && name.includes(tableRow.title.split(':')[0]), `"${name}"`);
                } else {
                    check(`${label}: the table rate row is listed`, false, JSON.stringify(rows.map((r) => r.id)));
                }
                check(`${label}: a zero rate reads "Free"`, flatRow !== undefined && flatRow.price === 'Free', JSON.stringify(flatRow ?? null));
                check(`${label}: the carrier error is a row without a price, never selectable or selected, with the carrier's message`,
                    errorRow !== undefined && errorRow.error && errorRow.price === null && errorRow.disabled && !errorRow.checked && errorRow.message !== '' && errorRow.message === clean(freeAnswer?.error_message ?? ''),
                    JSON.stringify({ errorRow: errorRow ?? null, message: freeAnswer?.error_message ?? null }));
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }
        for (const configPath of Object.keys(TAX_ON)) runConfig.restore(configPath);
        setAll(FLAT_ELSEWHERE);

        // Table rates in the checkout: the table rate follows the state and the postcode, error rows, the coupon bracket.
        let currencyRatio = 1;
        {
            const label = 'rates, table rates in the checkout';
            const j = await journey();
            const { page } = j;
            try {
                const email = guestEmail(label);
                await addToCart(j, RATES_PRODUCT);
                const texasPostcode = `75${String(Math.floor(Math.random() * 900) + 100)}`;
                await guestCheckout(j, email, { ...ADDRESS_MI, region: 'Texas', city: 'Dallas', postcode: texasPostcode });
                const quoteId = () => guestQuoteId(maskedOf(j) ?? '');
                const subtotal = () => Number(sql(`select ifnull(base_subtotal_with_discount, 0) from quote where entity_id = ${quoteId() || 0}`) || 0);
                // `change` null reads the estimate the page already received for the address it holds.
                const step = async (name, wanted, change) => {
                    const mark = change ? j.rest.length : 0;
                    if (change) await change();
                    await page.waitForFunction(() => document.querySelector('shipping-method-list [data-estimate-state="ready"]'), null, { timeout: 30000 }).catch(() => {});
                    await sleep(1200);
                    await j.settled();
                    const estimate = lastEstimate(j, mark);
                    const table = estimate?.answer?.find((r) => r.carrier_code === 'tablerate' && r.available !== false) ?? null;
                    const address = estimate?.body?.address ?? {};
                    const row = (await methodRows(page)).find((r) => r.id === 'hc-ship-tablerate-bestway');
                    if (table && Number(table.base_amount) > 0) currencyRatio = Number(table.amount) / Number(table.base_amount);
                    check(`${label}: ${name}`, table !== null && near(table.base_amount, wanted) && row !== undefined && near(amountOf(row.price), table.price_excl_tax),
                        JSON.stringify({ wanted, base_amount: table?.base_amount ?? null, row: row?.price ?? null, region_id: address.region_id ?? null, postcode: address.postcode ?? null }));
                    return { estimate, address };
                };
                const texas = await step('a state without a row of its own gets the wildcard rate', fixture.prices.wildcard, null);
                check(`${label}: the first estimate carries the state of the address`, Number(texas.address.region_id) === Number(regionId.TX) && String(texas.address.postcode) === texasPostcode, JSON.stringify(texas.address));
                const region = await step('the state of the address changes the table rate', fixture.prices.region, async () => {
                    await page.selectOption('#hc-shipping-region_id', { label: 'Michigan' });
                    await page.locator('#hc-shipping-region_id').blur();
                });
                check(`${label}: the estimate carries the state of the address`, Number(region.address.region_id) === Number(regionId.MI), JSON.stringify(region.address));
                const bracketAbove = () => subtotal() >= fixture.bracket;
                const postcode = await step('the postcode of the address changes the table rate', bracketAbove() ? fixture.prices.postcodeAbove : fixture.prices.postcode, async () => {
                    await page.fill('#hc-shipping-postcode', fixture.postcode);
                    await page.locator('#hc-shipping-postcode').blur();
                });
                check(`${label}: the estimate carries the postcode of the address`, String(postcode.address.postcode) === fixture.postcode && Number(postcode.address.region_id) === Number(regionId.MI), JSON.stringify(postcode.address));

                await chooseRate(j, SEL.table);
                const rows = await methodRows(page);
                const errors = rows.filter((r) => r.error);
                check(`${label}: the flat rate (another country) and free shipping (out of reach) are error rows with the carrier's message, never selectable or selected`,
                    ['hc-ship-flatrate-unavailable', 'hc-ship-freeshipping-unavailable'].every((id) => errors.some((r) => r.id === id && r.price === null && r.disabled && !r.checked && r.message !== ''))
                        && rows.find((r) => r.checked)?.id === 'hc-ship-tablerate-bestway',
                    JSON.stringify(rows.map((r) => ({ id: r.id, error: r.error, checked: r.checked, disabled: r.disabled, message: r.message.slice(0, 60) }))));

                // The coupon moves the discounted subtotal under the bracket.
                const subtotalBefore = subtotal();
                const markCoupon = j.rest.length;
                if (await page.locator('coupon-form input[name="coupon_code"]').count() === 0) await page.locator('coupon-form button').first().click();
                await page.fill('coupon-form input[name="coupon_code"]', fixture.coupon);
                await page.locator('coupon-form hc-button[variant="primary"] button').click();
                await page.waitForFunction(() => document.querySelector('coupon-form code') !== null, null, { timeout: 30000 }).catch(() => {});
                await sleep(1500);
                await j.settled();
                const subtotalAfter = subtotal();
                check(`${label}: the coupon moves the discounted subtotal under the bracket of the table rates`, subtotalBefore >= fixture.bracket && subtotalAfter < fixture.bracket,
                    JSON.stringify({ subtotalBefore, subtotalAfter, bracket: fixture.bracket }));
                await page.waitForFunction((code) => {
                    const row = document.querySelector('#hc-ship-tablerate-bestway')?.closest('shipping-method-row');
                    return row !== null && row !== undefined && document.querySelector('shipping-method-list [data-estimate-state="ready"]') !== null && code !== '';
                }, fixture.coupon, { timeout: 30000 }).catch(() => {});
                await sleep(1500);
                await j.settled();
                const estimate = lastEstimate(j, markCoupon);
                const table = estimate?.answer?.find((r) => r.carrier_code === 'tablerate' && r.available !== false) ?? null;
                const row = (await methodRows(page)).find((r) => r.id === 'hc-ship-tablerate-bestway');
                check(`${label}: after the coupon the list shows the table rate of the lower bracket`,
                    row !== undefined && near(amountOf(row.price), fixture.prices.postcode * currencyRatio) && (table === null || near(table.base_amount, fixture.prices.postcode)),
                    JSON.stringify({ row: row?.price ?? null, base_amount: table?.base_amount ?? null, wanted: fixture.prices.postcode }));

                const savedCarriers = shipSent(j).map((s) => s.body?.addressInformation?.shipping_carrier_code ?? '');
                check(`${label}: no save ever carries an error carrier`, savedCarriers.length > 0 && savedCarriers.every((c) => c !== 'flatrate' && c !== 'freeshipping'), JSON.stringify(savedCarriers));
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }

        // Table rates in the cart estimator.
        {
            const label = 'rates, table rates in the cart estimator';
            const j = await journey();
            const { page } = j;
            const form = '[data-hyperion-cart-estimate-form]';
            const waitEstimate = (timeout = 30000) => page.waitForResponse((r) => r.url().includes('/hyperion/cart/estimate'), { timeout }).catch(() => null);
            const cartFacts = () => page.evaluate(() => {
                const labels = [...document.querySelectorAll('[data-hyperion-cart-estimate-rates] label')];
                return {
                    rates: labels.map((label) => ({
                        code: label.querySelector('input[name="estimate_method"]')?.value ?? '',
                        amount: (label.querySelector('[data-hyperion-cart-estimate-amount]')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                        checked: !!label.querySelector('input[name="estimate_method"]')?.checked,
                    })),
                    unavailable: [...document.querySelectorAll('[data-hyperion-cart-estimate-unavailable]')].map((p) => ({ text: p.textContent.replace(/\s+/g, ' ').trim(), inputs: p.querySelectorAll('input').length })),
                };
            });
            try {
                await addToCart(j, RATES_PRODUCT);
                await page.goto(sp('/checkout/cart/'), { waitUntil: 'networkidle', timeout: 90000 });
                await page.evaluate(() => { const details = document.querySelector('[data-hyperion-cart-estimate]'); if (details) details.open = true; });
                await sleep(800);
                const texasPostcode = `77${String(Math.floor(Math.random() * 900) + 100)}`;
                await Promise.all([waitEstimate(8000), page.selectOption(`${form} select[name="country_id"]`, 'US')]);
                await sleep(800);
                await Promise.all([waitEstimate(), page.selectOption(`${form} select[name="region_id"]`, { label: 'Texas' })]);
                await sleep(800);
                await page.fill(`${form} input[name="postcode"]`, texasPostcode);
                await Promise.all([waitEstimate(), page.locator(`${form} input[name="postcode"]`).press('Tab')]);
                await sleep(1000);
                const amountFor = (facts) => facts.rates.find((r) => r.code === 'tablerate_bestway')?.amount ?? '';
                const steps = [];
                let facts = await cartFacts();
                steps.push({ step: 'Texas', amount: amountFor(facts), wanted: fixture.prices.wildcard });
                await Promise.all([waitEstimate(), page.selectOption(`${form} select[name="region_id"]`, { label: 'Michigan' })]);
                await sleep(1000);
                facts = await cartFacts();
                steps.push({ step: 'Michigan', amount: amountFor(facts), wanted: fixture.prices.region });
                await page.fill(`${form} input[name="postcode"]`, fixture.postcode);
                await Promise.all([waitEstimate(), page.locator(`${form} input[name="postcode"]`).press('Tab')]);
                await sleep(1000);
                facts = await cartFacts();
                const subtotal = Number(sql(`select ifnull(q.base_subtotal_with_discount, 0) from quote q join quote_address a on a.quote_id = q.entity_id and a.address_type = 'shipping' where q.is_active = 1 and a.postcode = '${fixture.postcode}' and q.updated_at > now() - interval 1 hour order by q.entity_id desc limit 1`) || 0);
                steps.push({ step: 'postcode', amount: amountFor(facts), wanted: subtotal >= fixture.bracket ? fixture.prices.postcodeAbove : fixture.prices.postcode });
                check(`${label}: the table rate follows the state and then the postcode`, steps.every((s) => s.amount !== '' && near(amountOf(s.amount), s.wanted * currencyRatio)), JSON.stringify(steps));
                check(`${label}: the two carrier errors are notices without a radio and nothing of theirs is selectable or selected`,
                    facts.unavailable.length >= 2 && facts.unavailable.every((n) => n.inputs === 0) && !facts.rates.some((r) => /^(flatrate|freeshipping)_/.test(r.code)),
                    JSON.stringify(facts));
                const quoteId = Number(sql(`select a.quote_id from quote_address a join quote q on q.entity_id = a.quote_id where a.address_type = 'shipping' and q.is_active = 1 and a.postcode = '${fixture.postcode}' order by a.address_id desc limit 1`) || 0);
                if (facts.rates.some((r) => r.code === 'tablerate_bestway' && !r.checked)) {
                    await Promise.all([waitEstimate(), page.locator('[data-hyperion-cart-estimate-rates] input[value="tablerate_bestway"]').check()]);
                    await sleep(1000);
                }
                const saved = sql(`select ifnull(shipping_method, '') from quote_address where quote_id = ${quoteId} and address_type = 'shipping'`);
                check(`${label}: the quote never holds an error carrier`, quoteId > 0 && !/^(flatrate|freeshipping)_/.test(saved), `quote ${quoteId}: "${saved}"`);
            } catch (e) {
                check(`${label}: ran to its end`, false, firstLine(e));
            } finally {
                noProblems(j, label);
                await j.close();
            }
        }
    } finally {
        try {
            const removed = runFixture('shipping-rates-fixture.php', '--remove');
            console.log('shipping rates fixture removed:', JSON.stringify(removed));
            const back = deactivatedRules.length ? sql(`select count(*) from salesrule where is_active = 1 and rule_id in (${deactivatedRules.map(Number).join(', ')})`) : '0';
            check('rates: the free shipping rules switched off for the run are active again', Number(back) === deactivatedRules.length
                && JSON.stringify([...(removed.reactivatedRules ?? [])].sort()) === JSON.stringify([...deactivatedRules].sort()), JSON.stringify({ deactivatedRules, reactivated: removed.reactivatedRules ?? null, activeNow: back }));
        } catch (e) {
            check('rates: the shipping rates fixture is removed', false, firstLine(e));
        }
        unregisterFixture();
        for (const configPath of settingPaths) runConfig.restore(configPath);
        flushCaches();
    }
}

// ------------------------------------------------------------ run
const rowsBefore = configRows();
console.log(`core_config_data rows before the run: ${rowsBefore}`);
try {
    if (wants('options')) await partOptions().catch((e) => check('options: the part ran to its end', false, firstLine(e)));
    if (wants('estimate')) await partEstimate().catch((e) => check('estimate: the part ran to its end', false, firstLine(e)));
    if (wants('rates')) await partRates().catch((e) => check('rates: the part ran to its end', false, firstLine(e)));
} finally {
    await browser?.close().catch(() => {});
    const failedRestore = runConfig.restoreAll();
    if (failedRestore.length) check('restore: every setting of the run is put back', false, failedRestore.join(', '));
    flushCaches();
}
const rowsAfter = configRows();
console.log(`core_config_data rows after the run: ${rowsAfter}`);
check('restore: core_config_data holds as many rows as before the run', rowsAfter === rowsBefore, `${rowsBefore} before, ${rowsAfter} after`);
console.log(`orders placed by the run (they stay): ${ordersPlaced.length ? ordersPlaced.join(', ') : 'none'}`);
const failed = results.filter((r) => !r.ok);
for (const f of failed) console.log(`FAILED: ${f.name}${f.detail ? '  -- ' + f.detail : ''}`);
console.log(`${results.length - failed.length} / ${results.length}`);
process.exit(failed.length ? 1 : 0);
