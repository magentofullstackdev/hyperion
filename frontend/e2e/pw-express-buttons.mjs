#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Live check of the Braintree express buttons (PayPal, Google Pay) and of their review pages, on the gateway's sandbox.
// Usage: node e2e/pw-express-buttons.mjs <baseUrl> <slotDir> [--only html,placements,product,cancel,review,approve] [--shots dir]
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
//
//   html        the server markup of the four placements: reserved heights, no token and no customer data in it, nothing
//               at the top of the checkout once no button is configured for it
//   placements  product, cart, mini cart and top of the checkout: no request to a payment host before the page is used,
//               the buttons render after it inside their reserved boxes
//   product     missing options are refused before a window opens; a simple product opens PayPal with its own quote
//   cancel      a closed PayPal window: no error, the button works again, the checkout below still places its order
//   review      both review pages as a guest and as a customer, with the sandbox's test nonces: the address the wallet
//               gave, a shipping change, the agreements, one order; the same page without JavaScript
//   approve     a payment approved in the PayPal window with a sandbox buyer, best effort: PAYPAL_SANDBOX_BUYER_EMAIL and
//               PAYPAL_SANDBOX_BUYER_PASSWORD from the environment or from <slotDir>/.env; SKIP without them or when
//               PayPal asks for more than the password
//
// Needs PayPal_Braintree with sandbox credentials and PayPal active, and its GraphQL module; SKIP and exit 0 without
// them. The settings of the buttons are changed for the run and put back as they were found, also when it is interrupted.
// Needs the customer_login reCAPTCHA type cleared for the run (see docs/development.md). Prints numbered PASS / FAIL /
// SKIP lines and a JSON summary; exit code 1 on any failure.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './lib/harness.mjs';
import { ADDRESSES, createCheckoutJourney } from './lib/checkout-journey.mjs';

const PARTS = ['html', 'placements', 'product', 'cancel', 'review', 'approve'];
const h = await createHarness({ usage: `<baseUrl> <slotDir> [--only ${PARTS.join(',')}] [--shots dir]`, parts: PARTS });
const { base, u, check, expectEqual, skip, compose, sql, copyToPhp, onCleanup, withConfig, newJourney, noProblems, shot, runScenarios } = h;
const c = createCheckoutJourney(h);

const RUN = String(Date.now()).slice(-8);
const CUSTOMER = { email: `express.${RUN}@example.com`, password: `Express-${RUN}` };
const SIMPLE = '/fusion-backpack.html';
const CONFIGURABLE = '/radiant-tee.html';
const PAYMENT_HOSTS = /(^|\.)(braintreegateway\.com|braintree-api\.com|paypal\.com|paypalobjects\.com|pay\.google\.com)$/;
const IDS = { paypal: 'braintree_paypal_express', google: 'braintree_googlepay_express' };
const ELEMENTS = { paypal: 'hyperion-braintree-paypal-express', google: 'hyperion-braintree-googlepay-express' };
const SECRET = /"[^"]*(?:token|nonce|fingerprint)[^"]*"\s*:|eyJ[A-Za-z0-9+/=_-]{20,}|@example\.com/i;
const ALL_ON = {
    'payment/braintree_paypal/active': 1,
    'payment/braintree_paypal/display_on_shopping_cart': 1,
    'payment/braintree_paypal_credit/active': 0,
    'payment/braintree_paypal_paylater/active': 0,
    'payment/braintree_googlepay/active': 1,
    'payment/braintree_googlepay/display_on_pdp': 1,
    'payment/braintree_googlepay/display_on_cart': 1,
    'payment/braintree_googlepay/display_on_shipping': 1,
    'payment/braintree/verify_3dsecure': 0,
};

const stored = (configPath) => sql(`select value from core_config_data where scope = 'default' and path = '${configPath}'`);
const enabled = (module) => { try { return /Module is enabled/.test(compose('php-fpm', `cd /var/www/html && bin/magento module:status ${module}`, 'www-data')); } catch { return false; } };
const usable = enabled('PayPal_Braintree') && enabled('PayPal_BraintreeGraphQl') && stored('payment/braintree/environment') === 'sandbox'
    && stored('payment/braintree_paypal/active') === '1';
const part = (run) => async () => {
    if (!usable) return skip('every check', 'PayPal_Braintree or its GraphQL module is not enabled, its PayPal method is not active or it is not in sandbox mode');
    withConfig('express buttons', { ...ALL_ON, ...CAPS });
    return run();
};
const CAPS = Object.fromEntries(['product', 'cart', 'minicart', 'checkout_top'].map((p) => [capPath(p), 5]));
function capPath(placement) {
    return `hyperion_checkout/express/max_buttons_${placement}`;
}
if (usable) {
    const fixture = (args) => JSON.parse(compose('php-fpm', `php /tmp/customer-fixture.php /var/www/html ${args}`, 'www-data').trim().split('\n').pop());
    copyToPhp(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'customer-fixture.php'));
    onCleanup('customer of the run', () => { fixture(`${CUSTOMER.email} --remove`); compose('php-fpm', 'rm -f /tmp/customer-fixture.php'); });
    fixture(`${CUSTOMER.email} '${CUSTOMER.password}' --apply`);
}

