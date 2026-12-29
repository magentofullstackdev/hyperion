#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Live check of the payment renderer contract and of the express slots with the sample payment module
// (dev/modules/Magentofullstackdev/HyperionSamplePsp).
// Usage: node e2e/pw-payment-api.mjs <baseUrl> <slotDir> [--only card,currency,...] [--shots dir]
//   node e2e/pw-payment-api.mjs https://shop.example <slotDir>
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
//
//   card         guest, sample card: the row is listed, its module is requested only once the method is offered,
//                a skeleton holds the row until the element reports ready, the hosted field is an iframe, the
//                order is placed and the nonce the server accepted names the base grand total and currency
//   currency     the same with a display currency different from the base currency (the server refuses a nonce
//                that does not match the base amount, so an accepted order proves the snapshot's base totals)
//   threeds      a card that asks for the fake 3-D Secure challenge: Approve places the order; Decline shows a
//                message, Place Order is usable again and no order exists
//   vault        customer: the card is saved with the order, the next checkout lists it as a stored card row and
//                a second order is paid with it; the saved token is removed at the end
//   vault-add    customer, the Stored Payment Methods page: no action while the method is off; on, the button loads
//                the sample module on the first press only, opens the form with the focus in it, shows a declined
//                card in the alert line and reloads the page when the card was added
//   redirect     guest, hosted page method: the order is placed, the browser lands on the fake hosted page, Pay
//                ends on the success page; Cancel returns to the cart with a message and the quote restored
//   lost-answer  guest and customer: the order request reaches the store and its answer is dropped on the way back;
//                the checkout finds the order by reading the quote and hands it to the entry's continuation: a
//                redirect entry opens its route (Pay then ends on the success page), an element is asked
//                afterPlaceOrder() with the id 0
//   continuation guest and customer: afterPlaceOrder() of the element throws, or never answers: the shopper is not
//                sent to the success page and reads that the order was received and its payment is still open
//                (that state passes axe on the WCAG 2.2 AA rules and reflows at 320 px);
//                a redirect entry whose continuation fails sends the shopper to its fallback route
//   fatal        guest and customer: a fatal hyperion-payment:error withdraws the row, its message is shown and
//                announced in the payment section, the focus stays in the section and an order with another
//                method still goes through; with one offline method left beside the withdrawn one the checkout
//                does not choose it for the shopper and the message stays until they choose it themselves;
//                guest: an error before ready leaves the skeleton at once and no
//                "not ready in time" line is logged after it; one press places the order once the element is
//                valid again after a failed validate()
//   message      guest and customer: a session message queued by a controller that redirects to the checkout is
//                shown and announced there once, gone after a reload and not carried to the cart; the checkout
//                document is never served from the page cache
//   presentation guest (desktop and phone) and customer: a redirect row shows the description and the logo of its
//                entry; the rows of a family served by one pattern show the title, description and logo their
//                provider answers per method code; a code the provider withholds has no row; a reload of the
//                checkout with those rows shifts nothing; an order with a method of the family goes through
//                (the logo of the element row and the row without one of a stored card are read here and in `vault`)
//   load         guest and customer: the script with the bodies of the payment rows is refused; choosing the form
//                method says so once in the payment section, "Try again" brings the field and the order goes through
//   form         guest, declarative form method: the required field blocks Place Order and gets the focus, the
//                value reaches the order payment
//   express      the express button on the product page and the cart, with its reserved height; its module is
//                not requested before the shopper engages; the product placement adds the product and completes
//                (guest), the cart placement completes (customer); with catalog mode blocking the group no slot
//   cls          layout shift of the product and cart pages with the express button active: 0
//   unsupported  an active method with no renderer entry: absent for the shopper, a diagnostic row in
//                developer mode (in another mode ?hyperion_debug_payments=1 shows nothing), listed by bin/magento hyperion:checkout:payments, named by the admin
//                system message
//   italian      the Italian store view shows the sample phrases translated
//   inactive     with the sample methods off: no request for any sample module and no extension chunk
//
// Needs the sample modules (node e2e/install-dev-modules.mjs <slotDir>); the script never installs them. Settings
// it changes are put back as they were found; orders stay on the install, as for the other scripts; the saved
// card token and the temporary admin user are removed. Prints numbered PASS / FAIL lines and a JSON summary, exit
// code 1 on any failure, page error, HTTP 5xx or Content Security Policy violation.
// The customer parts log in: clear the customer_login reCAPTCHA type for the run beforehand (see
// docs/development.md), as for pw-suite.mjs.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtChunkPatterns, createHarness, deepActiveElementDescription, extensionChunkReport, sleep } from './lib/harness.mjs';
import { requireDevModules } from './lib/dev-modules.mjs';
import { WCAG_TAGS, isWcagRule, runAxeInPage, targetString } from './lib/a11y-axe.mjs';
import { reflowFacts } from './lib/reflow-probes.mjs';

// ---------------------------------------------------------------- names of the contract and of the sample module
const DEV_MODULES = ['Magentofullstackdev_HyperionSamplePsp'];
const MODULE_PATH = 'Magentofullstackdev_HyperionSamplePsp';
const METHOD = {
    card: 'hyperion_sample_card',
    vault: 'hyperion_sample_card_vault',
    redirect: 'hyperion_sample_redirect',
    form: 'hyperion_sample_form',
};
// The family one pattern entry serves, switched on by the part that shows its rows only.
const WALLET = {
    alpha: 'hyperion_sample_wallet_alpha',
    beta: 'hyperion_sample_wallet_beta',
    gamma: 'hyperion_sample_wallet_gamma',
};
const WALLET_TITLES = { alpha: 'Sample Wallet Alpha', beta: 'Sample Wallet Beta' };
const CONFIG = {
    sampleEnabled: 'hyperion_sample/general/enabled',
    cardActive: `payment/${METHOD.card}/active`,
    vaultActive: `payment/${METHOD.vault}/active`,
    redirectActive: `payment/${METHOD.redirect}/active`,
    formActive: `payment/${METHOD.form}/active`,
    // The express provider reads these; a path the module does not know is harmless (restored as found).
    expressEnabled: 'hyperion_sample/express/enabled',
    catalogMode: 'hyperion_catalog_mode/general/enabled',
    catalogModeGroups: 'hyperion_catalog_mode/general/allowed_customer_groups',
};
const TAG = { card: 'sample-psp-card', express: 'sample-psp-express', redirect: 'hc-payment-redirect' };
const OFFLINE_METHOD = 'checkmo';
const READY_LIMIT_MS = 15000;
const NOT_READY_LOG = 'did not report ready in time';
const EXPRESS_ENTRY_ID = 'hyperion_sample_express';
const ROUTES = {
    hostedField: '/hyperionsample/hosted/field',
    challenge: '/hyperionsample/threeds/challenge',
    redirectStart: '/hyperionsample/redirect/start',
    redirectResume: '/hyperionsample/redirect/resume',
    redirectBack: '/hyperionsample/redirect/back',
    expressStart: '/hyperionsample/express/start',
    hostedPage: /\/hyperionsample\/(redirect|express)\//,
};
// sample-<base grand total, two decimals>-<base currency>
const NONCE = (amount, currency) => `sample-${Number(amount).toFixed(2)}-${currency}`;
const CARD = { plain: '4111111111111111', challenge: '4000000000000003', expiry: '12/30', cvc: '123' };
const FORM_FIELD = { name: 'reference', value: 'AB-1234' };
const BUTTONS = { approve: /approve/i, decline: /decline/i };
const MESSAGES = {
    declined: 'The card verification was declined.',
    redirectCanceled: 'The sample payment was canceled. Your cart was restored.',
    back: {
        error: 'The sample payment was declined. Choose another payment method.',
        warning: 'The sample payment is still being checked.',
        notice: 'The sample payment page was closed.',
        success: 'The sample payment method was changed.',
    },
    fatal: 'The sample gateway is closed for maintenance.',
    early: 'The sample gateway did not answer.',
    incomplete: 'The sample card needs one more step.',
};
const DEBUG_PARAM = 'hyperion_debug_payments=1';
const CLI = 'hyperion:checkout:payments';
const ADMIN_MESSAGE = /have no checkout renderer/i;
const PAYMENT_EVENTS = ['hyperion-payment:ready', 'hyperion-payment:valid', 'hyperion-payment:invalid', 'hyperion-payment:busy', 'hyperion-payment:error', 'hyperion-payment:request-place-order'];
const EXPRESS_EVENTS = ['hyperion-express:ready', 'hyperion-express:unavailable', 'hyperion-express:error'];
const EXPRESS_SOURCES = {
    expressSlot: ['theme', 'src/js/components/hyperion-express-slot.js'],
};
const SEL = {
    config: '#checkout-config',
    email: '#hc-contact-email',
    field: (mode, name) => `#hc-${mode}-${name}`,
    ratesReady: 'shipping-method-list [data-estimate-state="ready"]',
    checkedRate: 'shipping-method-row input:checked',
    payment: (code) => `#hc-pay-${code}`,
    paymentRadios: 'payment-method-row input[type="radio"]',
    paymentRow: (code) => `payment-method-row:has(#hc-pay-${code})`,
    vaultRows: (code) => `[id^="hc-pay-${code}_"]`,
    saveCard: `${'sample-psp-card'} [data-sample-psp-save]`,
    hostedPay: 'form[data-sample-hosted-form] button[name="sample_action"][value="pay"]',
    hostedCancel: 'form[data-sample-hosted-form] button[name="sample_action"][value="cancel"]',
    expressButton: 'sample-psp-express button[data-sample-psp-express]',
    rowSkeleton: '[data-payment-skeleton]',
    diagnosticAny: '[data-payment-unsupported]',
    placeOrder: '[data-hyperion-place-order] button',
    placeOrderHint: '[data-place-order-hint]',
    errors: '[data-error-banner], hc-section-status [data-section-status]',
    paymentStatus: 'hc-section-status[section="payment"] [data-section-status], checkout-payment [role="alert"]',
    expressSlot: (placement) => `hyperion-express-slot[placement="${placement}"]`,
    expressBox: (id) => `[data-hyperion-express-button="${id}"]`,
    messages: 'hyperion-messages',
    announcers: '#hyperion-announce-polite, #hyperion-announce-assertive',
    paymentSection: 'checkout-payment',
    paymentAnnounced: 'checkout-payment [role="alert"], checkout-payment [role="status"]',
    loadError: '[data-payment-load-error]',
    overlayBox: '[data-loading-overlay-box]',
    paymentOpen: '[data-order-payment-open]',
    successLinks: 'a[href*="/checkout/onepage/success"]',
    cartItems: '#hyperion-cart-items',
    addToCartForm: '#product_addtocart_form',
};
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };
const PRODUCTS = {
    card: '/fusion-backpack.html', currency: '/impulse-duffle.html', approve: '/push-it-messenger-bag.html', decline: '/joust-duffle-bag.html',
    vaultFirst: '/driven-backpack.html', vaultSecond: '/endeavor-daytrip-backpack.html', redirectPay: '/strive-shoulder-pack.html',
    redirectCancel: '/crown-summit-backpack.html', form: '/wayfarer-messenger-bag.html', express: '/compete-track-tote.html',
    expressCart: '/voyage-yoga-bag.html', unsupported: '/savvy-shoulder-tote.html', italian: '/overnight-duffle.html', inactive: '/rival-field-messenger.html',
};
const MICHIGAN = { firstname: 'Payment', lastname: 'Checker', country: 'US', street: '1 Gateway Street', postcode: '49628', city: 'Calder', region: 'Michigan', telephone: '5552293326' };
const ADMIN = { user: 'hyperion_e2e_payments', password: 'E2e' + Math.random().toString(36).slice(2, 10) + 'Aa1' };
const PARTS = ['card', 'currency', 'threeds', 'vault', 'vault-add', 'redirect', 'lost-answer', 'continuation', 'fatal', 'message', 'presentation', 'load', 'form', 'express', 'cls', 'unsupported', 'italian', 'inactive'];

// ---------------------------------------------------------------- run setup
const h = await createHarness({ usage: `<baseUrl> <slotDir> [--only ${PARTS.join(',')}] [--shots dir]`, parts: PARTS });
const { base, u, check, expectEqual, skip, sql, quote, magento } = h;
requireDevModules(h.slotDir, DEV_MODULES);
const RUN = Date.now();
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const orders = [];
const email = (tag) => {
    const local = `e2e.payment-api.${tag.replace(/[^a-z0-9]+/gi, '-')}.${RUN}`;
    // The store refuses an address whose local part is longer than 64 characters.
    if (local.length > 64) throw new Error(`the tag "${tag}" makes an email address the store refuses`);
    return `${local}@example.com`;
};

// Runs in every page before its scripts: the payment and express events with their target, and the moment the
// sample card row first appears.
function pageProbe([paymentEvents, expressEvents, cardRadio]) {
    window.__e2eEvents = [];
    for (const name of [...paymentEvents, ...expressEvents]) {
        document.addEventListener(name, (e) => window.__e2eEvents.push({ name, target: e.target?.localName ?? '', at: Date.now(), detail: JSON.stringify(e.detail ?? null).slice(0, 200) }), true);
    }
    window.__e2eRowSeen = null;
    new MutationObserver(() => {
        if (window.__e2eRowSeen === null && document.querySelector(cardRadio)) window.__e2eRowSeen = Date.now();
    }).observe(document, { subtree: true, childList: true });
}
const probeScript = { content: `(${pageProbe})(${JSON.stringify([PAYMENT_EVENTS, EXPRESS_EVENTS, SEL.payment(METHOD.card)])})` };
// `settled()` waits for the store's own requests only: the wallet frames of the checkout never report the end of theirs.
const journey = ({ initScripts = [], ...options } = {}) => h.newJourney({ storeRequestsOnly: true, ...options, initScripts: [probeScript, ...initScripts] });
const events = (page) => page.evaluate(() => window.__e2eEvents ?? []).catch(() => []);

