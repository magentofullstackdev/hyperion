#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Live check of Magento's Persistent Shopping Cart: what a visitor sees whom the cookie remembers, and what that
// visitor must never see of the customer.
// Usage: node e2e/pw-persistent.mjs <baseUrl> <slotDir> [--only remembered,cached,checkout,notyou,signedin,payments,express,braintree,guest,cartoff,inline] [--shots dir]
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
//
// "Remembered" below: a customer signed in with Remember Me ticked, then only the session cookie is dropped.
//   remembered  the cart is back, the account menu and the navigation drawer greet by the first name and offer
//               "Not you?" and no Sign Out, the wish list of the customer is not counted
//   cached      a category page is a Varnish hit and its HTML names nobody
//   checkout    the checkout page carries no data of the customer; the visitor orders as a guest; with guest checkout
//               off the visitor is sent to the login page
//   notyou      "Not you?" ends the remembered session: cookie gone, cart empty, plain guest menu
//   signedin    the customer who signs in again does not find the address a visitor typed; an address typed while
//               signed in is kept
//   payments    the guest gift message answers no customer id; the PayPal Express buttons and token request carry no
//               customer (skipped when the method is not available). The token request needs PayPal's sandbox
//   express     the PayPal Express review page: a payment the customer left on the cart (payer id and address)
//               is not shown to the visitor, who is sent to the cart (skipped while PayPal Express is not active)
//   braintree   the review page of a Braintree wallet: what the customer left there is not shown to the visitor, who
//               pays with a wallet as a guest (skipped without PayPal_Braintree in sandbox mode)
//   guest       a visitor who never signed in: the typed address survives a reload
//   cartoff     `persistent/options/shopping_cart` 0: greeted, without the customer's cart
//   inline      Remember Me in the login of the checkout page writes the cookie, unticked it does not
//
// The run sets `persistent/options/*`, `checkout/options/enable_guest_checkout_login` and, for one check,
// `checkout/options/guest_checkout`, and puts every row back as found, also when interrupted. The customer of the run
// (e2e/fixtures/customer-fixture.php) is deleted at the end; the order of the guest stays. Needs the customer_login
// reCAPTCHA type cleared for the run (see docs/development.md).
// Prints numbered PASS / FAIL / SKIP lines and a JSON summary; exit code 1 on any failure.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAINTREE_SETTINGS, braintreeMissing } from './lib/braintree-buttons.mjs';
import { createHarness, sleep } from './lib/harness.mjs';

const PARTS = ['remembered', 'cached', 'checkout', 'notyou', 'signedin', 'payments', 'express', 'braintree', 'guest', 'cartoff', 'inline'];
const h = await createHarness({ usage: `<baseUrl> <slotDir> [--only ${PARTS.join(',')}] [--shots dir]`, parts: PARTS });
const { base, u, check, expectEqual, skip, compose, sql, quote, copyToPhp, onCleanup, withConfig, newJourney, noProblems, shot, runScenarios } = h;

const PRODUCT = '/joust-duffle-bag.html';
const CATEGORY = '/gear/bags.html';
const COOKIE = 'persistent_shopping_cart';
const RUN = String(Date.now()).slice(-8);
const CUSTOMER = { email: `persistent.${RUN}@example.com`, password: `Remember-${RUN}`, firstname: 'Hyperion', street: '6146 Honey Bluff Parkway', telephone: '5553334444' };
const VISITOR = { email: `visitor.${RUN}@example.com`, firstname: 'Visitor', lastname: 'Elsewhere', street: `${RUN} Visitor Road`, city: 'Austin', region: 'Texas', region_id: 57, region_code: 'TX', postcode: '73301', telephone: '5551112222' };
const OWN = { ...VISITOR, firstname: 'Own', lastname: 'Typed', street: `${RUN} Own Street` };