// ------------------------------------------------------------ helpers
const paymentRequests = (requests) => requests.filter((r) => PAYMENT_HOSTS.test(new URL(r.url).hostname) || /\/graphql/.test(r.url));
const slotOf = (placement) => `hyperion-express-slot[placement="${placement}"]`;
const boxOf = (placement, kind) => `${slotOf(placement)} [data-hyperion-express-button="${IDS[kind]}"]`;
/** A shopper who uses the page: the pointer keeps moving until the button is there. */
const ready = async (page, placement, kind, timeout = 45000) => {
    const selector = `${boxOf(placement, kind)}[data-hyperion-express-ready]`;
    for (const start = Date.now(); Date.now() - start < timeout; await c.sleep(400)) {
        if (await page.locator(selector).count() > 0) return true;
        await page.mouse.move(200 + (Date.now() % 60), 220);
    }
    return false;
};
const toast = (page, timeout = 15000) => page.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim() !== '' ? n.innerText.trim() : null; }, null, { timeout }).then((v) => v.jsonValue(), () => '');
/** The message of a refused order: printed in the cart page, not in a toast. */
const refusalMessage = (page) => page.evaluate(() => [...document.querySelectorAll('hyperion-messages [data-tone], [role="alert"], .messages, .message')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).find((text) => text !== '') ?? '');
/** What the server printed for a placement, read from the response body rather than from the page. */
const markup = (page, html, placement) => page.evaluate(({ source, selector }) => {
    const slot = new DOMParser().parseFromString(source, 'text/html').querySelector(selector);
    if (slot === null) return null;
    const entries = JSON.parse(slot.getAttribute('data-hyperion-express') ?? '[]');
    return {
        height: parseFloat(slot.style.minHeight),
        boxes: [...slot.querySelectorAll('[data-hyperion-express-button]')].map((e) => [e.getAttribute('data-hyperion-express-button'), parseFloat(e.style.minHeight)]),
        ids: entries.map((e) => e.id),
        text: slot.outerHTML,
    };
}, { source: html, selector: slotOf(placement) });
const openMinicart = async (page) => {
    await page.waitForFunction(() => typeof document.querySelector('hyperion-mini-cart')?.openPanel === 'function', null, { timeout: 20000 });
    await page.evaluate(() => document.querySelector('hyperion-mini-cart').openPanel());
    await page.waitForSelector(slotOf('minicart'), { timeout: 20000, state: 'attached' });
};
/** The PayPal button of a placement; the click lands in PayPal's own frame. */
const pressPaypal = async (page, placement) => {
    const frame = page.locator(`${boxOf(placement, 'paypal')} iframe.component-frame, ${boxOf(placement, 'paypal')} iframe`).first();
    await frame.scrollIntoViewIfNeeded();
    // PayPal's frame draws the button a moment before it listens to it: a shopper never presses that fast.
    await c.sleep(2000);
    await frame.contentFrame().locator('[data-funding-source="paypal"], .paypal-button').first().click({ timeout: 20000 });
};
/**
 * Whether the open mini-cart drawer covers every express button of the product page it lies over.
 * A wallet frame brings its own stacking order (PayPal: 100 to 300). The page behind the drawer is
 * inert, which hit testing skips, so the proof is in the pixels: the drawer looks the same with the
 * buttons there and with the buttons hidden.
 */