// ---------------------------------------------------------------- helpers
async function addToCart(page, productPath) {
    await page.goto(base + u(productPath), { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(`${SEL.addToCartForm} button[type="submit"]`, { timeout: 30000 });
    await page.waitForFunction((form) => window.htmx !== undefined && document.querySelector(`${form} input[name="form_key"]`)?.value, SEL.addToCartForm, { timeout: 30000 }).catch(() => {});
    const [response] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 40000 }).catch(() => null),
        page.click(`${SEL.addToCartForm} button[type="submit"]`),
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
async function openCheckout(j, query = '') {
    await j.page.goto(base + '/checkout/' + query, { waitUntil: 'load' });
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
/** Guest: cart, checkout, email and address, rates listed. */
async function guestCheckout(j, productPath, address = MICHIGAN, tag = 'guest') {
    await addToCart(j.page, productPath);
    await openCheckout(j);
    const mail = email(tag);
    await j.page.fill(SEL.email, mail);
    await j.page.locator(SEL.email).blur();
    await fillAddress(j.page, 'shipping', address);
    check(`${tag}: rates for the typed address`, await waitForRates(j.page));
    await j.settled();
    return mail;
}
const waitForGate = (page, open = true, timeout = 30000) => page.waitForFunction(([sel, wanted]) => {
    const button = document.querySelector(sel);
    return button !== null && (button.getAttribute('aria-disabled') !== 'true' && !button.disabled) === wanted;
}, [SEL.placeOrder, open], { timeout }).then(() => true, () => false);
const text = (page, selector) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, selector);
const visibleErrors = (page) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '), SEL.errors);
const hyperionConfig = (page) => page.evaluate((s) => JSON.parse(document.querySelector(s)?.textContent ?? '{}').hyperion ?? null, SEL.config);
const rendererFor = (config, code) => (config?.paymentRenderers ?? []).find((e) => e.method === code) ?? (config?.paymentRenderers ?? []).find((e) => {
    try { return e.pattern !== null && new RegExp(e.pattern).test(code); } catch { return false; }
});
const orderRequests = (j, mark = { bodies: 0 }) => j.bodiesSince(mark).filter((b) => /\/payment-information(\?|$)/.test(b.url) && !/set-payment-information/.test(b.url) && b.body?.paymentMethod);
/** Codes of the selectable payment rows (a diagnostic row's radio has no id and is never selectable). */
const offeredRows = (page) => page.evaluate(([sel, diagnostic]) => [...document.querySelectorAll(sel)]
    .filter((i) => i.id.startsWith('hc-pay-') && i.closest(diagnostic) === null).map((i) => i.id.replace('hc-pay-', '')), [SEL.paymentRadios, '[data-payment-unsupported]']);
const lastOrder = (mail) => {
    const row = sql(`select o.entity_id, o.increment_id, o.state, o.base_grand_total, o.base_currency_code, o.order_currency_code, o.grand_total, p.method, ifnull(p.additional_information, '') from sales_order o join sales_order_payment p on p.parent_id = o.entity_id where o.customer_email = ${quote(mail)} order by o.entity_id desc limit 1`);
    if (row === '') return null;
    const [id, increment, state, baseTotal, baseCurrency, orderCurrency, total, method, info] = row.split('\t');
    return { id: Number(id), increment, state, baseTotal: Number(baseTotal), baseCurrency, orderCurrency, total: Number(total), method, info };
};
const orderCount = (mail) => Number(sql(`select count(*) from sales_order where customer_email = ${quote(mail)}`));
async function placeAndWait(j, mail, label, expectSuccess = true) {
    const before = lastOrder(mail)?.id ?? 0;
    const mark = j.mark();
    await j.page.locator(SEL.placeOrder).click({ force: true, timeout: 10000 }).catch(() => {});
    if (expectSuccess) await j.page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 90000 }).catch(() => {});
    const order = lastOrder(mail);
    const placed = order !== null && order.id > before;
    if (placed) orders.push(`${order.increment} (${label}, ${mail})`);
    else if (expectSuccess) await h.shot(j.page, `order-failed-${label}`);
    return { order: placed ? order : null, requests: orderRequests(j, mark), onSuccess: j.page.url().includes('/checkout/onepage/success') };
}
const hostedFrame = (page) => page.frames().find((f) => f.url().includes(ROUTES.hostedField)) ?? null;
/** Types the card into the fake hosted field iframe (number first, then expiry and security code when present). */
async function typeCard(page, number) {
    const deadline = Date.now() + 20000;
    let frame = hostedFrame(page);
    while (frame === null && Date.now() < deadline) { await sleep(250); frame = hostedFrame(page); }
    if (frame === null) return false;
    const inputs = frame.locator('input');
    await inputs.first().waitFor({ timeout: 15000 }).catch(() => {});
    const count = await inputs.count();
    for (let i = 0; i < count; i++) {
        const input = inputs.nth(i);
        const name = `${await input.getAttribute('name') ?? ''} ${await input.getAttribute('autocomplete') ?? ''}`;
        const value = i === 0 || /number|cc-number/i.test(name) ? number : /exp/i.test(name) ? CARD.expiry : /cv|csc|security/i.test(name) ? CARD.cvc : null;
        if (value !== null) await input.pressSequentially(value, { delay: 15 });
    }
    return true;
}
/** Finds the challenge (an iframe of the page or a window it opened) and presses one of its buttons. */
async function answerChallenge(j, button) {
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
        const frame = j.page.frames().find((f) => f.url().includes(ROUTES.challenge));
        const popup = j.ctx.pages().find((p) => p !== j.page && p.url().includes(ROUTES.challenge));
        const target = frame ?? popup ?? null;
        if (target) {
            const control = target.getByRole('button', { name: button });
            await control.first().waitFor({ timeout: 10000 }).catch(() => {});
            await control.first().click().catch(() => {});
            return { found: true, where: frame ? 'iframe' : 'window' };
        }
        await sleep(250);
    }
    return { found: false, where: null };
}
async function selectPayment(j, code) {
    await j.page.waitForSelector(SEL.payment(code), { timeout: 40000 });
    await j.page.check(SEL.payment(code));
    await j.settled(1200);
}
/** The checkout of a guest (typed address) or of the sample customer (saved address), rates listed; answers the email of the order. */
async function atPayment(j, who, productPath, tag) {
    if (who === 'guest') return guestCheckout(j, productPath, MICHIGAN, tag);
    await login(j.page);
    await addToCart(j.page, productPath);
    await openCheckout(j);
    check(`${tag}: rates for the default saved address`, await waitForRates(j.page));
    await j.settled();
    return CUSTOMER.email;
}
const ordersAfter = (mail, id) => Number(sql(`select count(*) from sales_order where customer_email = ${quote(mail)} and entity_id > ${Number(id)}`));
const isOrderPost = (request) => request.method() === 'POST' && /\/payment-information(\?|$)/.test(request.url()) && !/set-payment-information/.test(request.url());
/** The first order request reaches the store and its answer is dropped on the way back. */
async function loseOrderAnswer(page) {
    const state = { lost: 0 };
    await page.route((url) => /\/rest\//.test(url.toString()), async (route) => {
        if (!isOrderPost(route.request()) || state.lost++ > 0) return route.fallback();
        await route.fetch({ timeout: 120000 }).catch(() => {});
        return route.abort('connectionreset');
    });
    return state;
}
/** Where the shopper is once the order attempt settled: the module's hosted page, the success page, the "payment still open" state, the cart, or nowhere new. */
async function landing(page, timeout = 90000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        const url = new URL(page.url());
        if (ROUTES.hostedPage.test(url.pathname)) return 'hosted';
        if (url.pathname.includes('/checkout/onepage/success')) return 'success';
        if (/\/checkout\/cart\/?$/.test(url.pathname)) return 'cart';
        if (await page.locator(SEL.paymentOpen).count().catch(() => 0)) return 'open';
        await sleep(250);
    }
    return 'none';
}
/**
 * Replaces afterPlaceOrder() of an element class for this page: `record` answers the success page, `throw` throws,
 * `hang` never answers. The order it was called with is kept in the tab's session storage, which outlives the navigation.
 */
const replaceContinuation = (page, tag, mode) => page.evaluate(async ([name, how]) => {
    await customElements.whenDefined(name);
    customElements.get(name).prototype.afterPlaceOrder = function afterPlaceOrder(order) {
        sessionStorage.setItem('e2e-after-order', JSON.stringify(order ?? null));
        if (how === 'throw') throw new Error('the sample continuation failed');
        if (how === 'hang') return new Promise(() => {});
        return { action: 'success' };
    };
}, [tag, mode]);
const continuationCall = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e-after-order') ?? 'null')).catch(() => null);
const dispatchFromElement = (page, tag, name, detail) => page.evaluate(([t, n, d]) => {
    const element = document.querySelector(t);
    if (element === null) return false;
    element.dispatchEvent(new CustomEvent(n, { bubbles: true, composed: true, detail: d }));
    return true;
}, [tag, name, detail]);
/** The focused element, through open shadow roots, and whether it sits in the payment section or the order overlay. */
const focusPlace = (page) => page.evaluate(([section, overlay]) => {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    const lost = active === null || active === document.body || active === document.documentElement;
    return {
        lost,
        inPayment: !lost && active.closest(section) !== null,
        inOverlay: !lost && active.closest(overlay) !== null,
        what: lost ? 'body' : `${active.localName}${active.id ? `#${active.id}` : ''}${active.getAttribute('role') ? `[role=${active.getAttribute('role')}]` : ''}`,
    };
}, [SEL.paymentSection, SEL.overlayBox]);
const cardReady = async (j) => {
    await selectPayment(j, METHOD.card);
    return j.page.waitForFunction(() => (window.__e2eEvents ?? []).some((e) => e.name === 'hyperion-payment:ready'), null, { timeout: 30000 }).then(() => true, () => false);
};
/** An order with an offline method, which also leaves the customer's cart empty; null when the method is not offered. */
async function offlineOrder(j, mail, label) {
    if (!(await offeredRows(j.page)).includes(OFFLINE_METHOD)) return null;
    await selectPayment(j, OFFLINE_METHOD);
    await waitForGate(j.page);
    return placeAndWait(j, mail, label);
}
/**
 * The store as a shop with few payment methods shows it: only the given codes are offered. The checkout
 * document and the answers that list the methods are filtered on their way to the browser; the store itself
 * is not changed.
 */
async function offerOnly(page, codes) {
    const keep = (methods) => (Array.isArray(methods) ? methods.filter((method) => codes.includes(method?.code)) : methods);
    await page.route((url) => /\/checkout\/?$/.test(url.pathname), async (route) => {
        if (route.request().resourceType() !== 'document') return route.continue();
        const response = await route.fetch();
        const body = (await response.text()).replace(/(<script\b[^>]*\bid="checkout-config"[^>]*>)([\s\S]*?)(<\/script>)/, (all, open, json, close) => {
            try {
                const config = JSON.parse(json);
                config.paymentMethods = keep(config.paymentMethods);
                if (config.hyperion?.initial) config.hyperion.initial.paymentMethods = keep(config.hyperion.initial.paymentMethods);
                return open + JSON.stringify(config).replace(/[<>&]/g, (c) => `\\u00${c.charCodeAt(0).toString(16)}`) + close;
            } catch { return all; }
        });
        return route.fulfill({ response, body });
    });
    await page.route((url) => /\/rest\/.*\/(shipping-information|payment-information|payment-methods)(\?|$)/.test(url.toString()), async (route) => {
        const response = await route.fetch();
        const body = await response.text();
        try {
            const data = JSON.parse(body);
            if (Array.isArray(data)) return route.fulfill({ response, json: keep(data) });
            if (data && Array.isArray(data.payment_methods)) return route.fulfill({ response, json: { ...data, payment_methods: keep(data.payment_methods) } });
        } catch { /* not a JSON answer: passed on as it is */ }
        return route.fulfill({ response, body });
    });
}
/** Chooses another shipping rate and waits for the answer that lists the payment methods again; false with one rate. */
async function refreshMethodList(j) {
    const other = j.page.locator('shipping-method-row input[type="radio"]:not(:checked):not(:disabled)').first();
    if (await other.count() === 0) return false;
    const [answer] = await Promise.all([
        j.page.waitForResponse((r) => r.request().method() === 'POST' && /\/shipping-information(\?|$)/.test(r.url()), { timeout: 30000 }).catch(() => null),
        other.check(),
    ]);
    await j.settled(1500);
    return answer !== null && answer.ok();
}
const require = createRequire(import.meta.url);
let axePath = null;
try { axePath = require.resolve('axe-core/axe.min.js'); } catch { axePath = null; }
/** axe on the open page with the WCAG 2.2 AA rule tags: a violation of any impact fails; null without axe-core. */
async function wcagViolations(page) {
    if (axePath === null) return null;
    // Evaluated, never added as a script element: the checkout page refuses an inline script, and the journey counts that refusal.
    if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(readFileSync(axePath, 'utf8'));
    const found = await page.evaluate(runAxeInPage, { tags: WCAG_TAGS, enable: ['target-size'], disable: [] });
    return found.filter((v) => isWcagRule(v.tags)).map((v) => `${v.id} (${v.impact}): ${targetString(v.nodes[0]?.target ?? [])}`);
}
/** The "order received, payment not complete" state under axe, then at 320 x 640: no sideways scrolling, nothing cut, the box inside the viewport. */
async function judgePaymentOpenState(page, tag) {
    const violations = await wcagViolations(page);
    if (violations === null) skip(`${tag}: axe on the state`, 'axe-core is not installed (pnpm install --frozen-lockfile in frontend/)');
    else check(`${tag}: the state has no violation of a WCAG 2.2 AA rule`, violations.length === 0, violations.slice(0, 5).join(' | '));
    await page.setViewportSize({ width: 320, height: 640 });
    await sleep(600);
    const facts = await page.evaluate(reflowFacts);
    const box = await page.evaluate(([sel, overlay]) => {
        const node = document.querySelector(sel)?.closest(overlay) ?? document.querySelector(sel);
        const rect = node?.getBoundingClientRect();
        const link = document.querySelector(`${sel} a[href]`)?.getBoundingClientRect();
        return rect ? { left: Math.round(rect.left), right: Math.round(rect.right), linkHeight: link ? Math.round(link.height) : 0, linkRight: link ? Math.round(link.right) : 0, width: window.innerWidth } : null;
    }, [SEL.paymentOpen, SEL.overlayBox]);
    check(`${tag}: at 320 px the state is still open and does not scroll sideways`, box !== null && !facts.sideways, box === null ? 'the state is gone' : facts.sideways ? `${facts.scrollWidth} px wide in ${facts.width}; ${facts.pushers.join(' | ')}` : '');
    check(`${tag}: at 320 px no text or control of the page is cut off and the box with its link is inside the viewport`,
        facts.clippedCount === 0 && box !== null && box.left >= 0 && box.right <= box.width && box.linkRight <= box.width && box.linkHeight >= 24,
        `${facts.clippedCount} cut: ${facts.clipped.slice(0, 4).join(' | ')}; ${JSON.stringify(box)}`);
    if (violations !== null) {
        const narrow = await wcagViolations(page);
        check(`${tag}: at 320 px the state has no violation of a WCAG 2.2 AA rule`, narrow.length === 0, narrow.slice(0, 5).join(' | '));
    }
}
const sampleRequests = (j, mark = { requests: 0 }) => j.requestsSince(mark).filter((r) => r.url.includes(`/${MODULE_PATH}/`));

