#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Live check of the Braintree payment methods against the gateway's sandbox.
// Usage: node e2e/pw-braintree.mjs <baseUrl> <slotDir> [--only card,declined,threeds,vault,lpm,account,us] [--shots dir]
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
//
//   card       a card order through the hosted fields, guest and customer
//   declined   an amount the sandbox refuses (2000.00 to 2999.99): a message, no order, the checkout stays usable; before
//              it, a wrong expiry date: the input inside the frame carries the error state and its sentence
//   threeds    3D Secure on for the part: a card approved without a challenge, one with a challenge answered; no order
//              when the issuer refuses or the shopper cancels
//   vault      a customer saves the card with the order and pays the next order with it
//   lpm        local payment methods on for the part: the buttons follow the country, the bank window opens inside the
//              click, an approved payment places one order, a closed window places none; the return page refuses an
//              address without a payment
//   account    Stored Payment Methods: a card added without and with a 3D Secure challenge, a canceled challenge stores
//              nothing and leaves the focus on Save, Escape gives the focus back, the PayPal form opens its button, the
//              card is named by its type, Delete removes it
//
//   us         Venmo and ACH Direct Debit on for the part, only where the merchant country is the United States and the base
//              currency US dollar: the rows load their SDK when chosen, Venmo opens its window inside the click, the ACH
//              form refuses wrong numbers. No payment is made: both need an account approved for them
//
// Needs PayPal_Braintree with sandbox credentials and the card method active; without them every part prints SKIP and
// the run exits 0. Settings changed for a part (3D Secure) are put back as they were found, also when the run is
// interrupted. The customer of the run (e2e/fixtures/customer-fixture.php) is deleted at the end with its stored
// cards; the orders stay. Needs the customer_login reCAPTCHA type cleared for the run (see docs/development.md).
// Prints numbered PASS / FAIL / SKIP lines and a JSON summary; exit code 1 on any failure.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness } from './lib/harness.mjs';
import { ADDRESSES, answerChallenge, cancelChallenge, createCheckoutJourney, typeHostedCard } from './lib/checkout-journey.mjs';

const PARTS = ['card', 'declined', 'threeds', 'vault', 'lpm', 'account', 'us'];
const h = await createHarness({ usage: `<baseUrl> <slotDir> [--only ${PARTS.join(',')}] [--shots dir]`, parts: PARTS });
const { check, expectEqual, skip, compose, sql, copyToPhp, onCleanup, withConfig, newJourney, noProblems, shot, runScenarios } = h;
const c = createCheckoutJourney(h);

const RUN = String(Date.now()).slice(-8);
const CARD = { plain: '4111111111111111', frictionless: '4000000000001000', challenge: '4000000000001091', refused: '4000000000001018' };
const BAG = '/fusion-backpack.html';
const CUSTOMER = { email: `braintree.${RUN}@example.com`, password: `Braintree-${RUN}` };

// ------------------------------------------------------------ the install
const stored = (configPath) => sql(`select value from core_config_data where scope = 'default' and path = '${configPath}'`);
const usable = sql("select count(*) from setup_module where module = 'PayPal_Braintree'") === '1'
    && stored('payment/braintree/active') === '1' && stored('payment/braintree/environment') === 'sandbox';
const gatewayPart = (run) => async () => {
    if (!usable) return skip('every check', 'PayPal_Braintree is not installed, its card method is not active or it is not in sandbox mode');
    return run();
};
let customerId = 0;
if (usable) {
    const fixture = (args) => JSON.parse(compose('php-fpm', `php /tmp/customer-fixture.php /var/www/html ${args}`, 'www-data').trim().split('\n').pop());
    copyToPhp(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'customer-fixture.php'));
    onCleanup('customer of the run', () => { fixture(`${CUSTOMER.email} --remove`); compose('php-fpm', 'rm -f /tmp/customer-fixture.php'); });
    customerId = fixture(`${CUSTOMER.email} '${CUSTOMER.password}' --apply`).customer_id;
}