const drawerOverButtons = async (page) => {
    await openMinicart(page);
    await c.sleep(800);
    const selector = `${slotOf('product')} [data-hyperion-express-button]`;
    const regions = await page.evaluate((boxes) => {
        const panel = document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[part="panel"]')?.getBoundingClientRect();
        if (!panel) return null;
        return [...document.querySelectorAll(boxes)].map((box) => {
            const r = box.getBoundingClientRect();
            const left = Math.max(r.left, panel.left);
            const right = Math.min(r.right, panel.right, innerWidth);
            if (!(right - left > 8) || r.top < 0 || r.bottom > innerHeight) return null;
            return { id: box.getAttribute('data-hyperion-express-button'), clip: { x: Math.ceil(left), y: Math.ceil(r.top), width: Math.floor(right - left) - 1, height: Math.floor(r.height) - 1 } };
        }).filter(Boolean);
    }, selector);
    const hits = [];
    if (regions) {
        const shots = async () => { const out = []; for (const region of regions) out.push(await page.screenshot({ clip: region.clip })); return out; };
        const withButtons = await shots();
        // Opacity, not visibility: PayPal's frame sets its own visibility, which a hidden parent does not override.
        await page.evaluate((boxes) => { for (const box of document.querySelectorAll(boxes)) box.style.opacity = '0'; }, selector);
        const without = await shots();
        await page.evaluate((boxes) => { for (const box of document.querySelectorAll(boxes)) box.style.opacity = ''; }, selector);
        regions.forEach((region, index) => hits.push({ id: region.id, drawer: withButtons[index].equals(without[index]) }));
    }
    await page.keyboard.press('Escape');
    await c.sleep(400);
    return { panel: regions !== null, hits };
};
const restBodies = (j, name) => j.bodies.filter((b) => new RegExp(`/V1/paypal/${name}`).test(b.url)).map((b) => b.body);
const cartWith = async (j, customer = null) => {
    if (customer) await c.signIn(j, customer);
    await c.addToCart(j, SIMPLE);
};

// What each wallet hands to its review page. The nonces are Braintree's own test values, valid in every sandbox.
const WALLET = { email: `express.wallet.${RUN}@example.com`, name: 'Wallet Buyer', streetAddress: '7 Wallet Street', locality: 'Calder', postalCode: '49628', countryCodeAlpha2: 'US', region: 'MI', telephone: '5552293330' };
const REVIEW = {
    paypal: {
        path: '/braintree/paypal/review/', method: 'braintree_paypal', placeOrder: /\/braintree\/paypal\/placeOrder/i,
        result: { nonce: 'fake-paypal-one-time-nonce', details: { email: WALLET.email, firstName: 'Wallet', lastName: 'Buyer', shippingAddress: { ...WALLET, recipientFirstName: 'Wallet', recipientLastName: 'Buyer' } } },
    },
    google: {
        path: '/braintree/googlepay/review/', method: 'braintree_googlepay', placeOrder: /\/braintree\/googlepay\/placeOrder/i,
        result: { nonce: 'fake-android-pay-visa-nonce', isNetworkTokenized: true, deviceData: '', details: { shippingAddress: WALLET, billingAddress: WALLET } },
    },
};
const postReview = async (page, kind) => {
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'load', timeout: 60000 }),
        page.evaluate(({ action, result }) => {
            const form = document.createElement('form');
            form.method = 'post';
            form.action = action;
            const key = document.cookie.match(/(?:^|; )form_key=([^;]+)/)?.[1] ?? '';
            for (const [name, value] of [['result', JSON.stringify(result)], ['form_key', decodeURIComponent(key)]]) {
                const input = document.createElement('input');
                input.type = 'hidden';
                input.name = name;
                input.value = value;
                form.append(input);
            }
            document.body.append(form);
            form.submit();
        }, { action: base + REVIEW[kind].path, result: REVIEW[kind].result }),
    ]);
};
const chooseShipping = (page, rate = null) => Promise.all([
    page.waitForResponse((r) => /saveShippingMethod/i.test(r.url()) && r.request().method() === 'POST', { timeout: 40000 }),
    page.locator('#hyperion-paypal-shipping-method').selectOption(rate ?? { index: 1 }),
]).catch(() => {});
const reviewFacts = (page) => page.evaluate(() => ({
    path: location.pathname,
    headings: document.querySelectorAll('h1').length,
    inits: document.querySelectorAll('[data-mage-init], script[type="text/x-magento-init"]').length,
    address: document.querySelector('#hyperion-review-address-title')?.parentElement.querySelector('address')?.innerText.replace(/\s+/g, ' ') ?? '',
    keys: [...document.querySelectorAll('#hyperion-paypal-review-form input[name="form_key"], #hyperion-paypal-shipping-form input[name="form_key"]')].map((e) => e.value !== ''),
    rates: [...document.querySelectorAll('#hyperion-paypal-shipping-method option')].map((e) => e.value).filter(Boolean),
    agreements: [...document.querySelectorAll('#hyperion-paypal-review-form input[name^="agreement["]')].map((e) => ({ required: e.required, checked: e.checked })),
    message: document.querySelector('#hyperion-notification, .messages')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
}));