const sampleOn = (extra = {}) => {
    const paths = { [CONFIG.sampleEnabled]: '1', [CONFIG.cardActive]: '1', [CONFIG.vaultActive]: '1', [CONFIG.redirectActive]: '1', [CONFIG.formActive]: '1', [CONFIG.expressEnabled]: '1', ...extra };
    const overrides = h.scopedOverrides(Object.keys(paths));
    if (overrides.length) console.log(`note: settings stored for a website or a store view win over this run's default scope values: ${overrides.join('; ')}`);
    return h.withConfig('sample payment methods', paths);
};

/** The card journey of a guest on an open checkout; answers the placed order or null. */
async function payByCard(j, mail, label, { number = CARD.plain, slowModule = true } = {}) {
    const { page } = j;
    const config = await hyperionConfig(page);
    const entry = rendererFor(config, METHOD.card);
    check(`${label}: the checkout config carries the sample card entry (element ${TAG.card}, awaits ready)`, entry?.type === 'element' && entry?.tag === TAG.card && entry?.awaitsReady === true && typeof entry?.moduleUrl === 'string',
        JSON.stringify(entry ?? null).slice(0, 300));
    const moduleUrl = entry?.moduleUrl?.split('?')[0] ?? `/${MODULE_PATH}/`;
    const isModule = (url) => url.toString().includes(moduleUrl);
    if (slowModule) {
        // Holds the module back so the skeleton state can be observed.
        await page.route(isModule, async (route) => { await sleep(2000); await route.continue(); });
    }
    await page.waitForSelector(SEL.payment(METHOD.card), { timeout: 40000 }).catch(() => {});
    check(`${label}: the sample card row is listed`, await page.locator(SEL.payment(METHOD.card)).count() === 1, (await offeredRows(page)).join(', '));
    const rowSeen = await page.evaluate(() => window.__e2eRowSeen);
    await page.check(SEL.payment(METHOD.card)).catch(() => {});
    if (slowModule) {
        await page.waitForSelector(`${SEL.paymentRow(METHOD.card)} ${SEL.rowSkeleton}`, { timeout: 1500 }).catch(() => {});
        const skeleton = await page.locator(`${SEL.paymentRow(METHOD.card)} ${SEL.rowSkeleton}`).count();
        const elementBefore = await page.locator(`${SEL.paymentRow(METHOD.card)} ${TAG.card}`).count();
        check(`${label}: a skeleton holds the row while the module loads`, skeleton > 0, `${skeleton} skeleton nodes, ${elementBefore} ${TAG.card} elements`);
    }
    await page.waitForFunction(() => (window.__e2eEvents ?? []).some((e) => e.name === 'hyperion-payment:ready'), null, { timeout: 30000 }).catch(() => {});
    if (slowModule) await page.unroute(isModule);
    const moduleRequests = j.requests.filter((r) => isModule(r.url));
    check(`${label}: the card module is requested once the method is offered, not before`, moduleRequests.length > 0 && rowSeen !== null && moduleRequests[0].at >= rowSeen,
        `first module request ${moduleRequests[0] ? new Date(moduleRequests[0].at).toISOString() : 'none'}, row seen ${rowSeen ? new Date(rowSeen).toISOString() : 'never'}`);
    const ready = (await events(page)).filter((e) => e.name === 'hyperion-payment:ready');
    check(`${label}: the element reports hyperion-payment:ready`, ready.length > 0 && ready[0].target === TAG.card, JSON.stringify(ready));
    check(`${label}: the skeleton is gone once the element is ready`, await page.locator(`${SEL.paymentRow(METHOD.card)} ${SEL.rowSkeleton}`).count() === 0);
    const typed = await typeCard(page, number);
    check(`${label}: the hosted field is an iframe served by ${ROUTES.hostedField}`, typed, page.frames().map((f) => f.url().replace(base, '')).join(', '));
    await j.settled(1200);
    const usable = await waitForGate(page, true, 15000);
    let detail = '';
    if (!usable) {
        await page.locator(SEL.placeOrder).click({ force: true }).catch(() => {});
        await page.waitForSelector(SEL.placeOrderHint, { timeout: 8000 }).catch(() => {});
        const seen = (await events(page)).filter((e) => e.name.startsWith('hyperion-payment:')).map((e) => `${e.name.replace('hyperion-payment:', '')} ${e.detail}`);
        const field = await hostedFrame(page)?.evaluate(() => ({ value: document.querySelector('input')?.value ?? null })).catch(() => null);
        detail = `hint after a press: ${await text(page, SEL.placeOrderHint)}; card element says: ${await text(page, `${TAG.card} [data-sample-psp-error]`)}; events ${seen.join(' | ')}; field ${JSON.stringify(field)}; ${await visibleErrors(page)}`;
        await h.shot(page, `card-gate-${label}`);
    }
    check(`${label}: Place Order usable with the card typed`, usable, detail);
    return entry;
}
function checkNonce(label, result) {
    const body = result.requests.at(-1)?.body;
    const nonce = body?.paymentMethod?.additional_data?.sample_nonce;
    const order = result.order;
    check(`${label}: order placed with the sample card`, order !== null && order.method === METHOD.card, order ? `${order.increment} ${order.method}` : 'no order');
    if (order) {
        expectEqual(`${label}: the nonce the server accepted names the base grand total and the base currency`, nonce, NONCE(order.baseTotal, order.baseCurrency));
    }
    return { nonce, order };
}

// ---------------------------------------------------------------- scenarios
const scenarios = {};

scenarios.card = async () => {
    sampleOn();
    const j = await journey();
    try {
        const mail = await guestCheckout(j, PRODUCTS.card, MICHIGAN, 'guest card');
        await payByCard(j, mail, 'guest');
        const result = await placeAndWait(j, mail, 'guest card');
        checkNonce('guest', result);
        h.noProblems(j, 'guest');
    } finally { await j.close(); }
};

scenarios.currency = async () => {
    const baseCurrency = sql("select ifnull((select value from core_config_data where path = 'currency/options/base' and scope = 'default'), 'USD')");
    const allowed = sql("select ifnull((select value from core_config_data where path = 'currency/options/allow' and scope = 'default'), '')").split(',').filter(Boolean);
    const display = allowed.find((code) => code !== baseCurrency) ?? null;
    if (display === null) { skip('display currency different from the base currency', `the store allows one currency only (${baseCurrency})`); return; }
    sampleOn();
    const j = await journey();
    try {
        await j.page.goto(`${base}/directory/currency/switch/?currency=${display}`, { waitUntil: 'domcontentloaded' });
        const mail = await guestCheckout(j, PRODUCTS.currency, MICHIGAN, 'guest currency');
        await payByCard(j, mail, `guest ${display}`, { slowModule: false });
        const result = await placeAndWait(j, mail, 'guest currency');
        const { order } = checkNonce(`guest ${display}`, result);
        check(`guest ${display}: the order is shown in ${display} and charged in ${baseCurrency}`, order !== null && order.orderCurrency === display && order.baseCurrency === baseCurrency && order.total !== order.baseTotal,
            order ? JSON.stringify({ orderCurrency: order.orderCurrency, baseCurrency: order.baseCurrency, total: order.total, baseTotal: order.baseTotal }) : 'no order');
        h.noProblems(j, 'guest');
    } finally { await j.close(); }
};

scenarios.threeds = async () => {
    sampleOn();
    {
        const j = await journey();
        try {
            const mail = await guestCheckout(j, PRODUCTS.approve, MICHIGAN, 'guest approve');
            await payByCard(j, mail, 'approve', { number: CARD.challenge, slowModule: false });
            const mark = j.mark();
            const before = lastOrder(mail)?.id ?? 0;
            await j.page.locator(SEL.placeOrder).click();
            const challenge = await answerChallenge(j, BUTTONS.approve);
            check('approve: the fake 3-D Secure challenge opens at Place Order', challenge.found, challenge.where ?? 'no frame or window of the challenge route');
            const busy = (await events(j.page)).filter((e) => e.name === 'hyperion-payment:busy');
            check('approve: the element reports busy while the challenge is open', busy.length > 0, JSON.stringify(busy.slice(0, 3)));
            await j.page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 90000 }).catch(() => {});
            const order = lastOrder(mail);
            const placed = order !== null && order.id > before;
            if (placed) orders.push(`${order.increment} (3-D Secure approved, ${mail})`);
            check('approve: Approve places the order', placed && j.page.url().includes('/checkout/onepage/success'), placed ? order.increment : `${j.page.url().replace(base, '')} ${await visibleErrors(j.page)}`);
            check('approve: one order request', orderRequests(j, mark).length === 1, `${orderRequests(j, mark).length} requests`);
            h.noProblems(j, 'approve');
        } finally { await j.close(); }
    }
    {
        const j = await journey();
        try {
            const mail = await guestCheckout(j, PRODUCTS.decline, MICHIGAN, 'guest decline');
            await payByCard(j, mail, 'decline', { number: CARD.challenge, slowModule: false });
            const mark = j.mark();
            await j.page.locator(SEL.placeOrder).click();
            const challenge = await answerChallenge(j, BUTTONS.decline);
            check('decline: the fake 3-D Secure challenge opens at Place Order', challenge.found, challenge.where ?? 'no frame or window of the challenge route');
            await j.page.waitForFunction((s) => [...document.querySelectorAll(s)].some((e) => e.textContent.trim() !== ''), `${SEL.errors}, ${SEL.paymentStatus}`, { timeout: 30000 }).catch(() => {});
            const message = await j.page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '), `${SEL.errors}, ${SEL.paymentStatus}`);
            check(`decline: the checkout shows "${MESSAGES.declined}"`, message.includes(MESSAGES.declined), message || 'no message');
            check('decline: the shopper stays on the checkout', j.page.url().includes('/checkout') && !j.page.url().includes('success'), j.page.url().replace(base, ''));
            check('decline: Place Order is usable again', await waitForGate(j.page), await text(j.page, SEL.placeOrderHint));
            expectEqual('decline: no order exists for the shopper', orderCount(mail), 0);
            check('decline: no order request was sent', orderRequests(j, mark).length === 0, JSON.stringify(orderRequests(j, mark).map((r) => r.body?.paymentMethod?.method)));
            h.noProblems(j, 'decline');
        } finally { await j.close(); }
    }
};