// ------------------------------------------------------------ journeys
// The staging build of the 3D Secure library posts its own log to a host the gateway module does not allow. The
// production library has no such request, and the authentication does not depend on it.
const SANDBOX_LOG = /execute-api\.[a-z0-9-]+\.amazonaws\.com\/stag\/log/;
const cleanJourney = (j, label) => {
    j.problems = j.problems.filter((problem) => !SANDBOX_LOG.test(problem));
    noProblems(j, label);
};
const guest = (name) => `braintree.${name}.${RUN}@example.com`;
async function guestAtPayment(name, { qty = 1, address = ADDRESSES.US } = {}) {
    const j = await newJourney();
    await c.addToCart(j, BAG, qty);
    await c.openCheckout(j);
    await c.fillEmail(j, guest(name));
    await c.fillAddress(j, address);
    return j;
}
async function customerAtPayment() {
    const j = await newJourney();
    await c.signIn(j, CUSTOMER);
    await c.addToCart(j, BAG);
    await c.openCheckout(j);
    return j;
}
async function cardOrder(j, email, card, label, { method = 'braintree' } = {}) {
    await c.selectPayment(j, 'braintree');
    await typeHostedCard(j.page, { number: card });
    await c.quiet(j);
    check(`${label}: Place Order is usable with the card typed`, await c.gateOpens(j.page), await c.visibleErrors(j.page));
    const before = c.orderCount(email);
    // The pressed button keeps the focus while the card is sent to the gateway, before the overlay opens: if it
    // turned `aria-disabled` there, a screen reader would answer the press with "unavailable". The record
    // survives the navigation to the success page (same tab, same origin).
    await j.page.evaluate(() => {
        const button = document.querySelector('[data-hyperion-place-order] button');
        sessionStorage.setItem('hyperionE2ePlaceOrderStates', '');
        new MutationObserver(() => {
            const state = `${button.getAttribute('aria-busy') === 'true' ? 'busy' : 'idle'}${button.getAttribute('aria-disabled') === 'true' ? '+unavailable' : ''}`;
            const seen = sessionStorage.getItem('hyperionE2ePlaceOrderStates') ?? '';
            if (!seen.split(' ').includes(state)) sessionStorage.setItem('hyperionE2ePlaceOrderStates', `${seen} ${state}`.trim());
        }).observe(button, { attributes: true, attributeFilter: ['aria-disabled', 'aria-busy'] });
    });
    await c.pressPlaceOrder(j.page);
    return { before, finish: async () => {
        const arrived = await c.onSuccessPage(j.page);
        const states = await j.page.evaluate(() => sessionStorage.getItem('hyperionE2ePlaceOrderStates') ?? '').catch(() => 'not read');
        check(`${label}: the pressed Place Order turns busy and never unavailable while the card is sent`, states.split(' ').includes('busy') && !states.includes('unavailable'), `states after the press: ${states || 'none'}`);
        const order = c.lastOrder(email);
        return check(`${label}: one order, paid with ${method}`, arrived && order?.method === method && c.orderCount(email) === before + 1,
            arrived ? `order ${order?.increment}, ${order?.total} ${order?.currency}` : `${j.page.url()} ${await c.visibleErrors(j.page)}`);
    } };
}
const errorShown = async (page) => {
    await page.waitForFunction(() => [...document.querySelectorAll('[data-error-banner], [role="alert"]')].some((e) => e.textContent.trim() !== ''), null, { timeout: 60000 }).catch(() => {});
    return c.visibleErrors(page);
};
/** Chooses an outcome on the page the sandbox shows in place of the bank: Successful, Failed or Canceled. */
const answerBank = async (popup, outcome) => {
    const button = popup.getByRole('button', { name: `Test ${outcome} Payment` });
    const seen = await button.waitFor({ timeout: 45000 }).then(() => true, () => false);
    if (seen) await button.click();
    return seen;
};
const lineOf = (page, role, timeout = 30000) => page.waitForFunction((r) => [...document.querySelectorAll(`hc-payment-braintree-lpm [role="${r}"]`)].map((e) => e.textContent.trim()).find((t) => t !== '' && !/^Processing/.test(t)) ?? null, role, { timeout }).then((v) => v.jsonValue(), () => '');
/** What the input inside the frame of a card field tells a screen reader about its error. */
const fieldError = (scope, name, id) => {
    const input = scope.frameLocator(`iframe[name="braintree-hosted-field-${name}"]`).locator(`input#${id}`);
    const read = () => input.evaluate((el) => ({
        invalid: el.getAttribute('aria-invalid') === 'true',
        message: (el.getAttribute('aria-describedby') ?? '').split(/\s+/).map((ref) => (ref ? document.getElementById(ref)?.textContent.trim() : '') ?? '').join(' ').trim(),
    }));
    return { input, read };
};
/** A wrong date is in error inside its frame with the sentence the page shows, and fine again once corrected. */
const checkFieldError = async (scope, label) => {
    const { input, read } = fieldError(scope, 'expirationDate', 'expiration');
    await input.waitFor({ timeout: 45000 });
    await input.pressSequentially('1311', { delay: 40 });
    await scope.locator('[data-hosted-field="expirationDate"][aria-describedby]:not([aria-describedby=""])').waitFor({ timeout: 10000 }).catch(() => {});
    await c.sleep(500);
    const shown = (await scope.locator('[data-hosted-field="expirationDate"] + p').textContent({ timeout: 5000 }).catch(() => '')).trim();
    const wrong = await read();
    check(`${label}: a wrong date is marked invalid inside its frame, with the sentence the page shows`, shown !== '' && wrong.invalid && wrong.message === shown, JSON.stringify({ shown, ...wrong }));
    for (let i = 0; i < 6; i++) await input.press('Backspace');
    await input.pressSequentially('1230', { delay: 40 });
    await c.sleep(500);
    const fine = await read();
    check(`${label}: the corrected date is no longer marked`, !fine.invalid && fine.message === '', JSON.stringify(fine));
    for (let i = 0; i < 7; i++) await input.press('Backspace');
};
/** Every frame of a card form is titled as its field is labelled on the page, and the input inside has the same name. */
const checkFrameNames = async (scope, names, label) => {
    const facts = [];
    for (const name of names) {
        const text = (await scope.locator(`#hc-bt-${name}-label, #hc-bt-vault-${name}-label`).first().innerText()).replace('*', '').trim();
        const input = scope.frameLocator(`iframe[name="braintree-hosted-field-${name}"]`).locator('input[type="text"], input[type="tel"], input[type="password"]').first();
        facts.push({
            text,
            title: await scope.locator(`iframe[name="braintree-hosted-field-${name}"]`).getAttribute('title'),
            input: await input.evaluate((el) => el.getAttribute('aria-label') ?? [...(el.labels ?? [])].map((l) => l.textContent.trim()).join(' ')),
        });
    }
    check(`${label}: the frames and their inputs carry the label of their field`, facts.every((f) => f.text !== '' && f.title === f.text && f.input.includes(f.text)), JSON.stringify(facts));
};
const focused = (page) => page.evaluate(() => {
    const el = document.activeElement;
    return el === null || el === document.body ? 'body' : el.closest('[data-hyperion-place-order]') ? 'Place Order' : el.hasAttribute('data-hyperion-vault-save') ? 'Save' : `${el.localName} ${el.id}`;
});
const tokens = () => Number(sql(`select count(*) from vault_payment_token where customer_id = ${customerId} and is_active = 1 and is_visible = 1`));