// ------------------------------------------------------------ the install
const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (args) => JSON.parse(compose('php-fpm', `php /tmp/customer-fixture.php /var/www/html ${args}`, 'www-data').trim().split('\n').pop());
copyToPhp(path.join(here, 'fixtures', 'customer-fixture.php'));
onCleanup('customer of the run', () => { fixture(`${CUSTOMER.email} --remove`); compose('php-fpm', 'rm -f /tmp/customer-fixture.php'); });
const customerId = fixture(`${CUSTOMER.email} '${CUSTOMER.password}' --apply`).customer_id;
const PERSISTENT = {
    'persistent/options/enabled': 1,
    'persistent/options/remember_enabled': 1,
    'persistent/options/remember_default': 1,
    'persistent/options/shopping_cart': 1,
    // "Clear Persistence on Sign Out": while on, core also drops the cookie of a visitor whose session is gone.
    'persistent/options/logout_clear': 0,
};
withConfig('persistent cart', { ...PERSISTENT, 'checkout/options/enable_guest_checkout_login': 1 });

// ------------------------------------------------------------ journeys
const hasCookie = async (j) => (await j.ctx.cookies()).some((c) => c.name === COOKIE && c.value !== '');
const restCall = (page, method, route, body) => page.evaluate(async ([m, r, b]) => {
    const answer = await fetch(r, { method: m, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: b ? JSON.stringify(b) : undefined });
    const text = await answer.text();
    let data = text.slice(0, 300);
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: answer.status, body: data };
}, [method, `${base}/rest/V1/${route}`, body ?? null]);

async function signIn(j, remember = true) {
    await j.page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
    await j.page.fill('#email', CUSTOMER.email);
    await j.page.fill('#pass', CUSTOMER.password);
    const box = j.page.locator('#login-form input[name="persistent_remember_me"]');
    if (await box.count()) await box.setChecked(remember);
    await j.page.click('#login-form button[type="submit"]');
    await j.page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 30000 });
}
async function addToCart(j) {
    await j.page.goto(base + u(PRODUCT), { waitUntil: 'networkidle' });
    await Promise.all([
        j.page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 40000 }),
        j.page.click('#product_addtocart_form button[type="submit"]'),
    ]);
    await quiet(j, 1000);
}
/** Waits for the network to rest. A request a navigation cuts off is never reported as finished, hence the limit. */
const quiet = (j, ms) => j.settled(ms, ms + 6000);
const forgetSession = (j) => j.ctx.clearCookies({ name: 'PHPSESSID' });
/** A customer with a cart, remembered on the device and not signed in. */
async function rememberedJourney(prepare = async () => {}) {
    const j = await newJourney();
    await signIn(j);
    await addToCart(j);
    await prepare(j);
    await forgetSession(j);
    return j;
}
/** The header state as the page requests it, parsed. */
async function headerState(j) {
    const answer = await j.ctx.request.get(base + '/hyperion/header/state', { headers: { 'HX-Request': 'true', 'HX-Current-URL': base + '/' } });
    const html = await answer.text();
    return j.page.evaluate((markup) => {
        const doc = new DOMParser().parseFromString(markup, 'text/html');
        const greeting = doc.querySelector('[data-hyperion-remembered]');
        const drawer = doc.getElementById('hyperion-remembered-mobile');
        const signOut = doc.getElementById('hyperion-sign-out-mobile');
        return {
            greeting: greeting?.querySelector('[data-hyperion-remembered-greeting]')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
            sameParagraph: !!greeting && greeting.matches('p') && greeting.querySelector('[data-hyperion-not-you]')?.closest('p') === greeting,
            notYou: greeting?.querySelector('[data-hyperion-not-you]')?.getAttribute('href') ?? null,
            signIn: [...doc.querySelectorAll('a[href*="customer/account/login"]')].length > 0,
            signOut: [...doc.querySelectorAll('a[href*="customer/account/logout"], form[action*="customer/account/logout"]')].length > 0,
            // The account boxes of the navigation drawer: null when the answer does not set both.
            drawer: drawer && signOut && {
                greeting: drawer.querySelector('[data-hyperion-remembered-greeting]') !== null,
                signOut: signOut.querySelector('a[href*="customer/account/logout"]') !== null,
                empty: drawer.childNodes.length === 0 && signOut.childNodes.length === 0,
            },
            html: markup,
        };
    }, html);
}
async function openCheckout(j) {
    await j.page.goto(base + '/checkout/', { waitUntil: 'load' });
    await j.page.waitForSelector('[data-hyperion-place-order] button', { timeout: 40000 });
    await quiet(j, 1200);
}
const checkoutConfig = (page) => page.evaluate(() => JSON.parse(document.getElementById('checkout-config').textContent));
const cartLines = async (j) => {
    const html = await (await j.ctx.request.get(base + '/checkout/cart/')).text();
    return (html.match(/Joust Duffle Bag/g) ?? []).length;
};
/** What of the customer a text shows. `name` only where a greeting is not expected. */
const leaks = (text, { name = true } = {}) => ['email', 'street', 'telephone'].filter((key) => text.includes(CUSTOMER[key]))
    .concat(name && text.includes('Hyperion Checker') ? ['name'] : []);