scenarios.vault = async () => {
    sampleOn();
    const customerId = sql(`select entity_id from customer_entity where email = ${quote(CUSTOMER.email)}`);
    const lastToken = Number(sql('select ifnull(max(entity_id), 0) from vault_payment_token'));
    h.onCleanup(`sample card tokens saved by this run for ${CUSTOMER.email}`, () => {
        sql(`delete from vault_payment_token where customer_id = ${Number(customerId)} and payment_method_code = ${quote(METHOD.card)} and entity_id > ${lastToken}`);
    });
    const j = await journey();
    try {
        await login(j.page);
        await addToCart(j.page, PRODUCTS.vaultFirst);
        await openCheckout(j);
        check('customer: rates for the default saved address', await waitForRates(j.page));
        await j.settled();
        await payByCard(j, CUSTOMER.email, 'customer', { slowModule: false });
        const save = j.page.locator(SEL.saveCard).first();
        check('customer: the card element offers to save the card', await save.count() === 1);
        await save.check().catch(() => {});
        const first = await placeAndWait(j, CUSTOMER.email, 'customer saved card');
        const body = first.requests.at(-1)?.body;
        check('customer: order placed with the sample card', first.order?.method === METHOD.card, JSON.stringify(first.order ?? null));
        expectEqual('customer: the order request asks to save the card (additional_data.is_active_payment_token_enabler)', body?.paymentMethod?.additional_data?.is_active_payment_token_enabler ?? null, true);
        const token = sql(`select public_hash from vault_payment_token where customer_id = ${Number(customerId)} and payment_method_code = ${quote(METHOD.card)} and is_active = 1 and is_visible = 1 and entity_id > ${lastToken} order by entity_id desc limit 1`);
        check('customer: a visible payment token is stored for the customer', token !== '', `tokens after ${lastToken}: ${token || 'none'}`);

        await addToCart(j.page, PRODUCTS.vaultSecond);
        await openCheckout(j);
        await waitForRates(j.page);
        await j.settled();
        const rows = await j.page.evaluate((sel) => [...document.querySelectorAll(sel)].map((i) => ({ id: i.id, label: i.closest('payment-method-row')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) })), SEL.vaultRows(METHOD.vault));
        check('customer: the next checkout lists the stored card as its own row', rows.length > 0, JSON.stringify(rows) + ' offered: ' + (await offeredRows(j.page)).join(', '));
        if (rows.length === 0) return;
        const stored = rendererFor(await hyperionConfig(j.page), METHOD.vault);
        check('customer: the row of the stored card shows no logo, though its entry declares one',
            /\.svg(\?|$)/.test(stored?.logoUrl ?? '') && await j.page.locator(`label[for="${rows.at(-1).id}"] img`).count() === 0, String(stored?.logoUrl ?? null));
        await j.page.check(`#${rows.at(-1).id}`);
        await j.page.waitForFunction(() => (window.__e2eEvents ?? []).filter((e) => e.name === 'hyperion-payment:ready').length > 0, null, { timeout: 20000 }).catch(() => {});
        await j.settled(1200);
        check('customer: Place Order usable with the stored card', await waitForGate(j.page), await text(j.page, SEL.placeOrderHint));
        const second = await placeAndWait(j, CUSTOMER.email, 'customer stored card');
        const vaultBody = second.requests.at(-1)?.body?.paymentMethod;
        // Core records a stored card order under the provider method; the token travels in the payment information.
        check('customer: second order paid with the stored card (provider method, the token in the payment information)',
            second.order?.method === METHOD.card && String(second.order?.info ?? '').includes(token), JSON.stringify(second.order ?? null));
        expectEqual('customer: the order request names the vault method and the token', { method: vaultBody?.method ?? null, publicHash: vaultBody?.additional_data?.public_hash ?? null }, { method: METHOD.vault, publicHash: token });
        h.noProblems(j, 'customer');
    } finally { await j.close(); }
};

scenarios['vault-add'] = async () => {
    const PAGE = '/vault/cards/listaction/';
    // The entry of the sample module only: a gateway module can add its own forms to the page.
    const HOST = 'hyperion-vault-add[data-hyperion-vault*="sample-psp-vault"]';
    // Magento serves the file as vault.min.js while JavaScript minification is on.
    const isModule = (r) => /\/js\/hyperion\/vault(\.min)?\.js(\?|$)/.test(r.url);
    const facts = (page) => page.evaluate((host) => {
        const el = document.querySelector(host);
        const button = el?.querySelector('[data-hyperion-vault-open]');
        const form = el?.querySelector('[data-hyperion-vault-mount]');
        return {
            actions: document.querySelectorAll(host).length,
            label: button?.textContent.trim() ?? null,
            expanded: button?.getAttribute('aria-expanded') ?? null,
            controls: form !== null && form !== undefined && button?.getAttribute('aria-controls') === form.id,
            busy: button?.getAttribute('aria-busy') ?? null,
            hidden: form?.hidden ?? null,
            focusInForm: !!form?.contains(document.activeElement) && document.activeElement !== document.body,
            error: el?.querySelector('[data-hyperion-vault-error][role="alert"]')?.textContent.trim() ?? null,
        };
    }, HOST);
    const j = await journey();
    const { page } = j;
    try {
        await login(page);
        // The sample methods as the install has them: off, so the pool's entry must not show.
        if (sql(`select count(*) from core_config_data where path = ${quote(CONFIG.cardActive)} and value = '1'`) === '0') {
            await page.goto(base + PAGE, { waitUntil: 'networkidle' });
            expectEqual('vault page: no way to add a card while the method is off', (await facts(page)).actions, 0);
        }
        sampleOn();
        const mark = j.mark();
        await page.goto(base + PAGE, { waitUntil: 'networkidle' });
        const before = await facts(page);
        check('vault page: a closed button named by the entry, tied to its form', before.label === 'Add a sample card' && before.expanded === 'false' && before.controls && before.hidden === true, JSON.stringify(before));
        expectEqual('vault page: the module is not requested with the page', j.requestsSince(mark).filter(isModule).length, 0);
        await page.locator(`${HOST} [data-hyperion-vault-open]`).focus();
        await page.keyboard.press('Enter');
        await page.waitForSelector(`${HOST} [data-sample-psp-vault="approve"]`, { state: 'visible', timeout: 20000 }).catch(() => {});
        const open = await facts(page);
        check('vault page: the press loads the module, opens the form and moves the focus into it',
            j.requestsSince(mark).filter(isModule).length === 1 && open.expanded === 'true' && open.hidden === false && open.focusInForm && open.busy === null, JSON.stringify(open));
        await page.locator('[data-sample-psp-vault="decline"]').click();
        await page.waitForFunction((host) => document.querySelector(`${host} [data-hyperion-vault-error]`)?.textContent.trim(), HOST, { timeout: 5000 }).catch(() => {});
        const declined = await facts(page);
        check('vault page: a declined card is said in the alert line and the form stays open', declined.error === 'The sample card was declined.' && declined.hidden === false, JSON.stringify(declined));
        await page.evaluate(() => { window.__beforeReload = true; });
        await page.locator('[data-sample-psp-vault="approve"]').click();
        await page.waitForFunction(() => window.__beforeReload === undefined && document.readyState === 'complete', null, { timeout: 30000 }).catch(() => {});
        check('vault page: an added card reloads the page', await page.evaluate(() => window.__beforeReload === undefined) && new URL(page.url()).pathname.endsWith(PAGE), page.url().replace(base, ''));
        h.noProblems(j, 'vault page');
    } finally { await j.close(); }
};

scenarios.redirect = async () => {
    sampleOn();
    for (const outcome of ['pay', 'cancel']) {
        const j = await journey();
        const { page } = j;
        try {
            const mail = await guestCheckout(j, outcome === 'pay' ? PRODUCTS.redirectPay : PRODUCTS.redirectCancel, MICHIGAN, `guest redirect ${outcome}`);
            const entry = rendererFor(await hyperionConfig(page), METHOD.redirect);
            check(`${outcome}: the redirect entry carries its route and no module`, entry?.type === 'redirect' && entry?.moduleUrl === null && typeof entry?.redirect?.route === 'string' && entry.redirect.route.includes(ROUTES.redirectStart),
                JSON.stringify(entry ?? null).slice(0, 300));
            await selectPayment(j, METHOD.redirect);
            check(`${outcome}: Place Order usable with the redirect method`, await waitForGate(page), await text(page, SEL.placeOrderHint));
            const before = lastOrder(mail)?.id ?? 0;
            await page.locator(SEL.placeOrder).click();
            await page.waitForURL((url) => ROUTES.hostedPage.test(url.pathname), { timeout: 60000 }).catch(() => {});
            const order = lastOrder(mail);
            const placed = order !== null && order.id > before;
            if (placed) orders.push(`${order.increment} (redirect ${outcome}, ${mail})`);
            check(`${outcome}: the order is placed before the browser leaves`, placed && order.method === METHOD.redirect, JSON.stringify(order ?? null));
            check(`${outcome}: the browser is on the fake hosted page`, ROUTES.hostedPage.test(new URL(page.url()).pathname), page.url().replace(base, ''));
            await page.locator(outcome === 'pay' ? SEL.hostedPay : SEL.hostedCancel).first().click().catch(() => {});
            if (outcome === 'pay') {
                await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
                check('pay: Pay lands on the success page', page.url().includes('/checkout/onepage/success'), page.url().replace(base, ''));
                const after = placed ? lastOrder(mail) : null;
                expectEqual('pay: the order is invoiced and processing', after?.state ?? null, 'processing');
            } else {
                await page.waitForURL((url) => /\/checkout\/cart\/?$/.test(url.pathname), { timeout: 60000 }).catch(() => {});
                await page.waitForFunction((s) => (document.querySelector(s)?.textContent ?? '').trim() !== '', SEL.messages, { timeout: 15000 }).catch(() => {});
                check('cancel: Cancel returns to the cart', /\/checkout\/cart\/?$/.test(new URL(page.url()).pathname), page.url().replace(base, ''));
                const message = await text(page, SEL.messages);
                check(`cancel: the cart shows "${MESSAGES.redirectCanceled}"`, String(message).includes(MESSAGES.redirectCanceled), String(message));
                check('cancel: the quote is restored (the cart has its line again)', await page.locator(`${SEL.cartItems} [data-hyperion-qty], ${SEL.cartItems} input[name*="qty"]`).count() > 0);
                const after = placed ? lastOrder(mail) : null;
                expectEqual('cancel: the order is canceled', after?.state ?? null, 'canceled');
            }
            h.noProblems(j, outcome);
        } finally { await j.close(); }
    }
};

scenarios['lost-answer'] = async () => {
    sampleOn();
    for (const who of ['guest', 'customer']) {
        // A redirect entry: the order found by reading the quote still opens the entry's route.
        {
            const j = await journey();
            const { page } = j;
            const tag = `${who} lost answer, redirect`;
            try {
                const mail = await atPayment(j, who, PRODUCTS.redirectPay, tag);
                await selectPayment(j, METHOD.redirect);
                check(`${tag}: Place Order usable with the redirect method`, await waitForGate(page), await text(page, SEL.placeOrderHint));
                const before = lastOrder(mail)?.id ?? 0;
                const answer = await loseOrderAnswer(page);
                await page.locator(SEL.placeOrder).click();
                const where = await landing(page);
                await j.settled(1500);
                const order = lastOrder(mail);
                const placed = order !== null && order.id > before;
                if (placed) orders.push(`${order.increment} (${tag}, ${mail})`);
                check(`${tag}: the store placed exactly one order and its answer was lost`, answer.lost === 1 && ordersAfter(mail, before) === 1 && order?.method === METHOD.redirect,
                    `${answer.lost} answers dropped, ${ordersAfter(mail, before)} new orders, ${JSON.stringify(order ?? null).slice(0, 160)}`);
                check(`${tag}: the shopper is sent to the entry's route, not to the success page`, where === 'hosted', `${where}: ${page.url().replace(base, '')}`);
                if (where === 'hosted') {
                    await page.locator(SEL.hostedPay).first().click().catch(() => {});
                    await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
                    check(`${tag}: Pay on the hosted page ends on the success page`, page.url().includes('/checkout/onepage/success'), page.url().replace(base, ''));
                    expectEqual(`${tag}: the order is invoiced and processing`, lastOrder(mail)?.state ?? null, 'processing');
                }
                h.noProblems(j, tag);
            } finally { await j.close(); }
        }
        // An element with afterPlaceOrder(): it is asked for the order found by reading the quote.
        {
            const j = await journey();
            const { page } = j;
            const tag = `${who} lost answer, element`;
            try {
                const mail = await atPayment(j, who, PRODUCTS.card, tag);
                await payByCard(j, mail, tag, { slowModule: false });
                await replaceContinuation(page, TAG.card, 'record');
                const before = lastOrder(mail)?.id ?? 0;
                const answer = await loseOrderAnswer(page);
                await page.locator(SEL.placeOrder).click();
                const where = await landing(page);
                await j.settled(1500);
                const order = lastOrder(mail);
                if (order !== null && order.id > before) orders.push(`${order.increment} (${tag}, ${mail})`);
                check(`${tag}: the store placed exactly one order and its answer was lost`, answer.lost === 1 && ordersAfter(mail, before) === 1 && order?.method === METHOD.card,
                    `${answer.lost} answers dropped, ${ordersAfter(mail, before)} new orders, ${JSON.stringify(order ?? null).slice(0, 160)}`);
                const call = await continuationCall(page);
                check(`${tag}: afterPlaceOrder() of the element is called, with an id that is not positive and the success page address`,
                    call !== null && !(Number(call.orderId) > 0) && String(call.successUrl ?? '').includes('/checkout/onepage/success'), JSON.stringify(call));
                check(`${tag}: the answer "success" of the element ends on the success page`, where === 'success', `${where}: ${page.url().replace(base, '')}`);
                h.noProblems(j, tag);
            } finally { await j.close(); }
        }
    }
};