// ------------------------------------------------------------ scenarios
await runScenarios({
    html: part(async () => {
        const j = await newJourney();
        const { page } = j;
        await cartWith(j);
        const heights = (facts) => facts.boxes.reduce((sum, [, height]) => sum + height, 0) + 8 * (facts.boxes.length - 1);
        for (const [placement, url] of [['product', u(SIMPLE)], ['cart', '/checkout/cart/'], ['checkout-top', '/checkout/']]) {
            const response = await page.request.get(base + url);
            const facts = await markup(page, await response.text(), placement);
            check(`${placement}: both buttons are in the server markup`, facts !== null && facts.ids.includes(IDS.paypal) && facts.ids.includes(IDS.google), facts?.ids.join(', ') ?? 'no slot');
            if (facts === null) continue;
            check(`${placement}: the slot reserves the height of its boxes`, facts.height === heights(facts) && facts.boxes.filter(([id]) => id.startsWith('braintree')).every(([, height]) => height === 45), JSON.stringify(facts.boxes));
            check(`${placement}: no token, nonce or customer value in the markup`, !SECRET.test(facts.text), facts.text.match(SECRET)?.[0] ?? '');
        }
        const restore = withConfig('no button at the top of the checkout', {
            ...Object.fromEntries(['paypal', 'credit', 'paylater'].map((type) => [`payment/braintree_paypal/button_location_checkout_type_${type}_show`, 0])),
            'payment/braintree_googlepay/display_on_shipping': 0,
        });
        const without = await (await page.request.get(base + '/checkout/')).text();
        expectEqual('checkout-top: nothing is printed without a configured button', await markup(page, without, 'checkout-top'), null);
        restore();
        await j.close();
    }),

    placements: part(async () => {
        // A first visit: the Add to Cart opens the session while the buttons ask for their token.
        const first = await newJourney();
        const session = async () => (await first.ctx.cookies()).find((cookie) => cookie.name === 'PHPSESSID')?.value ?? '';
        await first.page.route('**/graphql**', async (route) => { await c.sleep(3000); await route.continue(); });
        await c.addToCart(first, SIMPLE);
        const opened = await session();
        await ready(first.page, 'product', 'paypal');
        const asked = first.requests.filter((r) => r.url.startsWith(`${base}/graphql`)).length;
        check('first visit: one token request, its answer leaves the session alone', asked === 1 && opened !== '' && opened === await session(), `${asked} token requests`);
        await first.page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
        check('first visit: the cart survives the token request', await first.page.locator(slotOf('cart')).count() === 1);
        await first.close();
        for (const phone of [false, true]) {
            const size = phone ? 'phone' : 'desktop';
            const j = await newJourney({ phone });
            const { page } = j;
            await cartWith(j);
            for (const [placement, url] of [['product', u(SIMPLE)], ['cart', '/checkout/cart/'], ['checkout-top', '/checkout/'], ['minicart', '/']]) {
                // The page before may still report to its payment host while it closes.
                await page.mouse.move(0, 0);
                await page.goto('about:blank');
                await c.sleep(1000);
                const mark = j.mark();
                await page.goto(base + url, { waitUntil: 'load' });
                await c.sleep(3500);
                // The selected payment row of the checkout may load its own SDK: only the shared pages are held to zero.
                const early = paymentRequests(j.requestsSince(mark));
                if (placement !== 'checkout-top') check(`${size} ${placement}: no payment request before the page is used`, early.length === 0, early.map((r) => r.url.split('?')[0]).join(', '));
                if (placement === 'minicart') await openMinicart(page);
                await page.locator(slotOf(placement)).scrollIntoViewIfNeeded().catch(() => {});
                for (const kind of ['paypal', 'google']) {
                    const shown = await ready(page, placement, kind);
                    const size2 = shown ? await page.locator(boxOf(placement, kind)).evaluate((e) => ({
                        height: Math.round(e.getBoundingClientRect().height),
                        filled: e.querySelector('iframe, button, slot') !== null,
                        // Google's button is in the page, not in a frame: without its style sheet it has no height.
                        button: Math.round(e.querySelector('.gpay-button')?.getBoundingClientRect().height ?? 45),
                    })) : null;
                    check(`${size} ${placement}: the ${kind} button renders in its reserved box`, shown && size2.filled && size2.height === 45 && size2.button === 45, JSON.stringify(size2));
                }
                if (placement === 'checkout-top') {
                    // PayPal caps its button at 750 px and Google's fills its box: both follow the slot, which follows the form column.
                    const edge = (box) => (box ? { left: Math.round(box.x), width: Math.round(box.width) } : null);
                    const drawn = await page.locator(`${boxOf(placement, 'paypal')} iframe`).first().contentFrame()
                        .locator('[data-funding-source="paypal"], .paypal-button').first().boundingBox().catch(() => null);
                    const boxes = {
                        // What PayPal draws in its frame: the frame is as wide as its box, the button in it stops at 750 px.
                        paypal: edge(drawn),
                        google: edge(await page.locator(`${boxOf(placement, 'google')} .gpay-button, ${boxOf(placement, 'google')} button`).first().boundingBox().catch(() => null)),
                        column: edge(await page.locator('[data-hyperion-checkout-sections]').first().boundingBox().catch(() => null)),
                    };
                    const same = !!boxes.paypal && !!boxes.google && Math.abs(boxes.paypal.width - boxes.google.width) <= 1 && Math.abs(boxes.paypal.left - boxes.google.left) <= 1;
                    check(`${size} ${placement}: the PayPal and the Google Pay button have one width and one left edge`, same, JSON.stringify(boxes));
                    check(`${size} ${placement}: the buttons start where the checkout sections start`, same && !!boxes.column && Math.abs(boxes.paypal.left - boxes.column.left) <= 1, JSON.stringify(boxes));
                }
                if (placement === 'product' && !phone) {
                    const under = await drawerOverButtons(page);
                    if (!under.panel || under.hits.length === 0) console.log(`NOTE  ${size} ${placement}: the open mini-cart does not lie over an express button at this width`);
                    else check(`${size} ${placement}: the open mini-cart drawer lies over the express buttons, never under one`, under.hits.every((hit) => hit.drawer), JSON.stringify(under.hits));
                }
                await shot(page, `express-${size}-${placement}`);
            }
            check(`${size}: the PayPal SDK of Braintree keeps to its own namespace`, await page.evaluate(() => typeof window.hyperionBraintreePaypal === 'object'));
            noProblems(j, size);
            await j.close();
        }
    }),

    product: part(async () => {
        const j = await newJourney();
        const { page } = j;
        await page.goto(base + u(CONFIGURABLE), { waitUntil: 'load' });
        if (check('configurable: the PayPal button renders', await ready(page, 'product', 'paypal'))) {
            let opened = false;
            page.on('popup', () => { opened = true; });
            await pressPaypal(page, 'product');
            const message = await toast(page);
            await c.sleep(1500);
            check('configurable: missing options are refused with a message', message !== '', message);
            check('configurable: nothing was sent and no window stays open', restBodies(j, 'oneClick').length === 0 && (!opened || j.ctx.pages().length === 1), `${j.ctx.pages().length} pages`);
        }
        // Something is in the cart already: the product page button must add to it, not replace it.
        await c.addToCart(j, '/joust-duffle-bag.html');
        await page.goto(base + u(SIMPLE), { waitUntil: 'load' });
        if (check('simple: the PayPal button renders', await ready(page, 'product', 'paypal'))) {
            const opening = page.waitForEvent('popup', { timeout: 30000 });
            await pressPaypal(page, 'product');
            const popup = await opening.catch(() => null);
            check('simple: PayPal opens', popup !== null);
            await popup?.waitForURL(/paypal\.com\/.*(checkoutnow|signin|token=)/, { timeout: 45000 }).catch(() => {});
            await popup?.close().catch(() => {});
            await c.quiet(j);
            const cart = await page.evaluate(async (root) => (await fetch(root + '/hyperion/cart/summary', { headers: { 'X-Requested-With': 'XMLHttpRequest' } })).json(), base);
            // The gateway module's one click request would make the product the whole cart and leave its totals unsaved.
            check('simple: the product joined the cart through the page, the one click request of the gateway module was not sent', restBodies(j, 'oneClick').length === 0 && restBodies(j, 'lineItems').length === 1, `${restBodies(j, 'oneClick').length} one click, ${restBodies(j, 'lineItems').length} line items`);
            expectEqual('simple: after the closed PayPal window the cart holds what it held and the product', cart?.itemsCount, 2);
            const under = await drawerOverButtons(page);
            check('simple: after the closed PayPal window the open mini-cart drawer lies over the express buttons', under.panel && under.hits.length > 0 && under.hits.every((hit) => hit.drawer), JSON.stringify(under.hits));
            check('simple: after the closed PayPal window the cart has its subtotal', Number(cart?.display?.subtotal ?? 0) > 0 && Number(cart?.base?.subtotal ?? 0) > 0, JSON.stringify({ display: cart?.display, base: cart?.base }));
        }
        noProblems(j, 'product');
        await j.close();
    }),

    cancel: part(async () => {
        const j = await newJourney();
        const { page } = j;
        await cartWith(j);
        await page.goto(base + '/checkout/', { waitUntil: 'load' });
        if (check('checkout-top: the PayPal button renders', await ready(page, 'checkout-top', 'paypal'))) {
            const opening = page.waitForEvent('popup', { timeout: 30000 });
            await pressPaypal(page, 'checkout-top');
            const popup = await opening.catch(() => null);
            check('checkout-top: PayPal opens for the cart', popup !== null);
            await popup?.waitForURL(/paypal\.com\/.*(checkoutnow|signin|token=)/, { timeout: 45000 }).catch(() => {});
            const [body] = restBodies(j, 'lineItems');
            check('checkout-top: the lines were asked for with the masked cart id', body?.method === 'braintree_paypal' && /^[A-Za-z0-9]{32}$/.test(body?.cartId ?? ''));
            await popup?.close().catch(() => {});
            const status = await page.waitForFunction((tag) => document.querySelector(`${tag} [role="status"]`)?.textContent.trim() || null, ELEMENTS.paypal, { timeout: 30000 }).then((v) => v.jsonValue(), () => '');
            check('checkout-top: a closed window is a status line, not an error', /cancel/i.test(status) && await toast(page, 1000) === '', status);
            const again = page.waitForEvent('popup', { timeout: 30000 });
            await pressPaypal(page, 'checkout-top');
            const second = await again.catch(() => null);
            check('checkout-top: the button works again', second !== null);
            // Closed before PayPal has loaded: the SDK reports that as an error.
            await second?.close().catch(() => {});
            await c.quiet(j);
            check('checkout-top: a window closed at once is no error either', await toast(page, 4000) === '');
        }
        const email = `express.cancel.${RUN}@example.com`;
        await c.fillEmail(j, email);
        await c.fillAddress(j, ADDRESSES.US);
        await c.selectPayment(j, 'checkmo');
        check('the checkout below is usable', await c.gateOpens(page), await c.visibleErrors(page));
        await c.pressPlaceOrder(page);
        const arrived = await c.onSuccessPage(page);
        expectEqual('the checkout below places its order', [arrived, c.lastOrder(email)?.method, c.orderCount(email)], [true, 'checkmo', 1]);
        noProblems(j, 'cancel');
        await j.close();
    }),

    review: part(async () => {
        withConfig('agreements', { 'checkout/options/enable_agreements': 1 });
        sql(`insert into checkout_agreement (name, content, checkbox_text, is_active, is_html, mode) values ('express-${RUN}', 'Terms of the run', 'I accept the terms of the run', 1, 0, 1)`);
        const agreement = Number(sql(`select max(agreement_id) from checkout_agreement where name = 'express-${RUN}'`));
        sql(`insert into checkout_agreement_store (agreement_id, store_id) values (${agreement}, 0)`);
        onCleanup('agreement of the run', () => sql(`delete from checkout_agreement where agreement_id = ${agreement}`));
        h.flushCaches();
        for (const kind of ['paypal', 'google']) {
            for (const who of ['guest', 'customer']) {
                const label = `${kind} ${who}`;
                const email = who === 'customer' ? CUSTOMER.email : WALLET.email;
                const j = await newJourney();
                const { page } = j;
                await cartWith(j, who === 'customer' ? CUSTOMER : null);
                await page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
                await postReview(page, kind);
                const facts = await reviewFacts(page);
                check(`${label}: the review page opens`, facts.path.startsWith(REVIEW[kind].path.replace(/\/$/, '')), `${facts.path} ${facts.message}`);
                check(`${label}: one heading, nothing that waits for RequireJS, both forms carry the form key`, facts.headings === 1 && facts.inits === 0 && facts.keys.length === 2 && facts.keys.every(Boolean), JSON.stringify({ headings: facts.headings, inits: facts.inits, keys: facts.keys }));
                check(`${label}: the address of the wallet`, facts.address.includes('7 Wallet Street') && facts.address.includes('Wallet Buyer') && !facts.address.includes('Checker'), facts.address);
                check(`${label}: the agreement is required and not ticked`, facts.agreements.length >= 1 && facts.agreements.every((a) => a.required && !a.checked), JSON.stringify(facts.agreements));
                await c.quiet(j);
                await shot(page, `review-${kind}-${who}`);
                const rate = facts.rates.at(-1);
                await page.evaluate(() => {
                    const line = document.querySelector('[data-review-updating]');
                    window.__reviewStatus = [line?.textContent ?? 'no line'];
                    if (line) new MutationObserver(() => window.__reviewStatus.push(line.textContent)).observe(line, { childList: true, characterData: true, subtree: true });
                });
                await chooseShipping(page, rate);
                await c.quiet(j);
                const said = await page.evaluate(() => window.__reviewStatus);
                check(`${label}: the status line, empty at first, says that the totals are being updated and is emptied again`, said.length === 3 && said[0] === '' && said[1] !== '' && said[2] === '', JSON.stringify(said));
                check(`${label}: the shipping method is saved`, sql(`select shipping_method from quote_address where address_type = 'shipping' and quote_id = (select entity_id from quote where is_active = 1 and items_count > 0 order by updated_at desc limit 1)`) === rate, rate);
                const before = c.orderCount(email);
                await page.click('[data-review-submit]');
                await c.sleep(1000);
                expectEqual(`${label}: no order without the agreement`, [c.orderCount(email), new URL(page.url()).pathname.includes('review')], [before, true]);
                await page.locator('#hyperion-paypal-review-form input[name^="agreement["]').evaluateAll((all) => all.forEach((e) => { e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); }));
                await page.locator('[data-review-submit]').dblclick();
                await page.waitForURL((url) => !url.pathname.includes('/review') && !/placeorder/i.test(url.pathname), { timeout: 60000 }).catch(() => {});
                const refusal = page.url().includes('/checkout/cart') ? await refusalMessage(page) : '';
                const arrived = refusal === '' && await c.onSuccessPage(page);
                // A sandbox linked to a PayPal account sends the test nonce on to PayPal, which may refuse it.
                if (kind === 'paypal' && /Declined|Duplicate Order/i.test(refusal)) {
                    check(`${label}: a refused payment leads back to the cart and places nothing`, page.url().includes('/checkout/cart') && c.orderCount(email) === before);
                    skip(`${label}: the order`, `the sandbox refused the test nonce: ${refusal}`);
                } else {
                    const order = c.lastOrder(email);
                    check(`${label}: one order, paid with ${REVIEW[kind].method}`, arrived && order?.method === REVIEW[kind].method && c.orderCount(email) === before + 1, order && arrived ? `order ${order.increment}, ${order.status}` : `${page.url()} ${refusal}`);
                }
                noProblems(j, label);
                await j.close();
            }
            // The page the wallet filled, opened again by a browser without JavaScript: plain forms all the way.
            const j = await newJourney();
            await cartWith(j);
            await j.page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
            await postReview(j.page, kind);
            // Without motion: a view transition between two pages keeps a browser without scripts from taking clicks here.
            const plain = await newJourney({ javaScriptEnabled: false, reducedMotion: 'reduce', storageState: await j.ctx.storageState() });
            await plain.page.goto(base + REVIEW[kind].path, { waitUntil: 'load' });
            const before = c.orderCount(WALLET.email);
            await plain.page.selectOption('#hyperion-paypal-shipping-method', { index: 1 });
            await Promise.all([plain.page.waitForNavigation({ timeout: 40000 }), plain.page.click('#hyperion-paypal-shipping-form button[type="submit"]')]);
            check(`${kind} without JavaScript: the shipping method is saved`, await plain.page.locator('#hyperion-paypal-shipping-method option[value=""]').count() === 0);
            for (const box of await plain.page.locator('#hyperion-paypal-review-form input[name^="agreement["]').all()) await box.check();
            await plain.page.click('[data-review-submit]');
            await plain.page.waitForURL(/\/checkout\/onepage\/success/, { timeout: 60000 }).catch(() => {});
            if (kind === 'google') expectEqual(`${kind} without JavaScript: one order`, [new URL(plain.page.url()).pathname.includes('/checkout/onepage/success'), c.orderCount(WALLET.email)], [true, before + 1]);
            else check(`${kind} without JavaScript: the form reaches the payment`, /\/checkout\/(onepage\/success|cart)/.test(plain.page.url()), plain.page.url());
            await plain.close();
            await j.close();
        }
        const j = await newJourney();
        await cartWith(j);
        await j.page.goto(base + REVIEW.paypal.path, { waitUntil: 'load' });
        check('a review page without a wallet leads back to the cart', j.page.url().includes('/checkout/cart'), j.page.url());
        await j.close();
    }),

    approve: part(async () => {
        const fromFile = (key) => {
            const file = path.join(h.slotDir, '.env');
            if (!existsSync(file)) return '';
            return (readFileSync(file, 'utf8').match(new RegExp(`^${key}=(.*)$`, 'm'))?.[1] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2');
        };
        const buyer = Object.fromEntries(['EMAIL', 'PASSWORD'].map((key) => [key, process.env[`PAYPAL_SANDBOX_BUYER_${key}`] || fromFile(`PAYPAL_SANDBOX_BUYER_${key}`)]));
        if (!buyer.EMAIL || !buyer.PASSWORD) return skip('every check', 'no PAYPAL_SANDBOX_BUYER_EMAIL and PAYPAL_SANDBOX_BUYER_PASSWORD');
        for (const [placement, customer] of [['cart', CUSTOMER], ['product', null], ['checkout-top', null]]) {
            const j = await newJourney();
            const { page } = j;
            if (placement !== 'product') await cartWith(j, customer);
            await page.goto(base + ({ cart: '/checkout/cart/', product: u(SIMPLE), 'checkout-top': '/checkout/' })[placement], { waitUntil: 'load' });
            if (!check(`${placement}: the PayPal button renders`, await ready(page, placement, 'paypal'))) { await j.close(); continue; }
            const opening = page.waitForEvent('popup', { timeout: 30000 });
            await pressPaypal(page, placement);
            const popup = await opening.catch(() => null);
            const reason = popup === null ? 'no window' : await signInAtPaypal(popup, buyer);
            if (reason !== '') {
                skip(`${placement}: the approval`, reason);
                await j.close();
                continue;
            }
            const reviewed = await page.waitForURL(/\/braintree\/paypal\/review/, { timeout: 90000 }).then(() => true, () => false);
            check(`${placement}: the approval leads to the review page`, reviewed, page.url());
            if (reviewed) {
                const total = () => Number(sql('select ifnull(max(entity_id), 0) from sales_order'));
                const before = total();
                await chooseShipping(page);
                await c.quiet(j);
                await page.locator('#hyperion-paypal-review-form input[name^="agreement["]').evaluateAll((all) => all.forEach((e) => { e.checked = true; }));
                await page.click('[data-review-submit]');
                const arrived = await c.onSuccessPage(page);
                const method = sql(`select method from sales_order_payment where parent_id = ${total()}`);
                check(`${placement}: one order, paid with PayPal`, arrived && total() === before + 1 && method === 'braintree_paypal', `${method} ${arrived ? '' : page.url()}`);
            }
            // What PayPal's own window reports about itself is not the store's.
            j.problems = j.problems.filter((problem) => !/ on https:\/\/[a-z.]*paypal\.com\//.test(problem));
            noProblems(j, placement);
            await j.close();
        }
    }),
}, () => ({}));

/** Signs the sandbox buyer in and approves. Returns '' when done, else why not. Never logs or photographs the form. */
async function signInAtPaypal(popup, buyer) {
    try {
        const email = popup.locator('#email, input[name="login_email"]').first();
        const password = popup.locator('#password, input[name="login_password"]').first();
        const pay = popup.locator('#payment-submit-btn, [data-testid="submit-button-initial"], button:has-text("Complete Purchase"), button:has-text("Continue to Review Order")').first();
        await email.or(pay).first().waitFor({ timeout: 60000 });
        if (await email.isVisible()) {
            await email.fill(buyer.EMAIL);
            const next = popup.locator('#btnNext');
            if (await next.isVisible().catch(() => false)) await next.click();
            await password.waitFor({ timeout: 30000 });
            await password.fill(buyer.PASSWORD);
            await popup.locator('#btnLogin').click();
        }
        const captcha = popup.locator('iframe[src*="captcha"], iframe[title*="captcha" i], #captcha-standalone').first();
        await pay.or(captcha).first().waitFor({ timeout: 60000 });
        if (!(await pay.isVisible())) return 'PayPal asks for a CAPTCHA';
        await pay.click();
        return '';
    } catch (error) {
        const where = popup.isClosed() ? 'window closed' : new URL(popup.url()).pathname;
        return `PayPal did not show the expected step (${where}, ${String(error?.message ?? error).split('\n')[0].slice(0, 80)})`;
    }
}
