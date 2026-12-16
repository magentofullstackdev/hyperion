#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// The payment pages under an ENFORCED Content Security Policy: every place that loads a script, a frame or a style of
// a payment provider still works and reports no violation.
// Usage: node e2e/pw-csp-payments.mjs <baseUrl> <slotDir> [--only express,checkout,account,return] [--shots dir]
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
//
//   express   the Braintree and PayPal buttons on a product page, in the cart, in the mini cart and above the checkout
//   checkout  every gateway row the store offers, selected one after the other
//   account   the forms that add a Braintree card and a PayPal account to the stored payment methods
//   return    the page a local payment method returns to
//
// Core only reports a violation on the storefront pages and enforces the policy on the checkout: the run switches
// `csp/mode/storefront/report_only` off and the Braintree methods and buttons on, and puts every setting back as it was
// found, also when it is interrupted. Needs PayPal_Braintree with sandbox credentials (SKIP and exit 0 without it) and
// the customer_login reCAPTCHA type cleared for the run (see docs/development.md). Prints numbered PASS / FAIL / SKIP
// lines and a JSON summary; exit code 1 on any failure.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAINTREE_SETTINGS, braintreeMissing, expressButtonsReady, openAccountForm, openMiniCart } from './lib/braintree-buttons.mjs';
import { createHarness } from './lib/harness.mjs';
import { ADDRESSES, createCheckoutJourney } from './lib/checkout-journey.mjs';

const PARTS = ['express', 'checkout', 'account', 'return'];
const h = await createHarness({ usage: `<baseUrl> <slotDir> [--only ${PARTS.join(',')}] [--shots dir]`, parts: PARTS });
const { base, u, check, skip, compose, sql, copyToPhp, onCleanup, withConfig, newJourney, runScenarios } = h;
const c = createCheckoutJourney(h);

const RUN = String(Date.now()).slice(-8);
const BAG = '/fusion-backpack.html';
const CUSTOMER = { email: `csp.${RUN}@example.com`, password: `Csp-${RUN}-x` };
const OFFLINE = /^(checkmo|banktransfer|cashondelivery|purchaseorder|free)$/;
const missing = braintreeMissing(sql);
const part = (run) => async () => {
    if (missing !== '') return skip('every check', missing);
    withConfig('enforced policy and payment methods', { 'csp/mode/storefront/report_only': 0, ...BRAINTREE_SETTINGS });
    return run();
};
if (missing === '') {
    const fixture = (args) => compose('php-fpm', `php /tmp/customer-fixture.php /var/www/html ${args}`, 'www-data');
    copyToPhp(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'customer-fixture.php'));
    onCleanup('customer of the run', () => { fixture(`${CUSTOMER.email} --remove`); compose('php-fpm', 'rm -f /tmp/customer-fixture.php'); });
    fixture(`${CUSTOMER.email} '${CUSTOMER.password}' --apply`);
}

/** Runs `act` and judges the violations it caused. */
const clean = async (j, label, act) => {
    j.csp.length = 0;
    await act();
    await j.settled(1000, 8000);
    const seen = [...new Set(j.csp.map((v) => `${v.directive} ${v.blocked}`))];
    check(`${label}: no violation`, seen.length === 0, seen.slice(0, 4).join(' | '));
};
const enforced = async (page, url, label) => {
    const response = await page.goto(base + url, { waitUntil: 'load' });
    check(`${label}: the policy is enforced`, Boolean(response?.headers()['content-security-policy']));
};

await runScenarios({
    express: part(async () => {
        const j = await newJourney();
        const { page } = j;
        await c.addToCart(j, BAG);
        for (const [placement, url] of [['product', u(BAG)], ['cart', '/checkout/cart/'], ['minicart', '/'], ['checkout-top', '/checkout/']]) {
            await clean(j, placement, async () => {
                await enforced(page, url, placement);
                if (placement === 'minicart') await openMiniCart(page);
                const ready = await expressButtonsReady(page, placement);
                check(`${placement}: every button renders`, ready > 0, `${ready} buttons`);
            });
        }
        // The watch itself: a picture from a host no policy lists has to be reported.
        j.csp.length = 0;
        await page.evaluate(() => { const image = new Image(); image.src = 'https://csp-watch-control.invalid/pixel.png'; document.body.append(image); });
        await c.sleep(1500);
        check('the watch reports a violation the check provokes itself', j.csp.some((v) => /img-src/.test(v.directive)));
        await j.close();
    }),

    checkout: part(async () => {
        const j = await newJourney();
        const { page } = j;
        await c.addToCart(j, BAG);
        await clean(j, 'checkout', () => c.openCheckout(j));
        await c.fillEmail(j, `csp.guest.${RUN}@example.com`);
        // An Austrian address is offered the European local payment methods too.
        await c.fillAddress(j, ADDRESSES.AT);
        const rows = await page.evaluate(() => [...document.querySelectorAll('payment-method-row input[type="radio"]')].filter((i) => !i.disabled).map((i) => i.id.replace('hc-pay-', '')));
        const gateways = rows.filter((code) => !OFFLINE.test(code));
        check('the store offers gateway rows', gateways.length > 0, rows.join(', '));
        for (const code of gateways) {
            await clean(j, code, async () => {
                await page.check(`#hc-pay-${code}`);
                await c.sleep(6000);
            });
        }
        await j.close();
    }),

    account: part(async () => {
        const j = await newJourney();
        const { page } = j;
        await c.signIn(j, CUSTOMER);
        await enforced(page, '/vault/cards/listaction/', 'stored payment methods');
        for (const mode of ['card', 'paypal']) {
            await clean(j, `add ${mode}`, async () => {
                check(`add ${mode}: the form of the gateway loads`, await openAccountForm(page, mode));
            });
        }
        await j.close();
    }),

    return: part(async () => {
        const j = await newJourney();
        await c.addToCart(j, BAG);
        await clean(j, 'return page', async () => {
            await enforced(j.page, '/braintree/lpm/fallback/?from=check', 'return page');
            await j.page.waitForSelector('[data-lpm-back]', { timeout: 30000, state: 'attached' }).catch(() => {});
        });
        await j.close();
    }),
}, () => ({}));