scenarios.continuation = async () => {
    sampleOn();
    for (const who of ['guest', 'customer']) {
        for (const mode of ['throw', 'hang']) {
            const j = await journey();
            const { page } = j;
            const tag = `${who}, afterPlaceOrder() ${mode === 'throw' ? 'throws' : 'never answers'}`;
            try {
                const mail = await atPayment(j, who, mode === 'throw' ? PRODUCTS.approve : PRODUCTS.decline, `${who} step ${mode}`);
                await payByCard(j, mail, tag, { slowModule: false });
                await replaceContinuation(page, TAG.card, mode);
                const before = lastOrder(mail)?.id ?? 0;
                await page.locator(SEL.placeOrder).click();
                const where = await landing(page, 60000);
                await j.settled(2000);
                const order = lastOrder(mail);
                if (order !== null && order.id > before) orders.push(`${order.increment} (${tag}, ${mail})`);
                check(`${tag}: the order exists and the element was asked to continue`, ordersAfter(mail, before) === 1 && await continuationCall(page) !== null, `${ordersAfter(mail, before)} new orders, call ${JSON.stringify(await continuationCall(page))}`);
                check(`${tag}: the shopper is not sent to the success page`, where === 'open' && !page.url().includes('/checkout/onepage/success'), `${where}: ${page.url().replace(base, '')}`);
                if (where === 'open') {
                    const state = await page.evaluate(([box, links]) => {
                        const node = document.querySelector(box);
                        const shown = (element) => element.checkVisibility?.() !== false;
                        return {
                            words: (node?.innerText ?? '').replace(/\s+/g, ' ').trim(),
                            ownLinks: [...(node?.querySelectorAll('a[href]') ?? [])].map((a) => a.getAttribute('href')),
                            successLinks: [...document.querySelectorAll(links)].filter(shown).length,
                            spinner: node?.querySelector('.animate-spin') !== null,
                        };
                    }, [SEL.paymentOpen, SEL.successLinks]);
                    check(`${tag}: the page says the order was received and its payment is not complete, without the word success`,
                        /received/i.test(state.words) && /payment/i.test(state.words) && !/success|redirecting/i.test(state.words), state.words.slice(0, 200));
                    check(`${tag}: no link to the success page is shown, and the state offers a way on`, state.successLinks === 0 && state.ownLinks.length > 0 && !state.spinner, JSON.stringify(state).slice(0, 300));
                    const focus = await focusPlace(page);
                    check(`${tag}: the focus is in the box that says so`, focus.inOverlay, focus.what);
                    await judgePaymentOpenState(page, tag);
                }
                h.noProblems(j, tag);
            } finally { await j.close(); }
        }
        // The entry names a fallback route: a failed continuation goes there.
        {
            const j = await journey();
            const { page } = j;
            const tag = `${who}, a redirect entry whose continuation fails`;
            try {
                const mail = await atPayment(j, who, PRODUCTS.redirectCancel, `${who} step fallback`);
                const entry = rendererFor(await hyperionConfig(page), METHOD.redirect);
                check(`${tag}: the entry carries its fallback address`, typeof entry?.fallbackUrl === 'string' && entry.fallbackUrl.includes(ROUTES.redirectResume), JSON.stringify(entry?.fallbackUrl ?? null));
                await selectPayment(j, METHOD.redirect);
                await waitForGate(page);
                await replaceContinuation(page, TAG.redirect, 'throw');
                const before = lastOrder(mail)?.id ?? 0;
                const mark = j.mark();
                await page.locator(SEL.placeOrder).click();
                const where = await landing(page, 60000);
                await j.settled(1500);
                const order = lastOrder(mail);
                if (order !== null && order.id > before) orders.push(`${order.increment} (${tag}, ${mail})`);
                const asked = j.requestsSince(mark).some((r) => r.url.includes(ROUTES.redirectResume));
                check(`${tag}: the shopper is sent to the fallback route and from there to the hosted page`, ordersAfter(mail, before) === 1 && asked && where === 'hosted', `${where}: ${page.url().replace(base, '')}, fallback requested ${asked}`);
                if (where === 'hosted') {
                    await page.locator(SEL.hostedCancel).first().click().catch(() => {});
                    await page.waitForURL((url) => /\/checkout\/cart\/?$/.test(url.pathname), { timeout: 60000 }).catch(() => {});
                    expectEqual(`${tag}: Cancel on the hosted page cancels the order`, lastOrder(mail)?.state ?? null, 'canceled');
                    // The restored cart of the customer is emptied again by an offline order.
                    if (who === 'customer') {
                        await openCheckout(j);
                        await waitForRates(page);
                        await j.settled();
                        const plain = await offlineOrder(j, mail, `${tag}, cart emptied`);
                        if (plain === null) console.log(`note: ${OFFLINE_METHOD} is not offered, the restored line stays in the cart of ${mail}`);
                    }
                }
                h.noProblems(j, tag);
            } finally { await j.close(); }
        }
    }
};

scenarios.fatal = async () => {
    sampleOn();
    for (const who of ['guest', 'customer']) {
        const j = await journey();
        const { page } = j;
        const tag = `${who}, fatal error`;
        try {
            const mail = await atPayment(j, who, PRODUCTS.vaultFirst, tag);
            check(`${tag}: the card element is ready`, await cardReady(j));
            await page.focus(SEL.payment(METHOD.card));
            await dispatchFromElement(page, TAG.card, 'hyperion-payment:error', { fatal: true, message: MESSAGES.fatal });
            await j.settled(800);
            check(`${tag}: the row is withdrawn`, await page.locator(SEL.payment(METHOD.card)).count() === 0, (await offeredRows(page)).join(', '));
            const shown = await page.evaluate(([section, live, words]) => ({
                inSection: (document.querySelector(section)?.innerText ?? '').includes(words),
                announced: [...document.querySelectorAll(live)].some((e) => e.textContent.includes(words)),
            }), [SEL.paymentSection, SEL.paymentAnnounced, MESSAGES.fatal]);
            check(`${tag}: its message is shown in the payment section, in a region a screen reader announces`, shown.inSection && shown.announced, JSON.stringify(shown));
            const focus = await focusPlace(page);
            check(`${tag}: the focus stays in the payment section, never on the body`, focus.inPayment, focus.what);
            const plain = await offlineOrder(j, mail, `${tag}, another method`);
            if (plain === null) skip(`${tag}: an order with another method`, `${OFFLINE_METHOD} is not offered`);
            else check(`${tag}: an order with another method goes through`, plain.order !== null && plain.onSuccess, await visibleErrors(page));
            h.noProblems(j, tag);
        } finally { await j.close(); }
    }
    // One offline method beside the gateway: nothing is chosen for the shopper after the withdrawal.
    for (const who of ['guest', 'customer']) {
        const j = await journey();
        const { page } = j;
        const tag = `${who}, fatal error with one offline method left`;
        const messageShown = () => page.evaluate(([section, words]) => (document.querySelector(section)?.innerText ?? '').includes(words), [SEL.paymentSection, MESSAGES.fatal]);
        try {
            await offerOnly(page, [METHOD.card, OFFLINE_METHOD]);
            const mail = await atPayment(j, who, PRODUCTS.vaultSecond, `${who} fatal one left`);
            check(`${tag}: the card element is ready`, await cardReady(j));
            const offered = await offeredRows(page);
            check(`${tag}: the checkout offers the card and one offline method`, offered.length === 2 && offered.includes(METHOD.card) && offered.includes(OFFLINE_METHOD), offered.join(', '));
            await dispatchFromElement(page, TAG.card, 'hyperion-payment:error', { fatal: true, message: MESSAGES.fatal });
            await j.settled(800);
            check(`${tag}: the row is withdrawn and one method is left`, (await offeredRows(page)).join(',') === OFFLINE_METHOD, (await offeredRows(page)).join(', '));
            if (!await refreshMethodList(j)) {
                skip(`${tag}: the method list is read again`, 'the address has one shipping rate, so no other rate can be chosen');
            } else {
                const chosen = await page.locator(SEL.payment(OFFLINE_METHOD)).isChecked().catch(() => null);
                check(`${tag}: after the method list was read again the method left is not chosen for the shopper`, chosen === false && await waitForGate(page, false, 3000), `checked: ${chosen}`);
                check(`${tag}: the message of the withdrawn method is still shown`, await messageShown(), await visibleErrors(page));
            }
            await selectPayment(j, OFFLINE_METHOD);
            check(`${tag}: the message leaves once the shopper chooses the method`, !(await messageShown()), await visibleErrors(page));
            await waitForGate(page);
            const plain = await placeAndWait(j, mail, `${tag}, chosen by hand`);
            check(`${tag}: the order goes through with the method the shopper chose`, plain.order !== null && plain.order.method === OFFLINE_METHOD && plain.onSuccess, `${plain.order?.method ?? 'no order'}; ${await visibleErrors(page)}`);
            h.noProblems(j, tag);
        } finally { await j.close(); }
    }
    // Before ready: the hosted field is held back, so the element exists and has not reported ready.
    for (const fatal of [false, true]) {
        const j = await journey();
        const { page } = j;
        const tag = `guest, ${fatal ? 'fatal ' : ''}error before ready`;
        const lines = [];
        page.on('console', (message) => lines.push(message.text()));
        try {
            await guestCheckout(j, PRODUCTS.vaultSecond, MICHIGAN, fatal ? 'guest early fatal' : 'guest early error');
            await page.route((url) => url.toString().includes(ROUTES.hostedField), async (route) => { await sleep(READY_LIMIT_MS + 10000); await route.continue().catch(() => {}); });
            await page.check(SEL.payment(METHOD.card));
            const row = SEL.paymentRow(METHOD.card);
            await page.waitForSelector(`${row} ${TAG.card}`, { state: 'attached', timeout: 20000 }).catch(() => {});
            const waiting = await page.locator(`${row} ${SEL.rowSkeleton}`).count() > 0 && !(await events(page)).some((e) => e.name === 'hyperion-payment:ready');
            check(`${tag}: the row shows its skeleton and the element has not reported ready`, waiting);
            const sent = Date.now();
            await dispatchFromElement(page, TAG.card, 'hyperion-payment:error', { fatal, message: MESSAGES.early });
            await page.waitForFunction((s) => document.querySelector(s) === null, SEL.rowSkeleton, { timeout: 3000 }).catch(() => {});
            const skeletons = await page.locator(SEL.rowSkeleton).count();
            check(`${tag}: the skeleton leaves at once`, skeletons === 0 && Date.now() - sent < 3500, `${skeletons} skeleton nodes ${Date.now() - sent} ms after the error`);
            const words = await page.evaluate(() => document.querySelector('checkout-app')?.innerText ?? '');
            check(`${tag}: the message is shown`, words.includes(MESSAGES.early), (await visibleErrors(page)).slice(0, 160));
            if (fatal) {
                check(`${tag}: the row is withdrawn`, await page.locator(SEL.payment(METHOD.card)).count() === 0);
            } else {
                check(`${tag}: the row offers to try again`, await page.locator(`${row} ${SEL.loadError} button`).count() === 1);
            }
            await sleep(Math.max(0, READY_LIMIT_MS + 2000 - (Date.now() - sent)));
            const late = lines.filter((line) => line.includes(NOT_READY_LOG));
            check(`${tag}: no "${NOT_READY_LOG}" line is logged after the element reported the error itself`, late.length === 0, late.join(' | ').slice(0, 200));
            h.noProblems(j, tag);
        } finally { await j.close(); }
    }
    // A failed validate(): how many presses the order needs once the element is valid again.
    {
        const j = await journey();
        const { page } = j;
        const tag = 'guest, failed validate()';
        try {
            const mail = await guestCheckout(j, PRODUCTS.form, MICHIGAN, tag);
            await payByCard(j, mail, tag, { slowModule: false });
            await page.evaluate(([name, words]) => {
                const element = document.querySelector(name);
                const validate = element.validate?.bind(element);
                element.validate = () => {
                    window.__e2eValidations = (window.__e2eValidations ?? 0) + 1;
                    if (window.__e2eValidations === 1) {
                        element.dispatchEvent(new CustomEvent('hyperion-payment:invalid', { bubbles: true, composed: true, detail: { message: words } }));
                        return false;
                    }
                    return validate ? validate() : true;
                };
            }, [TAG.card, MESSAGES.incomplete]);
            const mark = j.mark();
            await page.locator(SEL.placeOrder).click();
            await page.waitForSelector(SEL.placeOrderHint, { timeout: 10000 }).catch(() => {});
            await j.settled(800);
            check(`${tag}: the first press is held and no order request is sent`, orderRequests(j, mark).length === 0 && orderCount(mail) === 0 && await waitForGate(page, false, 3000), `${orderRequests(j, mark).length} order requests, hint: ${await text(page, SEL.placeOrderHint)}`);
            await dispatchFromElement(page, TAG.card, 'hyperion-payment:valid', {});
            check(`${tag}: Place Order opens again once the element reports valid`, await waitForGate(page, true, 10000), await text(page, SEL.placeOrderHint));
            const result = await placeAndWait(j, mail, tag);
            check(`${tag}: one press places the order once the element is valid again`, result.order !== null && result.requests.length === 1, `${result.requests.length} order requests, validate() called ${await page.evaluate(() => window.__e2eValidations).catch(() => 'n/a')} times, ${await visibleErrors(page)}`);
            h.noProblems(j, tag);
        } finally { await j.close(); }
    }
};