const restAddress = (a, extra = {}) => ({ firstname: a.firstname, lastname: a.lastname, street: [a.street], city: a.city, region: a.region, region_id: a.region_id, region_code: a.region_code, country_id: 'US', postcode: a.postcode, telephone: a.telephone, ...extra });
const shippingBody = (address) => ({ addressInformation: { shipping_address: address, billing_address: address, shipping_method_code: 'flatrate', shipping_carrier_code: 'flatrate' } });
async function fillCheckout(page, a) {
    await page.fill('#hc-contact-email', a.email);
    await page.locator('#hc-contact-email').blur();
    for (const [name, value] of [['firstname', a.firstname], ['lastname', a.lastname]]) await page.fill(`#hc-shipping-${name}`, value);
    await page.selectOption('#hc-shipping-country_id', 'US');
    for (const [name, value] of [['street_0', a.street], ['postcode', a.postcode], ['city', a.city]]) await page.fill(`#hc-shipping-${name}`, value);
    await page.selectOption('#hc-shipping-region_id', { label: a.region });
    await page.fill('#hc-shipping-telephone', a.telephone);
    await page.locator('#hc-shipping-telephone').blur();
}
const formValue = (page, name) => page.evaluate((n) => document.querySelector(`#hc-shipping-${n}`)?.value ?? null, name);
const activeQuote = () => sql(`select entity_id from quote where customer_id = ${customerId} and is_active = 1 order by entity_id desc limit 1`);
/** The customer picks the saved address in the checkout before leaving: the cart then holds the customer's address and email. */
async function chooseSavedAddress(page) {
    const book = (await restCall(page, 'GET', 'carts/mine')).body.customer.addresses[0];
    const own = { ...restAddress({ ...CUSTOMER, lastname: 'Checker', city: book.city, region: book.region.region, region_id: book.region_id, region_code: book.region.region_code, postcode: book.postcode }), customer_address_id: book.id, email: CUSTOMER.email };
    const saved = await restCall(page, 'POST', 'carts/mine/shipping-information', shippingBody(own));
    check('the customer chose a saved address before leaving', saved.status === 200, `${saved.status}`);
}
/** A column of a row, as hex, so that any value survives the trip back ('NULL' for SQL NULL). */
const sqlHex = (table, column, where) => sql(`select ifnull(hex(${column}), 'NULL') from ${table} where ${where} limit 1`);
const fromHex = (hex) => (hex === 'NULL' ? 'NULL' : `unhex('${hex}')`);