// ------------------------------------------------------------ scenarios
await runScenarios({
    card: gatewayPart(async () => {
        const g = await guestAtPayment('card');
        await (await cardOrder(g, guest('card'), CARD.plain, 'guest')).finish();
        noProblems(g, 'guest');
        await g.close();
        const j = await customerAtPayment();
        await (await cardOrder(j, CUSTOMER.email, CARD.plain, 'customer')).finish();
        noProblems(j, 'customer');
        await j.close();
    }),

    declined: gatewayPart(async () => {
        const j = await guestAtPayment('declined', { qty: 40 });
        await c.selectPayment(j, 'braintree');
        await checkFieldError(j.page.locator('hc-payment-braintree-card'), 'checkout');
        await checkFrameNames(j.page.locator('hc-payment-braintree-card'), ['number', 'expirationDate', 'cvv'], 'checkout');
        const { before } = await cardOrder(j, guest('declined'), CARD.plain, 'guest');
        const message = await errorShown(j.page);
        check('a declined card shows a message', message !== '', message);
        check('the message names no raw gateway text', !/HTTP|undefined|\[object|Exception/.test(message), message);
        expectEqual('no order was created', c.orderCount(guest('declined')), before);
        check('Place Order can be pressed again', await c.gateOpens(j.page, 15000));
        await shot(j.page, 'declined');
        await j.close();
    }),

    threeds: gatewayPart(async () => {
        withConfig('3D Secure', { 'payment/braintree/verify_3dsecure': 1, 'payment/braintree/threshold_amount': null, 'payment/braintree/always_request_3ds': 0 });
        const easy = await guestAtPayment('frictionless');
        await (await cardOrder(easy, guest('frictionless'), CARD.frictionless, 'without a challenge')).finish();
        cleanJourney(easy, 'without a challenge');
        await easy.close();

        const asked = await guestAtPayment('challenge');
        const order = await cardOrder(asked, guest('challenge'), CARD.challenge, 'with a challenge');
        const opened = await answerChallenge(asked.page);
        check('with a challenge: the window of the issuer opened and was answered', opened);
        await order.finish();
        cleanJourney(asked, 'with a challenge');
        await asked.close();

        for (const [name, card, label] of [['refused', CARD.refused, 'authentication refused'], ['canceled', CARD.challenge, 'challenge canceled']]) {
            const j = await guestAtPayment(name);
            const { before } = await cardOrder(j, guest(name), card, label);
            if (name === 'canceled') check(`${label}: the window of the issuer opened`, await cancelChallenge(j.page));
            const message = await errorShown(j.page);
            check(`${label}: a message is shown`, message !== '', message);
            expectEqual(`${label}: no order was created`, c.orderCount(guest(name)), before);
            check(`${label}: Place Order can be pressed again`, await c.gateOpens(j.page, 15000));
            const focus = await focused(j.page);
            check(`${label}: the focus is not lost`, focus !== 'body', focus);
            await shot(j.page, `threeds-${name}`);
            await j.close();
        }
    }),

    vault: gatewayPart(async () => {
        const save = await customerAtPayment();
        await c.selectPayment(save, 'braintree');
        const box = save.page.locator('hc-payment-braintree-card input[type="checkbox"]').first();
        check('a customer can ask to save the card', await box.count() === 1);
        await box.check();
        const had = tokens();
        await typeHostedCard(save.page, { number: CARD.plain });
        await c.quiet(save);
        await c.gateOpens(save.page);
        await c.pressPlaceOrder(save.page);
        check('the order with a card to save is placed', await c.onSuccessPage(save.page), await c.visibleErrors(save.page));
        expectEqual('the card is stored', tokens(), had + 1);
        await save.close();

        const use = await customerAtPayment();
        const rows = await c.offeredRows(use.page);
        const row = rows.find((code) => code.startsWith('braintree_cc_vault'));
        check('the stored card is offered', row !== undefined, rows.join(', '));
        if (row) {
            await c.selectPayment(use, row);
            const cvv = use.page.frameLocator('iframe[name="braintree-hosted-field-cvv"]').locator('input#cvv');
            if (stored('payment/braintree_cc_vault/cvv') === '1') {
                await cvv.waitFor({ timeout: 45000 });
                await checkFrameNames(use.page.locator('hc-payment-braintree-vault'), ['cvv'], 'stored card');
                await cvv.pressSequentially('123', { delay: 30 });
                await c.quiet(use);
            }
            check('Place Order is usable with the stored card', await c.gateOpens(use.page), await c.visibleErrors(use.page));
            const before = c.orderCount(CUSTOMER.email);
            await c.pressPlaceOrder(use.page);
            const arrived = await c.onSuccessPage(use.page);
            const order = c.lastOrder(CUSTOMER.email);
            // The vault hands the order to the method of its provider: the link to the stored token tells the two apart.
            const linked = order === null ? '' : sql(`select count(*) from vault_payment_token_order_payment_link l join sales_order_payment p on p.entity_id = l.order_payment_id where p.parent_id = ${order.id}`);
            check('one order, paid with the stored card', arrived && c.orderCount(CUSTOMER.email) === before + 1 && order?.method === 'braintree' && linked === '1', `${order?.increment} ${order?.method}, ${linked} stored token ${arrived ? '' : await c.visibleErrors(use.page)}`);
        }
        noProblems(use, 'stored card');
        await use.close();
    }),

    lpm: gatewayPart(async () => {
        withConfig('local payment methods', { 'payment/braintree_local_payment/active': 1, 'payment/braintree_local_payment/allowed_methods': 'bancontact,eps,ideal,mybank,p24' });
        const buttons = (page) => page.evaluate(() => [...document.querySelectorAll('[data-lpm-method]')].map((e) => e.getAttribute('data-lpm-method')));
        // Usable: neither refused (`aria-disabled`) nor busy with an earlier press (`aria-busy`, which swallows a press).
        const usableButton = (page, method) => page.waitForFunction((m) => { const b = document.querySelector(`[data-lpm-method="${m}"]`); return b?.getAttribute('aria-disabled') === 'false' && b.getAttribute('aria-busy') !== 'true'; }, method, { timeout: 45000 }).then(() => true, () => false);
        for (const [country, method] of [['NL', 'ideal'], ['BE', 'bancontact'], ['AT', 'eps']]) {
            const email = guest(`lpm-${country}`);
            const j = await guestAtPayment(`lpm-${country}`, { address: ADDRESSES[country] });
            const before = j.requests.length;
            check(`${country}: nothing of the gateway loads for the local payment row before it is chosen`, !j.requests.some((r) => /local-payment/.test(r.url)), `${before} requests`);
            await c.selectPayment(j, 'braintree_local_payment');
            check(`${country}: the button can be pressed`, await usableButton(j.page, method), await c.visibleErrors(j.page));
            const offered = await buttons(j.page);
            check(`${country}: only the methods of the country are offered`, offered.includes(method) && offered.every((m) => m === method), offered.join(', '));
            await shot(j.page, `lpm-${country}`);

            // A sandbox account takes only the bank methods switched on for it.
            let notEnabled = false;
            j.page.on('response', async (r) => {
                if (r.status() === 422 && /local_payments\/create/.test(r.url())) notEnabled = /NOT_ENABLED_FOR_PAYMENT_SOURCE/.test(await r.text().catch(() => ''));
            });
            const press = async () => {
                await usableButton(j.page, method);
                const opening = j.page.waitForEvent('popup', { timeout: 30000 });
                await j.page.click(`[data-lpm-method="${method}"]`);
                return opening;
            };
            const closed = await press();
            await Promise.race([closed.waitForURL(/apmsim/, { timeout: 30000 }).catch(() => {}), closed.waitForEvent('close', { timeout: 30000 }).catch(() => {})]);
            await c.sleep(500);
            if (notEnabled) {
                const message = await lineOf(j.page, 'alert');
                check(`${country}: a method the gateway refuses to start shows a message`, message !== '', message);
                skip(`${country}: the payment itself`, `the sandbox account is not set up for ${method}`);
                await j.close();
                continue;
            }
            check(`${country}: the bank window opened inside the click`, /apmsim/.test(closed.url()), new URL(closed.url()).host);
            await closed.close();
            const note = await lineOf(j.page, 'status');
            check(`${country}: a closed bank window is a note, not an error`, /closed/.test(note), note);
            for (const outcome of ['Canceled', 'Failed']) {
                check(`${country}: ${outcome.toLowerCase()} at the bank`, await answerBank(await press(), outcome));
                check(`${country}: the row can be used again after it`, await usableButton(j.page, method), `${await lineOf(j.page, 'status', 500)} ${await lineOf(j.page, 'alert', 500)}`);
            }
            expectEqual(`${country}: no order so far`, c.orderCount(email), 0);

            check(`${country}: approved at the bank`, await answerBank(await press(), 'Successful'));
            const arrived = await c.onSuccessPage(j.page, 90000);
            const order = c.lastOrder(email);
            check(`${country}: one order, paid with ${method}`, arrived && order?.method === 'braintree_local_payment' && c.orderCount(email) === 1, order ? `order ${order.increment}, ${order.total} ${order.currency}, ${order.status}` : await c.visibleErrors(j.page));
            noProblems(j, country);
            await j.close();
        }
        {
            // The checkout page is gone when the bank answers: the payment comes back to the page of the store.
            const j = await guestAtPayment('lpm-return', { address: ADDRESSES.AT });
            await c.selectPayment(j, 'braintree_local_payment');
            await usableButton(j.page, 'eps');
            const opening = j.page.waitForEvent('popup', { timeout: 30000 });
            await j.page.click('[data-lpm-method="eps"]');
            const bank = await opening;
            await bank.getByRole('button', { name: 'Test Successful Payment' }).waitFor({ timeout: 45000 });
            await j.page.goto('about:blank');
            await answerBank(bank, 'Successful');
            const back = bank.locator('a, button').filter({ hasText: 'Complete Payment' }).first();
            if (await back.waitFor({ timeout: 30000 }).then(() => true, () => false)) await back.click();
            check('return page: the bank sends the shopper back to the store', await bank.waitForURL(/\/braintree\/lpm\/fallback|\/checkout\/onepage\/success/, { timeout: 45000 }).then(() => true, () => false), bank.isClosed() ? 'window closed' : new URL(bank.url()).pathname);
            const arrived = await c.onSuccessPage(bank, 60000);
            const order = c.lastOrder(guest('lpm-return'));
            check('return page: one order', arrived && c.orderCount(guest('lpm-return')) === 1 && order?.method === 'braintree_local_payment', order ? `order ${order.increment}` : await bank.evaluate(() => document.querySelector('[data-lpm-error]')?.textContent.trim() ?? '').catch(() => ''));
            noProblems(j, 'return page');
            await j.close();
        }
        const other = await guestAtPayment('lpm-US');
        await c.selectPayment(other, 'braintree_local_payment');
        check('US: the row says that no local method fits', await other.page.locator('[data-lpm-none]').count() === 1 && (await buttons(other.page)).length === 0);
        await other.page.goto(h.base + '/braintree/lpm/fallback/?from=check', { waitUntil: 'load' });
        await other.page.waitForFunction(() => (document.querySelector('[data-lpm-error]')?.textContent ?? '').trim() !== '', null, { timeout: 45000 }).catch(() => {});
        const page = await other.page.evaluate(() => ({
            error: document.querySelector('[data-lpm-error]')?.textContent.trim() ?? '',
            back: document.querySelector('[data-lpm-back]')?.getAttribute('href') ?? '',
            headings: document.querySelectorAll('h1').length,
            inits: document.querySelectorAll('[data-mage-init], script[type="text/x-magento-init"]').length,
        }));
        check('return page without a payment: a message and the way back to the checkout', page.error !== '' && page.back.includes('/checkout'), page);
        check('return page: one heading, nothing that waits for RequireJS', page.headings === 1 && page.inits === 0, page);
        await shot(other.page, 'lpm-return');
        noProblems(other, 'US and return page');
        await other.close();
    }),

    account: gatewayPart(async () => {
        withConfig('stored cards and PayPal accounts', { 'payment/braintree_cc_vault/active': 1, 'payment/braintree_paypal/active': 1, 'payment/braintree_paypal_vault/active': 1, 'payment/braintree/verify_3dsecure': 0 });
        const j = await newJourney();
        const { page } = j;
        const LIST = '/vault/cards/listaction/';
        const open = async () => { await page.goto(h.base + LIST, { waitUntil: 'load' }); await c.quiet(j); };
        const form = (mode) => page.locator(`[data-hyperion-vault-braintree="${mode}"]`);
        const button = (mode) => page.locator(`hyperion-vault-add[data-hyperion-vault*="braintree_${mode}"] [data-hyperion-vault-open]`);
        const fieldsReady = () => page.frameLocator('iframe[name="braintree-hosted-field-number"]').locator('input#credit-card-number').waitFor({ timeout: 45000 }).then(() => true, () => false);
        const save = async (number) => {
            await button('card').click();
            await fieldsReady();
            await typeHostedCard(form('card'), { number });
            await form('card').locator('[data-hyperion-vault-save]').click();
        };
        const stored = async (wanted) => {
            for (let i = 0; i < 60 && tokens() !== wanted; i++) await c.sleep(1000);
            await page.waitForFunction((n) => document.querySelectorAll('tr[data-hyperion-vault-card]').length === n, wanted, { timeout: 30000 }).catch(() => {});
            return [tokens(), await page.locator('tr[data-hyperion-vault-card]').count()];
        };

        await c.signIn(j, CUSTOMER);
        sql(`delete from vault_payment_token where customer_id = ${customerId}`);
        await open();
        check('both forms are offered', await button('card').count() === 1 && await button('paypal').count() === 1);
        check('no gateway request before a form is opened', !j.requests.some((r) => /braintreegateway\.com|braintree-api\.com|paypal\.com|paypalobjects\.com/.test(new URL(r.url).host)));
        await button('card').click();
        check('the card form opens with its hosted fields', await fieldsReady());
        const state = await page.evaluate(() => ({
            focus: document.activeElement?.hasAttribute('data-hyperion-vault-address') ?? false,
            expanded: document.querySelector('[data-hyperion-vault-braintree="card"]')?.closest('hyperion-vault-add')?.querySelector('[data-hyperion-vault-open]')?.getAttribute('aria-expanded'),
            titles: [...document.querySelectorAll('[data-hyperion-vault-braintree="card"] iframe[name^="braintree-hosted-field-"]')].map((e) => e.title).filter(Boolean).length,
            inits: document.querySelectorAll('[data-mage-init], script[type="text/x-magento-init"]').length,
        }));
        expectEqual('focus on the first field, the button expanded, three titled frames, nothing that waits for RequireJS', state, { focus: true, expanded: 'true', titles: 3, inits: 0 });
        await shot(page, 'account-card-form');
        await page.keyboard.press('Escape');
        check('Escape closes the form and gives the focus back', await form('card').count() === 0 && await page.evaluate(() => document.activeElement?.hasAttribute('data-hyperion-vault-open')));

        await button('card').click();
        await fieldsReady();
        await checkFieldError(form('card'), 'Add a card');
        await page.locator('[data-hyperion-vault-address]').focus();
        await page.keyboard.press('Escape');

        const mark = j.mark();
        await save(CARD.plain);
        expectEqual('a card is stored and listed', await stored(1), [1, 1]);
        const named = await page.locator('tr[data-hyperion-vault-card]').first().evaluate((row) => ({
            type: row.querySelector('.card-type img')?.alt ?? '', remove: row.querySelector('[data-hyperion-vault-delete]')?.textContent.replace(/\s+/g, ' ').trim(),
        }));
        check('the logo of the card names its type, and Delete names the card', named.type === 'Visa' && /1111$/.test(named.remove), JSON.stringify(named));
        const sent = j.bodiesSince(mark).find((b) => /\/V1\/braintree\/mine\/payment\/vault/.test(b.url))?.body;
        check('the request names the method and carries a nonce', sent?.payment?.payment_method_code === 'braintree' && typeof sent?.payment?.payment_method_nonce === 'string', Object.keys(sent?.payment ?? {}));

        const restore3ds = withConfig('3D Secure', { 'payment/braintree/verify_3dsecure': 1 });
        await open();
        await save(CARD.challenge);
        check('3D Secure: the window of the issuer opened', await cancelChallenge(page));
        await page.waitForFunction(() => [...document.querySelectorAll('[data-hyperion-vault-braintree="card"] [role="alert"], [data-hyperion-vault-braintree="card"] [role="status"]')].some((e) => /not saved/.test(e.textContent)), null, { timeout: 45000 }).catch(() => {});
        const canceled = (await form('card').locator('[role="alert"], [role="status"]').allTextContents()).map((t) => t.trim()).filter(Boolean).join(' | ');
        check('3D Secure: a canceled verification says so and stores nothing', /not saved/.test(canceled) && tokens() === 1, canceled);
        expectEqual('3D Secure: after the cancel the focus is on Save', await focused(page), 'Save');
        await open();
        await save(CARD.challenge);
        check('3D Secure: the challenge was answered', await answerChallenge(page));
        expectEqual('3D Secure: the verified card is stored', await stored(2), [2, 2]);
        restore3ds();

        await open();
        await button('paypal').click();
        const paypal = await page.locator('[data-hyperion-vault-paypal-button] iframe').first().waitFor({ timeout: 45000 }).then(() => true, () => false);
        check('the PayPal form shows its button', paypal, (await form('paypal').locator('[role="alert"], [role="status"]').allTextContents()).join(' ').trim());
        await shot(page, 'account-paypal-form');
        check('the PayPal SDK keeps to its own namespace', await page.evaluate(() => typeof window.hyperionBraintreePaypal === 'object' && window.paypal === undefined));

        await open();
        for (const left of [1, 0]) {
            await page.locator('tr[data-hyperion-vault-card] [data-hyperion-vault-delete]').first().click();
            await page.click('hyperion-confirm [data-hyperion-confirm-ok]');
            expectEqual(`Delete leaves ${left}`, await stored(left), [left, left]);
            await c.quiet(j);
        }
        cleanJourney(j, 'account');
        await j.close();
    }),

    us: gatewayPart(async () => {
        if (stored('paypal/general/merchant_country') !== 'US' || stored('currency/options/base') !== 'USD') {
            return skip('every check', 'Venmo and ACH Direct Debit need a merchant in the United States with US dollar as base currency');
        }
        withConfig('Venmo and ACH Direct Debit', { 'payment/braintree_venmo/active': 1, 'payment/braintree_ach_direct_debit/active': 1 });
        const j = await guestAtPayment('us');
        const { page } = j;
        const rows = await c.offeredRows(page);
        check('both rows are offered', rows.includes('braintree_venmo') && rows.includes('braintree_ach_direct_debit'), rows.join(', '));
        const loaded = (module) => j.requests.some((r) => new RegExp(`braintreegateway\\.com/web/[^/]+/js/${module}`).test(r.url));
        check('no SDK of the two before they are chosen', !loaded('venmo') && !loaded('us-bank-account'));

        await c.selectPayment(j, 'braintree_venmo');
        const ready = await page.waitForFunction(() => { const b = document.querySelector('[data-venmo-button] button'); return b !== null && b.getAttribute('aria-disabled') !== 'true'; }, null, { timeout: 45000 }).then(() => true, () => false);
        check('Venmo: the SDK loads and the button can be pressed', ready && loaded('venmo'), await c.visibleErrors(page));
        await shot(page, 'us-venmo');
        check('Venmo: Place Order stays closed before the authorization', !(await c.gateOpens(page, 1500)));
        if (ready) {
            const opening = page.waitForEvent('popup', { timeout: 30000 });
            await page.click('[data-venmo-button] button');
            const popup = await opening.catch(() => null);
            check('Venmo: the window opens inside the click', popup !== null);
            await popup?.waitForURL(/venmo\.com/, { timeout: 20000 }).catch(() => {});
            check('Venmo: it leads to Venmo', /venmo\.com$/.test(popup ? new URL(popup.url()).host : ''), popup ? new URL(popup.url()).host : '');
            await popup?.close();
            const note = await page.waitForFunction(() => [...document.querySelectorAll('hc-payment-braintree-venmo [role="status"]')].map((e) => e.textContent.trim()).find(Boolean) ?? null, null, { timeout: 30000 }).then((v) => v.jsonValue(), () => '');
            check('Venmo: a closed window is a note, and the button is usable again', /canceled/i.test(note) && await page.locator('hc-payment-braintree-venmo [role="alert"]').textContent().then((t) => t.trim() === ''), note);
        }

        await c.selectPayment(j, 'braintree_ach_direct_debit');
        const state = await page.waitForFunction(() => {
            const form = document.querySelector('[data-ach-form]');
            if (form !== null && !form.classList.contains('hidden') && document.querySelector('hc-payment-braintree-ach [role="status"]')?.textContent.trim() === '') return 'form';
            return document.querySelector('hc-payment-braintree-ach') === null ? 'unavailable' : null;
        }, null, { timeout: 45000 }).then((v) => v.jsonValue(), () => 'timeout');
        if (state === 'unavailable') skip('ACH: the form', 'the sandbox account has no ACH Direct Debit, the row reports it as unavailable');
        else {
            check('ACH: the form is shown, with the text of the authorization', state === 'form' && (await page.locator('[data-ach-mandate]').textContent()).includes('authorize'), state);
            await shot(page, 'us-ach');
            await c.pressPlaceOrder(page);
            await c.quiet(j);
            const errors = await page.evaluate(() => [...document.querySelectorAll('hc-payment-braintree-ach .hc-field-message')].map((e) => e.textContent.trim()).filter(Boolean));
            check('ACH: an empty form is refused at its fields, no order', errors.length >= 3 && c.orderCount(guest('us')) === 0, errors.join(' | '));
        }
        cleanJourney(j, 'us');
        await j.close();
    }),
});