scenarios.message = async () => {
    sampleOn();
    const cacheVerdict = async (page) => (await (await page.request.get(base + '/checkout/', { headers: { 'X-Magento-Debug': '1' }, maxRedirects: 0 })).headersArray())
        .filter((header) => /^x-magento-cache-debug$/i.test(header.name)).map((header) => header.value).join(',') || 'no verdict';
    const shownMessages = (page) => page.evaluate((s) => [...document.querySelectorAll(`${s} [data-tone]`)].map((e) => ({ tone: e.getAttribute('data-tone'), words: e.textContent.replace(/\s+/g, ' ').trim() })), SEL.messages);
    for (const who of ['guest', 'customer']) {
        for (const kind of who === 'guest' ? ['error', 'warning', 'notice', 'success'] : ['error']) {
            const j = await journey();
            const { page } = j;
            const tag = `${who}, ${kind} message`;
            const words = MESSAGES.back[kind];
            try {
                if (who === 'customer') await login(page);
                await addToCart(page, PRODUCTS.unsupported);
                await page.goto(`${base}${ROUTES.redirectBack}${kind === 'error' ? '' : `?kind=${kind}`}`, { waitUntil: 'load' });
                const mounted = await page.waitForSelector(SEL.placeOrder, { timeout: 40000 }).then(() => true, () => false);
                check(`${tag}: the controller redirects to the checkout, which opens`, mounted && /\/checkout\/?$/.test(new URL(page.url()).pathname), page.url().replace(base, ''));
                const announced = await page.waitForFunction(([regions, text]) => [...document.querySelectorAll(regions)].some((e) => e.textContent.includes(text)), [SEL.announcers, words], { timeout: 8000 }).then(() => true, () => false);
                const first = await shownMessages(page);
                check(`${tag}: the message is shown on the checkout page, once`, first.filter((m) => m.words.includes(words)).length === 1 && first.find((m) => m.words.includes(words))?.tone === kind, JSON.stringify(first).slice(0, 240));
                check(`${tag}: the message is announced`, announced, await page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent.trim()).join(' | '), SEL.announcers));
                await page.reload({ waitUntil: 'load' });
                await page.waitForSelector(SEL.placeOrder, { timeout: 40000 }).catch(() => {});
                await j.settled(1500);
                check(`${tag}: a reload does not repeat it`, !(await shownMessages(page)).some((m) => m.words.includes(words)), JSON.stringify(await shownMessages(page)).slice(0, 200));
                await page.goto(`${base}/checkout/cart/`, { waitUntil: 'load' });
                await j.settled(1500);
                check(`${tag}: it is not carried to the next page`, !(await shownMessages(page)).some((m) => m.words.includes(words)), JSON.stringify(await shownMessages(page)).slice(0, 200));
                if (h.noEdge) {
                    skip(`${tag}: the checkout document is never served from the page cache`, 'no edge cache in front of this store');
                } else {
                    await cacheVerdict(page);
                    const verdict = await cacheVerdict(page);
                    check(`${tag}: the checkout document is never served from the page cache`, !/HIT/i.test(verdict), verdict);
                }
                if (who === 'customer') {
                    await openCheckout(j);
                    await waitForRates(page);
                    await j.settled();
                    const plain = await offlineOrder(j, CUSTOMER.email, `${tag}, cart emptied`);
                    if (plain === null) console.log(`note: ${OFFLINE_METHOD} is not offered, the line stays in the cart of ${CUSTOMER.email}`);
                    else check(`${tag}: an order goes through afterwards`, plain.order !== null && plain.onSuccess, await visibleErrors(page));
                }
                h.noProblems(j, tag);
            } finally { await j.close(); }
        }
    }
};

scenarios.presentation = async () => {
    sampleOn(Object.fromEntries([WALLET.alpha, WALLET.beta, WALLET.gamma].map((code) => [`payment/${code}/active`, '1'])));
    const observeShifts = () => {
        window.__shifts = [];
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
                if (!e.hadRecentInput) window.__shifts.push({ value: e.value, sources: (e.sources || []).slice(0, 3).map((s) => (s.node?.localName ?? s.node?.parentElement?.localName ?? '?') + (s.node?.id ? '#' + s.node.id : '')) });
            }
        }).observe({ type: 'layout-shift', buffered: true });
    };
    /** What a row shows: title, description (and whether the radio is described by it), the logo and its box. */
    const rowFacts = (page, code) => page.evaluate(async ([radio]) => {
        const input = document.querySelector(radio);
        const label = input?.closest('label') ?? null;
        if (label === null) return null;
        const byIds = (ids) => (ids ?? '').split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent.replace(/\s+/g, ' ').trim() ?? '').join(' ');
        const image = label.querySelector('img');
        if (image !== null && !image.complete) await new Promise((resolve) => { image.addEventListener('load', resolve, { once: true }); image.addEventListener('error', resolve, { once: true }); setTimeout(resolve, 8000); });
        const box = image?.getBoundingClientRect();
        return {
            words: label.innerText.replace(/\s+/g, ' ').trim(),
            name: byIds(input.getAttribute('aria-labelledby')),
            described: byIds(input.getAttribute('aria-describedby')),
            logo: image === null ? null : { loaded: image.naturalWidth > 0, alt: image.getAttribute('alt'), width: Math.round(box.width), height: Math.round(box.height), src: image.currentSrc },
        };
    }, [SEL.payment(code)]);
    for (const [who, phone, pay] of [['guest', false, WALLET.alpha], ['guest', true, METHOD.redirect], ['customer', false, WALLET.beta]]) {
        const j = await journey({ phone, ...(phone ? { viewport: { width: 320, height: 568 } } : {}), initScripts: [observeShifts] });
        const { page } = j;
        const tag = `${who}${phone ? ' on a phone 320 px wide' : ''}, row presentation`;
        try {
            const mail = await atPayment(j, who, PRODUCTS.italian, `${who}${phone ? ' phone' : ''} rows`);
            const config = await hyperionConfig(page);
            const redirect = rendererFor(config, METHOD.redirect);
            const family = rendererFor(config, WALLET.alpha);
            check(`${tag}: the redirect entry carries a description and the address of a logo`, typeof redirect?.description === 'string' && redirect.description !== '' && /\.svg(\?|$)/.test(redirect?.logoUrl ?? ''),
                JSON.stringify({ description: redirect?.description, logoUrl: redirect?.logoUrl }).slice(0, 260));
            check(`${tag}: one entry serves the family by pattern, with an answer per code and the withheld code`,
                family?.pattern !== null && family?.methods?.[WALLET.alpha]?.title === WALLET_TITLES.alpha && family?.methods?.[WALLET.beta]?.title === WALLET_TITLES.beta && (family?.withheld ?? []).includes(WALLET.gamma),
                JSON.stringify({ pattern: family?.pattern, methods: family?.methods, withheld: family?.withheld }).slice(0, 400));
            await page.waitForSelector(SEL.payment(WALLET.alpha), { timeout: 40000 }).catch(() => {});
            const rows = await offeredRows(page);
            check(`${tag}: the two served codes of the family have a row, the withheld one has none`, rows.includes(WALLET.alpha) && rows.includes(WALLET.beta) && !rows.includes(WALLET.gamma)
                && await page.locator(`[data-payment-unsupported]:has-text("${WALLET.gamma}")`).count() === 0, rows.join(', '));
            const alpha = await rowFacts(page, WALLET.alpha);
            const beta = await rowFacts(page, WALLET.beta);
            const hosted = await rowFacts(page, METHOD.redirect);
            check(`${tag}: the rows of the family read differently: each shows the title of its code`, alpha?.name === WALLET_TITLES.alpha && beta?.name === WALLET_TITLES.beta, JSON.stringify([alpha?.name, beta?.name]));
            check(`${tag}: each shows the description of its code, tied to its radio`, alpha?.described === family?.methods?.[WALLET.alpha]?.description && beta?.described === family?.methods?.[WALLET.beta]?.description
                && alpha.described !== beta.described && alpha.words.includes(alpha.described), JSON.stringify([alpha?.described, beta?.described]));
            check(`${tag}: the code with a logo shows it in its box of 40 by 24, as decoration; the code without one shows none`,
                alpha?.logo?.loaded === true && alpha.logo.alt === '' && alpha.logo.width === 40 && alpha.logo.height === 24 && beta?.logo === null, JSON.stringify([alpha?.logo, beta?.logo]).slice(0, 300));
            const card = await rowFacts(page, METHOD.card);
            check(`${tag}: the row of the card element shows the logo of its entry, as decoration, and no description`,
                card?.logo?.loaded === true && card.logo.alt === '' && card.logo.width === 40 && card.logo.height === 24 && card.described === '', JSON.stringify(card).slice(0, 300));
            check(`${tag}: the redirect row shows the description and the logo of its entry`, hosted?.described === redirect?.description && hosted?.logo?.loaded === true && hosted.logo.width === 40 && hosted.logo.height === 24,
                JSON.stringify(hosted).slice(0, 300));
            // The rows are in the first frame of a reload: the server prints them, the application takes over.
            await page.reload({ waitUntil: 'load' });
            await page.waitForSelector(SEL.payment(WALLET.alpha), { timeout: 40000 }).catch(() => {});
            await sleep(4000);
            const shifts = await page.evaluate(() => window.__shifts ?? []);
            const cls = shifts.reduce((a, shift) => a + shift.value, 0);
            check(`${tag}: a reload of the checkout with these rows shifts nothing`, cls === 0 && (await offeredRows(page)).includes(WALLET.alpha), cls === 0 ? '' : `${cls.toFixed(4)}: ${shifts.map((shift) => shift.sources.join('|')).join('; ')}`.slice(0, 300));
            await j.settled();
            await selectPayment(j, pay);
            check(`${tag}: Place Order usable with ${pay}`, await waitForGate(page), await text(page, SEL.placeOrderHint));
            if (pay === METHOD.redirect) {
                const before = lastOrder(mail)?.id ?? 0;
                await page.locator(SEL.placeOrder).click();
                const where = await landing(page);
                if (where === 'hosted') await page.locator(SEL.hostedPay).first().click().catch(() => {});
                await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
                const order = lastOrder(mail);
                if (order !== null && order.id > before) orders.push(`${order.increment} (${tag}, ${mail})`);
                check(`${tag}: an order with the redirect method goes through`, order !== null && order.id > before && order.method === pay && page.url().includes('/checkout/onepage/success'), `${where}: ${page.url().replace(base, '')}`);
            } else {
                const result = await placeAndWait(j, mail, tag);
                check(`${tag}: an order with ${pay} goes through and is recorded with that code`, result.order !== null && result.onSuccess && result.order.method === pay, `${JSON.stringify(result.order ?? null).slice(0, 160)} ${await visibleErrors(page)}`);
            }
            h.noProblems(j, tag);
        } finally { await j.close(); }
    }
};

scenarios.load = async () => {
    sampleOn();
    const script = /\/payment-host-[^/]+\.js(\?|$)/;
    const message = 'hc-section-status[section="payment-host"] [data-section-status]';
    for (const who of ['guest', 'customer']) {
        const j = await journey();
        const { page } = j;
        const tag = `${who}, payment script refused`;
        try {
            await page.route(script, (route) => route.abort());
            const mail = await atPayment(j, who, PRODUCTS.form, `${who} refused script`);
            await page.waitForSelector(SEL.payment(METHOD.form), { timeout: 40000 });
            const label = () => page.evaluate((sel) => Math.round(document.querySelector(sel)?.closest('label')?.getBoundingClientRect().height ?? 0), SEL.payment(METHOD.form));
            const height = await label();
            await page.focus(SEL.payment(METHOD.form));
            await page.keyboard.press('Space');
            await page.waitForSelector(message, { timeout: 20000 }).catch(() => {});
            await j.settled(1200);
            const said = await page.locator('checkout-payment [data-section-status]').allInnerTexts();
            const focused = await page.evaluate(() => document.activeElement?.id ?? '');
            check(`${tag}: choosing the form method says once that it could not be loaded`, said.length === 1 && said[0].includes('This payment method could not be loaded.') && said[0].includes('Try again'), JSON.stringify(said));
            check(`${tag}: the radio keeps the focus and its row the height`, `#${focused}` === SEL.payment(METHOD.form) && await label() === height, `${focused}, ${height} px`);
            await page.unroute(script);
            await page.locator(`${message} [data-section-status-action]`).click({ timeout: 5000 }).catch(() => {});
            const input = page.locator(`${SEL.paymentRow(METHOD.form)} input[name="${FORM_FIELD.name}"]`).first();
            await input.waitFor({ timeout: 20000 }).catch(() => {});
            check(`${tag}: "Try again" brings the field of the row and the message goes`, await input.count() === 1 && await page.locator(message).count() === 0);
            await input.fill(FORM_FIELD.value).catch(() => {});
            await input.blur().catch(() => {});
            await j.settled(1000);
            check(`${tag}: Place Order usable with the field filled`, await waitForGate(page), await text(page, SEL.placeOrderHint));
            const result = await placeAndWait(j, mail, tag);
            check(`${tag}: the order goes through`, result.order?.method === METHOD.form && result.onSuccess, JSON.stringify(result.order ?? null).slice(0, 200));
            h.noProblems(j, tag);
        } finally { await j.close(); }
    }
};

