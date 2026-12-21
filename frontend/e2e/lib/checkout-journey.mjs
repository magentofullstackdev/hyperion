// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Steps of a shopper's way to an order through the Lit checkout, for the scripts built on `harness.mjs`:
// fill the cart, sign in, type an address, choose a payment row, read the order that came out of it.
import { sleep } from './harness.mjs';

export const ADDRESSES = {
    US: { firstname: 'Gateway', lastname: 'Checker', country: 'US', street: '1 Flow Street', postcode: '49628', city: 'Calder', region: 'Michigan', telephone: '5552293326' },
    NL: { firstname: 'Gateway', lastname: 'Checker', country: 'NL', street: 'Damrak 1', postcode: '1012 LG', city: 'Amsterdam', telephone: '0205550123' },
    BE: { firstname: 'Gateway', lastname: 'Checker', country: 'BE', street: 'Rue Neuve 1', postcode: '1000', city: 'Brussels', region: 'Antwerpen', telephone: '025550123' },
    AT: { firstname: 'Gateway', lastname: 'Checker', country: 'AT', street: 'Graben 1', postcode: '1010', city: 'Vienna', telephone: '015550123' },
};

/** @param {Awaited<ReturnType<typeof import('./harness.mjs').createHarness>>} h */
export function createCheckoutJourney(h) {
    const { base, u, sql, quote } = h;
    /** Waits for the network to rest. A request a navigation cuts off is never reported as finished, hence the limit. */
    const quiet = (j, ms = 1200) => j.settled(ms, ms + 6000);

    const addToCart = async (j, productPath, qty = 1) => {
        const { page } = j;
        await page.goto(base + u(productPath), { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.htmx !== undefined && document.querySelector('#product_addtocart_form input[name="form_key"]')?.value, null, { timeout: 30000 });
        if (qty !== 1) await page.fill('#product_addtocart_form input[name="qty"]', String(qty));
        const [response] = await Promise.all([
            page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/add/.test(r.url()), { timeout: 40000 }),
            page.click('#product_addtocart_form button[type="submit"]'),
        ]);
        if (response.status() >= 400) throw new Error(`add to cart failed for ${productPath}: HTTP ${response.status()}`);
        await quiet(j, 800);
    };
    const signIn = async (j, customer) => {
        await j.page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
        await j.page.fill('#email', customer.email);
        await j.page.fill('#pass', customer.password);
        await j.page.click('#login-form button[type="submit"]');
        await j.page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 30000 });
    };
    const openCheckout = async (j) => {
        await j.page.goto(base + '/checkout/', { waitUntil: 'load' });
        await j.page.waitForSelector('[data-hyperion-place-order] button', { timeout: 40000 });
        await quiet(j);
    };
    const fillAddress = async (j, address, mode = 'shipping') => {
        const { page } = j;
        const id = (name) => `#hc-${mode}-${name}`;
        await page.fill(id('firstname'), address.firstname);
        await page.fill(id('lastname'), address.lastname);
        await page.selectOption(id('country_id'), address.country);
        await page.fill(id('street_0'), address.street);
        await page.fill(id('postcode'), address.postcode);
        await page.fill(id('city'), address.city);
        if (address.region !== undefined) {
            if (await page.locator(`select${id('region_id')}`).count()) await page.selectOption(id('region_id'), { label: address.region });
            else await page.fill(id('region'), address.region);
        }
        await page.fill(id('telephone'), address.telephone);
        await page.locator(id('telephone')).blur();
        await quiet(j, 2000);
    };
    const fillEmail = async (j, email) => {
        await j.page.fill('#hc-contact-email', email);
        await j.page.locator('#hc-contact-email').blur();
    };
    const selectPayment = async (j, code) => {
        await j.page.waitForSelector(`#hc-pay-${code}`, { timeout: 40000 });
        await j.page.check(`#hc-pay-${code}`);
        await quiet(j);
    };
    const offeredRows = (page) => page.evaluate(() => [...document.querySelectorAll('input[id^="hc-pay-"]')].map((e) => e.id.replace('hc-pay-', '')));
    const gateOpens = (page, timeout = 30000) => page.waitForFunction(() => {
        const button = document.querySelector('[data-hyperion-place-order] button');
        return button !== null && button.getAttribute('aria-disabled') !== 'true' && button.getAttribute('aria-busy') !== 'true' && !button.disabled;
    }, null, { timeout }).then(() => true, () => false);
    const pressPlaceOrder = (page) => page.locator('[data-hyperion-place-order] button').click();
    const onSuccessPage = (page, timeout = 60000) => page.waitForURL((url) => url.toString().includes('/checkout/onepage/success'), { timeout }).then(() => true, () => false);

    /** The newest order of an email: id, number, method, base total, additional information of its payment. */
    const lastOrder = (email) => {
        const row = sql(`select concat_ws('|', o.entity_id, o.increment_id, p.method, o.base_grand_total, o.base_currency_code, o.status) from sales_order o join sales_order_payment p on p.parent_id = o.entity_id where o.customer_email = ${quote(email)} order by o.entity_id desc limit 1`);
        if (row === '') return null;
        const [id, increment, method, total, currency, status] = row.split('|');
        return { id: Number(id), increment, method, total: Number(total), currency, status };
    };
    const orderCount = (email) => Number(sql(`select count(*) from sales_order where customer_email = ${quote(email)}`));
    const visibleErrors = (page) => page.evaluate(() => [...document.querySelectorAll('[data-error-banner], hc-section-status [data-section-status], [role="alert"]')]
        .map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '));

    return {
        quiet, sleep, addToCart, signIn, openCheckout, fillAddress, fillEmail, selectPayment, offeredRows,
        gateOpens, pressPlaceOrder, onSuccessPage, lastOrder, orderCount, visibleErrors,
    };
}

/** Types a card into the Braintree hosted fields found inside `scope` (a page or a locator). */
export async function typeHostedCard(scope, { number, expiry = '1230', cvv = '123' }) {
    const field = (name) => scope.frameLocator(`iframe[name="braintree-hosted-field-${name}"]`);
    const input = field('number').locator('input#credit-card-number');
    await input.waitFor({ timeout: 45000 });
    await input.pressSequentially(number, { delay: 30 });
    await field('expirationDate').locator('input#expiration').pressSequentially(expiry, { delay: 30 });
    if (cvv !== null) await field('cvv').locator('input#cvv').pressSequentially(cvv, { delay: 30 });
}

/** The frame of the 3D Secure challenge the sandbox opened, null when none opened within `timeout`. */
async function challengeFrame(page, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        for (const frame of page.frames()) {
            const input = frame.locator('input[name="challengeDataEntry"]');
            if (await input.count().catch(() => 0) > 0 && await input.first().isVisible().catch(() => false)) return frame;
        }
        await sleep(400);
    }
    return null;
}

/** Types the one time password of the sandbox in the window of the issuer; false when no challenge opened. */
export async function answerChallenge(page, code = '1234', timeout = 40000) {
    const frame = await challengeFrame(page, timeout);
    if (frame === null) return false;
    await frame.locator('input[name="challengeDataEntry"]').first().fill(code);
    await frame.locator('input[type="submit"], button[type="submit"]').first().click();
    return true;
}

/** Presses Cancel in the window of the issuer (the sandbox asks again forever after a wrong password). */
export async function cancelChallenge(page, timeout = 40000) {
    const frame = await challengeFrame(page, timeout);
    if (frame === null) return false;
    await frame.locator('input[value="CANCEL" i], button:has-text("CANCEL")').first().click();
    return true;
}
