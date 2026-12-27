#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Live check of the shipping extension contract with the fake locker carrier of the sample extension module
// (dev/modules/Magentofullstackdev/HyperionSampleExtension).
// Usage: node e2e/pw-shipping-extensions.mjs <baseUrl> <slotDir> [--only <part,...>] [--shots dir]
//   node e2e/pw-shipping-extensions.mjs https://shop.example <slotDir>
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
//
//   guest, customer  the locker method with the module's own element, while the kit method of the same carrier is
//                    offered too: selecting the locker method shows the picker inside its row; Place Order is blocked
//                    with the extension's message and the element's validate() puts the focus on the search field; a
//                    search and a pick; the summary names the point; the address editor turns read only and the
//                    billing address is forced separate; the shipping-information request carries
//                    shipping_address.extension_attributes.<locker id key>; a reload restores the pick from the quote;
//                    another method takes the key out of the next request and gives the address back; the order is
//                    placed and the locker id is stored on the order's shipping address
//   load-failure     the picker module answers 404 (page.route): the inline error, Place Order stays blocked, Retry
//                    loads the module once the route is gone
//   kit-guest,       the locker_kit method served by the first-party pickup-points kit (no JavaScript of the module):
//   kit-customer     its pool entry; selecting it loads the kit's own chunk and no carrier module; the kit searches
//                    the typed postcode by itself; a point name made of markup renders as text; the unavailable point
//                    cannot be chosen; Place Order is blocked until a point is chosen; a search and a choice; the
//                    shipping-information request carries the extension attribute and the point's address with the
//                    typed name and telephone; the summary names the point; the billing address is entered on its
//                    own; a reload restores the card and the summary without asking the endpoint, keeps the
//                    point's address read only, offers no "same as shipping" box and writes nothing to the quote (a
//                    guest who reloads before typing a billing address is asked for one); another method clears
//                    the point from the next save and from the quote and brings the typed address back; back on the
//                    kit rate the card returns; after a second reload the order is placed, ships to the point (its
//                    name on the Company line) and bills the billing address entered on its own; the customer's
//                    address book holds the same addresses after the order
//   kit-hostile      the point whose name is markup is chosen by a guest: the rates estimate and the
//                    shipping-information request carry its name as the address company without "<" and ">" and are
//                    accepted; the card and the summary show the name as the endpoint answered it, as text, also after
//                    a reload, and nothing is made of it; no failure line; the order is placed and its shipping
//                    address stores the point and the plain company. A refused choice is recorded (NOTE lines and a
//                    screenshot with --shots) and the part ends red
//   kit-map          the sample map adapter: nothing of it is requested before "Show map", the click mounts it with
//                    its options and one marker per point, a marker of the unavailable point is ignored, a marker
//                    click chooses its point; with the adapter taken out of the pool the kit shows no map button
//
// Needs the sample modules (node e2e/install-dev-modules.mjs <slotDir>); the script never installs them. It switches
// the sample module, the locker carrier and, for the parts that need them, the kit method and its map adapter on for
// the run and puts every setting back as it found it. Orders stay on the install, as for the other scripts; a line a
// customer part added to the sample customer's cart and did not order is removed at the end of the part. Prints
// numbered PASS / FAIL lines, NOTE lines for observed facts and a JSON summary, exit code 1 on any failure, page
// error, HTTP 5xx or Content Security Policy violation.
// The customer part logs in: clear the customer_login reCAPTCHA type for the run beforehand (see
// docs/development.md), as for pw-suite.mjs.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KIT_SOURCES, builtChunkPatterns, createHarness, deepActiveElementDescription } from './lib/harness.mjs';
import { requireDevModules } from './lib/dev-modules.mjs';

// ---------------------------------------------------------------- names of the contract and of the sample module
const DEV_MODULES = ['Magentofullstackdev_HyperionSampleExtension'];
const CONFIG = {
    sampleEnabled: 'hyperion_sample_extension/general/enabled',
    carrierActive: 'carriers/hyperionlocker/active',
    kitMethod: 'hyperion_sample_extension/general/locker_kit',
    kitMap: 'hyperion_sample_extension/general/locker_kit_map',
};
// The second method of the sample carrier, served by the first-party pickup-points kit.
const KIT = {
    carrier: 'hyperionlocker',
    method: 'locker_kit',
    entryId: 'hyperion_sample_locker_kit',
    kit: 'pickup-points',
    endpoint: 'hyperionsample/kit/points',
    route: '/hyperionsample/kit/points',
    attribute: 'hyperion_sample_locker_id',
    price: '4.50',
    mapAdapter: 'hyperion_sample_map',
    mapTitle: 'Sample map',
    requiredMessage: 'Choose a pickup point.',
    cardHeading: 'Your pickup point',
    refusal: 'The selected pickup point is not available.',
};
// JavaScript of the sample module: its locker picker and its map adapter are carrier code; its generic checkout
// extension loads on every checkout while the module is on. Magento serves a file as name.min.js while JavaScript
// minification is on.
const SAMPLE_JS = {
    dir: '/Magentofullstackdev_HyperionSampleExtension/js/hyperion/',
    picker: /\/Magentofullstackdev_HyperionSampleExtension\/js\/hyperion\/locker-picker(\.min)?\.js(\?|$)/,
    map: /\/Magentofullstackdev_HyperionSampleExtension\/js\/hyperion\/pickup-map(\.min)?\.js(\?|$)/,
};
// The point whose name is markup. Its name is read from the endpoint's answer during the run (KitPoints::HOSTILE_NAME
// of the module); an image with an onerror handler that sets window.__sampleHostilePoint must be part of it.
const HOSTILE_ID = 'HK-104';
const HOSTILE_MARKUP = /<img\b[^>]*\bonerror=/i;
const POINTS = {
    'HK-101': { name: 'Congress Avenue Parcel Locker', street: '200 Congress Ave', postcode: '78701' },
    'HK-102': { name: 'Lamar Boulevard Pickup Shop', street: '1000 N Lamar Blvd', postcode: '78703' },
    'HK-103': { name: 'South First Street Locker', street: '1500 S 1st St', postcode: '78704', unavailableNote: 'This locker is full.' },
    'HK-104': { name: null, street: '300 E Riverside Dr', postcode: '78704' },
    'HK-105': { name: 'Barton Springs Pickup Point', street: '2100 Barton Springs Rd', postcode: '78704' },
};
const ALL_POINTS = Object.keys(POINTS);
const POINT_CITY = 'Austin';
const POINT_REGION = { name: 'Texas', id: 57 };
const POINT_COUNTRY = 'US';
// Words of a server or transport failure that must never reach the shopper as they are.
const RAW_FAILURE = /does not contains? valid value|No such entity|Internal Error|\bHTTP\s?\d{3}\b|\bstatus code\b|<img|<script|onerror=/i;
const LOCKER = {
    carrier: 'hyperionlocker',
    method: 'locker',
    tag: 'sample-locker-picker',
    entryId: 'hyperion_sample_locker',
    // The key of shipping_address.extension_attributes and the column of quote_address / sales_order_address.
    attribute: 'hyperion_sample_locker_id',
    pointsRoute: '/hyperionsample/locker/points',
    searchQuery: 'Locker',
    invalidMessage: 'Choose a pickup point.',
};
const SEL = {
    config: '#checkout-config',
    email: '#hc-contact-email',
    field: (mode, name) => `#hc-${mode}-${name}`,
    shippingRadio: (carrier, method) => `#hc-ship-${carrier}-${method}`,
    shippingRow: (carrier, method) => `shipping-method-row:has(#hc-ship-${carrier}-${method})`,
    ratesReady: 'shipping-method-list [data-estimate-state="ready"]',
    checkedRate: 'shipping-method-row input:checked',
    payment: (code) => `#hc-pay-${code}`,
    placeOrder: '[data-hyperion-place-order] button',
    placeOrderHint: '[data-place-order-hint]',
    sameAsShipping: 'input[name="billing_same_as_shipping"]',
    summaryTotals: 'summary-totals',
    errors: '[data-error-banner], hc-section-status [data-section-status]',
    picker: `sample-locker-picker`,
    pickerSearch: 'sample-locker-picker input[data-sample-locker-search]',
    pickerSubmit: 'sample-locker-picker button[data-sample-locker-submit]',
    pickerResult: 'sample-locker-picker button[data-sample-locker-point]',
    // The host's own state while a required module could not be loaded.
    loadError: '[data-shipping-extension-failed]',
    retry: '[data-shipping-extension-failed] button',
    addressReplaced: '[data-shipping-address-replaced]',
    summaryLine: 'summary-totals [data-shipping-extension-summary]',
};
// The hooks of the pickup-points kit (its tag is not public surface), inside the row of the kit's rate.
const KIT_ROW = SEL.shippingRow(KIT.carrier, KIT.method);
const KIT_SEL = {
    root: `${KIT_ROW} [data-pickup-points]`,
    input: `${KIT_ROW} input[data-point-search-input]`,
    submit: `${KIT_ROW} button[data-point-search-submit]`,
    searchError: `${KIT_ROW} [data-point-search-error]`,
    status: `${KIT_ROW} [data-point-list-status]`,
    rows: `${KIT_ROW} [data-point-list] li[data-point-id]`,
    row: (id) => `${KIT_ROW} [data-point-list] li[data-point-id="${id}"]`,
    select: (id) => `${KIT_ROW} button[data-point-select="${id}"]`,
    mapToggle: `${KIT_ROW} button[data-point-map-toggle]`,
    map: `${KIT_ROW} [data-point-map]`,
    mapCanvas: `${KIT_ROW} [data-point-map-canvas]`,
    mapRoot: `${KIT_ROW} [data-sample-map]`,
    marker: (id) => `${KIT_ROW} button[data-sample-map-marker="${id}"]`,
    markers: `${KIT_ROW} button[data-sample-map-marker]`,
    card: `${KIT_ROW} [data-pickup-points-card]`,
    change: `${KIT_ROW} [data-pickup-points-card] button[data-point-change]`,
    failed: `[data-shipping-extension-failed="${KIT.entryId}"]`,
};
const PHRASES = {
    loadFailed: 'This delivery option could not be loaded.',
    retry: /retry|try again/i,
};
// The sample module's master switch also turns on its generic checkout extension: a required confirmation box.
const SAMPLE_CONFIRMATION = 'sample-checkout-confirmation input[data-sample-confirmation]';
const ALTERNATIVE_RATE = { carrier: 'flatrate', method: 'flatrate' };
const PAYMENT_CODE = 'checkmo';
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };
const PRODUCTS = { guest: '/fusion-backpack.html', customer: '/push-it-messenger-bag.html', failure: '/joust-duffle-bag.html' };
const MICHIGAN = { firstname: 'Locker', lastname: 'Checker', country: 'US', street: '1 Locker Street', postcode: '49628', city: 'Calder', region: 'Michigan', telephone: '5552293326' };
const FIXTURE = 'sample-locker-order.php';