scenarios.form = async () => {
    sampleOn();
    const j = await journey();
    const { page } = j;
    try {
        const mail = await guestCheckout(j, PRODUCTS.form, MICHIGAN, 'guest form');
        const entry = rendererFor(await hyperionConfig(page), METHOD.form);
        const field = (entry?.fields ?? []).find((f) => f.name === FORM_FIELD.name);
        check(`the form entry declares the required field "${FORM_FIELD.name}" for additional_data`, entry?.type === 'form' && field?.required === true && field?.target === 'additional_data', JSON.stringify(entry ?? null).slice(0, 300));
        if (field?.pattern) {
            let fits = false;
            try { fits = new RegExp(field.pattern).test(FORM_FIELD.value); } catch { /* checked below */ }
            check(`the test value ${FORM_FIELD.value} matches the declared pattern`, fits, `pattern ${field.pattern}`);
        }
        await selectPayment(j, METHOD.form);
        const input = page.locator(`${SEL.paymentRow(METHOD.form)} input[name="${FORM_FIELD.name}"]`).first();
        await input.waitFor({ timeout: 20000 }).catch(() => {});
        check('the field is rendered in the selected row', await input.count() === 1);
        const mark = j.mark();
        await page.locator(SEL.placeOrder).click({ force: true }).catch(() => {});
        await page.waitForTimeout(800);
        const focused = await page.evaluate(deepActiveElementDescription);
        check('an empty required field blocks Place Order', orderRequests(j, mark).length === 0 && orderCount(mail) === 0);
        expectEqual('the empty required field gets the focus', focused?.name ?? null, FORM_FIELD.name);
        await input.fill(FORM_FIELD.value);
        await input.blur();
        await j.settled(1000);
        check('Place Order usable with the field filled', await waitForGate(page), await text(page, SEL.placeOrderHint));
        const result = await placeAndWait(j, mail, 'guest form');
        check('order placed with the form method', result.order?.method === METHOD.form, JSON.stringify(result.order ?? null));
        expectEqual('the order request carries the value in additional_data', result.requests.at(-1)?.body?.paymentMethod?.additional_data?.[FORM_FIELD.name] ?? null, FORM_FIELD.value);
        let stored = null;
        try { stored = JSON.parse(result.order?.info || 'null')?.[FORM_FIELD.name] ?? null; } catch { stored = result.order?.info ?? null; }
        expectEqual('the value is stored on the order payment', stored, FORM_FIELD.value);
        h.noProblems(j, 'form');
    } finally { await j.close(); }
};

/** The express slot of a page: markup as served (before any script), then as upgraded. */
async function expressState(page, placement) {
    return page.evaluate(([slotSel, boxSel, tag]) => {
        const slot = document.querySelector(slotSel);
        const box = slot?.querySelector(boxSel) ?? null;
        let entries;
        try { entries = JSON.parse(slot?.getAttribute('data-hyperion-express') ?? 'null'); } catch { entries = 'unparsable'; }
        const rect = box?.getBoundingClientRect();
        return {
            slot: slot !== null, entries, box: box !== null, boxMinHeight: box ? parseFloat(getComputedStyle(box).minHeight) || 0 : 0, boxHeight: rect ? Math.round(rect.height) : 0,
            boxTop: rect ? Math.round(rect.top) : null, viewport: window.innerHeight, element: box?.querySelector(tag) !== null && box !== null,
        };
    }, [SEL.expressSlot(placement), SEL.expressBox(EXPRESS_ENTRY_ID), TAG.express]);
}

scenarios.express = async () => {
    sampleOn();
    // Product placement, guest: markup, reserved height, no module before engagement, then the whole flow.
    {
        // A small phone (320 x 568): the button box starts below the fold plus the 200 px look-ahead of <hyperion-express-slot>.
        const j = await journey({ phone: true, viewport: { width: 320, height: 568 } });
        const { page } = j;
        try {
            await page.goto(base + u(PRODUCTS.express), { waitUntil: 'load' });
            await sleep(4000);
            const served = await expressState(page, 'product');
            const entry = Array.isArray(served.entries) ? served.entries.find((e) => e.id === EXPRESS_ENTRY_ID) : null;
            check('product: the express slot is in the page with the sample entry', served.slot && served.box && entry?.tag === TAG.express, JSON.stringify(served).slice(0, 300));
            check('product: the button box reserves its height before the button exists (at least the entry\'s reserved height)', served.boxMinHeight >= (entry?.reservedHeight ?? 45) && served.boxHeight >= (entry?.reservedHeight ?? 45),
                `min-height ${served.boxMinHeight}, height ${served.boxHeight}, reserved ${entry?.reservedHeight}`);
            const moduleUrl = entry?.moduleUrl?.split('?')[0] ?? `/${MODULE_PATH}/`;
            const early = j.requests.filter((r) => r.url.includes(moduleUrl));
            if (served.boxTop !== null && served.boxTop > served.viewport + 200) {
                check('product: no express module request before the shopper engages (box below the fold, untouched page)', early.length === 0, `${early.length} requests of ${moduleUrl}; box top ${served.boxTop}, viewport ${served.viewport}`);
            } else {
                skip('product: no express module request before engagement', `the box is near the viewport at load (top ${served.boxTop}, viewport ${served.viewport}), so it is wanted at once`);
            }
            await page.locator(SEL.expressBox(EXPRESS_ENTRY_ID)).scrollIntoViewIfNeeded();
            await page.mouse.move(50, 50);
            await page.waitForFunction(() => (window.__e2eEvents ?? []).some((e) => e.name === 'hyperion-express:ready'), null, { timeout: 30000 }).catch(() => {});
            const upgraded = await expressState(page, 'product');
            check('product: after engagement the module loads and the button reports hyperion-express:ready inside its box', upgraded.element && (await events(page)).some((e) => e.name === 'hyperion-express:ready'),
                `${JSON.stringify(upgraded).slice(0, 200)}; events ${JSON.stringify(await events(page)).slice(0, 200)}`);
            check('product: the box keeps its height once the button is in it', upgraded.boxHeight === served.boxHeight, `${served.boxHeight} -> ${upgraded.boxHeight}`);

            const mark = j.mark();
            await page.locator(`${SEL.expressBox(EXPRESS_ENTRY_ID)} ${SEL.expressButton}`).first().click();
            await page.waitForURL((url) => ROUTES.hostedPage.test(url.pathname), { timeout: 60000 }).catch(() => {});
            const since = j.requestsSince(mark);
            check('product: the express button adds the product through the add to cart request first', since.some((r) => r.method === 'POST' && /\/checkout\/cart\/add/.test(r.url)),
                since.map((r) => `${r.method} ${r.url.replace(base, '')}`).slice(0, 8).join(', '));
            check(`product: then asks ${ROUTES.expressStart} and the browser is on the fake hosted page`, since.some((r) => r.url.includes(ROUTES.expressStart)) && ROUTES.hostedPage.test(new URL(page.url()).pathname), page.url().replace(base, ''));
            const before = Number(sql('select ifnull(max(entity_id), 0) from sales_order'));
            await page.locator(SEL.hostedPay).first().click().catch(() => {});
            await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
            const row = sql(`select o.increment_id, p.method, group_concat(i.sku), ifnull(p.additional_information, '') from sales_order o join sales_order_payment p on p.parent_id = o.entity_id join sales_order_item i on i.order_id = o.entity_id where o.entity_id > ${before} group by o.entity_id order by o.entity_id desc limit 1`);
            const [increment, method, skus, info] = row.split('\t');
            if (increment) orders.push(`${increment} (express product, guest)`);
            check('product: Pay places the order and lands on the success page', page.url().includes('/checkout/onepage/success') && method === METHOD.redirect, `${page.url().replace(base, '')} ${row}`);
            check('product: the order holds the product of the page', (skus ?? '') !== '', skus ?? 'no order');
            check('product: the order is marked as an express order (payment sample_express)', /"sample_express":"?1/.test(info ?? ''), info ?? 'no order');
            h.noProblems(j, 'product express');
        } finally { await j.close(); }
    }
    // Cart placement, customer.
    {
        const j = await journey();
        const { page } = j;
        try {
            await login(page);
            await addToCart(page, PRODUCTS.expressCart);
            await page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
            const served = await expressState(page, 'cart');
            check('cart: the express slot is in the totals card with the sample entry and a reserved box', served.slot && served.box && served.boxMinHeight >= 45, JSON.stringify(served).slice(0, 300));
            await page.locator(SEL.expressBox(EXPRESS_ENTRY_ID)).scrollIntoViewIfNeeded();
            await page.mouse.move(60, 60);
            await page.waitForFunction(() => (window.__e2eEvents ?? []).some((e) => e.name === 'hyperion-express:ready'), null, { timeout: 30000 }).catch(() => {});
            const before = lastOrder(CUSTOMER.email)?.id ?? 0;
            await page.locator(`${SEL.expressBox(EXPRESS_ENTRY_ID)} ${SEL.expressButton}`).first().click().catch(() => {});
            await page.waitForURL((url) => ROUTES.hostedPage.test(url.pathname), { timeout: 60000 }).catch(() => {});
            await page.locator(SEL.hostedPay).first().click().catch(() => {});
            await page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout: 60000 }).catch(() => {});
            const order = lastOrder(CUSTOMER.email);
            const placed = order !== null && order.id > before;
            if (placed) orders.push(`${order.increment} (express cart, customer)`);
            check('cart: the customer completes an express order from the cart', placed && order.method === METHOD.redirect && page.url().includes('/checkout/onepage/success'), `${page.url().replace(base, '')} ${JSON.stringify(order ?? null)}`);
            h.noProblems(j, 'cart express');
        } finally { await j.close(); }
    }
    // Catalog mode blocks guests: no slot anywhere.
    {
        h.withConfig('catalog mode for guests', { [CONFIG.catalogMode]: '1', [CONFIG.catalogModeGroups]: '1' });
        const j = await journey();
        try {
            await j.page.goto(base + u(PRODUCTS.express), { waitUntil: 'load' });
            const state = await j.page.evaluate(() => ({ slots: document.querySelectorAll('hyperion-express-slot').length, boxes: document.querySelectorAll('[data-hyperion-express-button]').length, form: document.querySelector('#product_addtocart_form') !== null }));
            check('catalog mode: a guest product page carries no express slot', state.slots === 0 && state.boxes === 0 && !state.form, JSON.stringify(state));
            h.noProblems(j, 'catalog mode');
        } finally { await j.close(); }
    }
};

scenarios.cls = async () => {
    sampleOn();
    const observeShifts = () => {
        window.__shifts = [];
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
                if (!e.hadRecentInput) window.__shifts.push({ value: e.value, sources: (e.sources || []).slice(0, 3).map((s) => (s.node?.localName ?? s.node?.parentElement?.localName ?? '?') + (s.node?.id ? '#' + s.node.id : '')) });
            }
        }).observe({ type: 'layout-shift', buffered: true });
    };
    for (const phone of [false, true]) {
        const j = await journey({ phone, initScripts: [observeShifts] });
        const { page } = j;
        try {
            await addToCart(page, PRODUCTS.express);
            const cdp = await j.ctx.newCDPSession(page);
            await cdp.send('Network.enable');
            await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1.5 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
            await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
            for (const [label, target, placement] of [['product', base + u(PRODUCTS.express), 'product'], ['cart', base + '/checkout/cart/', 'cart']]) {
                await page.goto('about:blank');
                await page.goto(target, { waitUntil: 'load' });
                await sleep(5000);
                await page.locator(SEL.expressBox(EXPRESS_ENTRY_ID)).scrollIntoViewIfNeeded().catch(() => {});
                await page.mouse.move(40, 40);
                await page.waitForFunction(() => (window.__e2eEvents ?? []).some((e) => e.name === 'hyperion-express:ready'), null, { timeout: 30000 }).catch(() => {});
                await sleep(2500);
                const shifts = await page.evaluate(() => window.__shifts ?? []);
                const cls = shifts.reduce((a, s) => a + s.value, 0);
                const state = await expressState(page, placement);
                check(`${label} (${phone ? 'phone' : 'desktop'}, slow network, 4x slower CPU): the express button is active`, state.element, JSON.stringify(state).slice(0, 200));
                check(`${label} (${phone ? 'phone' : 'desktop'}, slow network, 4x slower CPU): layout shift 0 with the express button`, cls === 0, cls === 0 ? '' : `${cls.toFixed(4)}: ${shifts.map((s) => s.sources.join('|')).join('; ').slice(0, 200)}`);
            }
            h.noProblems(j, phone ? 'phone' : 'desktop');
        } finally { await j.close(); }
    }
};

