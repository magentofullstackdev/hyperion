// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The Braintree payments switched on for part of a run: the settings that show every express button and the account
// forms, whether the install can show them, and the wait for the buttons of a placement. Shared by the scripts that
// look at those pages from one side each (layout shift, accessibility, Content Security Policy).

export const BRAINTREE_SETTINGS = Object.freeze({
    'payment/braintree_paypal/active': '1',
    'payment/braintree_paypal/display_on_shopping_cart': '1',
    'payment/braintree_paypal_vault/active': '1',
    'payment/braintree_cc_vault/active': '1',
    'payment/braintree_googlepay/active': '1',
    'payment/braintree_googlepay/display_on_pdp': '1',
    'payment/braintree_googlepay/display_on_cart': '1',
    'payment/braintree_googlepay/display_on_shipping': '1',
    'payment/braintree_local_payment/active': '1',
    'payment/braintree_local_payment/allowed_methods': 'bancontact,eps',
    'hyperion_checkout/express/max_buttons_product': '5',
    'hyperion_checkout/express/max_buttons_cart': '5',
    'hyperion_checkout/express/max_buttons_minicart': '5',
    'hyperion_checkout/express/max_buttons_checkout_top': '5',
});

/** Why the install cannot show the Braintree payments, '' when it can. */
export function braintreeMissing(sql) {
    const stored = (configPath) => String(sql(`select value from core_config_data where scope = 'default' and path = '${configPath}'`)).trim();
    if (String(sql("select count(*) from setup_module where module = 'PayPal_Braintree'")).trim() !== '1') return 'PayPal_Braintree is not installed';
    if (stored('payment/braintree/active') !== '1') return 'the card method of PayPal_Braintree is not active';
    if (stored('payment/braintree/environment') !== 'sandbox') return 'PayPal_Braintree is not in sandbox mode';
    // The method can be active without credentials: then it shows nothing. The values are counted, never read.
    const keys = ['merchant_id', 'public_key', 'private_key'].map((key) => `'payment/braintree/sandbox_${key}'`).join(', ');
    const filled = String(sql(`select count(*) from core_config_data where scope = 'default' and path in (${keys}) and length(value) > 0`)).trim();
    return filled === '3' ? '' : 'PayPal_Braintree has no sandbox credentials';
}

/**
 * Uses the page until every express button of the placement is ready: the pointer keeps moving, or on a touch page the
 * page scrolls by a pixel (the buttons load nothing before somebody uses the page). Returns how many, 0 in time out.
 */
export async function expressButtonsReady(page, placement, { touch = false, timeout = 45000 } = {}) {
    const boxes = page.locator(`hyperion-express-slot[placement="${placement}"] [data-hyperion-express-button]`);
    const ready = page.locator(`hyperion-express-slot[placement="${placement}"] [data-hyperion-express-ready]`);
    let step = false;
    for (const start = Date.now(); Date.now() - start < timeout; await new Promise((resolve) => setTimeout(resolve, 400))) {
        const count = await boxes.count();
        if (count > 0 && await ready.count() === count) return count;
        // The buttons of a long page also wait until they are near the viewport.
        await boxes.first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
        if (touch) await page.evaluate((down) => window.scrollBy(0, down ? 2 : -2), (step = !step));
        else await page.mouse.move(200 + (Date.now() % 60), 220);
    }
    return 0;
}

/** Opens the mini cart drawer through its element. */
export async function openMiniCart(page) {
    await page.waitForFunction(() => typeof document.querySelector('hyperion-mini-cart')?.openPanel === 'function', null, { timeout: 20000 });
    await page.evaluate(() => document.querySelector('hyperion-mini-cart').openPanel());
}

/** Opens a Braintree form of the stored payment methods page and waits for the field or button of the gateway. */
export async function openAccountForm(page, mode) {
    const sign = mode === 'card' ? 'iframe[name^="braintree-hosted-field-"]' : '[data-hyperion-vault-paypal-button] iframe';
    await page.click(`hyperion-vault-add[data-hyperion-vault*="braintree_${mode}"] [data-hyperion-vault-open]`);
    return page.waitForSelector(`[data-hyperion-vault-braintree="${mode}"] ${sign}`, { timeout: 45000 }).then(() => true, () => false);
}