// ---------------------------------------------------------------- run setup
const PARTS = ['guest', 'customer', 'load-failure', 'kit-guest', 'kit-customer', 'kit-hostile', 'kit-map'];
const h = await createHarness({ usage: `<baseUrl> <slotDir> [--only ${PARTS.join(',')}] [--shots dir]`, parts: PARTS });
const { base, u, check, expectEqual, sql, quote } = h;
requireDevModules(h.slotDir, DEV_MODULES);
const RUN = Date.now();
const FIXTURE_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', FIXTURE);
const orders = [];
// Observed facts that are not judged here: printed as NOTE lines and listed in the summary.
const notes = [];
const note = (who, fact, detail) => {
    const line = `${who}: ${fact}${detail === undefined ? '' : ` -- ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`;
    notes.push(line.slice(0, 1200));
    console.log(`NOTE       ${line.slice(0, 600)}`);
};

// Runs in every page: the first moment the locker rate radio is checked (Lit sets the property, not the attribute).
const PROBE_INTERVAL_MS = 25;
function lockerProbe([radio, interval]) {
    window.__e2eLockerCheckedAt = null;
    const timer = setInterval(() => {
        if (document.querySelector(radio)?.checked) { window.__e2eLockerCheckedAt = Date.now(); clearInterval(timer); }
    }, interval);
}
// `settled()` waits for the store's own requests only: the wallet frames of the checkout never report the end of theirs.
const journey = (options = {}) => h.newJourney({ ...options, storeRequestsOnly: true, initScripts: [{ content: `(${lockerProbe})(${JSON.stringify([SEL.shippingRadio(LOCKER.carrier, LOCKER.method), PROBE_INTERVAL_MS])})` }] });

// ---------------------------------------------------------------- checkout helpers
async function addToCart(page, productPath) {
    await page.goto(base + u(productPath), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#product_addtocart_form button[type="submit"]', { timeout: 30000 });
    await page.waitForFunction(() => window.htmx !== undefined && document.querySelector('#product_addtocart_form input[name="form_key"]')?.value, null, { timeout: 30000 }).catch(() => {});
    const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 40000 }).catch(() => null),
        page.click('#product_addtocart_form button[type="submit"]'),
    ]);
    if (response === null || response.status() >= 400) throw new Error(`add to cart failed for ${productPath} (${response?.status() ?? 'no answer'})`);
}
async function login(page) {
    await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
    await page.fill('#email', CUSTOMER.email);
    await page.fill('#pass', CUSTOMER.password);
    await page.click('#login-form button[type="submit"]');
    await page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 30000 }).catch(() => {});
    if (page.url().includes('/login')) throw new Error(`login failed for ${CUSTOMER.email} (is the customer_login reCAPTCHA relaxed for this run?)`);
}
async function openCheckout(j) {
    await j.page.goto(base + '/checkout/', { waitUntil: 'load' });
    await j.page.waitForSelector('checkout-app', { timeout: 40000 });
    await j.page.waitForSelector(SEL.placeOrder, { timeout: 20000 });
}
async function fillAddress(page, mode, address) {
    const id = (name) => SEL.field(mode, name);
    await page.fill(id('firstname'), address.firstname);
    await page.fill(id('lastname'), address.lastname);
    await page.selectOption(id('country_id'), address.country);
    await page.fill(id('street_0'), address.street);
    await page.fill(id('postcode'), address.postcode);
    await page.fill(id('city'), address.city);
    if (await page.locator(`select${id('region_id')}`).count()) await page.selectOption(id('region_id'), { label: address.region });
    else if (await page.locator(id('region')).count()) await page.fill(id('region'), address.region);
    await page.fill(id('telephone'), address.telephone);
    await page.locator(id('telephone')).blur();
}
const waitForRates = (page, timeout = 40000) => page.waitForFunction(([ready, checked]) => document.querySelector(ready) !== null && document.querySelector(checked) !== null,
    [SEL.ratesReady, SEL.checkedRate], { timeout }).then(() => true, () => false);
const gateOpen = (page) => page.evaluate((sel) => {
    const button = document.querySelector(sel);
    return button !== null && button.getAttribute('aria-disabled') !== 'true' && !button.disabled;
}, SEL.placeOrder);
const waitForGate = (page, open = true, timeout = 30000) => page.waitForFunction(([sel, wanted]) => {
    const button = document.querySelector(sel);
    return button !== null && (button.getAttribute('aria-disabled') !== 'true' && !button.disabled) === wanted;
}, [SEL.placeOrder, open], { timeout }).then(() => true, () => false);
const text = (page, selector) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, selector);
const visibleErrors = (page) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '), SEL.errors);
const hyperionConfig = (page) => page.evaluate((s) => JSON.parse(document.querySelector(s)?.textContent ?? '{}').hyperion ?? null, SEL.config);
const shippingRequests = (j, mark) => j.bodiesSince(mark).filter((b) => /\/shipping-information(\?|$)/.test(b.url) && b.body);
/** The locker key of a recorded shipping-information request (undefined when absent). */
const lockerKeyOf = (request) => request?.body?.addressInformation?.shipping_address?.extension_attributes?.[LOCKER.attribute];
const lastOrder = (email) => {
    const row = sql(`select entity_id, increment_id, ifnull(shipping_method, '') from sales_order where customer_email = ${quote(email)} order by entity_id desc limit 1`);
    if (row === '') return null;
    const [id, increment, method] = row.split('\t');
    return { id: Number(id), increment, method };
};
/** The active quote behind the journey's REST calls (masked id for a guest, the customer's active quote otherwise). */
function quoteIdOf(j) {
    const masked = [...j.bodies].reverse().map((b) => b.url.match(/\/guest-carts\/([^/?]+)/)?.[1]).find(Boolean);
    if (masked) return sql(`select quote_id from quote_id_mask where masked_id = ${quote(masked)}`);
    return sql(`select q.entity_id from quote q join customer_entity c on c.entity_id = q.customer_id where c.email = ${quote(CUSTOMER.email)} and q.is_active = 1 order by q.entity_id desc limit 1`);
}
function storedLockerOnQuote(j) {
    try {
        const quoteId = quoteIdOf(j);
        return { quoteId, value: quoteId === '' ? null : sql(`select ifnull(${LOCKER.attribute}, '') from quote_address where quote_id = ${Number(quoteId)} and address_type = 'shipping'`) };
    } catch (e) {
        return { quoteId: null, value: null, error: String(e.message).split('\n')[0].slice(0, 160) };
    }
}
function storedLockerOnOrder(order) {
    if (existsSync(FIXTURE_FILE)) {
        h.copyToPhp(FIXTURE_FILE);
        const out = h.compose('php-fpm', `cd /var/www/html && php /tmp/${FIXTURE} ${quote(order.increment)}`, 'www-data');
        return { source: FIXTURE, value: out.trim().split('\n').pop()?.trim() ?? '' };
    }
    return { source: 'sales_order_address', value: sql(`select ifnull(${LOCKER.attribute}, '') from sales_order_address where parent_id = ${order.id} and address_type = 'shipping'`) };
}
/** Reads the editor state: is the typed shipping address still editable, and is billing forced separate? */
const addressState = (page) => page.evaluate(([street, same, billingFirst]) => {
    const input = document.querySelector(street);
    const editable = input !== null && !input.readOnly && !input.disabled && input.closest('[inert], [aria-readonly="true"]') === null && input.getClientRects().length > 0;
    const box = document.querySelector(same);
    return {
        streetEditable: editable,
        streetValue: input?.value ?? null,
        sameAsShippingOffered: box !== null && box.getClientRects().length > 0,
        billingFormShown: document.querySelector(billingFirst)?.getClientRects().length > 0,
        savedCardChecked: document.querySelector('input[name="saved-shipping-address"]:checked') !== null,
    };
}, [SEL.field('shipping', 'street_0'), SEL.sameAsShipping, SEL.field('billing', 'firstname')]);
const pickerValue = (page) => page.evaluate((tag) => {
    const el = document.querySelector(tag);
    return el ? { connected: el.isConnected, value: el.value ?? null, defined: customElements.get(tag) !== undefined } : null;
}, LOCKER.tag);

const checkedPayment = (page) => page.evaluate(() => document.querySelector('payment-method-row input:checked')?.id ?? 'none');
/** Check / Money order: a method that leaves Place Order to the checkout (a wallet would replace the button). */
async function selectPayment(j) {
    await j.page.waitForSelector(SEL.payment(PAYMENT_CODE), { timeout: 15000 }).catch(() => {});
    await j.page.check(SEL.payment(PAYMENT_CODE)).catch(() => {});
    await j.settled(1200);
}
async function selectRate(j, carrier, method) {
    await j.page.waitForSelector(SEL.shippingRadio(carrier, method), { timeout: 40000 });
    await j.page.check(SEL.shippingRadio(carrier, method));
    await j.settled(1200);
}

/** Search and pick the first point; answers the point's id as the points endpoint gave it. */
async function pickFirstPoint(j) {
    const { page } = j;
    const search = page.locator(SEL.pickerSearch).first();
    const [answer] = await Promise.all([
        page.waitForResponse((r) => r.url().includes(LOCKER.pointsRoute), { timeout: 20000 }).catch(() => null),
        (async () => { await search.fill(LOCKER.searchQuery); await page.locator(SEL.pickerSubmit).first().click(); })(),
    ]);
    let points = null;
    try { points = answer ? await answer.json() : null; } catch { /* not JSON */ }
    const list = Array.isArray(points) ? points : (points?.points ?? points?.items ?? []);
    check(`the search asks ${LOCKER.pointsRoute} and lists points`, answer !== null && answer.status() === 200 && list.length > 0,
        answer ? `HTTP ${answer.status()}, ${list.length} points: ${JSON.stringify(list).slice(0, 200)}` : 'no request to the points endpoint');
    const result = page.locator(SEL.pickerResult).first();
    await result.waitFor({ timeout: 10000 }).catch(() => {});
    const resultId = await result.getAttribute('data-sample-locker-point').catch(() => null);
    const mark = j.mark();
    await result.click().catch(() => {});
    await j.settled(1500);
    const first = list[0] ?? {};
    return { id: resultId ?? String(first.id ?? first.locker_id ?? ''), label: String(first.name ?? first.label ?? first.title ?? ''), mark };
}

/** The whole locker journey on an open checkout whose shipping address is complete and whose rates are listed. */
async function lockerJourney(j, who, email, fillBilling) {
    const { page } = j;
    const typedStreet = await page.evaluate((sel) => document.querySelector(sel)?.value ?? null, SEL.field('shipping', 'street_0'));
    const config = await hyperionConfig(page);
    const entry = (config?.shippingExtensions ?? []).find((e) => e.tag === LOCKER.tag);
    check(`${who}: the checkout config carries the locker entry (match ${LOCKER.carrier}, slot below-method, required)`,
        entry !== undefined && entry.id === LOCKER.entryId && entry.match?.carrier === LOCKER.carrier && entry.slot === 'below-method' && entry.required === true,
        JSON.stringify(entry ?? (config?.shippingExtensions ?? null)).slice(0, 300));
    check(`${who}: the locker rate is offered`, await page.locator(SEL.shippingRadio(LOCKER.carrier, LOCKER.method)).count() === 1,
        await page.evaluate(() => [...document.querySelectorAll('shipping-method-row input[type="radio"]')].map((i) => i.id).join(', ')));
    // The run keeps the kit method of the same carrier on: the module's own element must work beside it.
    check(`${who}: the kit method of the same carrier is offered beside it, with an entry of its own`,
        await page.locator(SEL.shippingRadio(KIT.carrier, KIT.method)).count() === 1 && (config?.shippingExtensions ?? []).some((e) => e?.id === KIT.entryId && e.kit === KIT.kit),
        (config?.shippingExtensions ?? []).map((e) => `${e?.id}: ${JSON.stringify(e?.match)}`).join('; '));
    // The checkout may preselect the locker rate itself (the cheapest one): the module must wait for that moment.
    const selectedAt = await page.evaluate(() => window.__e2eLockerCheckedAt ?? null);
    const moduleRequests = j.requests.filter((r) => entry?.moduleUrl && r.url.startsWith(entry.moduleUrl.split('?')[0]));
    check(`${who}: the picker module is not requested before its method is selected`,
        moduleRequests.every((r) => selectedAt !== null && r.at >= selectedAt - PROBE_INTERVAL_MS),
        `module requests at ${moduleRequests.map((r) => r.at).join(', ') || 'none'}, locker rate checked at ${selectedAt ?? 'not yet'}`);

    await selectRate(j, LOCKER.carrier, LOCKER.method);
    await j.settled(1500);
    // Selectable rows only: in developer mode the list also carries disabled diagnostic rows of unsupported methods.
    // The rate's save is held until a point is picked (the carrier refuses the rate without one), so the payment step
    // shows what it shows for any shopper whose shipping method is not confirmed yet: the methods the quote already
    // knew, or, on a new quote, the "select a shipping method" line. No error either way.
    const beforePick = await page.evaluate(() => ({
        payments: [...document.querySelectorAll('payment-method-row input[id^="hc-pay-"]')].filter((i) => i.closest('[data-payment-unsupported]') === null).length,
        waiting: document.querySelector('[data-payment-methods-waiting]') !== null,
        none: document.querySelector('[data-payment-methods-none]') !== null,
    }));
    check(`${who}: selecting the locker rate before a point is picked shows no error and the payment step waits for the shipping method`,
        (await visibleErrors(page)) === '' && !beforePick.none && (beforePick.payments > 0 || beforePick.waiting),
        `errors: ${await visibleErrors(page) || 'none'}; ${JSON.stringify(beforePick)}`);
    await selectPayment(j);
    const picker = page.locator(`${SEL.shippingRow(LOCKER.carrier, LOCKER.method)} ${SEL.picker}`);
    await picker.first().waitFor({ timeout: 20000 }).catch(() => {});
    check(`${who}: selecting the locker method shows the picker inside the selected row`, await picker.count() === 1,
        `${await page.locator(SEL.picker).count()} pickers on the page, ${await picker.count()} inside the locker row`);
    const state = await pickerValue(page);
    check(`${who}: the picker element is defined and received its value property (null before a pick)`, state?.defined === true && (state.value === null || typeof state.value === 'object'), JSON.stringify(state));

    check(`${who}: Place Order is blocked while no point is picked`, !(await gateOpen(page)));
    await page.locator(SEL.placeOrder).click({ force: true }).catch(() => {});
    await page.waitForSelector(SEL.placeOrderHint, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(500);
    const hint = await text(page, SEL.placeOrderHint);
    const focused = await page.evaluate(deepActiveElementDescription);
    const button = await page.evaluate((sel) => { const b = document.querySelector(sel); return b ? { ariaDisabled: b.getAttribute('aria-disabled'), disabled: b.disabled } : null; }, SEL.placeOrder);
    check(`${who}: an early Place Order gives the extension's message "${LOCKER.invalidMessage}"`, String(hint).includes(LOCKER.invalidMessage),
        `hint: ${hint}; button ${JSON.stringify(button)}; payment ${await checkedPayment(page)}; errors ${await visibleErrors(page)}`);
    if (!String(hint).includes(LOCKER.invalidMessage)) await h.shot(page, `locker-early-press-${who}`);
    check(`${who}: validate() of the picker puts the focus on its search field`, focused !== null && (focused.host === LOCKER.tag || (await page.locator(`${SEL.picker} :focus`).count()) > 0)
        && ['search', 'text', ''].includes(focused.type) && focused.tag === 'input', JSON.stringify(focused));
    check(`${who}: no order request left while the gate was closed`, !j.bodies.some((b) => /\/payment-information(\?|$)/.test(b.url)));

    const point = await pickFirstPoint(j);
    const afterPick = shippingRequests(j, point.mark);
    const sent = afterPick.map(lockerKeyOf).filter((v) => v !== undefined);
    check(`${who}: the shipping-information request after the pick carries shipping_address.extension_attributes.${LOCKER.attribute}`,
        sent.length > 0 && String(sent[sent.length - 1]) === String(point.id),
        `picked ${point.id}; requests ${afterPick.length}, values ${JSON.stringify(sent)}; last body ${JSON.stringify(afterPick.at(-1)?.body?.addressInformation?.shipping_address ?? null).slice(0, 220)}`);
    const summary = await text(page, SEL.summaryTotals);
    check(`${who}: the summary names the picked point`, summary !== null && point.label !== '' && summary.includes(point.label), `point "${point.label}", summary: ${String(summary).slice(0, 200)}`);
    const editor = await addressState(page);
    check(`${who}: the typed shipping address is read only while a point is picked`, editor.streetEditable === false, JSON.stringify(editor));
    check(`${who}: the billing address is forced separate (no "same as shipping" box)`, editor.sameAsShippingOffered === false, JSON.stringify(editor));
    if (fillBilling && editor.billingFormShown) await fillAddress(page, 'billing', MICHIGAN);
    await j.settled(1500);
    const stored = storedLockerOnQuote(j);
    expectEqual(`${who}: the quote's shipping address stores the picked point (${LOCKER.attribute}, quote ${stored.quoteId})`, stored.error ?? stored.value, String(point.id));

    // A reload restores the pick from the server value.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector(SEL.placeOrder, { timeout: 30000 });
    await page.waitForFunction((tag) => document.querySelector(tag)?.value != null, LOCKER.tag, { timeout: 25000 }).catch(() => {});
    const restored = await pickerValue(page);
    expectEqual(`${who}: after a reload the picker gets the point back through value.address`, restored?.value?.address?.[LOCKER.attribute] ?? null, point.id);
    const summaryAfterReload = await text(page, SEL.summaryTotals);
    check(`${who}: after a reload the summary still names the point`, point.label !== '' && String(summaryAfterReload).includes(point.label), String(summaryAfterReload).slice(0, 200));

    // Another method: the key leaves the next request and the address comes back.
    // The reloaded page saves the restored address once more (still with the point): let it finish first.
    await j.settled(1500);
    const mark = j.mark();
    await selectRate(j, ALTERNATIVE_RATE.carrier, ALTERNATIVE_RATE.method);
    await j.settled(1800);
    const switched = shippingRequests(j, mark);
    check(`${who}: switching to ${ALTERNATIVE_RATE.carrier} sends shipping-information without the locker key`,
        switched.length > 0 && switched.every((b) => lockerKeyOf(b) === undefined),
        `${switched.length} requests; extension_attributes ${JSON.stringify(switched.map((b) => b.body?.addressInformation?.shipping_address?.extension_attributes ?? null))}`);
    const given = await addressState(page);
    check(`${who}: switching away gives the address editor back with the typed or the saved address`, typedStreet === null ? (given.savedCardChecked === true || (given.streetEditable === true && String(given.streetValue ?? '').trim() !== '')) : (given.streetEditable === true && given.streetValue === typedStreet), `typed ${typedStreet}; ${JSON.stringify(given)}`);
    check(`${who}: switching away offers "same as shipping" again`, given.sameAsShippingOffered === true, JSON.stringify(given));
    check(`${who}: the picker is gone with its method`, await page.locator(SEL.picker).count() === 0);

    // Back to the locker: the point picked before is offered again and counts as complete.
    await selectRate(j, LOCKER.carrier, LOCKER.method);
    await page.locator(SEL.picker).first().waitFor({ timeout: 20000 }).catch(() => {});
    await selectPayment(j);
    await page.locator(SAMPLE_CONFIRMATION).first().check().catch(() => {});
    const billing = await addressState(page);
    if (fillBilling && billing.billingFormShown) await fillAddress(page, 'billing', MICHIGAN);
    await j.settled(1500);
    const value = await pickerValue(page);
    let finalId = value?.value?.address?.[LOCKER.attribute] ?? null;
    const reopened = await waitForGate(page, true, 10000);
    let reopenHint = null;
    if (!reopened) {
        await page.locator(SEL.placeOrder).click({ force: true }).catch(() => {});
        await page.waitForSelector(SEL.placeOrderHint, { timeout: 10000 }).catch(() => {});
        reopenHint = await text(page, SEL.placeOrderHint);
    }
    check(`${who}: switching back to the locker rate restores the picked point and lets the order through`, finalId === String(point.id) && reopened,
        `picker value ${JSON.stringify(value?.value ?? null)}; read only editor ${!(await addressState(page)).streetEditable}; hint after a press: ${reopenHint}`);
    if (!reopened) {
        // Pick again so the rest of the journey (order, stored id) is still verified.
        finalId = (await pickFirstPoint(j)).id;
        if (fillBilling && (await addressState(page)).billingFormShown) await fillAddress(page, 'billing', MICHIGAN);
        await j.settled(1200);
    }
    const usable = await waitForGate(page);
    check(`${who}: Place Order usable with a point picked and a billing address`, usable, `${await text(page, SEL.placeOrderHint)} ${await visibleErrors(page)} payment ${await checkedPayment(page)}`);
    if (!usable) { await h.shot(page, `locker-gate-${who}`); return; }
    const before = lastOrder(email)?.id ?? 0;
    await page.locator(SEL.placeOrder).click();
    await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
    const order = lastOrder(email);
    const placed = page.url().includes('/checkout/onepage/success') && order !== null && order.id > before;
    check(`${who}: order placed with the locker method`, placed && order.method === `${LOCKER.carrier}_${LOCKER.method}`,
        placed ? `order ${order.increment}, ${order.method}` : `${page.url().replace(base, '')} ${await visibleErrors(page)}`);
    if (!placed) { await h.shot(page, `locker-order-failed-${who}`); return; }
    orders.push(`${order.increment} (${who}, ${email})`);
    const onOrder = storedLockerOnOrder(order);
    expectEqual(`${who}: the order's shipping address stores the locker id (read through ${onOrder.source})`, onOrder.value, String(finalId));
}