scenarios.unsupported = async () => {
    sampleOn();
    let report = '';
    try { report = magento(`${CLI} 2>&1`); } catch (e) { report = String(e.stdout ?? '') + String(e.stderr ?? e.message); }
    check(`bin/magento ${CLI} runs and prints one row per active method`, /supported|no renderer/i.test(report), report.split('\n').slice(0, 6).join(' / ').slice(0, 300));
    // The method code of a row: the first lower case token that is not a store code or a status word.
    const notCodes = new Set([...sql('select code from store').split('\n'), 'no', 'renderer', 'supported', 'element', 'redirect', 'form', 'builtin']);
    const codeOf = (line) => (line.match(/\b[a-z][a-z0-9_]*\b/g) ?? []).find((token) => !notCodes.has(token)) ?? null;
    const unsupportedInCli = [...new Set(report.split('\n').filter((l) => /no renderer/i.test(l)).map(codeOf).filter(Boolean))];
    check(`bin/magento ${CLI} lists the sample methods as supported`, Object.values(METHOD).filter((c) => c !== METHOD.vault).every((code) => report.split('\n').some((l) => l.includes(code) && /\bsupported\b/i.test(l) && !/no renderer/i.test(l))),
        report.split('\n').filter((l) => l.includes('hyperion_sample')).join(' / ').slice(0, 300));

    const j = await journey();
    const { page } = j;
    try {
        await guestCheckout(j, PRODUCTS.unsupported, MICHIGAN, 'guest unsupported');
        // What the server offered for the quote, against what the shopper sees.
        const offered = await page.evaluate(async () => {
            const cfg = JSON.parse(document.querySelector('#checkout-config')?.textContent ?? '{}');
            const masked = cfg.quoteData?.entity_id;
            if (!masked) return null;
            const store = cfg.storeCode ?? 'default';
            const res = await fetch(`/rest/${store}/V1/guest-carts/${masked}/payment-methods`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
            return res.ok ? (await res.json()).map((m) => m.code) : null;
        });
        const shown = await offeredRows(page);
        // A vault method with an entry is hidden for a shopper without a saved token: only codes with no entry count.
        const config = await hyperionConfig(page);
        const hidden = (offered ?? []).filter((code) => !shown.includes(code) && !shown.some((s) => s.startsWith(code + '_')) && rendererFor(config, code) === undefined);
        console.log(`offered by the server: ${(offered ?? []).join(', ')}; shown: ${shown.join(', ')}; hidden: ${hidden.join(', ') || 'none'}`);
        // A method with no entry that still got a selectable row is the defect itself: it is not in `hidden`.
        const selectable = (offered ?? []).filter((code) => rendererFor(config, code) === undefined && shown.includes(code));
        if (hidden.length === 0 && selectable.length === 0) {
            skip('an active method with no renderer entry', `every method the server offers this quote has an entry (offered: ${(offered ?? []).join(', ')}); the CLI names as unsupported: ${unsupportedInCli.join(', ') || 'none'}`);
        } else {
            // The page's own switch decides: developer mode shows the diagnostic rows without the query parameter.
            const showsDiagnostics = config?.debug?.showUnsupportedPayments === true;
            const rows = await page.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => ({
                code: el.getAttribute('data-payment-unsupported'), disabled: el.querySelector('input')?.disabled ?? true,
            })), SEL.diagnosticAny);
            if (showsDiagnostics) {
                check('a method with no entry is not selectable; the page shows diagnostics (developer mode): one disabled diagnostic row per hidden method',
                    selectable.length === 0 && hidden.every((code) => rows.filter((r) => r.code === code && r.disabled).length === 1),
                    `hidden: ${hidden.join(', ')}; diagnostic rows ${JSON.stringify(rows)}; selectable ${selectable.join(', ') || 'none'}`);
            } else {
                check('a method with no entry is not offered to the shopper (no diagnostics on this page): no row and no diagnostic row',
                    selectable.length === 0 && rows.length === 0, `hidden: ${hidden.join(', ')}; diagnostic rows ${rows.length}`);
            }
            check(`bin/magento ${CLI} names the hidden methods as having no renderer`, hidden.every((code) => report.split('\n').some((l) => l.includes(code) && /no renderer/i.test(l))), `hidden ${hidden.join(', ')}; cli: ${unsupportedInCli.join(', ')}`);
            await openCheckout(j, `?${DEBUG_PARAM}`);
            await waitForRates(page);
            await j.settled();
            const diagnostic = await page.evaluate(([sel, codes]) => [...document.querySelectorAll(sel)].map((el) => ({ text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 160), disabled: el.querySelector('input')?.disabled ?? true, codes: codes.filter((c) => el.textContent.includes(c) || el.outerHTML.includes(c)) })), [SEL.diagnosticAny, hidden]);
            if (showsDiagnostics) {
                check(`developer mode, with ?${DEBUG_PARAM}: every hidden method is a disabled diagnostic row naming its code`, hidden.every((code) => diagnostic.some((d) => d.codes.includes(code) && d.disabled)), JSON.stringify(diagnostic).slice(0, 300));
            } else {
                check(`another mode than developer: ?${DEBUG_PARAM} shows no diagnostic row`, diagnostic.length === 0, JSON.stringify(diagnostic).slice(0, 300));
            }
            check('the diagnostic rows are never selected', !hidden.includes(await page.evaluate(() => document.querySelector('payment-method-row input:checked')?.id.replace('hc-pay-', '') ?? '')));
        }
        h.noProblems(j, 'shopper');
    } finally { await j.close(); }

    // Admin: the system message names the hidden methods.
    h.onCleanup('temporary admin user', () => sql(`delete from admin_user where username = ${quote(ADMIN.user)}`));
    magento(`admin:user:create --admin-user=${ADMIN.user} --admin-password=${ADMIN.password} --admin-email=${ADMIN.user}@example.com --admin-firstname=Hyperion --admin-lastname=E2E > /dev/null`);
    const a = await h.newJourney();
    try {
        await a.page.goto(base + '/admin/', { waitUntil: 'domcontentloaded' });
        await a.page.fill('input[name="login[username]"]', ADMIN.user);
        await a.page.fill('input[name="login[password]"]', ADMIN.password);
        await Promise.all([a.page.waitForURL(/\/admin\/(admin\/)?(dashboard|index)/, { timeout: 30000 }).catch(() => {}), a.page.click('button.action-login')]);
        check('admin: signed in', /dashboard|index/.test(a.page.url()), a.page.url().replace(base, ''));
        await a.page.waitForLoadState('networkidle').catch(() => {});
        const messages = await a.page.evaluate(() => [...document.querySelectorAll('#system_messages, .message-system, .message-system-list, .messages')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
        if (unsupportedInCli.length === 0) {
            check('admin: no "no checkout renderer" system message while every active method is supported', !ADMIN_MESSAGE.test(messages), messages.slice(0, 300));
        } else {
            check('admin: the system message names the methods with no checkout renderer', ADMIN_MESSAGE.test(messages) && unsupportedInCli.slice(0, 10).every((code) => messages.includes(code)), messages.slice(0, 300));
        }
    } finally { await a.close(); }
};

scenarios.italian = async () => {
    const storeCode = sql("select s.code from store s join core_config_data c on c.scope = 'stores' and c.scope_id = s.store_id and c.path = 'general/locale/code' and c.value = 'it_IT' where s.is_active = 1 order by s.store_id limit 1");
    if (storeCode === '') { skip('Italian store view', 'no active store view has the it_IT locale'); return; }
    const csvFile = path.join(REPO, 'dev', 'modules', 'Magentofullstackdev', 'HyperionSamplePsp', 'i18n', 'it_IT.csv');
    if (!existsSync(csvFile)) { check('the sample module ships an it_IT catalog', false, csvFile); return; }
    // Two column CSV, double quotes optional.
    const catalog = new Map(readFileSync(csvFile, 'utf8').split('\n').map((line) => line.match(/^"?((?:[^"]|"")*?)"?\s*,\s*"?((?:[^"]|"")*?)"?\s*$/)).filter(Boolean).map((m) => [m[1].replace(/""/g, '"'), m[2].replace(/""/g, '"')]));
    sampleOn();
    const useStoreCode = sql("select ifnull((select value from core_config_data where path = 'web/url/use_store' and scope = 'default'), '0')") === '1';
    const storeBase = useStoreCode ? `${base}/${storeCode}` : base;
    const j = await journey();
    const { page } = j;
    try {
        if (!useStoreCode) {
            // The store switcher's own link (a `___store` query alone changes one request, not the session).
            await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
            const href = await page.evaluate((code) => [...document.querySelectorAll('a[href]')].map((a) => a.href).find((url) => url.includes(`___store=${code}`) || url.includes(`___store/${code}`)) ?? null, storeCode);
            check(`${storeCode}: the store switcher offers the Italian store view`, href !== null);
            if (href === null) return;
            await page.goto(href, { waitUntil: 'domcontentloaded' });
        }
        await page.goto(storeBase + u(PRODUCTS.italian), { waitUntil: 'domcontentloaded' });
        await page.waitForSelector(`${SEL.addToCartForm} button[type="submit"]`, { timeout: 30000 });
        await page.waitForFunction((form) => window.htmx !== undefined && document.querySelector(`${form} input[name="form_key"]`)?.value, SEL.addToCartForm, { timeout: 30000 }).catch(() => {});
        await Promise.all([
            page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 40000 }).catch(() => null),
            page.click(`${SEL.addToCartForm} button[type="submit"]`),
        ]);
        await page.goto(storeBase + '/checkout/', { waitUntil: 'load' });
        await page.waitForSelector(SEL.placeOrder, { timeout: 40000 });
        const servedStore = await page.evaluate((sel) => JSON.parse(document.querySelector(sel)?.textContent ?? '{}').storeCode ?? null, SEL.config);
        expectEqual(`${storeCode}: the checkout is served for the Italian store view`, servedStore, storeCode);
        const config = await hyperionConfig(page);
        const entries = (config?.paymentRenderers ?? []).filter((e) => Object.values(METHOD).includes(e.method) || /hyperion_sample/.test(e.pattern ?? ''));
        const pairs = entries.flatMap((e) => Object.entries(e.phrases ?? {}).map(([source, shown]) => ({ entry: e.id, source, shown, wanted: catalog.get(source) ?? null })));
        const translatable = pairs.filter((p) => p.wanted !== null && p.wanted !== p.source);
        check(`${storeCode}: the sample entries carry phrases with an Italian translation in the module catalog`, translatable.length > 0, JSON.stringify(pairs).slice(0, 300));
        const wrong = translatable.filter((p) => p.shown !== p.wanted);
        check(`${storeCode}: every sample phrase arrives translated`, translatable.length > 0 && wrong.length === 0, JSON.stringify(wrong).slice(0, 300));
        await page.fill(SEL.email, email('italian'));
        await page.locator(SEL.email).blur();
        await fillAddress(page, 'shipping', { ...MICHIGAN, country: 'IT', postcode: '20121', city: 'Milano', region: 'Milano', telephone: '0212345678' });
        await waitForRates(page);
        await j.settled();
        if (await page.locator(SEL.payment(METHOD.card)).count()) {
            await selectPayment(j, METHOD.card);
            await page.waitForFunction(() => (window.__e2eEvents ?? []).some((e) => e.name === 'hyperion-payment:ready'), null, { timeout: 30000 }).catch(() => {});
            const shownText = await page.locator(TAG.card).first().innerText().catch(() => '');
            const sample = translatable.find((p) => shownText.includes(p.wanted));
            check(`${storeCode}: the card element shows an Italian phrase`, sample !== undefined, `${shownText.replace(/\s+/g, ' ').slice(0, 200)}`);
        } else {
            check(`${storeCode}: the sample card row is offered in the Italian store view`, false, (await offeredRows(page)).join(', '));
        }
        h.noProblems(j, 'italian');
    } finally { await j.close(); }
};

scenarios.inactive = async () => {
    h.withConfig('sample payment methods off', { [CONFIG.sampleEnabled]: '0' });
    const paypalOn = sql("select ifnull((select value from core_config_data where path = 'payment/paypal_express/active' and scope = 'default'), '0')") === '1';
    const j = await journey();
    const { page } = j;
    try {
        await page.goto(base + u(PRODUCTS.inactive), { waitUntil: 'load' });
        const product = await page.evaluate((id) => ({ sample: document.querySelectorAll(`[data-hyperion-express-button="${id}"]`).length, slots: document.querySelectorAll('hyperion-express-slot').length }), EXPRESS_ENTRY_ID);
        expectEqual('product page: no sample express button', product.sample, 0);
        if (!paypalOn) expectEqual('product page: no express slot markup with PayPal off', product.slots, 0);
        const mail = await guestCheckout(j, PRODUCTS.inactive, MICHIGAN, 'guest inactive');
        const shown = await offeredRows(page);
        check('checkout: no sample method row', !shown.some((code) => code.startsWith('hyperion_sample')), shown.join(', '));
        const config = await hyperionConfig(page);
        check('checkout: the config carries no sample entry', !(config?.paymentRenderers ?? []).some((e) => (e.method ?? e.pattern ?? '').includes('hyperion_sample')), JSON.stringify((config?.paymentRenderers ?? []).map((e) => e.id)));
        const code = shown.includes('checkmo') ? 'checkmo' : shown[0];
        await selectPayment(j, code);
        await waitForGate(page);
        const result = await placeAndWait(j, mail, 'guest inactive');
        check(`checkout: a plain order is placed (${code})`, result.order !== null, await visibleErrors(page));
        const sample = sampleRequests(j).map((r) => r.url.replace(base, ''));
        check('no request for any sample module during the whole journey', sample.length === 0, sample.slice(0, 5).join(', '));
        // A first-party delivery kit listed in the config loads the shipping extension host and its own chunk: the only extension chunks allowed.
        const report = extensionChunkReport(j.requests.map((r) => r.url), config);
        check('the build manifest names every extension chunk', Object.values(report.forbidden).every(Boolean), Object.entries(report.forbidden).map(([k, v]) => `${k} ${v}`).join(', '));
        check('no extension runtime chunk during the whole journey', report.ok, report.detail.replaceAll(base, ''));
        if (!paypalOn) {
            const expressPatterns = Object.values(builtChunkPatterns(EXPRESS_SOURCES)).filter(Boolean);
            const express = j.requests.filter((r) => expressPatterns.some((re) => re.test(r.url))).map((r) => r.url.replace(base, ''));
            check('no express chunk with PayPal off and no sample button', express.length === 0, express.slice(0, 5).join(', '));
        } else {
            skip('no express chunk', 'PayPal Express is active on this install, its button uses the express slot');
        }
        h.noProblems(j, 'inactive');
    } finally { await j.close(); }
};

await h.runScenarios(scenarios, () => ({ orders }));