// ------------------------------------------------------------ scenarios
await runScenarios({
    remembered: async () => {
        const j = await newJourney();
        await j.page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
        const row = await j.page.evaluate(() => {
            const box = document.querySelector('#login-form input[name="persistent_remember_me"]');
            return box && { labelled: (box.labels?.length ?? 0) > 0, checked: box.checked, hint: document.querySelector('#login-form details summary') !== null };
        });
        expectEqual('the login page offers Remember Me, labelled, ticked as configured, with its hint', row, { labelled: true, checked: true, hint: true });
        await j.page.goto(base + '/customer/account/create/', { waitUntil: 'networkidle' });
        check('the registration page offers Remember Me', await j.page.locator('form input[name="persistent_remember_me"]').count() === 1);
        await signIn(j);
        check('signing in with Remember Me writes the cookie', await hasCookie(j));
        await addToCart(j);
        const productId = await j.page.locator('#product_addtocart_form [name="product"]').first().inputValue();
        await j.page.evaluate(async (id) => {
            const key = document.querySelector('#product_addtocart_form input[name="form_key"]').value;
            await fetch('/wishlist/index/add/', { method: 'POST', body: new URLSearchParams({ product: id, form_key: key }) });
        }, productId);
        const wished = Number(sql(`select count(*) from wishlist_item i join wishlist w on w.wishlist_id = i.wishlist_id where w.customer_id = ${customerId}`));
        const signedIn = await headerState(j);
        check('a signed-in customer gets no "Not you?"', signedIn.greeting === null && signedIn.signOut, `${signedIn.greeting}`);
        expectEqual('the drawer of a signed-in customer gets Sign Out and no greeting', signedIn.drawer, { greeting: false, signOut: true, empty: false });

        await forgetSession(j);
        await j.page.goto(base + '/', { waitUntil: 'networkidle' });
        const state = await headerState(j);
        expectEqual('the account menu greets by the first name', state.greeting, `Welcome back, ${CUSTOMER.firstname}`);
        check('"Not you?" sits in the paragraph of the greeting, which says whom it is about', state.sameParagraph);
        check('"Not you?" leads to the action that ends the remembered session', /\/persistent\/index\/unsetCookie\/?$/.test(state.notYou ?? ''), `${state.notYou}`);
        check('the menu still offers Sign In and no Sign Out', state.signIn && !state.signOut);
        expectEqual('the header state carries no other data of the customer', leaks(state.html), []);
        check('the wish list of the customer is not shown', wished === 1 && !state.html.includes(`"${productId}"`) && !new RegExp(`data-[a-z-]*wishlist[a-z-]*="[^"]*\\b${productId}\\b`).test(state.html), `${wished} item stored`);
        check('the cart is back', await cartLines(j) > 0);
        await j.page.waitForFunction(() => document.querySelector('[data-hyperion-not-you]') !== null, null, { timeout: 15000 }).catch(() => {});
        check('the page received the greeting through its header state request', await j.page.locator('[data-hyperion-not-you]').count() > 0);
        await shot(j.page, 'remembered-home');
        await j.page.setViewportSize({ width: 390, height: 844 });
        await j.page.locator('hyperion-dropdown[placement="drawer"] button[slot="trigger"]').first().click();
        const drawer = j.page.locator('#hyperion-remembered-mobile [data-hyperion-not-you]');
        await drawer.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        check('on a phone the navigation drawer offers "Not you?"', await drawer.isVisible());
        const box = j.page.locator('#hyperion-remembered-mobile');
        check('the drawer greets by the first name and has no Sign Out',
            ((await box.textContent()) ?? '').includes(`Welcome back, ${CUSTOMER.firstname}`) && await j.page.locator('#hyperion-sign-out-mobile').evaluate((el) => el.childNodes.length) === 0);
        await shot(j.page, 'remembered-phone');
        noProblems(j, 'remembered visitor');
        await j.close();
    },

    cached: async () => {
        const j = await rememberedJourney();
        await j.page.goto(base + u(CATEGORY), { waitUntil: 'networkidle' });
        const answers = [];
        for (let i = 0; i < 2; i++) answers.push(await j.ctx.request.get(base + u(CATEGORY), { headers: { 'X-Magento-Debug': '1' } }));
        const verdict = answers[1].headers()['x-magento-cache-debug'] ?? 'no verdict';
        const html = await answers[1].text();
        check('a category page is a Varnish hit', verdict === 'HIT', verdict);
        expectEqual('its HTML carries no data of the customer', leaks(html), []);
        check('its HTML carries neither greeting nor "Not you?"', !/data-hyperion-remembered|data-hyperion-not-you|Welcome back/.test(html));
        noProblems(j, 'category page');
        await j.close();
    },

    checkout: async () => {
        const j = await rememberedJourney(({ page }) => chooseSavedAddress(page));
        const html = await (await j.ctx.request.get(base + '/checkout/')).text();
        expectEqual('the checkout page carries no data of the customer', leaks(html), []);
        await openCheckout(j);
        const config = await checkoutConfig(j.page);
        expectEqual('no prefill, no customer in the checkout configuration',
            { guestQuote: config.hyperion.guestQuote ?? null, quoteAddresses: config.hyperion.initial?.quoteAddresses ?? null, loggedIn: config.isCustomerLoggedIn, customer: config.customerData },
            { guestQuote: null, quoteAddresses: null, loggedIn: false, customer: [] });
        expectEqual('the form starts empty', [await j.page.inputValue('#hc-contact-email'), await formValue(j.page, 'firstname'), await formValue(j.page, 'street_0')], ['', '', '']);

        const restoreGuest = withConfig('guest checkout off', { 'checkout/options/guest_checkout': 0 });
        await j.page.goto(base + '/checkout/', { waitUntil: 'load' });
        check('with guest checkout off the visitor is sent to the login page', j.page.url().includes('/customer/account/login'), j.page.url().replace(base, ''));
        restoreGuest();

        await openCheckout(j);
        await fillCheckout(j.page, VISITOR);
        await j.page.waitForFunction(() => document.querySelector('shipping-method-row input:checked') !== null, null, { timeout: 40000 });
        await quiet(j, 2000);
        await j.page.waitForSelector('#hc-pay-checkmo', { timeout: 40000 });
        await j.page.check('#hc-pay-checkmo');
        await quiet(j, 2000);
        for (const box of await j.page.locator('checkout-agreements input[type="checkbox"]').all()) await box.check();
        await j.page.locator('[data-hyperion-place-order] button').click();
        await j.page.waitForURL(/\/checkout\/onepage\/success/, { timeout: 60000 }).catch(() => {});
        const order = sql(`select concat_ws('|', ifnull(customer_id, 'none'), customer_is_guest, customer_email) from sales_order where customer_email = ${quote(VISITOR.email)} order by entity_id desc limit 1`);
        expectEqual('the visitor orders as a guest', order, `none|1|${VISITOR.email}`);
        expectEqual('the confirmation names nothing of the customer', leaks(await j.page.content()), []);
        noProblems(j, 'guest order of a remembered visitor');
        await j.close();
    },

    notyou: async () => {
        const j = await rememberedJourney();
        await j.page.goto(base + '/', { waitUntil: 'networkidle' });
        check('the cart is restored first', await cartLines(j) > 0);
        const { notYou } = await headerState(j);
        await j.page.goto(notYou, { waitUntil: 'networkidle' });
        check('the cookie is gone', !(await hasCookie(j)));
        const after = await headerState(j);
        check('the account menu is a plain guest menu', after.greeting === null && after.signIn, `${after.greeting}`);
        expectEqual('the answer empties the account box of the drawer', after.drawer, { greeting: false, signOut: false, empty: true });
        expectEqual('the cart is empty', await cartLines(j), 0);
        check('the cart of the customer is kept for the next sign-in', activeQuote() !== '');
        await addToCart(j);
        check('the visitor starts a cart of their own', await cartLines(j) > 0);
        noProblems(j, 'not you');
        await j.close();
    },

    signedin: async () => {
        const j = await rememberedJourney();
        await j.page.goto(base + '/checkout/', { waitUntil: 'load' });
        const masked = (await checkoutConfig(j.page)).quoteData.entity_id;
        const typed = await restCall(j.page, 'POST', `guest-carts/${masked}/shipping-information`, shippingBody(restAddress(VISITOR, { email: VISITOR.email })));
        check('a remembered visitor typed an address', typed.status === 200, `${typed.status}`);
        await signIn(j);
        await openCheckout(j);
        const html = await j.page.evaluate(() => document.getElementById('checkout-config').textContent);
        check('the customer who signs in does not get the address of the visitor', !html.includes(VISITOR.street) && !html.includes(VISITOR.telephone) && await formValue(j.page, 'street_0') !== VISITOR.street, `${await formValue(j.page, 'street_0')}`);
        const own = await restCall(j.page, 'POST', 'carts/mine/shipping-information', shippingBody(restAddress(OWN)));
        check('the signed-in customer typed an address', own.status === 200, `${own.status}`);
        await openCheckout(j);
        const kept = (await checkoutConfig(j.page)).hyperion.initial?.quoteAddresses;
        expectEqual('that address is kept', kept?.shipping?.street, [OWN.street]);
        noProblems(j, 'signed-in customer');
        await j.close();
    },

    payments: async () => {
        const j = await rememberedJourney(async ({ page }) => {
            const gift = await restCall(page, 'POST', 'carts/mine/gift-message', { giftMessage: { sender: 'A', recipient: 'B', message: 'Enjoy' } });
            check('the customer wrote a gift message', gift.status === 200, `${gift.status} ${JSON.stringify(gift.body).slice(0, 120)}`);
        });
        await j.page.goto(base + '/checkout/cart/', { waitUntil: 'networkidle' });
        const buttons = await j.page.evaluate(() => [...document.querySelectorAll('[data-hyperion-express]')]
            .flatMap((slot) => JSON.parse(slot.getAttribute('data-hyperion-express'))).filter((entry) => entry.id === 'paypal_express').map((entry) => entry.options));
        await j.page.goto(base + '/checkout/', { waitUntil: 'load' });
        const masked = (await checkoutConfig(j.page)).quoteData.entity_id;
        const gift = await restCall(j.page, 'GET', `guest-carts/${masked}/gift-message`);
        expectEqual('the guest gift message answers the message without a customer id', [gift.status, gift.body.message, gift.body.customer_id ?? null], [200, 'Enjoy', null]);
        if (buttons.length === 0) { skip('PayPal Express', 'no smart button on the cart page'); await j.close(); return; }
        expectEqual('the PayPal buttons carry the masked cart and no customer', buttons.map((b) => [b.customerId, /^\d+$/.test(String(b.quoteId))]), buttons.map(() => ['', false]));
        const started = sql('select ifnull(max(entity_id), 0) from quote');
        const token = await j.page.evaluate(async ([id]) => {
            const key = document.querySelector('input[name="form_key"]')?.value ?? document.cookie.match(/form_key=([^;]+)/)?.[1] ?? '';
            const answer = await fetch(`/paypal/express/getTokenData/?${new URLSearchParams({ quote_id: id, button: '1', form_key: key })}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
            return { status: answer.status, body: (await answer.text()).slice(0, 400) };
        }, [masked]);
        check('PayPal answers a token to the remembered visitor', /"token":"EC-/.test(token.body), `${token.status} ${token.body.slice(0, 200)}`);
        const row = sql(`select concat_ws('|', ifnull(a.street, 'none'), ifnull(a.telephone, 'none')) from quote_address a where a.quote_id = ${activeQuote() || started} and a.address_type = 'shipping'`);
        check('the payment holds no address of the customer', !row.includes(CUSTOMER.street) && !row.includes(CUSTOMER.telephone), row);

        const s = await newJourney();
        await signIn(s);
        await s.page.goto(base + '/checkout/', { waitUntil: 'load' });
        const signed = (await checkoutConfig(s.page)).quoteData.entity_id;
        const signedToken = await s.page.evaluate(async ([id]) => {
            const key = document.querySelector('input[name="form_key"]')?.value ?? document.cookie.match(/form_key=([^;]+)/)?.[1] ?? '';
            return (await (await fetch(`/paypal/express/getTokenData/?${new URLSearchParams({ quote_id: id, button: '1', form_key: key })}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } })).text()).slice(0, 400);
        }, [signed]);
        // The sandbox may refuse the sample address (#10736): core sent it, which is what is checked.
        check('a signed-in customer still pays as that customer', /"token":"EC-|10736/.test(signedToken), signedToken.slice(0, 200));
        noProblems(j, 'payments');
        await s.close();
        await j.close();
    },

    express: async () => {
        const active = sql("select ifnull((select value from core_config_data where path = 'payment/paypal_express/active' and scope = 'default' and scope_id = 0), '0')");
        if (active !== '1') return skip('PayPal Express review', 'payment/paypal_express/active is not 1 on this install');

        // The customer returned from PayPal on this device and left: the cart holds the customer's address and a
        // PayPal payer id, which is all core's review page asks for. The payment row is seeded the way PayPal's
        // return leaves it, and put back as found.
        const j = await rememberedJourney(({ page }) => chooseSavedAddress(page));
        const quoteId = activeQuote();
        check('the customer has a cart', quoteId !== '', quoteId === '' ? 'no active quote' : `quote ${quoteId}`);
        const paymentId = sql(`select payment_id from quote_payment where quote_id = ${Number(quoteId)} limit 1`);
        const seeded = JSON.stringify({ paypal_express_checkout_payer_id: `HYPERIONE2E${RUN}`, paypal_payer_id: `HYPERIONE2E${RUN}`, paypal_express_checkout_token: `EC-HYPERIONE2E${RUN}` });
        if (paymentId === '') {
            onCleanup('PayPal payment seeded on the customer\'s cart', () => sql(`delete from quote_payment where quote_id = ${Number(quoteId)} and method = 'paypal_express'`));
            sql(`insert into quote_payment (quote_id, method, additional_information) values (${Number(quoteId)}, 'paypal_express', ${quote(seeded)})`);
        } else {
            const where = `payment_id = ${Number(paymentId)}`;
            const method = sqlHex('quote_payment', 'method', where);
            const info = sqlHex('quote_payment', 'additional_information', where);
            onCleanup('PayPal payment seeded on the customer\'s cart', () => sql(`update quote_payment set method = ${fromHex(method)}, additional_information = ${fromHex(info)} where ${where}`));
            sql(`update quote_payment set method = 'paypal_express', additional_information = ${quote(seeded)} where ${where}`);
        }

        const answer = await j.ctx.request.get(base + '/paypal/express/review/', { maxRedirects: 0 });
        const body = await answer.text();
        const location = answer.headers().location ?? '';
        check('a remembered visitor who did not return from PayPal is sent to the cart', answer.status() === 302 && /\/checkout\/cart\/?$/.test(location.replace(/\?.*$/, '')), `${answer.status()} ${location.replace(base, '')}`);
        expectEqual('the answer shows no address or email of the customer', leaks(body), []);
        await j.page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
        expectEqual('the cart page it lands on shows none either', leaks(await j.page.content()), []);
        noProblems(j, 'PayPal Express review');
        await j.close();
    },

    braintree: async () => {
        const missing = braintreeMissing(sql);
        if (missing !== '') return skip('Braintree express buttons', missing);
        const restore = withConfig('Braintree express buttons', { ...BRAINTREE_SETTINGS, 'payment/braintree/verify_3dsecure': 0 });
        const wallet = (email, street) => {
            const address = { email, name: 'Wallet Buyer', streetAddress: street, locality: 'Calder', postalCode: '49628', countryCodeAlpha2: 'US', region: 'MI', telephone: '5552293330' };
            // The test nonce of the gateway for Google Pay, valid in every sandbox.
            return { nonce: 'fake-android-pay-visa-nonce', isNetworkTokenized: true, deviceData: '', details: { shippingAddress: address, billingAddress: address } };
        };
        const review = (page, result) => Promise.all([
            page.waitForNavigation({ waitUntil: 'load', timeout: 60000 }),
            page.evaluate(([action, value]) => {
                const form = Object.assign(document.createElement('form'), { method: 'post', action });
                for (const [name, content] of [['result', value], ['form_key', document.cookie.match(/form_key=([^;]+)/)?.[1] ?? '']]) form.append(Object.assign(document.createElement('input'), { type: 'hidden', name, value: content }));
                document.body.append(form);
                form.submit();
            }, [`${base}/braintree/googlepay/review/`, JSON.stringify(result)]),
        ]);
        const text = (page) => page.evaluate(() => document.querySelector('main')?.innerText ?? '');

        // The customer starts a payment and leaves; the device is remembered, nobody is signed in.
        const j = await rememberedJourney(async (journey) => {
            await journey.page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
            await review(journey.page, wallet(CUSTOMER.email, CUSTOMER.street));
            check('the customer reached the review page', journey.page.url().includes('/braintree/googlepay/review'), journey.page.url());
        });
        await j.page.goto(base + '/braintree/googlepay/review/', { waitUntil: 'load' });
        check('a remembered visitor does not see the review the customer left', j.page.url().includes('/checkout/cart') && leaks(await text(j.page)).length === 0, j.page.url());

        const summary = await j.page.evaluate(async (root) => (await fetch(`${root}/hyperion/cart/summary`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } })).json(), base);
        check('the cart summary gives the masked cart and nothing of the customer', summary.isGuest === true && /^[A-Za-z0-9]{32}$/.test(summary.maskedId) && leaks(JSON.stringify(summary)).length === 0, `guest ${summary.isGuest}`);
        const buyer = `wallet.${Date.now()}@example.com`;
        await review(j.page, wallet(buyer, '7 Wallet Street'));
        const shown = await text(j.page);
        check('the review of the visitor shows the wallet only', j.page.url().includes('/braintree/googlepay/review') && shown.includes('7 Wallet Street') && leaks(shown).length === 0, leaks(shown).join(', ') || j.page.url());
        await quiet(j, 1000);
        await Promise.all([
            j.page.waitForResponse((r) => /saveShippingMethod/i.test(r.url()), { timeout: 40000 }),
            j.page.selectOption('#hyperion-paypal-shipping-method', { index: 1 }),
        ]);
        await quiet(j, 1000);
        await j.page.locator('#hyperion-paypal-review-form input[name^="agreement["]').evaluateAll((all) => all.forEach((e) => { e.checked = true; }));
        await j.page.click('[data-review-submit]');
        await j.page.waitForURL(/onepage\/success/, { timeout: 60000 }).catch(() => {});
        expectEqual('the order belongs to the buyer, not to the customer', sql(`select concat_ws('|', ifnull(customer_id, 'none'), customer_is_guest) from sales_order where customer_email = '${buyer}'`), 'none|1');
        noProblems(j, 'Braintree');
        await j.close();
        restore();
    },

    guest: async () => {
        const j = await newJourney();
        await addToCart(j);
        const state = await headerState(j);
        check('a guest is not greeted', state.greeting === null && state.signIn);
        await openCheckout(j);
        await fillCheckout(j.page, VISITOR);
        await j.page.waitForFunction(() => document.querySelector('shipping-method-row input:checked') !== null, null, { timeout: 40000 });
        await quiet(j, 2500);
        await openCheckout(j);
        const config = await checkoutConfig(j.page);
        check('a reload gives the guest the saved address back', JSON.stringify(config.hyperion.guestQuote ?? null).includes(VISITOR.street) && await formValue(j.page, 'street_0') === VISITOR.street, `${await formValue(j.page, 'street_0')}`);
        noProblems(j, 'guest');
        await j.close();
    },

    cartoff: async () => {
        withConfig('persistent cart without the cart', { ...PERSISTENT, 'persistent/options/shopping_cart': 0 });
        const j = await rememberedJourney();
        await j.page.goto(base + '/', { waitUntil: 'networkidle' });
        const state = await headerState(j);
        expectEqual('the visitor is greeted', state.greeting, `Welcome back, ${CUSTOMER.firstname}`);
        expectEqual('the cart of the customer is not restored', await cartLines(j), 0);
        expectEqual('the header state carries no other data of the customer', leaks(state.html), []);
        noProblems(j, 'cart persistence off');
        await j.close();
    },

    inline: async () => {
        for (const remember of [true, false]) {
            const label = remember ? 'ticked' : 'unticked';
            const j = await newJourney();
            await addToCart(j);
            await openCheckout(j);
            await j.page.locator('#hc-contact-email').pressSequentially(CUSTOMER.email, { delay: 20 });
            await j.page.locator('#hc-contact-email').blur();
            await j.page.locator('checkout-email [data-hyperion-login-open]').click({ timeout: 20000 });
            await j.page.fill('checkout-email input[name="password"]', CUSTOMER.password);
            const box = j.page.locator('checkout-email input[name="persistent_remember_me"]');
            check(`${label}: Remember Me is shown, ticked as configured`, await box.count() === 1 && await box.isChecked());
            await box.setChecked(remember);
            const [login] = await Promise.all([
                j.page.waitForRequest((r) => r.url().includes('/customer/ajax/login'), { timeout: 30000 }),
                j.page.locator('checkout-email hc-button[variant="primary"] button').first().click(),
            ]);
            expectEqual(`${label}: the choice is sent with the login`, JSON.parse(login.postData() ?? '{}').persistent_remember_me, remember);
            await j.page.waitForFunction(() => document.querySelector('checkout-email') === null && document.querySelector('checkout-app') !== null, null, { timeout: 45000 }).catch(() => {});
            await sleep(500);
            expectEqual(`${label}: the cookie follows the choice`, await hasCookie(j), remember);
            noProblems(j, `${label}: inline login`);
            await j.close();
        }
    },
});