// ---------------------------------------------------------------- the pickup-points kit
const SHIPPING_INFO = /\/shipping-information(\?|$)/;
// The kit's own chunk, named from the committed build manifest (the hash matched by its shape).
const KIT_CHUNK = builtChunkPatterns({ kit: KIT_SOURCES[KIT.kit] }).kit ?? /\/pickup-points-[A-Za-z0-9_-]{8}\.js(\?|$)/;
const shortUrl = (url) => String(url).replace(base, '').split('?')[0].replace(/^\/static\/(version[^/]+\/)?frontend\/[^/]+\/[^/]+\/[^/]+\//, '');
/** The queries of the kit's endpoint requested since `since` (a time). */
const endpointQueries = (j, since) => j.requests.filter((r) => r.at >= since && r.url.includes(KIT.route))
    .map((r) => Object.fromEntries(new URL(r.url).searchParams));
/** The masked cart id a guest journey used on REST; null for a customer. */
const maskedIdOf = (j) => [...j.requests].reverse().map((r) => r.url.match(/\/guest-carts\/([^/?]+)/)?.[1]).find(Boolean) ?? null;
/** The text of every surface that tells the shopper about a failure. */
const failureText = (page) => page.evaluate(() => [...document.querySelectorAll('[data-error-banner], hc-section-status [data-section-status], [data-place-order-hint], [role="alert"], .hc-field-message')]
    .map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '));
const sectionStatus = (page) => page.evaluate(() => [...document.querySelectorAll('hc-section-status [data-section-status]')]
    .map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '));

const ESTIMATE = /\/estimate-shipping-methods(\?|$)/;
/** A journey that also keeps the status and the body of every answer of the kit's endpoint, of the rates estimate and of shipping-information. */
async function kitJourneyOf() {
    const j = await journey();
    j.answers = [];
    j.page.on('response', (r) => {
        const url = r.url();
        if (!url.includes(KIT.route) && !SHIPPING_INFO.test(url) && !ESTIMATE.test(url)) return;
        const entry = { url, status: r.status(), at: Date.now(), body: null };
        j.answers.push(entry);
        r.text().then((body) => { entry.body = body; }, () => {});
    });
    return j;
}
const answersSince = (j, since, pattern) => j.answers.filter((a) => a.at >= since && pattern.test(a.url));
/** The name the endpoint answered for a point in this journey; null when no answer listed it. */
function answeredName(j, id) {
    for (const answer of [...j.answers].reverse()) {
        if (!answer.url.includes(KIT.route) || answer.body === null) continue;
        try {
            const found = JSON.parse(answer.body)?.points?.find((p) => p?.id === id);
            if (typeof found?.name === 'string') return found.name;
        } catch { /* not JSON */ }
    }
    return null;
}

const kitRows = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((li) => li.getAttribute('data-point-id')), KIT_SEL.rows);
/** Resolves once the kit is idle with a list or a status sentence. */
const waitForKitList = (page, timeout = 20000) => page.waitForFunction(([root, rows, status]) => {
    const kit = document.querySelector(root);
    if (kit === null || kit.querySelector('[data-point-search]')?.getAttribute('aria-busy') === 'true') return false;
    return document.querySelectorAll(rows).length > 0 || (document.querySelector(status)?.textContent.trim() ?? '') !== '';
}, [KIT_SEL.root, KIT_SEL.rows, KIT_SEL.status], { timeout }).then(() => true, () => false);
const kitCard = (page) => page.evaluate((sel) => {
    const card = document.querySelector(sel);
    if (card === null) return null;
    const read = (s) => card.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
    return {
        heading: read('[data-point-card-heading]'),
        name: card.querySelector('[data-point-name]')?.textContent ?? null,
        address: read('[data-point-address]'),
        hours: read('[data-point-hours]'),
        phone: read('[data-point-phone]'),
        change: card.querySelector('button[data-point-change]') !== null,
    };
}, KIT_SEL.card);

/**
 * Types a term into the kit's search field and presses Search; answers the endpoint's answer and the rows listed then.
 * The kit keeps the answers of the page: a term it already asked for is listed without a request (`status` null).
 */
async function kitSearch(j, term) {
    const { page } = j;
    const since = Date.now();
    const answered = page.waitForResponse((r) => r.url().includes(KIT.route) && new URL(r.url()).searchParams.get('q') === term, { timeout: 15000 }).catch(() => null);
    await page.locator(KIT_SEL.input).fill(term);
    await page.locator(KIT_SEL.submit).click();
    // The request leaves in the task of the press, so two frames later it is either known or not coming.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const asked = endpointQueries(j, since).some((query) => query.q === term);
    const answer = asked ? await answered : null;
    let json = null;
    try { json = answer ? await answer.json() : null; } catch { /* not JSON */ }
    await waitForKitList(page);
    // The journey reads the body of an answer in its own listener: wait until it holds the body of
    // this answer, which later reads of the answered names rely on.
    const recorded = () => (j.answers ?? []).some((a) => a.at >= since && a.url.includes(KIT.route)
        && new URL(a.url).searchParams.get('q') === term && a.body !== null);
    for (let waited = 0; answer && j.answers && !recorded() && waited < 5000; waited += 50) await page.waitForTimeout(50);
    // `captured` says whether the journey holds the body of this answer (null: the journey records none).
    return { status: answer?.status() ?? null, json, rows: await kitRows(page), queries: endpointQueries(j, since), captured: j.answers ? recorded() : null };
}

/** Presses the Select button of a point and waits for the card and the saves it causes. */
async function kitChoose(j, id) {
    const since = Date.now();
    const mark = j.mark();
    await j.page.locator(KIT_SEL.select(id)).click({ timeout: 10000 }).catch(() => {});
    await j.page.locator(KIT_SEL.card).waitFor({ timeout: 10000 }).catch(() => {});
    await j.settled(1500);
    return { since, mark };
}

/** Presses the Place Order button at the center of its box (a click on an aria-disabled button would wait). */
async function pressPlaceOrder(page) {
    const button = page.locator(SEL.placeOrder);
    await button.scrollIntoViewIfNeeded().catch(() => {});
    const box = await button.boundingBox().catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** The parts of a shipping-information body the kit decides. */
function shippingBodyFacts(body) {
    const info = body?.addressInformation ?? {};
    const address = info.shipping_address ?? {};
    return {
        carrier: info.shipping_carrier_code, method: info.shipping_method_code, key: address.extension_attributes?.[KIT.attribute],
        street: address.street, city: address.city, postcode: address.postcode, country_id: address.country_id,
        region: address.region, region_id: address.region_id, company: address.company,
        firstname: address.firstname, lastname: address.lastname, telephone: address.telephone,
    };
}
/** What differs from the request expected for point `id` and the shopper's `contact`. */
function pointRequestMismatches(facts, id, contact) {
    const point = POINTS[id];
    const wanted = {
        carrier: KIT.carrier, method: KIT.method, key: id, street: [point.street], city: POINT_CITY, postcode: point.postcode,
        country_id: POINT_COUNTRY, region: POINT_REGION.name, company: point.name,
        firstname: contact.firstname, lastname: contact.lastname, telephone: contact.telephone,
    };
    const out = Object.entries(wanted).filter(([key, value]) => JSON.stringify(facts[key]) !== JSON.stringify(value))
        .map(([key, value]) => `${key} ${JSON.stringify(facts[key])} instead of ${JSON.stringify(value)}`);
    if (Number(facts.region_id) !== POINT_REGION.id) out.push(`region_id ${JSON.stringify(facts.region_id)} instead of ${POINT_REGION.id}`);
    return out;
}

/** The name, telephone, postcode and first street line of the sample customer's default shipping address. */
function customerContact() {
    const row = sql(`select a.firstname, a.lastname, a.telephone, a.postcode, substring_index(a.street, '\\n', 1) from customer_entity c join customer_address_entity a on a.entity_id = c.default_shipping where c.email = ${quote(CUSTOMER.email)}`);
    const [firstname = '', lastname = '', telephone = '', postcode = '', street = ''] = row.split('\t');
    return { firstname, lastname, telephone, postcode, street };
}

/** The street (lines joined by " / "), city and postcode of the sample customer's default billing address. */
function customerBilling() {
    const row = sql(`select replace(a.street, '\\n', ' / '), a.city, a.postcode from customer_entity c join customer_address_entity a on a.entity_id = c.default_billing where c.email = ${quote(CUSTOMER.email)}`);
    const [street = '', city = '', postcode = ''] = row.split('\t');
    return { street, city, postcode };
}

/** The sample customer's address book, one line per address in id order. */
const addressBook = () => sql(`select concat_ws(' | ', a.entity_id, a.firstname, a.lastname, ifnull(a.company, ''), replace(a.street, '\\n', ' / '), a.city, a.postcode, ifnull(a.region, ''), a.telephone) from customer_address_entity a join customer_entity c on c.entity_id = a.parent_id where c.email = ${quote(CUSTOMER.email)} order by a.entity_id`);

/** The billing and shipping addresses of an order, keyed by type (street lines joined by " / "). */
function orderAddresses(order) {
    const out = {};
    const rows = sql(`select address_type, ifnull(company, ''), replace(street, '\\n', ' / '), city, postcode, firstname, lastname from sales_order_address where parent_id = ${order.id}`);
    for (const line of rows.split('\n').filter(Boolean)) {
        const [type, company, street, city, postcode, firstname, lastname] = line.split('\t');
        out[type] = { company, street, city, postcode, firstname, lastname };
    }
    return out;
}

/**
 * Lines a customer part adds to the sample customer's cart and does not order are removed at the end of the
 * part: every line of the active quote newer than the newest line before the part.
 */
function guardCustomerCart(label) {
    const newest = Number(sql('select ifnull(max(item_id), 0) from quote_item')) || 0;
    h.onCleanup(`${label}: lines the part left in the cart of ${CUSTOMER.email}`, () => {
        const quoteId = Number(sql(`select q.entity_id from quote q join customer_entity c on c.entity_id = q.customer_id where c.email = ${quote(CUSTOMER.email)} and q.is_active = 1 order by q.entity_id desc limit 1`)) || 0;
        if (quoteId === 0) return;
        const left = Number(sql(`select count(*) from quote_item where quote_id = ${quoteId} and item_id > ${newest}`)) || 0;
        if (left === 0) return;
        sql(`delete from quote_item where quote_id = ${quoteId} and item_id > ${newest}; update quote set trigger_recollect = 1 where entity_id = ${quoteId}`);
        console.log(`removed ${left} cart line(s) of quote ${quoteId} that the part added`);
    });
}

/** The kit entry of the page and what of it differs from the sample module's registration. */
function kitEntryProblems(config) {
    const list = config?.shippingExtensions ?? [];
    const entry = list.find((e) => e?.id === KIT.entryId);
    const problems = [];
    if (!entry) return { entry: null, problems: [`no entry ${KIT.entryId} among ${list.map((e) => e?.id).join(', ')}`] };
    for (const [key, value] of Object.entries({ kit: KIT.kit, tag: null, moduleUrl: null, slot: 'below-method', required: true })) {
        if ((entry[key] ?? null) !== value) problems.push(`${key} ${JSON.stringify(entry[key])}`);
    }
    if (entry.match?.carrier !== KIT.carrier || entry.match?.method !== KIT.method) problems.push(`match ${JSON.stringify(entry.match)}`);
    const options = entry.options ?? {};
    for (const [key, value] of Object.entries({ endpoint: KIT.endpoint, attribute: KIT.attribute, target: 'address', payload: 'id', overrideAddress: true, separateBilling: true })) {
        if (options[key] !== value) problems.push(`options.${key} ${JSON.stringify(options[key])}`);
    }
    if (JSON.stringify(options.searchBy) !== JSON.stringify(['postcode', 'city'])) problems.push(`options.searchBy ${JSON.stringify(options.searchBy)}`);
    if (Number(options.limit) !== 20) problems.push(`options.limit ${JSON.stringify(options.limit)}`);
    const own = list.find((e) => e?.id === LOCKER.entryId);
    if (own?.tag !== LOCKER.tag || own?.match?.carrier !== LOCKER.carrier || own?.match?.method !== LOCKER.method) {
        problems.push(`the module's own entry: tag ${own?.tag}, match ${JSON.stringify(own?.match ?? null)}`);
    }
    return { entry, problems };
}

// Requests that write to the quote (an order request included); the rates estimate is a read.
const QUOTE_WRITES = /\/(shipping-information|billing-address|payment-information|set-payment-information|selected-payment-method)(\?|$)/;

/**
 * Reloads a checkout whose quote holds the point chosen through override_address and checks the restored page:
 * the card and the summary come back without asking the endpoint, the address step shows the point's address as
 * the read-only card (street and the point's name), not the address form, the "same as shipping" box is not
 * offered, and nothing is written to the quote (the one background read of the rates that follows every reload
 * of a confirmed quote is allowed). With `billing` 'none' (a guest who chose the point before typing a billing
 * address) the billing form must ask for one and hold Place Order.
 */
async function reloadOnPoint(j, who, point, label, billing) {
    const { page } = j;
    const reloadAt = Date.now();
    const mark = j.mark();
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector(SEL.placeOrder, { timeout: 30000 }).catch(() => {});
    await page.locator(KIT_SEL.card).waitFor({ timeout: 25000 }).catch(() => {});
    await j.settled(2000);
    const card = await kitCard(page);
    const asked = endpointQueries(j, reloadAt);
    check(`${who}: ${label} the card of the point is back without a request to the endpoint`,
        card?.name === point.name && String(card?.address).includes(point.street) && asked.length === 0,
        `card ${JSON.stringify(card)}; endpoint requests ${JSON.stringify(asked)}`);
    const summary = await text(page, SEL.summaryLine);
    check(`${who}: ${label} the summary still names the point`, String(summary).includes(point.name), `summary line: ${summary}`);
    const state = await addressState(page);
    const replaced = await text(page, SEL.addressReplaced);
    const company = await page.evaluate((s) => document.querySelector(s)?.value ?? null, SEL.field('shipping', 'company'));
    check(`${who}: ${label} the address step shows the point's address (street and name) as the read-only card, not the address form`,
        replaced !== null && replaced.includes(point.street) && replaced.includes(point.name) && state.streetValue === null,
        JSON.stringify({ replaced, editorStreet: state.streetValue, editorEditable: state.streetEditable, editorCompany: company }));
    check(`${who}: ${label} the "same as shipping" box is not offered`, state.sameAsShippingOffered === false,
        JSON.stringify({ ...state, ticked: await page.evaluate((s) => document.querySelector(s)?.checked ?? null, SEL.sameAsShipping) }));
    const writes = j.bodiesSince(mark).filter((b) => QUOTE_WRITES.test(b.url));
    const estimates = j.requestsSince(mark).filter((r) => ESTIMATE.test(r.url));
    check(`${who}: ${label} nothing is written to the quote and no estimate is sent besides the background read of the rates`,
        writes.length === 0 && estimates.length <= 1,
        `writes ${JSON.stringify(writes.map((b) => ({ url: shortUrl(b.url), ...(SHIPPING_INFO.test(b.url) ? shippingBodyFacts(b.body) : {}) })))}; estimates ${estimates.length}`);
    await selectPayment(j);
    await page.locator(SAMPLE_CONFIRMATION).first().check().catch(() => {});
    await j.settled(1000);
    if (billing === 'none') {
        const after = await addressState(page);
        const empty = await page.evaluate((s) => (document.querySelector(s)?.value ?? '') === '', SEL.field('billing', 'firstname'));
        const closed = !(await gateOpen(page));
        check(`${who}: ${label} the billing form asks for a billing address (shown and empty) and Place Order waits for it`,
            after.billingFormShown === true && empty && closed,
            JSON.stringify({ ...after, billingEmpty: empty, placeOrderClosed: closed, hint: await text(page, SEL.placeOrderHint) }));
    }
}

/** Selects the kit rate on an open checkout whose address is complete and waits for the kit's first list. */
async function selectKitRate(j, who) {
    const { page } = j;
    const radio = SEL.shippingRadio(KIT.carrier, KIT.method);
    await page.waitForSelector(radio, { timeout: 40000 }).catch(() => {});
    if (await page.locator(radio).isChecked().catch(() => false)) {
        note(who, 'the page started on the kit rate (the quote held it), so another rate is selected first');
        await selectRate(j, ALTERNATIVE_RATE.carrier, ALTERNATIVE_RATE.method);
    }
    const since = Date.now();
    const mark = j.mark();
    await page.check(radio).catch(() => {});
    await page.locator(KIT_SEL.root).waitFor({ timeout: 20000 }).catch(() => {});
    await waitForKitList(page);
    await j.settled(1200);
    return { since, mark };
}

/**
 * The kit journey on an open checkout whose shipping address is complete and whose rates are listed. `plan`:
 * `guest`, `contact` (the typed name and telephone), `autoTerm` (the postcode the kit searches by itself),
 * `searchTerm` and `searchExpect` (a search and the ids it lists), `pointId` (the point chosen), `typedStreet`
 * (the first street line of the address the shopper had before the point).
 */
async function kitJourney(j, who, email, plan) {
    const { page } = j;
    const bookBefore = plan.guest ? null : addressBook();
    const { entry, problems } = kitEntryProblems(await hyperionConfig(page));
    check(`${who}: the checkout config carries the kit entry (kit ${KIT.kit}, no tag, no module URL, match ${KIT.carrier} / ${KIT.method}, below the method, required, its options) and the module's own entry matches the locker method only`,
        problems.length === 0, problems.join('; ') || `options.limit ${JSON.stringify(entry?.options?.limit)}, map ${JSON.stringify(entry?.options?.map ?? null)}`);
    const radio = SEL.shippingRadio(KIT.carrier, KIT.method);
    await page.waitForSelector(radio, { timeout: 40000 }).catch(() => {});
    const rowText = await text(page, KIT_ROW);
    check(`${who}: the kit rate is offered (${KIT.price}) next to the locker rate`, await page.locator(radio).count() === 1 && String(rowText).includes(KIT.price)
        && await page.locator(SEL.shippingRadio(LOCKER.carrier, LOCKER.method)).count() === 1, `kit row: ${rowText}`);

    // Selecting the rate: the kit's own chunk, and no carrier JavaScript of the sample module.
    const selected = await selectKitRate(j, who);
    const scripts = j.requestsSince(selected.mark).map((r) => r.url).filter((url) => /\.js(\?|$)/.test(url));
    const kitChunk = scripts.filter((url) => KIT_CHUNK.test(url));
    const carrierJs = scripts.filter((url) => SAMPLE_JS.picker.test(url) || SAMPLE_JS.map.test(url));
    const inRow = await page.locator(KIT_SEL.root).count();
    check(`${who}: selecting the kit rate shows the kit inside its row, loads the kit's own chunk and no JavaScript of the carrier's module`,
        inRow === 1 && kitChunk.length > 0 && carrierJs.length === 0,
        `kit in the row: ${inRow}; scripts requested since the selection: ${scripts.map(shortUrl).join(', ') || 'none'}; failure row: ${await text(page, KIT_SEL.failed)}`);
    const lockerCheckedAt = await page.evaluate(() => window.__e2eLockerCheckedAt ?? null);
    note(who, 'JavaScript of the sample module requested before the kit rate was selected', {
        files: j.requests.filter((r) => r.at < selected.since && r.url.includes(SAMPLE_JS.dir)).map((r) => shortUrl(r.url)),
        lockerRateCheckedBeforeKit: lockerCheckedAt !== null && lockerCheckedAt < selected.since,
        kitChunkBeforeSelection: j.requests.filter((r) => r.at < selected.since && KIT_CHUNK.test(r.url)).map((r) => shortUrl(r.url)),
    });

    // The search the kit runs by itself with the typed postcode.
    const auto = endpointQueries(j, selected.since);
    const autoAnswer = answersSince(j, selected.since, new RegExp(KIT.route))[0];
    const rows = await kitRows(page);
    const first = auto[0] ?? {};
    const wantedCart = plan.guest ? maskedIdOf(j) : '';
    check(`${who}: the kit searches the typed postcode by itself (country, carrier, method, limit and the guest's cart in the query) and lists the five points in order`,
        auto.length >= 1 && first.q === plan.autoTerm && first.country === POINT_COUNTRY && first.carrier === KIT.carrier && first.method === KIT.method
            && first.limit === '20' && (plan.guest ? Boolean(first.cart) && first.cart === wantedCart : first.cart === '')
            && autoAnswer?.status === 200 && JSON.stringify(rows) === JSON.stringify(ALL_POINTS),
        `queries ${JSON.stringify(auto)}; expected q ${plan.autoTerm}, cart ${plan.guest ? wantedCart : '(empty)'}; answer ${autoAnswer?.status ?? 'none'}; rows ${rows.join(', ')}; status "${await text(page, KIT_SEL.status)}"`);

    // Every string of a point is text; the unavailable point cannot be chosen.
    const hostile = await page.evaluate((row) => {
        const li = document.querySelector(row);
        return {
            found: li !== null,
            text: li?.querySelector('[data-point-name]')?.textContent ?? null,
            elements: li ? li.querySelectorAll('img, script').length : null,
            injected: document.querySelectorAll('img[src="x"]').length,
            flag: window.__sampleHostilePoint ?? null,
        };
    }, KIT_SEL.row(HOSTILE_ID));
    const hostileName = answeredName(j, HOSTILE_ID);
    check(`${who}: the point whose name is markup shows that markup as text (no element made of it, no script run)`,
        hostile.found && HOSTILE_MARKUP.test(String(hostileName)) && hostile.text === hostileName && hostile.elements === 0 && hostile.injected === 0 && hostile.flag === null,
        JSON.stringify({ answered: hostileName, ...hostile }));
    const unavailable = await page.evaluate(([button, row]) => ({
        disabled: document.querySelector(button)?.disabled ?? null,
        note: document.querySelector(row)?.querySelector('[data-point-unavailable]')?.textContent.trim() ?? null,
    }), [KIT_SEL.select('HK-103'), KIT_SEL.row('HK-103')]);
    check(`${who}: the unavailable point is listed with its reason and its Select button is disabled`,
        unavailable.disabled === true && unavailable.note === POINTS['HK-103'].unavailableNote, JSON.stringify(unavailable));

    // Required: Place Order waits for a point.
    await selectPayment(j);
    check(`${who}: Place Order is blocked while no point is chosen`, !(await gateOpen(page)), await text(page, SEL.placeOrderHint));
    await pressPlaceOrder(page);
    // The hint renders first, the focus moves to the first missing field one task later: wait for both.
    await page.waitForFunction(([selector, message]) => (document.querySelector(selector)?.textContent ?? '').includes(message)
        && (document.activeElement?.matches('input[data-point-search-input]') ?? false), [SEL.placeOrderHint, KIT.requiredMessage], { timeout: 10000 }).catch(() => {});
    const hint = await text(page, SEL.placeOrderHint);
    const focused = await page.evaluate(() => document.activeElement?.matches('input[data-point-search-input]') ?? false);
    check(`${who}: an early Place Order names "${KIT.requiredMessage}" and puts the focus on the kit's search field`, String(hint).includes(KIT.requiredMessage) && focused,
        `hint: ${hint}; focus on the search field: ${focused}; message under the field: ${await text(page, KIT_SEL.searchError)}`);
    check(`${who}: no order request left while no point was chosen`, !j.bodies.some((b) => /\/payment-information(\?|$)/.test(b.url)));

    // A search of the shopper, then the choice.
    const search = await kitSearch(j, plan.searchTerm);
    check(`${who}: a search for "${plan.searchTerm}" asks the endpoint with that term and lists ${plan.searchExpect.join(', ')}`,
        search.status === 200 && search.queries.some((q) => q.q === plan.searchTerm) && JSON.stringify(search.rows) === JSON.stringify(plan.searchExpect),
        JSON.stringify({ status: search.status, rows: search.rows, queries: search.queries }));
    const point = POINTS[plan.pointId];
    const chosen = await kitChoose(j, plan.pointId);
    const card = await kitCard(page);
    check(`${who}: choosing ${plan.pointId} replaces the list with the card of the point`,
        card !== null && card.heading === KIT.cardHeading && card.name === point.name && String(card.address).includes(point.street) && card.change, JSON.stringify(card));
    const saves = shippingRequests(j, chosen.mark);
    const facts = shippingBodyFacts(saves.at(-1)?.body);
    const mismatches = saves.length ? pointRequestMismatches(facts, plan.pointId, plan.contact) : ['no shipping-information request'];
    const accepted = answersSince(j, chosen.since, SHIPPING_INFO).at(-1);
    check(`${who}: the shipping-information request carries ${KIT.attribute} and the point's address as the shipping address with the typed name and telephone, and the server accepts it`,
        mismatches.length === 0 && accepted?.status === 200,
        `${saves.length} request(s); ${mismatches.join('; ') || 'body as expected'}; answer ${accepted?.status ?? 'none'} ${String(accepted?.body ?? '').slice(0, 160)}`);
    const summary = await text(page, SEL.summaryLine);
    check(`${who}: the order summary names the chosen point`, String(summary).includes(point.name), `summary line: ${summary}`);
    const replaced = await text(page, SEL.addressReplaced);
    const editor = await addressState(page);
    check(`${who}: the address step shows the point's address in place of the typed one`, replaced !== null && replaced.includes(point.street),
        `replaced address: ${replaced}; editor ${JSON.stringify(editor)}`);

    // The billing address is entered on its own.
    await selectPayment(j);
    await page.locator(SAMPLE_CONFIRMATION).first().check().catch(() => {});
    await j.settled(1000);
    check(`${who}: the billing address is entered on its own (no "same as shipping" box)`, editor.sameAsShippingOffered === false, JSON.stringify(editor));
    if (plan.guest) {
        const billingEmpty = await page.evaluate((s) => (document.querySelector(s)?.value ?? '') === '', SEL.field('billing', 'firstname'));
        const closed = !(await gateOpen(page));
        const staleHint = await text(page, SEL.placeOrderHint);
        // The hint keeps what the last press found missing until the next press: press again to read what is missing now.
        await pressPlaceOrder(page);
        // The hint of the earlier press is still there: this press has ended once the hint names something else and the
        // focus left the button the mouse put it on (it goes to the first missing field or to the hint).
        await page.waitForFunction(([hintSelector, buttonSelector, stale]) => {
            const now = (document.querySelector(hintSelector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
            return now !== '' && now !== stale && !(document.activeElement?.matches(buttonSelector) ?? false);
        }, [SEL.placeOrderHint, SEL.placeOrder, staleHint], { timeout: 10000 }).catch(() => {});
        const pressFacts = await page.evaluate(() => ({
            hint: document.querySelector('[data-place-order-hint]')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
            focus: document.activeElement?.id || document.activeElement?.localName || null,
        }));
        check(`${who}: the billing form is shown and Place Order waits for it: a new press names what is missing now`,
            editor.billingFormShown === true && billingEmpty && closed && Boolean(pressFacts.hint) && pressFacts.hint !== staleHint,
            `form shown ${editor.billingFormShown}, empty ${billingEmpty}, Place Order closed ${closed}; hint before a new press "${staleHint}", after it "${pressFacts.hint}", focus ${pressFacts.focus}`);
        // A reload before the billing address is typed: the form must ask for it, the point must not be billed.
        await reloadOnPoint(j, who, point, 'after a reload before a billing address was typed,', 'none');
        await fillAddress(page, 'billing', MICHIGAN);
        await j.settled(1500);
    } else {
        note(who, 'the billing step after the choice', { ...(await addressState(page)), billingAddressCards: await page.locator('input[name^="saved-billing-address"]').count() });
    }
    const open = await waitForGate(page, true, 10000);
    check(`${who}: Place Order opens with a point chosen and a billing address`, open, `${await text(page, SEL.placeOrderHint)} ${await visibleErrors(page)} payment ${await checkedPayment(page)}`);
    const stored = storedLockerOnQuote(j);
    expectEqual(`${who}: the quote's shipping address stores the chosen point (quote ${stored.quoteId})`, stored.error ?? stored.value, plan.pointId);
    if (!plan.guest) await reloadOnPoint(j, who, point, 'after a reload,', 'own');

    // Another method after the reload: the point leaves the next save and the quote, the typed address comes back.
    const switchMark = j.mark();
    await selectRate(j, ALTERNATIVE_RATE.carrier, ALTERNATIVE_RATE.method);
    await j.settled(1800);
    const switched = shippingRequests(j, switchMark);
    const storedAfterSwitch = storedLockerOnQuote(j);
    check(`${who}: switching to ${ALTERNATIVE_RATE.carrier} sends shipping-information without ${KIT.attribute} and clears it from the quote`,
        switched.length > 0 && switched.every((b) => lockerKeyOf(b) === undefined) && storedAfterSwitch.value === '',
        `${switched.length} request(s), extension_attributes ${JSON.stringify(switched.map((b) => b.body?.addressInformation?.shipping_address?.extension_attributes ?? null))}; quote column ${JSON.stringify(storedAfterSwitch.error ?? storedAfterSwitch.value)}`);
    const given = await addressState(page);
    const givenReplaced = await text(page, SEL.addressReplaced);
    const lastSent = switched.at(-1)?.body?.addressInformation?.shipping_address ?? {};
    const editorBack = plan.guest ? given.streetEditable === true && given.streetValue === plan.typedStreet : given.savedCardChecked === true;
    check(`${who}: switching to ${ALTERNATIVE_RATE.carrier} after the reload brings the typed address back (in the address step and in the last save, without the point's name)`,
        editorBack && givenReplaced === null && lastSent.street?.[0] === plan.typedStreet && (lastSent.company ?? '') !== point.name,
        JSON.stringify({ ...given, replacedAddress: givenReplaced, typedStreet: plan.typedStreet,
            streetSent: switched.map((b) => b.body?.addressInformation?.shipping_address?.street ?? null),
            companySent: switched.map((b) => b.body?.addressInformation?.shipping_address?.company ?? null) }));

    // Back to the kit rate: the card of the point returns.
    await selectRate(j, KIT.carrier, KIT.method);
    await page.locator(`${KIT_SEL.card}, ${KIT_SEL.root}`).first().waitFor({ timeout: 20000 }).catch(() => {});
    await j.settled(1500);
    const cardBack = await kitCard(page);
    check(`${who}: back on the kit rate the card of the chosen point is shown again`, cardBack?.name === point.name,
        cardBack ? `the card of ${cardBack.name}` : `the list (${(await kitRows(page)).join(', ')})`);
    if (cardBack?.name !== point.name) {
        await waitForKitList(page);
        if (await page.locator(KIT_SEL.select(plan.pointId)).count() === 0) await kitSearch(j, plan.searchTerm);
        await kitChoose(j, plan.pointId);
    }
    await selectPayment(j);
    await page.locator(SAMPLE_CONFIRMATION).first().check().catch(() => {});
    const billing = await addressState(page);
    if (plan.guest && billing.billingFormShown && await page.evaluate((s) => (document.querySelector(s)?.value ?? '') === '', SEL.field('billing', 'firstname'))) {
        await fillAddress(page, 'billing', MICHIGAN);
    }
    await j.settled(1500);

    // The order is placed from a reloaded page.
    await reloadOnPoint(j, who, point, 'after a second reload,', 'own');
    const usable = await waitForGate(page);
    check(`${who}: Place Order usable after the reload with the point chosen`, usable, `${await text(page, SEL.placeOrderHint)} ${await visibleErrors(page)} payment ${await checkedPayment(page)}`);
    if (!usable) { await h.shot(page, `kit-gate-${who}`); return; }
    const before = lastOrder(email)?.id ?? 0;
    await page.locator(SEL.placeOrder).click();
    await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
    const order = lastOrder(email);
    const placed = page.url().includes('/checkout/onepage/success') && order !== null && order.id > before;
    check(`${who}: order placed with the kit method`, placed && order.method === `${KIT.carrier}_${KIT.method}`,
        placed ? `order ${order.increment}, ${order.method}` : `${page.url().replace(base, '')} ${await visibleErrors(page)}`);
    if (!placed) { await h.shot(page, `kit-order-failed-${who}`); return; }
    orders.push(`${order.increment} (${who}, ${email})`);
    const onOrder = storedLockerOnOrder(order);
    expectEqual(`${who}: the order's shipping address stores the chosen point (read through ${onOrder.source})`, onOrder.value, plan.pointId);
    const addresses = orderAddresses(order);
    const ship = addresses.shipping ?? {};
    const bill = addresses.billing ?? {};
    const wantedBilling = plan.guest ? { street: MICHIGAN.street, city: MICHIGAN.city, postcode: MICHIGAN.postcode } : customerBilling();
    check(`${who}: the order ships to the point (its name on the Company line) and bills the billing address entered on its own`,
        ship.street === point.street && ship.company === point.name && ship.city === POINT_CITY && ship.postcode === point.postcode
            && bill.street === wantedBilling.street && bill.city === wantedBilling.city && bill.postcode === wantedBilling.postcode
            && bill.company !== point.name && bill.street !== point.street,
        JSON.stringify({ ...addresses, wantedBilling }));
    if (bookBefore !== null) {
        const bookAfter = addressBook();
        check(`${who}: the address book holds the same addresses after the order as before the journey`, bookAfter === bookBefore,
            bookAfter === bookBefore ? `${bookAfter.split('\n').filter(Boolean).length} address(es)` : `before: ${bookBefore.replace(/\n/g, ' || ')}; after: ${bookAfter.replace(/\n/g, ' || ')}`);
    }
}

/** Guest checkout with the typed Michigan address and its rates, for the parts that do not order. */
async function openGuestCheckout(j, label) {
    await addToCart(j.page, PRODUCTS.guest);
    await openCheckout(j);
    await j.page.fill(SEL.email, `e2e.shipping-extensions.${label}.${RUN}@example.com`);
    await j.page.locator(SEL.email).blur();
    await fillAddress(j.page, 'shipping', MICHIGAN);
    check('rates for the typed address', await waitForRates(j.page));
    await j.settled();
}

/** Facts of the page after a choice: what the shopper reads and whether anything was made of point markup. */
const choiceScreen = async (page) => ({
    failure: await failureText(page),
    sectionStatus: await sectionStatus(page),
    rawOnScreen: (await page.evaluate(() => document.body.innerText.match(/does not contains? valid value|No such entity|Internal Error/i)?.[0] ?? null)),
    injected: await page.evaluate(() => document.querySelectorAll('img[src="x"]').length),
    flag: await page.evaluate(() => window.__sampleHostilePoint ?? null),
    card: (await kitCard(page))?.name ?? null,
    list: await kitRows(page),
    replacedAddress: await text(page, SEL.addressReplaced),
    placeOrderOpen: await gateOpen(page),
    hint: await text(page, SEL.placeOrderHint),
});

/** The rate list and the kit as the page holds them. */
const shippingStepFacts = (page) => page.evaluate(() => ({
    radios: [...document.querySelectorAll('shipping-method-row input[type="radio"]')].map((i) => `${i.id}${i.checked ? ' (checked)' : ''}`),
    estimateState: document.querySelector('shipping-method-list [data-estimate-state]')?.getAttribute('data-estimate-state') ?? null,
    kitElements: document.querySelectorAll('hc-pickup-points').length,
    kitList: document.querySelector('[data-pickup-points]') !== null,
    kitCard: document.querySelector('[data-pickup-points-card]') !== null,
    statusActions: [...document.querySelectorAll('hc-section-status [data-section-status-action]')].map((b) => b.textContent.trim()),
    rateListText: (document.querySelector('shipping-method-list')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 240),
}));

/**
 * Chooses HK-102 from the kit when the page offers a way to it (Change on the card, the search of the list):
 * `ok` when the save carrying it was accepted and the quote stores it.
 */
async function chooseAnotherPoint(j) {
    const { page } = j;
    const facts = { how: [] };
    if (await page.locator(KIT_SEL.change).count()) {
        await page.locator(KIT_SEL.change).click({ timeout: 5000 }).catch(() => {});
        await waitForKitList(page, 10000);
        facts.how.push('Change on the card');
    }
    if (await page.locator(KIT_SEL.input).count() === 0) return { ok: false, ...facts, reason: 'the kit offers no search field', step: await shippingStepFacts(page) };
    if (await page.locator(KIT_SEL.select('HK-102')).count() === 0) {
        const found = await kitSearch(j, 'lamar');
        facts.how.push(`search "lamar": ${found.status} ${found.rows.join(', ')}`);
    }
    if (await page.locator(KIT_SEL.select('HK-102')).count() === 0) return { ok: false, ...facts, reason: 'HK-102 is not listed', step: await shippingStepFacts(page) };
    const chosen = await kitChoose(j, 'HK-102');
    const saves = shippingRequests(j, chosen.mark);
    const answer = answersSince(j, chosen.since, SHIPPING_INFO).at(-1);
    const stored = storedLockerOnQuote(j);
    const card = (await kitCard(page))?.name ?? null;
    return {
        ok: answer?.status === 200 && lockerKeyOf(saves.at(-1)) === 'HK-102' && stored.value === 'HK-102' && card === POINTS['HK-102'].name,
        ...facts, keys: saves.map(lockerKeyOf), answer: answer ? `${answer.status} ${String(answer.body ?? '').slice(0, 160)}` : null,
        quoteColumn: stored.error ?? stored.value, card, failure: await failureText(page),
    };
}

// ---------------------------------------------------------------- scenarios
const sampleOn = ({ kit = false, map = false } = {}) => {
    const values = { [CONFIG.sampleEnabled]: '1', [CONFIG.carrierActive]: '1' };
    if (kit) Object.assign(values, { [CONFIG.kitMethod]: '1', [CONFIG.kitMap]: map ? '1' : '0' });
    const overrides = h.scopedOverrides(Object.keys(values));
    if (overrides.length) console.log(`note: settings stored for a website or a store view win over this run's default scope values: ${overrides.join('; ')}`);
    return h.withConfig(kit ? 'sample extension, locker carrier, kit method and its map adapter' : 'sample extension and locker carrier', values);
};

await h.runScenarios({
    guest: async () => {
        sampleOn({ kit: true, map: true });
        const j = await journey();
        try {
            const email = `e2e.shipping-extensions.guest.${RUN}@example.com`;
            await addToCart(j.page, PRODUCTS.guest);
            await openCheckout(j);
            await j.page.fill(SEL.email, email);
            await j.page.locator(SEL.email).blur();
            await fillAddress(j.page, 'shipping', MICHIGAN);
            check('guest: rates for the typed address', await waitForRates(j.page));
            await j.settled();
            await lockerJourney(j, 'guest', email, true);
            h.noProblems(j, 'guest');
        } finally { await j.close(); }
    },
    customer: async () => {
        sampleOn({ kit: true, map: true });
        const j = await journey();
        try {
            await login(j.page);
            guardCustomerCart('customer');
            await addToCart(j.page, PRODUCTS.customer);
            await openCheckout(j);
            check('customer: rates for the default saved address', await waitForRates(j.page));
            await j.settled();
            await lockerJourney(j, 'customer', CUSTOMER.email, true);
            h.noProblems(j, 'customer');
        } finally { await j.close(); }
    },
    'load-failure': async () => {
        sampleOn();
        const j = await journey();
        const { page } = j;
        try {
            await addToCart(page, PRODUCTS.failure);
            await openCheckout(j);
            // The locker rate may be preselected as soon as rates arrive: the route goes in before the address.
            const entry = ((await hyperionConfig(page))?.shippingExtensions ?? []).find((e) => e.tag === LOCKER.tag);
            if (!entry?.moduleUrl) { check('the locker entry carries a module URL', false, JSON.stringify(entry ?? null)); return; }
            const pattern = entry.moduleUrl.split('?')[0];
            const failing = (url) => url.toString().startsWith(pattern);
            let refused = 0;
            await page.route(failing, (route) => { refused++; return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }); });
            await page.fill(SEL.email, `e2e.shipping-extensions.failure.${RUN}@example.com`);
            await page.locator(SEL.email).blur();
            await fillAddress(page, 'shipping', MICHIGAN);
            check('rates for the typed address', await waitForRates(page));
            await selectRate(j, LOCKER.carrier, LOCKER.method);
            await page.waitForFunction((phrase) => document.body.innerText.includes(phrase), PHRASES.loadFailed, { timeout: 20000 }).catch(() => {});
            const shown = await page.evaluate((phrase) => document.body.innerText.includes(phrase), PHRASES.loadFailed);
            check(`a module answering 404 shows "${PHRASES.loadFailed}" in the row`, refused > 0 && shown, `${refused} refused requests of ${pattern}; error box: ${await text(page, SEL.loadError)}`);
            check('the picker element is not rendered after the failed load', await page.evaluate((tag) => customElements.get(tag) === undefined, LOCKER.tag));
            check('Place Order stays blocked after the failed load', !(await gateOpen(page)), await text(page, SEL.placeOrderHint));
            await page.unroute(failing);
            const retry = page.locator(SEL.retry, { hasText: PHRASES.retry }).first();
            const retryMark = j.mark();
            await retry.click().catch(() => {});
            await page.locator(SEL.picker).first().waitFor({ timeout: 20000 }).catch(() => {});
            const retried = j.requestsSince(retryMark).filter((r) => failing(r.url));
            check('Retry loads the module again (a new URL, so the failed fetch is not reused) and renders the picker',
                await page.locator(SEL.picker).count() === 1 && retried.length > 0 && retried.every((r) => r.url !== entry.moduleUrl),
                `requests after Retry: ${retried.map((r) => r.url.replace(base, '')).join(', ')}`);
            check('the gate is still closed until a point is picked', !(await gateOpen(page)));
            h.noProblems(j, 'load failure');
        } finally { await j.close(); }
    },
    'kit-guest': async () => {
        sampleOn({ kit: true, map: true });
        const j = await kitJourneyOf();
        try {
            const email = `e2e.shipping-extensions.kit-guest.${RUN}@example.com`;
            await addToCart(j.page, PRODUCTS.guest);
            await openCheckout(j);
            await j.page.fill(SEL.email, email);
            await j.page.locator(SEL.email).blur();
            await fillAddress(j.page, 'shipping', MICHIGAN);
            check('kit-guest: rates for the typed address', await waitForRates(j.page));
            await j.settled();
            await kitJourney(j, 'kit-guest', email, {
                guest: true, contact: MICHIGAN, autoTerm: MICHIGAN.postcode, searchTerm: 'lamar', searchExpect: ['HK-102'], pointId: 'HK-102', typedStreet: MICHIGAN.street,
            });
            check('kit-guest: nothing of the map adapter was requested (the map was never opened)', !j.requests.some((r) => SAMPLE_JS.map.test(r.url)));
            h.noProblems(j, 'kit-guest');
        } finally { await j.close(); }
    },
    'kit-customer': async () => {
        sampleOn({ kit: true, map: true });
        const j = await kitJourneyOf();
        try {
            await login(j.page);
            guardCustomerCart('kit-customer');
            await addToCart(j.page, PRODUCTS.customer);
            await openCheckout(j);
            check('kit-customer: rates for the default saved address', await waitForRates(j.page));
            await j.settled();
            const contact = customerContact();
            await kitJourney(j, 'kit-customer', CUSTOMER.email, {
                guest: false, contact, autoTerm: contact.postcode, searchTerm: 'Austin', searchExpect: ALL_POINTS, pointId: 'HK-101', typedStreet: contact.street,
            });
            check('kit-customer: nothing of the map adapter was requested (the map was never opened)', !j.requests.some((r) => SAMPLE_JS.map.test(r.url)));
            h.noProblems(j, 'kit-customer');
        } finally { await j.close(); }
    },
    'kit-hostile': async () => {
        sampleOn({ kit: true, map: false });
        const j = await kitJourneyOf();
        const { page } = j;
        const who = 'kit-hostile';
        try {
            const email = `e2e.shipping-extensions.kit-hostile.${RUN}@example.com`;
            await addToCart(page, PRODUCTS.guest);
            await openCheckout(j);
            await page.fill(SEL.email, email);
            await page.locator(SEL.email).blur();
            await fillAddress(page, 'shipping', MICHIGAN);
            check('rates for the typed address', await waitForRates(page));
            await j.settled();
            await selectKitRate(j, who);
            const found = await kitSearch(j, 'riverside');
            const name = answeredName(j, HOSTILE_ID);
            check('a search for "riverside" lists only the point whose name is markup, and its name holds an image with an onerror handler',
                found.status === 200 && JSON.stringify(found.rows) === JSON.stringify([HOSTILE_ID]) && HOSTILE_MARKUP.test(String(name)),
                JSON.stringify({ status: found.status, rows: found.rows, name, answerBodyCaptured: found.captured }));
            const normalized = String(name ?? '').replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();

            // The choice: the address the kit writes for the point carries its name as plain text.
            await selectPayment(j);
            const chosen = await kitChoose(j, HOSTILE_ID);
            await j.settled(2000);
            const saves = shippingRequests(j, chosen.mark).map((b) => shippingBodyFacts(b.body));
            const answers = answersSince(j, chosen.since, SHIPPING_INFO).map((a) => ({ status: a.status, body: String(a.body ?? '').slice(0, 300) }));
            const estimates = j.bodiesSince(chosen.mark).filter((b) => ESTIMATE.test(b.url)).map((b) => b.body?.address?.company ?? null);
            const estimateAnswers = answersSince(j, chosen.since, ESTIMATE).map((a) => ({ status: a.status, body: String(a.body ?? '').slice(0, 300) }));
            const last = saves.at(-1);
            check('the rates estimate and the shipping-information request for the point send its name as the company without "<" and ">", and the server accepts both',
                last !== undefined && last.key === HOSTILE_ID && last.company === normalized && !/[<>]/.test(String(last.company))
                    && estimates.some((company) => company === normalized) && estimates.every((company) => company === null || !/[<>]/.test(String(company)))
                    && answers.length > 0 && answers.every((a) => a.status === 200)
                    && estimateAnswers.length > 0 && estimateAnswers.every((a) => a.status === 200),
                JSON.stringify({ expected: normalized, companies: saves.map((f) => f.company), keys: saves.map((f) => f.key), estimateCompanies: estimates, estimateAnswers, answers }));
            const screen = await choiceScreen(page);
            const summary = await text(page, SEL.summaryLine);
            const card = await kitCard(page);
            check('the card and the summary show the name as the endpoint answered it, as text, and nothing was made of it',
                card?.name === name && String(summary).includes(String(name)) && screen.injected === 0 && screen.flag === null,
                JSON.stringify({ card: card?.name, summary, injected: screen.injected, flag: screen.flag }));
            check('no failure line in the shipping section after the choice', screen.sectionStatus === '' && !RAW_FAILURE.test(screen.failure),
                JSON.stringify({ sectionStatus: screen.sectionStatus, failure: screen.failure }));
            if (answers.some((a) => a.status !== 200) || estimateAnswers.some((a) => a.status !== 200)) {
                // A refused choice: what the shopper is left with, for the record.
                note(who, 'the shipping step after the refused choice', { screen, step: await shippingStepFacts(page) });
                note(who, 'choosing another point on the same page', await chooseAnotherPoint(j));
                await h.shot(page, 'kit-hostile-refused');
                return;
            }

            // Billing, then a reload: the point comes back with its name still text.
            // The payment methods are listed once the shipping method is confirmed: choose one now.
            await selectPayment(j);
            await fillAddress(page, 'billing', MICHIGAN);
            await page.locator(SAMPLE_CONFIRMATION).first().check().catch(() => {});
            await j.settled(1500);
            check('Place Order opens once the billing address is filled', await waitForGate(page, true, 10000),
                `${await text(page, SEL.placeOrderHint)} ${await visibleErrors(page)} payment ${await checkedPayment(page)}`);
            await page.reload({ waitUntil: 'load' });
            await page.waitForSelector(SEL.placeOrder, { timeout: 30000 }).catch(() => {});
            await page.locator(KIT_SEL.card).waitFor({ timeout: 25000 }).catch(() => {});
            await j.settled(2000);
            const reloaded = await choiceScreen(page);
            const summaryAfter = await text(page, SEL.summaryLine);
            const cardAfter = await kitCard(page);
            check('after a reload the card and the summary show the name as text again, nothing was made of it and no failure line shows',
                cardAfter?.name === name && String(summaryAfter).includes(String(name)) && reloaded.injected === 0 && reloaded.flag === null && reloaded.sectionStatus === '',
                JSON.stringify({ card: cardAfter?.name, summary: summaryAfter, injected: reloaded.injected, flag: reloaded.flag, sectionStatus: reloaded.sectionStatus }));
            const afterReload = await addressState(page);
            note(who, 'after a reload, the address step and the billing step show', {
                replacedAddress: await text(page, SEL.addressReplaced), editorEditable: afterReload.streetEditable, editorStreet: afterReload.streetValue,
                editorCompany: await page.evaluate((s) => document.querySelector(s)?.value ?? null, SEL.field('shipping', 'company')),
                sameAsShippingOffered: afterReload.sameAsShippingOffered, billingFormShown: afterReload.billingFormShown,
                billingFirstname: await page.evaluate((s) => document.querySelector(s)?.value ?? null, SEL.field('billing', 'firstname')),
            });

            // The order.
            await selectPayment(j);
            await page.locator(SAMPLE_CONFIRMATION).first().check().catch(() => {});
            if (await page.evaluate((s) => { const f = document.querySelector(s); return f !== null && f.getClientRects().length > 0 && f.value === ''; }, SEL.field('billing', 'firstname'))) {
                await fillAddress(page, 'billing', MICHIGAN);
            }
            await j.settled(1500);
            const usable = await waitForGate(page);
            check('Place Order usable with the point chosen', usable, `${await text(page, SEL.placeOrderHint)} ${await visibleErrors(page)} payment ${await checkedPayment(page)}`);
            if (!usable) { await h.shot(page, 'kit-hostile-gate'); return; }
            const before = lastOrder(email)?.id ?? 0;
            await page.locator(SEL.placeOrder).click();
            await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
            const order = lastOrder(email);
            const placed = page.url().includes('/checkout/onepage/success') && order !== null && order.id > before;
            check('order placed with the kit method', placed && order.method === `${KIT.carrier}_${KIT.method}`,
                placed ? `order ${order.increment}, ${order.method}` : `${page.url().replace(base, '')} ${await visibleErrors(page)}`);
            if (!placed) { await h.shot(page, 'kit-hostile-order-failed'); return; }
            orders.push(`${order.increment} (${who}, ${email})`);
            const onOrder = storedLockerOnOrder(order);
            expectEqual(`the order's shipping address stores the point (read through ${onOrder.source})`, onOrder.value, HOSTILE_ID);
            expectEqual("the order's shipping address company is the point's name as plain text",
                sql(`select ifnull(company, '') from sales_order_address where parent_id = ${order.id} and address_type = 'shipping'`), normalized);
            check('nothing was made of the name on the success page', await page.evaluate(() => document.querySelectorAll('img[src="x"]').length === 0 && window.__sampleHostilePoint === undefined));
            h.noProblems(j, who);
        } finally { await j.close(); }
    },
    'kit-map': async () => {
        sampleOn({ kit: true, map: true });
        const j = await kitJourneyOf();
        const { page } = j;
        try {
            await openGuestCheckout(j, 'kit-map');
            const map = (await hyperionConfig(page))?.shippingExtensions?.find((e) => e?.id === KIT.entryId)?.options?.map ?? null;
            check('the kit entry carries the sample map adapter (code, module URL and options resolved by the server)',
                map?.adapter === KIT.mapAdapter && SAMPLE_JS.map.test(String(map?.moduleUrl ?? '')) && map?.options?.title === KIT.mapTitle, JSON.stringify(map));
            await selectKitRate(j, 'kit-map');
            const toggle = async () => page.evaluate((sel) => {
                const button = document.querySelector(sel);
                return button ? { text: button.textContent.trim(), expanded: button.getAttribute('aria-expanded') } : null;
            }, KIT_SEL.mapToggle);
            const beforeClick = await toggle();
            const mapBefore = j.requests.filter((r) => SAMPLE_JS.map.test(r.url)).map((r) => shortUrl(r.url));
            check('before "Show map" the kit shows the button and nothing of the adapter module was requested',
                beforeClick?.text === 'Show map' && beforeClick.expanded === 'false' && mapBefore.length === 0, JSON.stringify({ toggle: beforeClick, requested: mapBefore }));
            const clickAt = Date.now();
            await page.locator(KIT_SEL.mapToggle).click().catch(() => {});
            await page.locator(KIT_SEL.mapRoot).waitFor({ timeout: 15000 }).catch(() => {});
            await j.settled(800);
            const drawn = await page.evaluate(([root, markers, canvas]) => {
                const box = document.querySelector(root);
                const list = [...document.querySelectorAll(markers)];
                return {
                    title: box?.getAttribute('data-sample-map-title') ?? null,
                    count: box?.getAttribute('data-sample-map-count') ?? null,
                    markers: list.map((m) => m.getAttribute('data-sample-map-marker')),
                    names: list.map((m) => m.getAttribute('aria-label')),
                    outOfTabOrder: list.length > 0 && list.every((m) => m.getAttribute('tabindex') === '-1'),
                    canvasHidden: document.querySelector(canvas)?.getAttribute('aria-hidden') ?? null,
                };
            }, [KIT_SEL.mapRoot, KIT_SEL.markers, KIT_SEL.mapCanvas]);
            const mapAfter = j.requests.filter((r) => r.at >= clickAt && SAMPLE_JS.map.test(r.url)).map((r) => shortUrl(r.url));
            const afterClick = await toggle();
            check('"Show map" imports the adapter module and mounts it with its options and one marker per point',
                mapAfter.length > 0 && afterClick?.expanded === 'true' && drawn.title === KIT.mapTitle && drawn.count === String(ALL_POINTS.length)
                    && JSON.stringify(drawn.markers) === JSON.stringify(ALL_POINTS) && drawn.names[3] === answeredName(j, HOSTILE_ID),
                JSON.stringify({ requested: mapAfter, toggle: afterClick, ...drawn, names: undefined }));
            check('the map box is hidden from assistive technology and its markers are out of the tab order', drawn.canvasHidden === 'true' && drawn.outOfTabOrder, JSON.stringify(drawn));
            const ignoredMark = j.mark();
            await page.locator(KIT_SEL.marker('HK-103')).click({ timeout: 5000 }).catch(() => {});
            await j.settled(800);
            check('a click on the marker of the unavailable point chooses nothing', await page.locator(KIT_SEL.card).count() === 0 && shippingRequests(j, ignoredMark).length === 0,
                `card ${JSON.stringify(await kitCard(page))}; saves ${shippingRequests(j, ignoredMark).length}`);
            const markerMark = j.mark();
            await page.locator(KIT_SEL.marker('HK-101')).click({ timeout: 5000 }).catch(() => {});
            await page.locator(KIT_SEL.card).waitFor({ timeout: 10000 }).catch(() => {});
            await j.settled(1500);
            const card = await kitCard(page);
            const sent = shippingRequests(j, markerMark).map(lockerKeyOf).filter((v) => v !== undefined);
            const stored = storedLockerOnQuote(j);
            check('a click on a marker chooses its point like the list does (card, saved value, quote)',
                card?.name === POINTS['HK-101'].name && sent.at(-1) === 'HK-101' && stored.value === 'HK-101',
                `card ${JSON.stringify(card)}; keys sent ${JSON.stringify(sent)}; quote ${stored.error ?? stored.value}`);
            // The adapter out of the pool: no map at all.
            h.withConfig('sample map adapter out of the pool', { [CONFIG.kitMap]: '0' });
            const reloadAt = Date.now();
            await page.reload({ waitUntil: 'load' });
            await page.waitForSelector(SEL.placeOrder, { timeout: 30000 }).catch(() => {});
            await page.locator(`${KIT_SEL.card}, ${KIT_SEL.root}`).first().waitFor({ timeout: 25000 }).catch(() => {});
            const off = (await hyperionConfig(page))?.shippingExtensions?.find((e) => e?.id === KIT.entryId)?.options?.map ?? null;
            if (await page.locator(KIT_SEL.change).count()) await page.locator(KIT_SEL.change).click().catch(() => {});
            await waitForKitList(page);
            await j.settled(800);
            const without = await page.evaluate(([toggleSel, wrapper, rows]) => ({
                toggle: document.querySelectorAll(toggleSel).length, wrapper: document.querySelectorAll(wrapper).length, rows: document.querySelectorAll(rows).length,
            }), [KIT_SEL.mapToggle, KIT_SEL.map, KIT_SEL.rows]);
            check('with the adapter taken out of the pool the server sends no module URL and the kit lists the points with no map button',
                (off?.moduleUrl ?? null) === null && without.toggle === 0 && without.wrapper === 0 && without.rows > 0
                    && !j.requests.some((r) => r.at >= reloadAt && SAMPLE_JS.map.test(r.url)),
                JSON.stringify({ map: off, ...without }));
            h.noProblems(j, 'kit-map');
        } finally { await j.close(); }
    },
}, () => ({ orders, notes }));
