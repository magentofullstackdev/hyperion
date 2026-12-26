// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Keyboard gate: the purchase path and the account with the keyboard only, as
// a guest and as the sample customer (roni_cost), at 1366 x 900 and on a
// phone (390 x 844). Every step presses real keys and asserts where the focus
// is afterwards (followed through open shadow roots) and that it is visible.
//
//   skip-link      the first Tab stop is the skip link; Enter on it takes the
//                  next Tab stop into the main content
//   walk           Tab walks of the home page, a listing, a product page, the
//                  sign in page, the cart, and as the customer the dashboard
//                  and the order list, at both sizes: every stop shows a focus
//                  indicator that can be seen (a line with a 3:1 contrast on
//                  both of its edges, cut by no ancestor that clips, read once
//                  its transition ended), is not entirely covered by the page, is a 24 x 24
//                  px target (or an inline link, or spaced), and the walk comes
//                  back to its start (no keyboard trap)
//   drawers        every drawer, dialog and popover opened from its trigger
//                  with Enter: a modal one takes the focus and keeps it on Tab
//                  and Shift+Tab, Escape closes it and gives the focus back to
//                  the trigger (account menu, search, mini-cart, quick add,
//                  gallery lightbox; on a phone the navigation drawer, the
//                  mini-cart, the search sheet and the filter drawer); every
//                  control reached inside shows a focus indicator that can be
//                  seen (the mini-cart also with a line in it); the
//                  lightbox is walked with two frames added to the page while
//                  it is open, as a payment or chat script adds its own
//   add-to-cart    Add to Cart with Enter: the page's polite announcement region
//                  holds the message, is the node that was there at load, the
//                  message is written once, the focus stays on the button
//   filters        from an UNFILTERED listing, a filter option chosen with Enter
//                  leaves the focus on the chip of that filter, on a desktop and
//                  inside the open phone filter drawer, where Escape then closes
//                  the drawer and gives the focus back to the Filters button
//   custom-option  Add to Cart with a required custom option left empty sends
//                  no request and puts the focus on the field, marked invalid;
//                  the same on a product with a required set of checkboxes
//                  (downloadable links, a bundle or a custom option), where
//                  Space on the first box then clears the message
//   cart           on the cart page: a quantity change, the estimate, a rate
//                  change, a saved gift message, a removal (the confirm dialog:
//                  focus inside, Escape returns to Remove) and the removal that
//                  empties the cart each leave the focus on a named control;
//                  the cart's status line, there since the page loaded, states
//                  the result of the quantity change once; on a desktop and on
//                  a phone, the coupon of --coupon applied with the keyboard
//                  leaves the focus on Cancel Coupon, visible, and the cancel
//                  leaves it on a named control of the coupon form
//   scroll-regions on a phone, a table that scrolls sideways inside its region
//                  (a content table, the items of an order) is reachable with
//                  Tab (a tab stop of its own by its tabindex, named) and the
//                  arrow keys scroll it
//   wishlist      as the customer: Move to Wishlist from the cart, then two
//                  wish list removals confirmed in the dialog: the focus is on a
//                  named control each time
//   checkout       a guest order and a customer order with the keyboard only
//                  (no pointer event from the cart page on), each with an
//                  address error corrected on the way; on the guest's way a
//                  refused discount code (alert tied to the field, written once,
//                  focus still on Apply) and, when the store offers the sign in
//                  prompt, a refused sign in (alert tied to the password field)
//   tooltips       as the customer, on the dashboard and the order list at
//                  1366 x 900 (table), for View, Reorder and Cancel: Tab to the
//                  action shows its text label, Escape hides it and leaves the
//                  focus where it was, Tab away and Shift+Tab back show it
//                  again, Tab away hides it, a pointer hover shows it and it
//                  stays while the pointer moves onto it, the action keeps its
//                  name with the order number and the label's text, the label
//                  is hidden from the accessibility tree, the Cancel trigger
//                  has no title; on the order list at 1024 x 768 (cards) Tab,
//                  Escape and Tab away. Cancel needs an order that can still be
//                  canceled: one of the list, else ONE order placed by the run
//                  (check / money order, only on an empty cart, never with
//                  --skip-order); `sales/cancellation/enabled` is read with
//                  <slotDir>, never written
//   recaptcha-note the reCAPTCHA v3 attribution of the footer newsletter form
//                  (needs <slotDir> and v3 keys: the newsletter reCAPTCHA is
//                  switched on for the part and put back as found): Tab from the
//                  email field reaches its two links, each with a focus
//                  indicator that can be seen on the dark band
//   consent        the cookie notice (needs <slotDir>: the cookie restriction
//                  mode is switched on for the part and put back as found), on
//                  the home page, a category and a product page in a fresh
//                  session: it takes no focus when it shows, Tab reaches its two
//                  buttons in the order of the markup with a visible focus
//                  indicator, it never covers more than half of the focused
//                  control of the page behind it (a smaller cover is listed);
//                  Enter on Decline and Space on Allow Cookies (each
//                  in a fresh session) close it, leave the focus on a named
//                  element, store their cookie and a reload shows no notice
//
// node e2e/pw-keyboard.mjs <baseUrl> [<slotDir>] [--skip-order] [--guest] [--only=<parts>] [--coupon=<code>:<product path>] [--dump=<file>]
//   <slotDir>     the Magento install directory (Docker Compose project): the consent part needs it (one SKIP
//                 line without it); the tooltips part reads `sales/cancellation/enabled` with it
//   --skip-order  both orders stop on the Place Order button (nothing is ordered)
//   --guest       runs the guest sessions only: the customer sessions are SKIP (nobody signs in)
//   --coupon      a valid coupon code and the product its rule applies to, added to the cart before the code
//                 (default: the Luma sample data coupon H20 on the Affirm Water Bottle); SKIP only when the
//                 store names the refusal (the form comes back with the attempted code)
//   --only        comma separated parts (default: all of them)
//   --dump        writes every check with its detail to a JSON file
// Options take --name=value or --name value.
// The customer parts sign roni_cost in (the customer_login reCAPTCHA must be relaxed on an install with keys);
// what they add to the customer's cart and wish list is taken out again. The customer order is placed only when
// that cart was empty (an order takes every line), SKIP otherwise; it never saves its address to the address
// book (the box is unticked and checked before Place Order), and without an order the saved address is chosen
// again so the typed one leaves the quote. Each part picks a simple product with no line in the cart yet; a run
// with orders buys two of them. The sign in prompt of the checkout shows only with
// checkout/options/enable_guest_checkout_login on, which the checkout page states in its configuration: without
// it the refused sign in is SKIP. A theme element that is missing is a FAIL; a SKIP names a setting, the sample
// data or the install, and the summary counts them.
// Exit 0 when every check passed, 1 on a failed check, 2 on a usage error.
import { existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import {
    COOKIE_NOTICE, COOKIE_NOTICE_PAGES, ON_INTENT_ELEMENTS, ORDER_TOOLTIPS, describeNotice, describeTooltip, installShell, noticeWait,
    orderActionControls, settingRows, tooltipFacts, tooltipWait, withCookieRestriction,
} from './lib/page-probes.mjs';
import { QUICK_ADD_DIALOG, QUICK_ADD_LINK } from './lib/quick-add.mjs';
import {
    CUSTOMER, componentsReady, counterInit, describeStop, focusFacts, lastSegment, learnBaseStoreCode, learnStoreCodes,
    liveLogInit, liveMark, liveSince, pressAndSettle, showsFocus, tabTo, tabWalk, withoutStoreCode,
} from './lib/keyboard-probes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2);
// Options are written --name=value or --name value.
const VALUED = ['--only', '--coupon', '--dump'];
const option = (name) => {
    const inline = args.find((a) => a.startsWith(name + '='));
    if (inline) return inline.slice(name.length + 1);
    const at = args.indexOf(name);
    return at !== -1 && args[at + 1] && !args[at + 1].startsWith('--') ? args[at + 1] : '';
};
// The arguments that are neither an option nor the value of one: the base URL, then the install directory.
const positional = args.filter((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const base = (positional.find((a) => /^https?:\/\//.test(a)) ?? '').replace(/\/$/, '');
const slotArg = positional.find((a) => !/^https?:\/\//.test(a)) ?? '';
const slotDir = slotArg ? path.resolve(slotArg) : '';
const PARTS = ['skip-link', 'walk', 'drawers', 'add-to-cart', 'filters', 'custom-option', 'cart', 'scroll-regions', 'wishlist', 'checkout', 'tooltips', 'consent', 'recaptcha-note'];
const only = option('--only') ? option('--only').split(',').map((p) => p.trim()).filter(Boolean) : PARTS;
if (!/^https?:\/\//.test(base) || only.some((p) => !PARTS.includes(p)) || VALUED.some((name) => args.includes(name) && !option(name)) || (slotDir !== '' && !existsSync(slotDir))) {
    console.error(`usage: node ${process.argv[1].split('/').pop()} <baseUrl> [<slotDir>] [--skip-order] [--guest] [--only=${PARTS.join(',')}] [--coupon=<code>:<product path>] [--dump=<file>]`);
    process.exit(2);
}
learnBaseStoreCode(base);
const want = (part) => only.includes(part);
const skipOrder = args.includes('--skip-order');
const guestOnly = args.includes('--guest');
const dumpFile = option('--dump');
const u = makeUrl(await resolveUrlSuffix(base));
const launchOptions = process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {};
// The install's shell for the parts that read or switch a setting; the settings of the run only for the part that switches one.
const shell = slotDir && (want('consent') || want('tooltips') || want('recaptcha-note')) ? installShell(slotDir) : null;
const runConfig = shell && (want('consent') || want('recaptcha-note')) ? makeRunConfig(shell.sql, shell.flushCaches) : null;
const DESKTOP = { viewport: { width: 1366, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// The order list below its table breakpoint: every row is a card.
const CARDS = { viewport: { width: 1024, height: 768 } };
const SIMPLE = ['/fusion-backpack.html', '/impulse-duffle.html', '/joust-duffle-bag.html', '/push-it-messenger-bag.html', '/overnight-duffle.html', '/wayfarer-messenger-bag.html', '/rival-field-messenger.html'];
const CATEGORY = u('/women/tops-women.html');
const CUSTOM_OPTION_PRODUCT = u('/hyperion-engraved-bottle.html');
// Sample products that may ask for one of several checkboxes: the first whose page does is used.
const CHECKBOX_GROUP_PRODUCTS = [
    '/luma-yoga-for-life.html', '/beginner-s-yoga.html', '/lifelong-fitness-iv.html', '/yoga-adventure.html', '/solo-power-circuit.html',
    '/sprite-yoga-companion-kit.html',
].map((path) => u(path)).concat(CUSTOM_OPTION_PRODUCT);
const CONTENT_TABLE_PAGE = '/customer-service';
const FILTER_FRAGMENT = /\/hyperion\/(category\/filter|catalog\/search)/;
const [COUPON_CODE, COUPON_PRODUCT_PATH] = (option('--coupon') || 'H20:/affirm-water-bottle.html').split(':');
const COUPON_PRODUCT = COUPON_PRODUCT_PATH || '/affirm-water-bottle.html';
// The controls of the customer's address step, by their markup (the checkout's labels are translated).
const NEW_ADDRESS = 'checkout-app checkout-shipping address-selector hc-button[data-hyperion-address-new]';
const SAVE_IN_ADDRESS_BOOK = 'checkout-app checkout-shipping hc-checkbox[name="save_in_address_book"] input[type="checkbox"]';
const ADDRESS = { firstname: 'Keyboard', lastname: 'Only', street: '1 Test Street', city: 'Calder', postcode: '49628', telephone: '5552293326' };

// ------------------------------------------------------------------ checks
const results = [];
const check = (name, ok, detail = '') => {
    const text = typeof detail === 'string' ? detail : JSON.stringify(detail);
    results.push({ name, ok: !!ok, detail: text.slice(0, 1200) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${String(results.length).padStart(3)}  ${name}${text ? '  -- ' + text.slice(0, 500) : ''}`);
    return !!ok;
};
const skip = (name, reason) => {
    results.push({ name, ok: true, skipped: true, detail: reason });
    console.log(`SKIP       ${name}  -- ${reason}`);
};
const named = (f) => !!f && !f.body && f.name !== '';
const stop = describeStop;
/** Why the focus indicator of a stop cannot be seen (empty when it can). */
const unseen = (f) => (!f || f.body ? '' : f.indicator === '' ? 'no focus indicator' : f.indicatorFault);

// ------------------------------------------------------------------ the browser
const browser = await chromium.launch({ headless: true, ...launchOptions });
const sessions = [];
async function open(device) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(device === 'phone' ? PHONE : device === 'cards' ? CARDS : DESKTOP) });
    await ctx.addInitScript(counterInit);
    await ctx.addInitScript(liveLogInit);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`${withoutStoreCode(new URL(page.url()).pathname)}: ${String(e.message).slice(0, 160)}`));
    const visit = async (path) => {
        const response = await page.goto(base + path, { waitUntil: 'networkidle', timeout: 60000 });
        await learnStoreCodes(page);
        await componentsReady(page, Object.keys(ON_INTENT_ELEMENTS));
        await liveMark(page, 'loaded');
        return response?.status() ?? 0;
    };
    const s = { ctx, page, errors, device, visit, close: () => ctx.close().catch(() => {}) };
    sessions.push(s);
    return s;
}
/** Records the "no page error" check of a session, then closes it. */
async function finish(s, label) {
    check(`${label}: no page error`, s.errors.length === 0, s.errors.slice(0, 4).join(' | '));
    await s.close();
}
const at = (s) => `${s.device === 'phone' ? 'phone' : 'desktop'}`;
const focusNow = (page, options = {}) => page.evaluate(focusFacts, options);
const blurToTop = (page) => page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
/** Waits until the deep focus satisfies an in-page test (a selector the focused element matches, through shadow roots). */
const waitFocusOn = (page, match, timeout = 2000) => page.waitForFunction((m) => {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body) return false;
    const [first, inner] = m.split(' >>> ');
    const root = el.getRootNode();
    return inner ? root instanceof ShadowRoot && root.host.matches(first) && el.matches(inner) : el.matches(first);
}, match, { timeout }).then(() => true).catch(() => false);

async function signIn(s) {
    const { page } = s;
    await page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
    await page.fill('input[name="login[username]"]', CUSTOMER.email);
    await page.fill('input[name="login[password]"]', CUSTOMER.password);
    await Promise.all([
        page.waitForURL((url) => /\/customer\/account\/?$/.test(withoutStoreCode(url.pathname)), { timeout: 30000 }).catch(() => {}),
        page.locator('form[action*="loginPost"] button[type="submit"]').first().press('Enter'),
    ]);
    return /\/customer\/account\/?$/.test(withoutStoreCode(new URL(page.url()).pathname));
}

/** Adds the first product of `paths` that can be added, with Enter on its Add to Cart button; returns its path or null. */
async function addByKeyboard(s, paths = SIMPLE) {
    const { page } = s;
    for (const path of paths) {
        if ((await s.visit(u(path))) !== 200) continue;
        const atc = page.locator('#product_addtocart_form [data-hyperion-atc]').first();
        if (!(await atc.count()) || !(await atc.isVisible())) continue;
        await atc.focus();
        const done = await pressAndSettle(page, 'Enter', { url: (r) => /\/checkout\/cart\/add/.test(r.url()) && r.request().method() === 'POST' });
        if (done.answered && done.status < 400) return path;
    }
    return null;
}

/**
 * The simple products of the list that have no line in the cart yet (an added product then gets a line of its
 * own). Compared by the URL key, the last segment of the path, so a store code of any shape in the line's link
 * does not hide a product that is already there.
 */
async function notInCart(s) {
    await s.visit('/checkout/cart/');
    const keys = (await cartLines(s.page)).map((l) => lastSegment(l.href.replace(/^https?:\/\/[^/]+/, '')));
    return SIMPLE.filter((path) => !keys.includes(lastSegment(u(path))));
}

/** Waits for the line of the open mini-cart (its content arrives after the drawer opens). */
const miniCartLine = (page) => page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-remove]'), null, { timeout: 10000 }).then(() => true, () => false);

/** The number of lines of the cart page. */
const cartCount = async (s) => ((await s.visit('/checkout/cart/')) === 200 ? (await cartLines(s.page)).length : 0);

/** The cart lines: quote item id and the product link of each. */
const cartLines = (page) => page.evaluate(() => [...document.querySelectorAll('[data-hyperion-cart-item]')].map((li) => ({
    id: li.getAttribute('data-item-id') || li.getAttribute('data-hyperion-cart-item') || '',
    href: li.querySelector('a[href]')?.getAttribute('href') ?? '',
})));

/** Removes cart lines with the pointer (clean-up only, outside the checked flows). */
async function removeCartLines(s, ids) {
    const { page } = s;
    for (const id of ids) {
        await s.visit('/checkout/cart/');
        const button = page.locator(`[data-hyperion-cart-item][data-item-id="${id}"] [data-hyperion-cart-remove]`).first();
        if (!(await button.count())) continue;
        await button.click();
        const ok = page.locator('hyperion-confirm [data-hyperion-confirm-ok]');
        await ok.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST', { timeout: 20000 }).catch(() => {}), ok.click().catch(() => {})]);
    }
}

// ------------------------------------------------------------------ drawers, dialogs, popovers
/**
 * Opens a popup from its trigger with Enter and closes it with Escape. `modal`: the popup takes the focus on
 * open and keeps it on Tab and Shift+Tab (the browser's own controls aside: a native modal dialog lets Tab
 * reach the address bar, which leaves the page); `field`: the focus moves into it on open (a search field);
 * `popover`: Tab after the trigger enters it. Escape closes it and the focus goes back to the trigger.
 */
async function popupCycle(s, { label, trigger, isOpen, scope, mode, openTimeout = 15000, ready = null }) {
    const { page } = s;
    const name = `${label} (${at(s)})`;
    await blurToTop(page);
    const opener = await tabTo(page, (f) => f.matches, { match: trigger, max: 200 });
    if (!check(`${name}: the trigger is reached with Tab`, !!opener, opener ? stop(opener) : 'never reached in 200 presses')) return;
    await page.keyboard.press('Enter');
    const opened = await page.waitForFunction(isOpen, null, { timeout: openTimeout }).then(() => true).catch(() => false);
    if (!check(`${name}: Enter on the trigger opens it`, opened, stop(opener))) return;
    // A walk over content that never arrived proves nothing about its controls.
    if (ready && !check(`${name}: its content is there before the walk`, (await ready(page)) !== false)) return;
    // Every control the keyboard reaches inside, for the indicator check below.
    const reached = new Map();
    const note = (f) => { if (!f.body && f.inside && f.tabbable && !f.frame) reached.set(f.key, f); };
    if (mode === 'popover') {
        // A popover may put the focus on its first control when the keyboard opens it.
        note(await focusNow(page, { scope }));
        await page.keyboard.press('Tab');
        const f = await focusNow(page, { scope });
        check(`${name}: Tab moves the focus into it`, !f.body && f.inside, stop(f));
        note(f);
        // The rest of its controls; the focus is taken back inside before Escape.
        for (let i = 0; i < 12; i++) {
            await page.keyboard.press('Tab');
            const next = await focusNow(page, { scope });
            if (next.body || !next.inside) { await page.keyboard.press('Shift+Tab'); break; }
            note(next);
        }
    } else {
        await page.waitForFunction((sc) => {
            const [hostSel, inner] = sc.split(' >>> ');
            const box = inner ? document.querySelector(hostSel)?.shadowRoot?.querySelector(inner) : document.querySelector(hostSel);
            let el = document.activeElement;
            while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
            for (let n = el; n; n = n.assignedSlot || n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null)) if (n === box) return true;
            return false;
        }, scope, { timeout: 3000 }).catch(() => {});
        const first = await focusNow(page, { scope });
        check(`${name}: the focus moves inside when it opens${first.tabbable ? ', on a control with a focus indicator that can be seen' : ''}`, !first.body && first.inside && (!first.tabbable || showsFocus(first)),
            stop(first) + (first.tabbable && !showsFocus(first) ? ` (${unseen(first)})` : ''));
        note(first);
    }
    if (mode === 'modal') {
        const outside = [];
        for (const key of [...Array(12).fill('Tab'), ...Array(4).fill('Shift+Tab')]) {
            await page.keyboard.press(key);
            const f = await focusNow(page, { scope });
            if (!f.body && !f.inside) outside.push(`${key} -> ${stop(f)}`);
            note(f);
        }
        check(`${name}: Tab and Shift+Tab keep the focus inside while it is open`, outside.length === 0, outside.slice(0, 4).join(' | '));
        // Back inside before Escape when the last press left the page for the browser's controls.
        if ((await focusNow(page)).body) await page.keyboard.press('Tab');
    }
    {
        const dim = [...reached.values()].filter((f) => !showsFocus(f));
        check(`${name}: every control reached inside shows a focus indicator that can be seen`, dim.length === 0, `${dim.length} of ${reached.size}: ${dim.slice(0, 6).map((f) => `${stop(f)} (${unseen(f)})`).join(' | ')}`);
    }
    await page.keyboard.press('Escape');
    const closed = await waitClosed(page, isOpen);
    const back = closed && await waitFocusOn(page, trigger, 2000);
    const after = await focusNow(page);
    check(`${name}: Escape closes it and gives the focus back to the trigger`, closed && back, `closed ${closed}, focus ${stop(after)}`);
}

/** Resolves true once the in-page test `isOpen` turns false (the expression runs through the protocol, not the page's eval). */
const waitClosed = (page, isOpen, timeout = 5000) => page.waitForFunction(`!(${String(isOpen)})()`, null, { timeout }).then(() => true).catch(() => false);

const MINI_CART_OPEN = () => {
    const p = document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[part="panel"]');
    return !!p && !p.hidden && p.getAttribute('aria-hidden') !== 'true' && p.checkVisibility();
};
const ACCOUNT_OPEN = () => document.querySelector('hyperion-dropdown[placement="bottom-end"]')?.hasAttribute('open') === true;
const NAV_OPEN = () => document.querySelector('hyperion-dropdown[placement="drawer"]:not(#hyperion-filter-drawer)')?.hasAttribute('open') === true;
const FILTERS_OPEN = () => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open') === true;
const SEARCH_OPEN = () => { const p = document.querySelector('#search-panel'); return !!p && !p.hidden && p.checkVisibility(); };
const QUICK_ADD_OPEN = () => document.querySelector('dialog#hyperion-quick-add')?.open === true;
const LIGHTBOX_OPEN = () => !!document.querySelector('.pswp.pswp--open');

/** Waits for the finite animations of the lightbox (Escape is ignored while it opens). */
const lightboxSettled = (page) => page.waitForFunction(() => {
    const root = document.querySelector('.pswp');
    return !!root && root.classList.contains('pswp--ui-visible') && root.getAnimations({ subtree: true }).every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity);
}, null, { timeout: 8000 }).catch(() => {});

/**
 * Two frames join the page once the lightbox is open, one right before its root and one at the end of the body,
 * as a payment or chat script adds its own at any moment: a frame reports no focus event to the page, so only a
 * lightbox that wraps Tab at its ends keeps the keyboard.
 */
const lightboxWithLateFrames = async (page) => {
    await lightboxSettled(page);
    await page.evaluate(() => Promise.all(['before', 'after'].map((place) => new Promise((resolve) => {
        const frame = document.createElement('iframe');
        frame.title = `late frame ${place}`;
        frame.dataset.keyboardLateFrame = place;
        frame.srcdoc = '<button>inside the frame</button>';
        frame.style.cssText = 'position:fixed;left:0;bottom:0;width:120px;height:40px;border:0';
        frame.addEventListener('load', resolve, { once: true });
        setTimeout(resolve, 3000);
        if (place === 'before') document.querySelector('.pswp').before(frame);
        else document.body.append(frame);
    }))));
};

// ------------------------------------------------------------------ parts
async function partSkipLink(s) {
    const { page } = s;
    await s.visit('/');
    await blurToTop(page);
    await page.keyboard.press('Tab');
    const first = await focusNow(page);
    const href = await page.evaluate(() => document.activeElement?.getAttribute('href') ?? '');
    check(`skip link (${at(s)}): the first Tab stop is a link to the content, visible with a focus indicator`,
        !first.body && first.tag === 'a' && href.startsWith('#') && first.target.w > 1 && first.hidden === '' && showsFocus(first), `${stop(first)} href=${href} indicator=${first.indicator} ${unseen(first)} hidden=${first.hidden}`);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    const next = await focusNow(page);
    check(`skip link (${at(s)}): after Enter on it the next Tab stop is inside the main content`, !next.body && next.inMain && !next.inHeader, stop(next));
}

async function partWalk(s, pages) {
    const { page } = s;
    for (const [label, path] of pages) {
        const status = await s.visit(path);
        if (status !== 200) { check(`tab walk ${label} (${at(s)}): the page answers 200`, false, `HTTP ${status} ${path}`); continue; }
        const walk = await tabWalk(page, { max: 400 });
        const name = `tab walk ${label} (${at(s)})`;
        check(`${name}: the walk comes back to its start (no keyboard trap)`, walk.complete && !walk.trap && walk.stops.length > 0,
            `${walk.stops.length} stops${walk.trap ? ', trapped in ' + walk.trap.join(' | ') : walk.complete ? '' : ', not back after 400 presses'}`);
        const bad = (pick) => walk.stops.filter(pick);
        // A third-party frame (a payment button) draws its own focus inside; it is listed, not judged.
        const frames = bad((f) => f.frame);
        if (frames.length) console.log(`NOTE  ${name}: ${frames.length} third-party frame stop(s) not judged: ${frames.map((f) => `${stop(f)}${f.hidden ? ' ' + f.hidden : ''}`).join(' | ')}`);
        // An indicator counts when it can be seen: it contrasts with what it touches and nothing cuts it.
        const noIndicator = bad((f) => !f.frame && !showsFocus(f));
        check(`${name}: every stop shows a focus indicator that can be seen`, noIndicator.length === 0, `${noIndicator.length} of ${walk.stops.length}: ${noIndicator.slice(0, 8).map((f) => `${stop(f)} (${unseen(f)})`).join(' | ')}`);
        const hidden = bad((f) => !f.frame && f.hidden !== '');
        check(`${name}: no stop is entirely hidden by the page`, hidden.length === 0, `${hidden.length}: ${hidden.slice(0, 6).map((f) => `${stop(f)} ${f.hidden}`).join(' | ')}`);
        const small = bad((f) => !f.frame && !f.target.ok);
        check(`${name}: every stop is a 24 x 24 px target, an inline link or spaced`, small.length === 0, `${small.length}: ${small.slice(0, 6).map((f) => `${stop(f)} ${f.target.w}x${f.target.h} ${f.target.why}`).join(' | ')}`);
    }
}

async function partDrawers(s) {
    if (s.device === 'phone') {
        await s.visit('/');
        await popupCycle(s, { label: 'navigation drawer', trigger: 'hyperion-dropdown[placement="drawer"]:not(#hyperion-filter-drawer) > [slot="trigger"]', isOpen: NAV_OPEN, scope: 'hyperion-dropdown[placement="drawer"]:not(#hyperion-filter-drawer) >>> [part="panel"]', mode: 'modal' });
        await popupCycle(s, { label: 'mini-cart', trigger: 'hyperion-mini-cart >>> button[part="trigger"]', isOpen: MINI_CART_OPEN, scope: 'hyperion-mini-cart >>> [part="panel"]', mode: 'modal' });
        await popupCycle(s, { label: 'search sheet', trigger: '#search-toggle', isOpen: SEARCH_OPEN, scope: '#search-panel', mode: 'modal' });
        await s.visit(CATEGORY);
        await popupCycle(s, { label: 'filter drawer', trigger: '[data-hyperion-filter-open]', isOpen: FILTERS_OPEN, scope: '#hyperion-filter-drawer >>> [part="panel"]', mode: 'modal' });
        return;
    }
    await s.visit('/');
    await popupCycle(s, { label: 'account menu', trigger: 'hyperion-dropdown[placement="bottom-end"] > [slot="trigger"]', isOpen: ACCOUNT_OPEN, scope: 'hyperion-dropdown[placement="bottom-end"] >>> [part="panel"]', mode: 'popover' });
    await popupCycle(s, { label: 'search panel', trigger: '#search-toggle', isOpen: SEARCH_OPEN, scope: '#search-panel', mode: 'field' });
    await popupCycle(s, { label: 'mini-cart', trigger: 'hyperion-mini-cart >>> button[part="trigger"]', isOpen: MINI_CART_OPEN, scope: 'hyperion-mini-cart >>> [part="panel"]', mode: 'modal' });
    // The quick add is a setting: the listing prints its dialog element only when it is on. With the element there,
    // the listing of configurable tops must offer the link on its tiles.
    await s.visit(CATEGORY);
    const quickAdd = await s.page.evaluate((link) => ({ on: !!document.querySelector('hyperion-quick-add'), links: document.querySelectorAll(link).length }), QUICK_ADD_LINK);
    if (!quickAdd.on) skip(`quick add dialog (${at(s)})`, 'the quick add is off: the listing prints no quick add dialog element');
    else if (check(`quick add dialog (${at(s)}): a tile of the listing carries the quick add link`, quickAdd.links > 0, `${quickAdd.links} links on ${CATEGORY}`)) {
        await popupCycle(s, { label: 'quick add dialog', trigger: QUICK_ADD_LINK, isOpen: QUICK_ADD_OPEN, scope: QUICK_ADD_DIALOG, mode: 'modal', openTimeout: 25000 });
    }
    // The expand button belongs to every gallery whose shown item is an image (the sample product has images).
    const productPath = u('/radiant-tee.html');
    const productStatus = await s.visit(productPath);
    const expand = productStatus === 200 && await s.page.waitForFunction(() => !!document.querySelector('hyperion-gallery')?.shadowRoot?.querySelector('[part="expand-button"]'), null, { timeout: 10000 }).then(() => true).catch(() => false);
    if (check(`gallery lightbox (${at(s)}): the product gallery shows its expand button`, expand, `${productPath} HTTP ${productStatus}, gallery ${await s.page.evaluate(() => !!document.querySelector('hyperion-gallery'))}`)) {
        await popupCycle(s, { label: 'gallery lightbox', trigger: 'hyperion-gallery >>> [part="expand-button"]', isOpen: LIGHTBOX_OPEN, scope: '.pswp', mode: 'modal', openTimeout: 20000, ready: lightboxWithLateFrames });
        await s.page.evaluate(() => document.querySelectorAll('iframe[data-keyboard-late-frame]').forEach((frame) => frame.remove()));
    }
}

async function partAddToCart(s) {
    const { page } = s;
    let path = null;
    for (const candidate of SIMPLE) {
        if ((await s.visit(u(candidate))) === 200 && await page.locator('#product_addtocart_form [data-hyperion-atc]').first().isVisible().catch(() => false)) { path = candidate; break; }
    }
    if (!check('add to cart (desktop): a simple product page with an Add to Cart button', !!path, SIMPLE.join(', '))) return;
    const atLoad = await page.evaluate(() => { window.__kbdPolite = document.getElementById('hyperion-announce-polite'); return !!window.__kbdPolite; });
    check('add to cart (desktop): the page prints its polite announcement region at load', atLoad);
    await blurToTop(page);
    const button = await tabTo(page, (f) => f.matches, { match: '#product_addtocart_form [data-hyperion-atc]', max: 150 });
    if (!check('add to cart (desktop): the Add to Cart button is reached with Tab', !!button)) return;
    await liveMark(page, 'add to cart');
    const done = await pressAndSettle(page, 'Enter', { url: (r) => /\/checkout\/cart\/add/.test(r.url()) && r.request().method() === 'POST' });
    const text = await page.waitForFunction(() => (document.getElementById('hyperion-announce-polite')?.textContent ?? '').trim(), null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => '');
    const same = await page.evaluate(() => !!window.__kbdPolite && document.getElementById('hyperion-announce-polite') === window.__kbdPolite && window.__kbdPolite.isConnected);
    check('add to cart (desktop): after Enter the polite region holds the message and is the node that was there at load', done.answered && done.status < 400 && !!text && same, `HTTP ${done.status}, text "${String(text).slice(0, 80)}", same node ${same}`);
    // Each announcement once: the message appears in one write of one region.
    const rows = (await liveSince(page, 'add to cart')).filter((r) => r.text !== '');
    const writes = text ? rows.filter((r) => r.text.includes(String(text).slice(0, 30)) || String(text).includes(r.text)) : rows;
    check('add to cart (desktop): the message is announced once', writes.length === 1, writes.map((r) => `${r.region}: ${r.text.slice(0, 60)}`).join(' | ') || 'no write');
    check('add to cart (desktop): the focus stays on the Add to Cart button', !done.focus.body && done.focus.ident === button.ident, stop(done.focus));
}

/**
 * From md the filters sit beside the product list and come before it in the Tab order; their first stop is a
 * link that jumps past them to the list, shown while it has the focus.
 */
async function railBeforeList(s, name) {
    const { page } = s;
    await blurToTop(page);
    const SKIP = '[data-hyperion-skip-to-list]';
    const inList = () => page.evaluate(() => !!document.activeElement?.closest('[data-hyperion-product-grid] [data-hyperion-tiles]'));
    let skip = null;
    let listFirst = false;
    for (let i = 0; i < 150 && !skip && !listFirst; i++) {
        await page.keyboard.press('Tab');
        const f = await focusNow(page, { match: SKIP });
        if (f.matches) skip = f;
        else if (await inList()) listFirst = true;
        else if (f.body) break;
    }
    if (!check(`${name}: the filters are reached before the product list, on a link that skips them`, !!skip, skip ? stop(skip) : listFirst ? 'a product came first' : 'no skip link in 150 presses')) return;
    const href = await page.evaluate(() => document.activeElement?.getAttribute('href') ?? '');
    check(`${name}: the skip link of the filters is shown while it has the focus, with a focus indicator that can be seen`, skip.target.w > 1 && skip.hidden === '' && showsFocus(skip), `${stop(skip)} href=${href} ${unseen(skip)} hidden=${skip.hidden}`);
    await page.keyboard.press('Tab');
    const second = await focusNow(page, { scope: '#hyperion-layered-nav' });
    check(`${name}: the stop after the skip link is a control of the filters`, !second.body && second.inside, stop(second));
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    const onGrid = await page.waitForFunction(() => document.activeElement?.matches('[data-hyperion-product-grid]') === true, null, { timeout: 2000 }).then(() => true).catch(() => false);
    await page.keyboard.press('Tab');
    const next = await focusNow(page, { scope: '[data-hyperion-product-grid]' });
    check(`${name}: Enter on the skip link moves the focus to the product list and the next Tab stop is inside it`, onGrid && !next.body && next.inside, `focus on the list ${onGrid}, next ${stop(next)}`);
}

async function partFilters(s) {
    const { page } = s;
    const name = `filters (${at(s)})`;
    await s.visit(CATEGORY);
    const state = await page.evaluate(() => ({
        chips: document.querySelectorAll('#hyperion-active-filters a[data-hyperion-filter]').length,
        keys: [...document.querySelectorAll('#hyperion-layered-nav details[data-hyperion-filter]')].filter((d) => d.querySelector('a[href]')).map((d) => d.getAttribute('data-hyperion-filter')),
    }));
    if (!check(`${name}: the listing starts unfiltered and offers filter options`, state.chips === 0 && state.keys.length > 0, JSON.stringify(state))) return;
    const key = state.keys.includes('price') ? 'price' : state.keys[0];
    const card = `#hyperion-layered-nav details[data-hyperion-filter="${key}"]`;
    const drawerScope = '#hyperion-filter-drawer >>> [part="panel"]';
    if (s.device !== 'phone') await railBeforeList(s, name);
    await blurToTop(page);
    if (s.device === 'phone') {
        const opener = await tabTo(page, (f) => f.matches, { match: '[data-hyperion-filter-open]', max: 120 });
        if (!check(`${name}: the Filters button is reached with Tab`, !!opener)) return;
        await page.keyboard.press('Enter');
        const opened = await page.waitForFunction(FILTERS_OPEN, null, { timeout: 10000 }).then(() => true).catch(() => false);
        if (!check(`${name}: Enter on the Filters button opens the drawer`, opened)) return;
    }
    const summary = await tabTo(page, (f) => f.matches, { match: `${card} > summary`, max: 150 });
    if (!check(`${name}: the summary of the ${key} filter is reached with Tab`, !!summary)) return;
    if (!(await page.evaluate((c) => document.querySelector(c).open, card))) await page.keyboard.press('Enter');
    // The card opens with an animation; its options take the focus once they are shown.
    await page.waitForFunction((c) => {
        const d = document.querySelector(c);
        return d.open && d.getAnimations({ subtree: true }).every((a) => a.playState !== 'running') && !!d.querySelector('a[href]')?.checkVisibility({ visibilityProperty: true });
    }, card, { timeout: 3000 }).catch(() => {});
    await page.keyboard.press('Tab');
    const optionFacts = await focusNow(page, { match: `${card} a[href]` });
    if (!check(`${name}: Tab after the open summary reaches an option of the ${key} filter`, optionFacts.matches, stop(optionFacts))) return;
    const chip = `#hyperion-active-filters a[data-hyperion-filter="${key}"]`;
    const done = await pressAndSettle(page, 'Enter', { url: FILTER_FRAGMENT, scope: s.device === 'phone' ? drawerScope : null });
    const onChip = await waitFocusOn(page, chip, 1500);
    const after = await focusNow(page, { match: chip, scope: s.device === 'phone' ? drawerScope : null });
    if (s.device === 'phone') {
        const stillOpen = await page.evaluate(FILTERS_OPEN);
        check(`${name}: after Enter on an option of an unfiltered listing the focus is on the chip of that filter inside the open drawer`, done.answered && onChip && after.inside && stillOpen, `answer ${done.answered}, drawer open ${stillOpen}, focus ${stop(after)}`);
        await page.keyboard.press('Escape');
        const closed = await waitClosed(page, FILTERS_OPEN);
        const back = closed && await waitFocusOn(page, '[data-hyperion-filter-open]', 2000);
        check(`${name}: Escape then closes the drawer and gives the focus back to the Filters button`, closed && back, `closed ${closed}, focus ${stop(await focusNow(page))}`);
    } else {
        check(`${name}: after Enter on an option of an unfiltered listing the focus is on the chip of that filter, visible`, done.answered && onChip && showsFocus(after), `answer ${done.answered}, focus ${stop(after)}, indicator ${after.indicator} ${unseen(after)}`);
    }
}

async function partCustomOption(s) {
    const { page } = s;
    const status = await s.visit(CUSTOM_OPTION_PRODUCT);
    const required = status === 200 && await page.evaluate(() => !!document.querySelector('#product_addtocart_form [required], #product_addtocart_form [aria-required="true"], #product_addtocart_form .required, hyperion-custom-options'));
    if (!required) { skip('custom option (desktop): Add to Cart with a required option left empty', `${CUSTOM_OPTION_PRODUCT} answers ${status} or has no required custom option (the page comes from the sample data module)`); return; }
    const refused = await pressEmptyAddToCart(s, 'custom option (desktop)');
    if (!refused) return;
    const { sent, focused, f, message } = refused;
    check('custom option (desktop): Add to Cart with a required option left empty sends no request', sent.length === 0, sent.length ? `${sent.length} request(s) to checkout/cart/add` : '');
    check('custom option (desktop): the focus goes to the empty required field, marked invalid and tied to its message', focused && f.invalid && message !== '', `${stop(f)} invalid=${f.invalid} message="${message.slice(0, 80)}"`);
}

/**
 * Presses Enter on Add to Cart of the open product page, reached with Tab: the add requests that left, whether an
 * invalid field took the focus, the focused element and its description. Null when the button is not reached.
 */
async function pressEmptyAddToCart(s, where) {
    const { page } = s;
    const sent = [];
    const onRequest = (r) => { if (/\/checkout\/cart\/add/.test(r.url())) sent.push(r.url()); };
    page.on('request', onRequest);
    await blurToTop(page);
    const button = await tabTo(page, (f) => f.matches, { match: '#product_addtocart_form [data-hyperion-atc]', max: 150 });
    if (!check(`${where}: the Add to Cart button is reached with Tab`, !!button)) { page.off('request', onRequest); return null; }
    await page.keyboard.press('Enter');
    const invalidFocus = () => page.waitForFunction(() => {
        let el = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        return !!el && el !== document.body && el.getAttribute('aria-invalid') === 'true';
    }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    const answered = page.waitForResponse((r) => /\/checkout\/cart\/add/.test(r.url()), { timeout: 4000 }).then(() => true).catch(() => false);
    const [focused] = await Promise.all([invalidFocus(), answered]);
    page.off('request', onRequest);
    const f = await focusNow(page);
    const message = f.describedBy ? await page.evaluate((ids) => ids.split(/\s+/).map((id) => document.getElementById(id)?.textContent.trim() ?? '').join(' ').trim(), f.describedBy) : '';
    return { sent, focused, f, message };
}

/**
 * A required set of checkboxes. The set is recognized by the star its heading shows the shopper, not by the
 * attribute the page's script reads: a template that lost the attribute fails here instead of being skipped.
 */
async function partCheckboxGroup(s) {
    const { page } = s;
    const where = 'required checkboxes (desktop)';
    const markGroup = () => {
        const starred = [...document.querySelectorAll('#product_addtocart_form :is(fieldset, section)')].find((group) => {
            const boxes = [...group.querySelectorAll('input[type="checkbox"]:enabled')];
            return boxes.length > 0 && boxes.every((box) => !box.checked)
                && !!group.querySelector(':is(legend, h2) .text-error[aria-hidden="true"]');
        });
        starred?.setAttribute('data-probe-group', '');
        return !!starred;
    };
    let path = null;
    for (const candidate of CHECKBOX_GROUP_PRODUCTS) {
        if ((await s.visit(candidate)) !== 200 || !(await page.evaluate(markGroup))) continue;
        path = candidate;
        break;
    }
    if (!path) { skip(`${where}: Add to Cart with no box ticked`, `none of ${CHECKBOX_GROUP_PRODUCTS.join(', ')} shows a required set of checkboxes with no box ticked`); return; }
    const refused = await pressEmptyAddToCart(s, where);
    if (!refused) return;
    const { sent, focused, f, message } = refused;
    check(`${where}: Add to Cart with no box ticked sends no request`, sent.length === 0, `${path}${sent.length ? `, ${sent.length} request(s) to checkout/cart/add` : ''}`);
    const group = () => page.evaluate(() => {
        const element = document.querySelector('[data-probe-group]');
        const boxes = [...element.querySelectorAll('input[type="checkbox"]:enabled')];
        const line = element.querySelector('[data-hyperion-option-error]');
        return {
            boxes: boxes.length,
            invalid: boxes.filter((box) => box.getAttribute('aria-invalid') === 'true').length,
            tied: line ? boxes.filter((box) => (box.getAttribute('aria-describedby') ?? '').split(/\s+/).includes(line.id)).length : 0,
            line: line?.textContent.trim() ?? '',
            focusInside: element.contains(document.activeElement),
            focusOnFirst: document.activeElement === boxes[0],
            firstInvalid: document.activeElement === document.querySelector('#product_addtocart_form [aria-invalid="true"]'),
        };
    });
    const empty = await group();
    check(`${where}: every box of the empty set is marked invalid and tied to the message inside the set`, empty.line !== '' && empty.invalid === empty.boxes && empty.tied === empty.boxes, empty);
    check(`${where}: the focus goes to the first empty field of the form`, focused && f.invalid && message !== '' && empty.firstInvalid && (!empty.focusInside || empty.focusOnFirst), `${stop(f)} message="${message.slice(0, 80)}"`);
    await page.locator('[data-probe-group] input[type="checkbox"]:enabled').first().focus();
    await page.keyboard.press('Space');
    const ticked = await group();
    check(`${where}: Space on a box clears the message and the invalid state at once`, ticked.line === '' && ticked.invalid === 0, ticked);
}

async function partCart(s) {
    const { page } = s;
    const added = [];
    for (const path of SIMPLE) {
        if (added.length === 3) break;
        const got = await addByKeyboard(s, [path]);
        if (got) added.push(got);
    }
    await s.visit('/checkout/cart/');
    const lines = await cartLines(page);
    if (!check('cart (desktop): three products are in the cart', lines.length >= 3, `${lines.length} lines (${added.join(', ')})`)) return;
    const hasStatus = await page.evaluate(() => { window.__kbdCartStatus = document.getElementById('hyperion-cart-status'); return !!window.__kbdCartStatus; });
    const cartPost = (r) => r.request().method() === 'POST' && /\/checkout\/cart\/|\/hyperion\/cart\//.test(r.url());

    // A quantity change with the plus button.
    await blurToTop(page);
    const plus = await tabTo(page, (f) => f.matches, { match: '[data-hyperion-qty-step="1"]', max: 120 });
    if (check('cart (desktop): the plus button of a line is reached with Tab', !!plus)) {
        await liveMark(page, 'quantity');
        const done = await pressAndSettle(page, 'Enter', { url: cartPost });
        check('cart (desktop): after a quantity change the focus is on a named control', done.answered && named(done.focus), `answer ${done.answered}, focus ${stop(done.focus)}`);
        const rows = (await liveSince(page, 'quantity')).filter((r) => r.id === 'hyperion-cart-status' && r.text !== '');
        const same = await page.evaluate(() => !!window.__kbdCartStatus && window.__kbdCartStatus === document.getElementById('hyperion-cart-status'));
        check('cart (desktop): the cart status line, there since the page loaded, states the result of the quantity change once', hasStatus && same && rows.length === 1,
            `status line at load ${hasStatus}, same node ${same}, writes ${rows.length}${rows.length ? ': ' + rows.map((r) => r.text.slice(0, 60)).join(' | ') : ''}`);
    }

    // The estimate, then a rate change.
    const estimate = page.locator('[data-hyperion-cart-estimate]');
    if (await estimate.count()) {
        const settleAfter = async (act) => {
            const n = await page.evaluate(() => window.__kbdSettles ?? 0);
            await act();
            await page.waitForFunction((k) => (window.__kbdSettles ?? 0) > k, n, { timeout: 8000 }).catch(() => {});
        };
        if (!(await estimate.evaluate((d) => d.open))) await settleAfter(async () => { await page.locator('[data-hyperion-cart-estimate] > summary').focus(); await page.keyboard.press('Enter'); });
        if ((await page.locator('#estimate_country_id').inputValue()) !== 'US') await settleAfter(async () => { await page.locator('#estimate_country_id').focus(); await page.locator('#estimate_country_id').selectOption('US'); });
        const region = page.locator('#estimate_region_id');
        if (await region.isVisible().catch(() => false)) await settleAfter(async () => { await region.focus(); await region.selectOption({ label: 'Michigan' }).catch(() => {}); });
        const postcode = page.locator('#estimate_postcode');
        if ((await postcode.inputValue()) !== ADDRESS.postcode) await settleAfter(async () => { await postcode.focus(); await page.keyboard.press('Control+A'); await page.keyboard.type(ADDRESS.postcode); await page.keyboard.press('Tab'); });
        await page.locator('#estimate_postcode').focus();
        const submit = await tabTo(page, (f) => f.matches, { match: '[data-hyperion-cart-estimate-form] button[type="submit"], [data-hyperion-cart-estimate] button[type="submit"]', max: 6 });
        if (check('cart (desktop): the estimate button is reached with Tab', !!submit)) {
            const done = await pressAndSettle(page, 'Enter', { url: /\/hyperion\/cart\/estimate/ });
            check('cart (desktop): after the estimate the focus is on a named control', done.answered && named(done.focus), `answer ${done.answered}, focus ${stop(done.focus)}`);
        }
        const radios = page.locator('input[name="estimate_method"]');
        if ((await radios.count()) > 1) {
            if (!(await page.locator('input[name="estimate_method"]:checked').count())) {
                await settleAfter(async () => { await radios.first().focus(); await page.keyboard.press('Space'); });
            }
            await page.locator('input[name="estimate_method"]:checked').first().focus();
            const done = await pressAndSettle(page, 'ArrowDown', { url: /\/hyperion\/cart\/estimate/ });
            check('cart (desktop): after a rate change with the arrow key the focus is on a named control', done.answered && named(done.focus), `answer ${done.answered}, focus ${stop(done.focus)}`);
        } else skip('cart (desktop): rate change', 'the estimate offers fewer than two rates');
    } else skip('cart (desktop): estimate', 'the cart prints no shipping estimate');

    // A gift message saved for the last line.
    const gift = page.locator('details[data-hyperion-gift-message]').last();
    if (await gift.count()) {
        await gift.locator('summary').focus();
        if (!(await gift.evaluate((d) => d.open))) await page.keyboard.press('Enter');
        // The sender is the shopper: a browser or an assistive tool can fill the field (WCAG 1.3.5).
        const senderPurpose = await gift.locator('input[name="gift[sender]"]').getAttribute('autocomplete');
        check('cart (desktop): the From field of a gift message is marked as the shopper\'s name', senderPurpose === 'name', `autocomplete="${senderPurpose}"`);
        const field = gift.locator('textarea, input[type="text"]').first();
        await field.focus();
        await page.keyboard.press('Control+A');
        await page.keyboard.type('Keyboard gift message');
        const save = await tabTo(page, (f) => f.matches, { match: 'details[data-hyperion-gift-message] button[type="submit"]:not([name="remove"])', max: 8 });
        if (check('cart (desktop): the Save Gift Message button is reached with Tab', !!save)) {
            const done = await pressAndSettle(page, 'Enter', { url: (r) => r.request().method() === 'POST' });
            check('cart (desktop): after a gift message is saved the focus is on a named control', done.answered && named(done.focus), `answer ${done.answered}, focus ${stop(done.focus)}`);
        }
    } else skip('cart (desktop): gift message', 'the cart prints no gift message form (gift messages are off)');

    // A removal: the confirm dialog, Escape, then the confirmed removal.
    const removeFirst = async () => {
        await page.locator('[data-hyperion-cart-remove]').first().focus();
        const opener = await focusNow(page);
        await page.keyboard.press('Enter');
        const shown = await page.waitForFunction(() => document.querySelector('hyperion-confirm dialog')?.open === true, null, { timeout: 10000 }).then(() => true).catch(() => false);
        return { opener, shown };
    };
    const first = await removeFirst();
    const { opener } = first;
    let { shown } = first;
    if (check('cart (desktop): Enter on Remove opens the confirm dialog', shown, stop(opener))) {
        const inside = await focusNow(page, { scope: 'hyperion-confirm dialog' });
        check('cart (desktop): the focus is inside the confirm dialog', !inside.body && inside.inside, stop(inside));
        check('cart (desktop): the control focused in the confirm dialog shows a focus indicator that can be seen', showsFocus(inside), `${stop(inside)} (${unseen(inside)})`);
        await page.keyboard.press('Escape');
        const closed = await page.waitForFunction(() => document.querySelector('hyperion-confirm dialog')?.open !== true, null, { timeout: 5000 }).then(() => true).catch(() => false);
        const back = await focusNow(page);
        check('cart (desktop): Escape closes the confirm dialog and gives the focus back to Remove', closed && back.ident === opener.ident, stop(back));
        ({ shown } = await removeFirst());
        const ok = shown && await tabTo(page, (f) => f.matches, { match: 'hyperion-confirm [data-hyperion-confirm-ok]', max: 4, scope: 'hyperion-confirm dialog' });
        if (check('cart (desktop): the confirm button of the dialog is reached with Tab', !!ok)) {
            check('cart (desktop): the confirm button shows a focus indicator that can be seen', showsFocus(ok), `${stop(ok)} (${unseen(ok)})`);
            const done = await pressAndSettle(page, 'Enter', { url: cartPost });
            const left = (await cartLines(page)).length;
            check('cart (desktop): after a confirmed removal (lines remain) the focus is on a named control', done.answered && left > 0 && named(done.focus), `answer ${done.answered}, lines ${left}, focus ${stop(done.focus)}`);
        }
    }
    await cartCoupon(s);

    // Down to one line, then the removal that empties the cart. The coupon step may end on another page.
    await s.visit('/checkout/cart/');
    let stuck = '';
    for (let n = (await cartLines(page)).length; n > 1; n--) {
        ({ shown } = await removeFirst());
        if (!shown) { stuck = 'the confirm dialog did not open'; break; }
        await tabTo(page, (f) => f.matches, { match: 'hyperion-confirm [data-hyperion-confirm-ok]', max: 4 });
        await pressAndSettle(page, 'Enter', { url: cartPost });
    }
    const remaining = (await cartLines(page)).length;
    if (!check('cart (desktop): the removals bring the cart down to one line', remaining === 1, `${remaining} lines on ${withoutStoreCode(new URL(page.url()).pathname)}${stuck ? ', ' + stuck : ''}`)) return;
    ({ shown } = await removeFirst());
    const ok = shown && await tabTo(page, (f) => f.matches, { match: 'hyperion-confirm [data-hyperion-confirm-ok]', max: 4 });
    if (ok) {
        const done = await pressAndSettle(page, 'Enter', { url: cartPost });
        const left = (await cartLines(page)).length;
        check('cart (desktop): after the removal that empties the cart the focus is on a named control', done.answered && left === 0 && named(done.focus), `answer ${done.answered}, lines ${left}, focus ${stop(done.focus)}`);
    } else check('cart (desktop): the last line is removed through the dialog', false, shown ? 'the confirm button was not reached' : 'the confirm dialog did not open');
}

/**
 * The coupon of the cart page with the keyboard only: the product of its rule joins the cart, the disclosure opens
 * with Enter, the code is typed and applied with Enter on Apply. The answer replaces the form: the focus must be on
 * Cancel Coupon, visible. Enter on Cancel Coupon then takes the coupon off: the focus must be on a named control of
 * the coupon form, never on the body. A code the store refuses is SKIP (no rule, or its product is not sold); an
 * answer that shows no applied code without naming a refusal is a FAIL.
 */
async function cartCoupon(s) {
    const { page } = s;
    const where = `cart (${at(s)})`;
    const added = await addByKeyboard(s, [COUPON_PRODUCT]);
    if (!added) return skip(`${where}: coupon applied and canceled`, `the product of the coupon (${COUPON_PRODUCT}) could not be added`);
    await s.visit('/checkout/cart/');
    if (!check(`${where}: the cart page prints the coupon form`, await page.locator('hyperion-coupon-form').count() > 0, withoutStoreCode(new URL(page.url()).pathname))) return;
    const FORM = 'hyperion-coupon-form form[data-hyperion-coupon-form]';
    const couponPost = (r) => r.request().method() === 'POST' && /\/checkout\/cart\/couponPost/.test(r.url());
    const host = () => page.evaluate(() => {
        const el = document.querySelector('hyperion-coupon-form');
        return { applied: el?.getAttribute('applied-coupon') ?? '', attempted: el?.getAttribute('attempted-code') ?? '' };
    });
    if ((await host()).applied !== '') return skip(`${where}: coupon applied and canceled`, `a coupon is already applied: ${(await host()).applied}`);
    const summary = page.locator('hyperion-coupon-form details > summary');
    await summary.focus();
    if (!(await summary.evaluate((n) => n.parentElement.open))) await page.keyboard.press('Enter');
    const field = page.locator(`${FORM} input[name="coupon_code"]`);
    if (!check(`${where}: Enter on the coupon disclosure opens the form`, await field.isVisible().catch(() => false))) return;
    await field.focus();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(COUPON_CODE);
    const apply = await tabTo(page, (f) => f.matches, { match: `${FORM} button[type="submit"]`, max: 3 });
    if (!check(`${where}: the Apply button of the coupon form is reached with Tab`, !!apply)) return;
    const done = await pressAndSettle(page, 'Enter', { url: couponPost, scope: 'hyperion-coupon-form', match: `${FORM} button[type="submit"]` });
    const state = await host();
    // Only a refusal the server names (the form comes back with the attempted code) is SKIP; an answer that shows
    // neither the applied code nor the attempted one fails below.
    if (done.answered && state.applied === '' && state.attempted !== '') {
        return skip(`${where}: coupon applied and canceled`, `the store refused ${COUPON_CODE} (attempted "${state.attempted}"): pass --coupon=<code>:<product path> of a rule of this store`);
    }
    const visible = showsFocus(done.focus) && done.focus.hidden === '';
    check(`${where}: after the coupon is applied the focus is on Cancel Coupon of the coupon form, visible`,
        done.answered && state.applied.toUpperCase() === COUPON_CODE.toUpperCase() && named(done.focus) && done.focus.inside === true && done.focus.matches === true && visible,
        `answer ${done.answered}, applied "${state.applied}", attempted "${state.attempted}", focus ${stop(done.focus)}, indicator "${done.focus.indicator ?? ''}" ${unseen(done.focus)}, hidden "${done.focus.hidden ?? ''}"`);
    if (state.applied === '') return;
    // Enter on Cancel Coupon (the focus is already there when the step above passed).
    if (done.focus.matches !== true) await page.locator(`${FORM} button[type="submit"]`).focus();
    const canceled = await pressAndSettle(page, 'Enter', { url: couponPost, scope: 'hyperion-coupon-form' });
    const after = await host();
    check(`${where}: after the coupon is canceled the focus is on a named control of the coupon form`,
        canceled.answered && after.applied === '' && named(canceled.focus) && canceled.focus.inside === true,
        `answer ${canceled.answered}, applied "${after.applied}", focus ${stop(canceled.focus)}`);
}

/** On a phone: a table that scrolls sideways inside its region is a Tab stop (or holds one) and the arrow keys scroll it. */
async function scrollRegion(s, label, path) {
    const { page } = s;
    const status = await s.visit(path);
    if (!check(`scroll region ${label} (${at(s)}): the page answers 200`, status === 200, `HTTP ${status} ${path}`)) return;
    const regions = await page.evaluate(() => [...document.querySelectorAll('main *, #maincontent *')].filter((e) => {
        const o = getComputedStyle(e).overflowX;
        return (o === 'auto' || o === 'scroll') && e.scrollWidth > e.clientWidth + 1 && e.checkVisibility() && (e.localName === 'table' || !!e.querySelector('table'));
    }).map((e, i) => { e.setAttribute('data-e2e-scroll-region', String(i)); return { i, tag: e.localName, tabindex: e.getAttribute('tabindex'), name: e.getAttribute('aria-label') || '', sw: e.scrollWidth, cw: e.clientWidth }; }));
    if (regions.length === 0) {
        // No region scrolls: a table wider than the viewport (the page scrolls instead) or than an ancestor that
        // cuts its overflow is a table that lost its region; nothing wider leaves nothing to judge at this width.
        const viewport = page.viewportSize()?.width ?? 0;
        const tables = await page.evaluate((vw) => [...document.querySelectorAll('main table, #maincontent table')].filter((t) => t.checkVisibility()).map((t) => {
            const r = t.getBoundingClientRect();
            const w = Math.max(r.width, t.scrollWidth);
            let cut = '';
            for (let n = t.parentElement; n && n !== document.body; n = n.parentElement) {
                const o = getComputedStyle(n).overflowX;
                if ((o === 'hidden' || o === 'clip') && w > n.clientWidth + 1) { cut = `${n.localName}${n.id ? '#' + n.id : ''} ${n.clientWidth}px overflow ${o}`; break; }
            }
            return { w: Math.round(w), right: Math.round(r.right + scrollX), wider: w > vw + 1 || r.right + scrollX > vw + 1, cut };
        }), viewport);
        const lost = tables.filter((t) => t.wider || t.cut !== '');
        const widths = tables.map((t) => `${t.w}px (right edge ${t.right})`).join(', ');
        if (lost.length) {
            check(`scroll region ${label} (${at(s)}): a table wider than the viewport or than a box that cuts it sits in a scroll region`, false,
                `viewport ${viewport}px, no scroll region; ${lost.map((t) => `table ${t.w}px right edge ${t.right}${t.cut ? ', cut by ' + t.cut : ''}`).join(' | ')}`);
        } else if (tables.length === 0) {
            skip(`scroll region ${label} (${at(s)})`, `${path} shows no table in its main content (the page comes from the sample data)`);
        } else {
            skip(`scroll region ${label} (${at(s)})`, `no table is wider than the ${viewport}px viewport or a box around it: ${widths}`);
        }
        return;
    }
    const region = regions[0];
    const scope = `[data-e2e-scroll-region="${region.i}"]`;
    await blurToTop(page);
    const reached = await tabTo(page, (f) => f.inside, { scope, max: 250 });
    let scrolled = false;
    let self = false;
    let regionName = '';
    let declared = false;
    if (reached) {
        ({ self, regionName, declared } = await page.evaluate((sel) => {
            const el = document.querySelector(sel);
            const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
            return {
                self: document.activeElement === el,
                regionName: (el.getAttribute('aria-label') || ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')).trim(),
                // Chromium makes a scroll container focusable by itself; other browsers need the tabindex.
                declared: el.hasAttribute('tabindex') && el.tabIndex >= 0,
            };
        }, scope));
        for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
        scrolled = await page.waitForFunction((sel) => document.querySelector(sel).scrollLeft > 0, scope, { timeout: 2000 }).then(() => true).catch(() => false);
    }
    check(`scroll region ${label} (${at(s)}): the table that scrolls sideways is reached with Tab (a tab stop by its tabindex), named, and the arrow keys scroll it`,
        !!reached && scrolled && (!self || (regionName !== '' && declared)), `${region.tag} ${region.sw}/${region.cw}px tabindex=${region.tabindex}; reached ${reached ? stop(reached) : 'no'}, region itself ${self}, name "${regionName}", scrolled ${scrolled}`);
}

async function partWishlist(s) {
    const { page } = s;
    const startCart = (await s.visit('/checkout/cart/'), await cartLines(page)).map((l) => l.id);
    const wishIds = async () => {
        await s.visit('/wishlist/');
        return page.evaluate(() => [...document.querySelectorAll('[data-hyperion-wishlist-remove]')].map((b) => ((b.getAttribute('formaction') || b.getAttribute('hx-post') || '').match(/\/item\/(\d+)/) ?? [])[1]).filter(Boolean));
    };
    const startWish = await wishIds();
    // A product that is already in the wish list would gain a quantity there, not an item of the run.
    const wished = await page.evaluate(() => [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href').replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '')));
    const wishedKeys = wished.map((href) => lastSegment(href));
    try {
        // Move to Wishlist from the cart.
        const path = await addByKeyboard(s, (await notInCart(s)).filter((candidate) => !wishedKeys.includes(lastSegment(u(candidate)))));
        await s.visit('/checkout/cart/');
        const fresh = (await cartLines(page)).find((l) => !startCart.includes(l.id));
        if (check('wish list (desktop, customer): a product is added to the cart', !!path && !!fresh, `${path} ${fresh?.id ?? ''}`)) {
            const move = page.locator(`[data-hyperion-cart-item][data-item-id="${fresh.id}"] [data-hyperion-move-to-wishlist]`);
            if (await move.count()) {
                await move.focus();
                const done = await pressAndSettle(page, 'Enter', { url: (r) => r.request().method() === 'POST' && /wishlist|fromcart/.test(r.url()) });
                check('wish list (desktop, customer): after Move to Wishlist the focus is on a named control', done.answered && named(done.focus), `answer ${done.answered}, focus ${stop(done.focus)}`);
            } else skip('wish list (desktop, customer): Move to Wishlist', 'the cart line prints no Move to Wishlist button');
        }
        // A second product into the wish list from its page.
        for (const candidate of SIMPLE.slice().reverse()) {
            if ((await s.visit(u(candidate))) !== 200) continue;
            const toggle = page.locator('main hyperion-list-toggle[kind="wishlist"]:not([active]) button').first();
            if (!(await toggle.count())) continue;
            await toggle.focus();
            await pressAndSettle(page, 'Enter', { url: (r) => r.request().method() === 'POST' && /wishlist\/index\/add/.test(r.url()) });
            break;
        }
        let ours = (await wishIds()).filter((id) => !startWish.includes(id));
        if (!check('wish list (desktop, customer): two products of the run are in the wish list', ours.length >= 2, `${ours.length} new items`)) return;
        for (const [n, label] of [[0, 'first'], [1, 'second']]) {
            const id = ours[n];
            const button = page.locator(`[data-hyperion-wishlist-remove][formaction*="/item/${id}/"], [data-hyperion-wishlist-remove][hx-post*="/item/${id}/"]`).first();
            await button.focus();
            await page.keyboard.press('Enter');
            const shown = await page.waitForFunction(() => document.querySelector('hyperion-confirm dialog')?.open === true, null, { timeout: 10000 }).then(() => true).catch(() => false);
            const ok = shown && await tabTo(page, (f) => f.matches, { match: 'hyperion-confirm [data-hyperion-confirm-ok]', max: 4 });
            if (!check(`wish list (desktop, customer): the ${label} removal is confirmed in the dialog with the keyboard`, !!ok)) continue;
            const answer = page.waitForResponse((r) => r.request().method() === 'POST' && /wishlist\/index\/remove/.test(r.url()), { timeout: 20000 }).then(() => true).catch(() => false);
            await page.keyboard.press('Enter');
            const answered = await answer;
            await page.waitForFunction((sel) => !document.querySelector(sel), `[data-hyperion-wishlist-remove][formaction*="/item/${id}/"]`, { timeout: 5000 }).catch(() => {});
            await page.waitForFunction(() => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; return !!el && el !== document.body; }, null, { timeout: 1500 }).catch(() => {});
            const f = await focusNow(page);
            check(`wish list (desktop, customer): after the ${label} confirmed removal the focus is on a named control in the page`, answered && named(f) && f.inMain, `answer ${answered}, focus ${stop(f)}`);
        }
    } finally {
        // Put the wish list and the cart back as they were found.
        const left = (await wishIds().catch(() => [])).filter((id) => !startWish.includes(id));
        for (const id of left) {
            const button = page.locator(`[data-hyperion-wishlist-remove][formaction*="/item/${id}/"]`).first();
            if (!(await button.count())) continue;
            await button.click().catch(() => {});
            const ok = page.locator('hyperion-confirm [data-hyperion-confirm-ok]');
            await ok.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
            await Promise.all([page.waitForResponse((r) => /wishlist\/index\/remove/.test(r.url()), { timeout: 20000 }).catch(() => {}), ok.click().catch(() => {})]);
        }
        await s.visit('/checkout/cart/');
        const extra = (await cartLines(page)).map((l) => l.id).filter((id) => !startCart.includes(id));
        await removeCartLines(s, extra);
        if (left.length || extra.length) console.log(`NOTE  wish list: took out ${left.length} wish list item(s) and ${extra.length} cart line(s) of the run`);
    }
}

/** The keyboard-only order. Returns nothing; every step is a check. */
async function keyboardOrder(s, who, holdOrder = '') {
    const { page } = s;
    const name = `order (${who}, ${at(s)})`;
    await s.visit('/checkout/cart/');
    await page.evaluate(() => { try { sessionStorage.setItem('kbdPointer', '0'); } catch { /* storage refused */ } });
    await blurToTop(page);
    const proceed = await tabTo(page, (f) => f.tag === 'a' && f.inMain && /\/checkout\/?(\?|#|$)/.test(withoutStoreCode(f.href.replace(/^https?:\/\/[^/]+/, ''))), { max: 150 });
    if (!check(`${name}: Proceed to Checkout is reached with Tab from the cart page`, !!proceed)) return;
    await Promise.all([page.waitForURL((url) => /\/checkout\/?$/.test(withoutStoreCode(url.pathname)), { timeout: 30000 }).catch(() => {}), page.keyboard.press('Enter')]);
    const loaded = await page.waitForSelector('checkout-app [data-hyperion-place-order] button', { timeout: 45000 }).then(() => true).catch(() => false);
    if (!check(`${name}: Enter on it opens the checkout`, loaded, page.url())) return;
    await page.waitForLoadState('networkidle').catch(() => {});
    const field = async (fieldName, value) => {
        const f = await tabTo(page, (x) => x.matches, { match: `checkout-app [name="${fieldName}"]`, max: 60 });
        if (f && value !== null) {
            await page.keyboard.press('Control+A');
            if (value === '') await page.keyboard.press('Delete'); else await page.keyboard.type(value, { delay: 5 });
        }
        return f;
    };

    if (who === 'guest') {
        const email = await tabTo(page, (f) => f.matches, { match: 'checkout-app input[type="email"]', max: 60 });
        if (!check(`${name}: the email field is reached with Tab`, !!email)) return;
        await signInRefusal(s, name);
        await page.locator('checkout-app input[type="email"]').focus();
        await page.keyboard.press('Control+A');
        await page.keyboard.type(`keyboard.${Date.now().toString(36)}@example.com`, { delay: 5 });
    }
    let missing = 'telephone';
    let newBesideSaved = false;
    if (who === 'customer' && await page.locator('checkout-app address-selector input[type="radio"]').count()) {
        // A new address beside the saved ones, with its street left empty.
        missing = 'street_0';
        newBesideSaved = true;
        if (!(await page.locator('checkout-shipping address-form').count())) {
            const add = await tabTo(page, (f) => f.matches, { match: `${NEW_ADDRESS} button`, max: 80 });
            if (!check(`${name}: the button for a new address is reached with Tab`, !!add)) return;
            await page.keyboard.press('Enter');
            await page.waitForSelector('checkout-shipping address-form [name="firstname"]', { timeout: 10000 }).catch(() => {});
        }
        await page.locator('checkout-app address-selector').first().focus().catch(() => {});
    }
    await field('firstname', ADDRESS.firstname);
    await field('lastname', ADDRESS.lastname);
    await field('street_0', missing === 'street_0' ? '' : ADDRESS.street);
    await field('postcode', 'ABCDE');
    await field('city', ADDRESS.city);
    const region = await tabTo(page, (f) => f.matches, { match: 'checkout-app select[name="region_id"]', max: 10 });
    if (region) await page.keyboard.type('Michigan', { delay: 20 });
    if (missing === 'telephone') await field('telephone', '');
    else await field('telephone', ADDRESS.telephone);
    if (who === 'customer') {
        // A new address of a customer is saved to the address book unless its box is unticked.
        const save = await tabTo(page, (f) => f.matches, { match: SAVE_IN_ADDRESS_BOOK, max: 10 });
        if (check(`${name}: the "Save in address book" box is reached with Tab`, !!save) && save.checked) await page.keyboard.press('Space');
    }
    // Place Order with the error: the error shows, tied to the field, and the keyboard reaches the field.
    const place = await tabTo(page, (f) => f.matches, { match: 'checkout-app [data-hyperion-place-order] button', max: 120 });
    if (!check(`${name}: Place Order is reached with Tab`, !!place)) return;
    await page.keyboard.press('Enter');
    const shown = await page.waitForFunction((n) => document.querySelector(`checkout-app checkout-shipping [name="${n}"][aria-invalid="true"]`) !== null, missing, { timeout: 15000 }).then(() => true).catch(() => false);
    await waitFocusOn(page, `checkout-app checkout-shipping [name="${missing}"]`, 8000);
    const afterPress = await focusNow(page);
    check(`${name}: Place Order with the ${missing === 'telephone' ? 'phone' : 'street'} left empty marks that field invalid and moves the focus to it`, shown && afterPress.nameAttr === missing && afterPress.invalid, `error shown ${shown}, focus ${stop(afterPress)}`);
    if (afterPress.nameAttr !== missing) {
        const back = await tabTo(page, (f) => f.matches, { match: `checkout-app checkout-shipping [name="${missing}"]`, max: 60, shift: true });
        if (!back) await tabTo(page, (f) => f.matches, { match: `checkout-app checkout-shipping [name="${missing}"]`, max: 120 });
    }
    await page.keyboard.type(missing === 'telephone' ? ADDRESS.telephone : ADDRESS.street, { delay: 5 });
    const postcode = await tabTo(page, (f) => f.matches, { match: 'checkout-app checkout-shipping [name="postcode"]', max: 12, shift: missing === 'telephone' })
        ?? await tabTo(page, (f) => f.matches, { match: 'checkout-app checkout-shipping [name="postcode"]', max: 12, shift: missing !== 'telephone' });
    if (postcode) { await page.keyboard.press('Control+A'); await page.keyboard.type(ADDRESS.postcode, { delay: 5 }); }
    await page.keyboard.press('Tab');
    const fixed = await page.waitForFunction(() => document.querySelectorAll('checkout-app checkout-shipping [aria-invalid="true"]').length === 0, null, { timeout: 10000 }).then(() => true).catch(() => false);
    check(`${name}: the corrected address has no invalid field left`, fixed, await page.evaluate(() => [...document.querySelectorAll('checkout-app checkout-shipping [aria-invalid="true"]')].map((n) => n.getAttribute('name')).join(', ')));

    // Shipping method, then the offline payment method.
    const rates = await page.waitForSelector('checkout-app input[name="shipping_method"]', { timeout: 30000, state: 'attached' }).then(() => true).catch(() => false);
    const rate = rates && await tabTo(page, (f) => f.matches, { match: 'checkout-app input[name="shipping_method"]', max: 60 });
    if (rate && !rate.checked) await page.keyboard.press('Space');
    const rateChosen = !!rate && await page.waitForFunction(() => !!document.querySelector('checkout-app input[name="shipping_method"]:checked'), null, { timeout: 15000 }).then(() => true).catch(() => false);
    check(`${name}: a shipping method is chosen with the keyboard`, rateChosen, rateChosen ? '' : `rates shown ${rates}, reached ${rate ? stop(rate) : 'no'}; ${await page.evaluate(() => (document.querySelector('checkout-app checkout-shipping')?.innerText ?? '').replace(/\s+/g, ' ').slice(-300))}`);
    const payments = await page.waitForSelector('checkout-app input[name="payment_method"]', { timeout: 30000, state: 'attached' }).then(() => true).catch(() => false);
    const methods = payments ? await page.evaluate(() => [...document.querySelectorAll('checkout-app input[name="payment_method"]')].map((r) => r.id.replace(/^hc-pay-/, ''))) : [];
    // The radios carry no value: the method code is the end of their id (`hc-pay-checkmo`).
    const chosenPayment = () => page.evaluate(() => (document.querySelector('checkout-app input[name="payment_method"]:checked')?.id ?? '').replace(/^hc-pay-/, ''));
    let pay = methods.includes('checkmo') ? await tabTo(page, (f) => f.matches, { match: 'checkout-app input[name="payment_method"]', max: 60 }) : null;
    // Each arrow press chooses the next method; the list renders again and the focus may have to come back into it.
    for (let i = 0; pay && (await chosenPayment()) !== 'checkmo' && i < methods.length + 2; i++) {
        const before = await chosenPayment();
        await page.keyboard.press('ArrowDown');
        await page.waitForFunction((b) => (document.querySelector('checkout-app input[name="payment_method"]:checked')?.id ?? '').replace(/^hc-pay-/, '') !== b, before, { timeout: 5000 }).catch(() => {});
        if (!(await waitFocusOn(page, 'checkout-app input[name="payment_method"]', 3000))) pay = await tabTo(page, (f) => f.matches, { match: 'checkout-app input[name="payment_method"]', max: 60 });
    }
    // A list of one radio has nothing for the arrow keys to move to (the server may offer methods the
    // checkout does not render, so the only row is not chosen for the shopper): Space chooses it.
    let single = false;
    if (pay && methods.length === 1 && (await chosenPayment()) === '') {
        single = true;
        await page.keyboard.press('Space');
        await page.waitForFunction(() => !!document.querySelector('checkout-app input[name="payment_method"]:checked'), null, { timeout: 5000 }).catch(() => {});
    }
    const checkmo = (await chosenPayment()) === 'checkmo';
    check(`${name}: Check / Money order is chosen with the arrow keys`, checkmo, `methods ${methods.join(', ')}; chosen ${await chosenPayment()}${single ? ' (one radio in the list: chosen with Space)' : ''}; focus ${stop(await focusNow(page))}`);

    if (who === 'guest') await couponRefusal(s, name);

    const from = await focusNow(page);
    // Place Order follows the payment methods and comes before the discount code in the Tab order: a few Tab
    // presses, else Shift+Tab back to it. (A headless browser that left the page from a third-party frame at
    // its end enters that frame again on the next Tab, so a long forward walk is the last resort.)
    const PLACE = 'checkout-app [data-hyperion-place-order] button';
    const ready = await tabTo(page, (f) => f.matches, { match: PLACE, max: 15 })
        ?? await tabTo(page, (f) => f.matches, { match: PLACE, max: 60, shift: true })
        ?? await tabTo(page, (f) => f.matches, { match: PLACE, max: 150 });
    const pointer = await page.evaluate(() => Number(sessionStorage.getItem('kbdPointer') || 0));
    check(`${name}: Place Order is reached again and no pointer event happened since the cart page`, !!ready && pointer === 0, `pointer events ${pointer}; Tab from ${stop(from)} ${ready ? 'reached it' : 'never reached it'}`);
    if (ready) check(`${name}: Place Order shows a focus indicator that can be seen`, showsFocus(ready), `${stop(ready)} (${unseen(ready)})`);
    let saveUnticked = true;
    if (who === 'customer') {
        const box = await page.evaluate((sel) => { const n = document.querySelector(sel); return n ? { checked: n.checked } : null; }, SAVE_IN_ADDRESS_BOOK);
        saveUnticked = check(`${name}: the "Save in address book" box is unticked before Place Order`, box !== null && box.checked === false, box ? `checked ${box.checked}` : 'no box in the shipping form');
    }
    if (skipOrder || holdOrder || !ready || !saveUnticked) {
        if (skipOrder || holdOrder) skip(`${name}: Place Order`, skipOrder ? '--skip-order' : holdOrder);
        // No order takes the typed address: choose the saved one again. A ticked box never reaches Place Order.
        if (newBesideSaved) await savedAddressBack(s, name);
        return;
    }
    await Promise.all([page.waitForURL(/\/checkout\/onepage\/success/, { timeout: 90000 }).catch(() => {}), page.keyboard.press('Enter')]);
    const placed = /\/checkout\/onepage\/success/.test(page.url());
    // What the checkout says when it stayed: its alerts and the state of the button.
    const refusal = placed ? '' : await page.evaluate((sel) => {
        const button = document.querySelector(sel);
        const said = [...document.querySelectorAll('checkout-app [role="alert"], checkout-app [role="status"]')].map((n) => n.textContent.trim().replace(/\s+/g, ' ')).filter(Boolean);
        return ` button busy=${button?.getAttribute('aria-busy')} disabled=${button?.getAttribute('aria-disabled')}; said: ${said.join(' | ').slice(0, 400)}`;
    }, PLACE).catch(() => '');
    check(`${name}: Enter on Place Order places the order (success page)`, placed, withoutStoreCode(new URL(page.url()).pathname) + refusal);
}

/**
 * Without an order, the typed address must not stay on the customer's quote: Cancel of the new address form
 * (keyboard only) chooses the saved address again and the checkout sends it with the shipping method. A NOTE
 * says what happened; a customer without a saved address has no such way back and keeps the typed address on
 * the quote until the next checkout.
 */
async function savedAddressBack(s, name) {
    const { page } = s;
    const CANCEL = 'checkout-app checkout-shipping address-selector hc-button[data-hyperion-address-cancel] button';
    const cancel = await tabTo(page, (f) => f.matches, { match: CANCEL, max: 150, shift: true })
        ?? await tabTo(page, (f) => f.matches, { match: CANCEL, max: 150 });
    if (!cancel) { console.log(`NOTE  ${name}: Cancel of the new address form was not reached; the typed address stays on the quote`); return; }
    const sent = page.waitForResponse((r) => r.request().method() === 'POST' && /\/shipping-information/.test(r.url()) && !String(r.request().postData() ?? '').includes(ADDRESS.street), { timeout: 20000 }).catch(() => null);
    await page.keyboard.press('Enter');
    const response = await sent;
    console.log(response
        ? `NOTE  ${name}: the saved address is chosen again with the keyboard and sent to the quote (HTTP ${response.status()})`
        : `NOTE  ${name}: the saved address is chosen again, but no shipping-information request without the typed address came within 20 s; the quote may keep it`);
}

/**
 * A refused sign in of the checkout's prompt is announced: an alert tied to the password field. The prompt
 * exists only with checkout/options/enable_guest_checkout_login on, which the checkout page states in its JSON
 * configuration (`hyperion.guestCheckoutLoginEnabled`): off is SKIP, on and no prompt is a FAIL.
 */
async function signInRefusal(s, name) {
    const { page } = s;
    const offered = await page.evaluate(() => {
        try {
            const value = JSON.parse(document.getElementById('checkout-config')?.textContent ?? '')?.hyperion?.guestCheckoutLoginEnabled;
            return typeof value === 'boolean' ? value : null;
        } catch { return null; }
    });
    if (!check(`${name}: the checkout page states whether it offers the sign in prompt`, offered !== null, offered === null ? 'no boolean hyperion.guestCheckoutLoginEnabled in #checkout-config' : `guestCheckoutLoginEnabled ${offered}`)) return;
    if (!offered) {
        skip(`${name}: a refused sign in is announced`, 'the store does not offer the sign in prompt (checkout/options/enable_guest_checkout_login is off)');
        return;
    }
    await page.keyboard.press('Control+A');
    await page.keyboard.type(CUSTOMER.email, { delay: 5 });
    const asked = page.waitForResponse((r) => /isEmailAvailable/i.test(r.url()), { timeout: 8000 }).catch(() => null);
    await page.keyboard.press('Tab');
    const answer = await asked;
    const shown = !!answer && await page.waitForFunction(() => !!document.querySelector('checkout-email button[aria-controls]')?.checkVisibility(), null, { timeout: 5000 }).then(() => true).catch(() => false);
    if (!check(`${name}: the sign in prompt shows for the email of an account`, shown, answer ? `isEmailAvailable HTTP ${answer.status()}` : 'the checkout did not ask whether the email has an account within 8 s')) return;
    const toggle = await tabTo(page, (f) => f.matches, { match: 'checkout-email button[aria-controls]', max: 8, shift: true });
    if (!check(`${name}: the sign in toggle is reached with Shift+Tab`, !!toggle)) return;
    await page.keyboard.press('Enter');
    const password = await waitFocusOn(page, 'checkout-email input[type="password"]', 3000)
        || !!(await tabTo(page, (f) => f.matches, { match: 'checkout-email input[type="password"]', max: 4 }));
    if (!check(`${name}: the password field takes the focus`, password)) return;
    await page.keyboard.type('not-the-password-1', { delay: 5 });
    await liveMark(page, 'sign in');
    const refused = page.waitForResponse((r) => r.request().method() === 'POST' && /customer\/ajax\/login/.test(r.url()), { timeout: 20000 }).catch(() => null);
    await page.keyboard.press('Enter');
    const response = await refused;
    const tied = await page.waitForFunction(() => {
        const input = document.querySelector('checkout-email input[type="password"]');
        const ids = (input?.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        return ids.map((id) => document.getElementById(id)).some((n) => n && n.getAttribute('role') === 'alert' && n.textContent.trim() !== '');
    }, null, { timeout: 6000 }).then(() => true).catch(() => false);
    const rows = (await liveSince(page, 'sign in')).filter((r) => r.text !== '' && /alert|assertive/.test(r.region));
    check(`${name}: a refused sign in is announced in an alert tied to the password field, once`, !!response && tied && rows.length === 1,
        `answer ${response ? response.status() : 'none'}, tied ${tied}, alert writes ${rows.length}: ${rows.map((r) => r.text.slice(0, 60)).join(' | ')}`);
}

/** A refused discount code: the alert is tied to the field, written once, and the focus is still on Apply. */
async function couponRefusal(s, name) {
    const { page } = s;
    const toggle = await tabTo(page, (f) => f.matches, { match: 'checkout-app coupon-form button', max: 150 });
    if (!check(`${name}: the discount code toggle is reached with Tab`, !!toggle)) return;
    await page.keyboard.press('Enter');
    const input = await tabTo(page, (f) => f.matches, { match: 'checkout-app coupon-form input', max: 4 })
        ?? (await waitFocusOn(page, 'checkout-app coupon-form input', 500) ? await focusNow(page) : null);
    if (!check(`${name}: the discount code field is reached after Enter on the toggle`, !!input)) return;
    await page.keyboard.type('NOSUCHCODE', { delay: 5 });
    const apply = await tabTo(page, (f) => f.matches, { match: 'checkout-app coupon-form hc-button[type="submit"] button', max: 4 });
    if (!check(`${name}: Apply is reached with Tab`, !!apply)) return;
    await liveMark(page, 'coupon');
    const answered = page.waitForResponse((r) => /\/coupons\//.test(r.url()), { timeout: 20000 }).then(() => true).catch(() => false);
    await page.keyboard.press('Enter');
    const got = await answered;
    const tied = await page.waitForFunction(() => {
        const field = document.querySelector('checkout-app coupon-form input');
        const ids = (field?.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
        return field?.getAttribute('aria-invalid') === 'true' && ids.map((id) => document.getElementById(id)).some((n) => n && n.getAttribute('role') === 'alert' && n.textContent.trim() !== '');
    }, null, { timeout: 6000 }).then(() => true).catch(() => false);
    const after = await focusNow(page, { match: 'checkout-app coupon-form hc-button[type="submit"] button' });
    const rows = (await liveSince(page, 'coupon')).filter((r) => r.text !== '' && /alert|assertive/.test(r.region));
    check(`${name}: a refused discount code is in an alert tied to the field, written once`, got && tied && rows.length === 1, `answer ${got}, tied ${tied}, alert writes ${rows.length}: ${rows.map((r) => `${r.region} ${r.text.slice(0, 50)}`).join(' | ')}`);
    check(`${name}: the focus is still on Apply after the refusal`, !after.body && after.matches === true, stop(after));
    const cancel = await tabTo(page, (f) => f.matches, { match: 'checkout-app coupon-form hc-button:not([type="submit"]) button', max: 4 });
    if (cancel) await page.keyboard.press('Enter');
}

// ------------------------------------------------------------------ the labels of the order actions
const TIP = ORDER_TOOLTIPS;
/** Closes a session; a page error of it is a failed check. */
async function closeQuietly(s, label) {
    if (s.errors.length) check(`${label}: no page error`, false, s.errors.slice(0, 4).join(' | '));
    await s.close();
}

/** Whether order cancellation is on, read from the stored rows of the setting (never written). */
function cancellationState() {
    if (!shell) return { state: 'unknown', detail: 'not read without <slotDir>' };
    try {
        const rows = settingRows(shell.sql, 'sales/cancellation/enabled');
        if (rows.some((row) => row.endsWith('=1'))) return { state: 'on', detail: rows.join(', ') };
        return { state: 'off', detail: rows.length ? rows.join(', ') : 'no stored row, off by default' };
    } catch (e) {
        return { state: 'unknown', detail: `not readable: ${String(e?.message ?? e).split('\n')[0]}` };
    }
}

/**
 * Places one order of the customer with the saved address and check / money order, so the order lists print an
 * order that can still be canceled. Called only on an empty cart; a line the run added and no order took is
 * removed again. Resolves '' when the success page came, else why not.
 */
async function placeCancelableOrder(s) {
    const { page } = s;
    const added = await addByKeyboard(s);
    if (!added) return 'no product of the list could be added';
    let placed = false;
    try {
        await page.goto(base + '/checkout/', { waitUntil: 'networkidle', timeout: 60000 });
        const PLACE = 'checkout-app [data-hyperion-place-order] button';
        if (!(await page.waitForSelector(PLACE, { timeout: 45000 }).then(() => true).catch(() => false))) return 'the checkout did not mount';
        await page.waitForSelector('checkout-app input[name="shipping_method"]', { timeout: 40000, state: 'attached' }).catch(() => {});
        if (!(await page.locator('checkout-app input[name="shipping_method"]:checked').count())) await page.locator('checkout-app input[name="shipping_method"]').first().check().catch(() => {});
        if (!(await page.waitForSelector('#hc-pay-checkmo', { timeout: 30000, state: 'attached' }).then(() => true).catch(() => false))) return 'the checkout offers no check / money order';
        await page.locator('#hc-pay-checkmo').check().catch(() => {});
        await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('aria-disabled') !== 'true', PLACE, { timeout: 20000 }).catch(() => {});
        await page.locator(PLACE).focus();
        await Promise.all([page.waitForURL(/\/checkout\/onepage\/success/, { timeout: 90000 }).catch(() => {}), page.keyboard.press('Enter')]);
        placed = /\/checkout\/onepage\/success/.test(page.url());
        return placed ? '' : `no success page (${withoutStoreCode(new URL(page.url()).pathname)})`;
    } finally {
        if (!placed) {
            await s.visit('/checkout/cart/');
            await removeCartLines(s, (await cartLines(page)).map((l) => l.id));
        }
    }
}

/**
 * The checks of the label of one action. Always: Tab to it shows the label (with `expected` as its text unless
 * null), Escape hides it with the focus unchanged, Tab away hides it. With `full`: after Escape, Tab away and
 * Shift+Tab back show it again; the pointer path (hover, onto the label, off both); the names.
 */
async function tooltipChecks(s, name, target, expected, full) {
    const { page } = s;
    const control = target.selector;
    const onIt = async () => (await focusNow(page, { match: control })).matches === true;
    await page.mouse.move(0, 0);
    await blurToTop(page);
    const reached = await tabTo(page, (f) => f.matches, { match: control, max: 300 });
    const one = await tooltipWait(page, control, 'shown', 2000);
    const textOk = expected === null || one.facts.text === expected;
    check(`${name}: Tab to it shows the label${expected === null ? '' : ` "${expected}"`}`, !!reached && one.ok && textOk, reached ? describeTooltip(one.facts) : 'not reached with Tab in 300 presses');
    if (!reached) return;
    await page.keyboard.press('Escape');
    const two = await tooltipWait(page, control, 'hidden', 2000);
    const stayed = await onIt();
    check(`${name}: Escape hides the label and the focus stays on the control`, one.ok && two.facts.label && two.ok && stayed,
        `${one.ok ? '' : 'no label was shown: '}${stayed ? 'focus on the control' : 'focus moved to ' + stop(await focusNow(page))}; ${describeTooltip(two.facts)}`);
    // Away and back: a label dismissed with Escape comes back on the next focus.
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    const back = await onIt();
    const three = await tooltipWait(page, control, 'shown', 2000);
    if (full) check(`${name}: after Escape, Tab away and Shift+Tab back show the label again`, back && three.ok, `${back ? 'back on the control' : 'not back on the control'}; ${describeTooltip(three.facts)}`);
    await page.keyboard.press('Tab');
    const four = await tooltipWait(page, control, 'hidden', 2000);
    const left = !(await onIt());
    check(`${name}: Tab away hides the label`, three.ok && four.facts.label && four.ok && left, `${three.ok ? '' : 'the label was not shown before the Tab: '}${describeTooltip(four.facts)}`);
    if (!full) return;
    // The pointer: on the control, then onto the label, then off both (outside the list, level with the control).
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.mouse.move(0, 0);
    await page.hover(control);
    const five = await tooltipWait(page, control, 'shown', 2000);
    let onLabel = null;
    let off = null;
    if (five.ok) {
        const h = five.facts.hostBox;
        const b = five.facts.box;
        const t = five.facts.table;
        await page.mouse.move(b.left + b.width / 2, b.top + b.height / 2, { steps: 8 });
        onLabel = await page.evaluate(tooltipFacts, { control, label: TIP.label });
        await page.mouse.move(t && t.left > 12 ? t.left - 8 : 2, h.top + h.height / 2, { steps: 4 });
        off = await tooltipWait(page, control, 'hidden', 2000);
    }
    check(`${name}: a pointer hover shows the label, it stays while the pointer moves onto it and goes when the pointer leaves both`, five.ok && !!onLabel?.shown && !!off?.ok,
        `hover: ${describeTooltip(five.facts)}${onLabel ? `; on the label: ${onLabel.shown ? 'shown' : 'not shown'}` : ''}${off ? `; off both: ${off.ok ? 'hidden' : 'still shown'}` : ''}`);
    await page.mouse.move(0, 0);
    const f = five.facts.label ? five.facts : one.facts;
    const nameOk = f.label && f.text !== '' && f.ariaLabel.includes(target.order) && f.ariaLabel.toLowerCase().includes(f.text.toLowerCase()) && f.ariaHidden === 'true' && !f.referenced;
    check(`${name}: the control keeps its name with the order number and the label's text, the label is hidden from the accessibility tree`, nameOk,
        `name "${f.ariaLabel}" (order ${target.order}); label ${f.label ? `"${f.text}" aria-hidden=${f.ariaHidden}${f.referenced ? ', referenced by aria-describedby or aria-labelledby' : ''}` : 'missing'}`);
}

/** The labels of View, Reorder and Cancel on the dashboard and the order list (table), then on the cards of the order list. */
async function partTooltips(s) {
    const { page } = s;
    const cancellation = cancellationState();
    // An order that can still be canceled: one of the list, else ONE order placed by the run when that is allowed.
    await s.visit('/sales/order/history/');
    let listed = await page.evaluate(orderActionControls, TIP.table);
    let cancelSkip = '';
    if (!listed.preferred?.cancel) {
        if (cancellation.state === 'off') cancelSkip = `no order that can be canceled: sales/cancellation/enabled is off (${cancellation.detail})`;
        else if (skipOrder) cancelSkip = 'no order that can be canceled in the list, and --skip-order places none';
        else {
            await s.visit('/checkout/cart/');
            const lines = await cartLines(page);
            if (lines.length) cancelSkip = `no order that can be canceled in the list, and the customer's cart holds ${lines.length} line(s) an order would buy`;
            else {
                const why = await placeCancelableOrder(s);
                check('tooltips: an order that can still be canceled is placed (check / money order)', why === '', why);
                await s.visit('/sales/order/history/');
                listed = await page.evaluate(orderActionControls, TIP.table);
                if (!listed.preferred?.cancel) cancelSkip = `no order that can be canceled (sales/cancellation/enabled: ${cancellation.detail})`;
            }
        }
    }
    const kindsOf = async (where, layout) => {
        const c = await page.evaluate(orderActionControls, TIP.table);
        if (!c.table || c.rows === 0) { skip(where, 'the customer has no order in this list'); return null; }
        const english = /^en\b/i.test(c.lang);
        if (!english) skip(`${where}: the English texts of the labels`, `the store view's language is "${c.lang}"; the texts are asserted on an English view`);
        const out = [];
        for (const kind of TIP.kinds) {
            const name = `${where} ${TIP.names[kind]}`;
            const target = c.preferred[kind];
            if (target) out.push([kind, name, target, english ? TIP.expected[kind] : null]);
            else if (kind === 'view') check(`${name}: the list prints the View action`, false, `${c.rows} rows (${layout})`);
            else skip(name, kind === 'cancel' ? cancelSkip || 'no order that can be canceled in this list' : 'no order of the list offers Reorder');
        }
        return out;
    };
    for (const [label, pagePath] of TIP.pages) {
        const where = `tooltips ${label} (1366 table)`;
        const status = await s.visit(pagePath);
        if (status !== 200) { check(`${where}: the page answers 200`, false, `HTTP ${status} ${pagePath}`); continue; }
        for (const [kind, name, target, expected] of (await kindsOf(where, 'table')) ?? []) {
            await tooltipChecks(s, name, target, expected, true);
            if (kind === 'cancel') {
                const f = await page.evaluate(tooltipFacts, { control: target.selector, label: TIP.label });
                check(`${name}: the trigger carries no title (one label, not two)`, f.host && f.title === null, f.title === null ? '' : `title "${f.title}"`);
            }
        }
    }
    const cards = await open('cards');
    try {
        await cards.ctx.addCookies(await s.ctx.cookies());
        const where = 'tooltips order list (1024 cards)';
        const status = await cards.visit('/sales/order/history/');
        if (status !== 200) check(`${where}: the page answers 200`, false, `HTTP ${status}`);
        else {
            const c = await cards.page.evaluate(orderActionControls, TIP.table);
            if (!c.table || c.rows === 0) skip(where, 'the customer has no order in this list');
            for (const kind of c.rows ? TIP.kinds : []) {
                const name = `${where} ${TIP.names[kind]}`;
                const target = c.preferred[kind];
                if (target) await tooltipChecks(cards, name, target, /^en\b/i.test(c.lang) ? TIP.expected[kind] : null, false);
                else if (kind === 'view') check(`${name}: the list prints the View action`, false, `${c.rows} rows (cards)`);
                else skip(name, kind === 'cancel' ? cancelSkip || 'no order that can be canceled in this list' : 'no order of the list offers Reorder');
            }
        }
    } finally {
        await closeQuietly(cards, 'tooltips (1024 cards)');
    }
}

// ------------------------------------------------------------------ the cookie notice
/**
 * In-page: which button of the notice has the focus, and how much of the focused element's box the notice
 * covers: `overlap` in CSS px of height, `share` as the covered part of the box's area (0 to 1).
 */
function noticeCover(sel) {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    const notice = document.querySelector(sel.notice);
    if (!el || el === document.body || !notice) return { button: '', overlap: 0, share: 0, box: '', noticeTop: null };
    const button = el.matches(`${sel.notice} ${sel.decline}`) ? 'decline' : el.matches(`${sel.notice} ${sel.allow}`) ? 'allow' : '';
    const a = el.getBoundingClientRect();
    const n = notice.getBoundingClientRect();
    const w = Math.min(a.right, n.right) - Math.max(a.left, n.left);
    const h = Math.min(a.bottom, n.bottom) - Math.max(a.top, n.top);
    const covers = !notice.hidden && w > 1 && h > 1;
    const area = a.width * a.height;
    return {
        button,
        overlap: covers ? Math.round(h) : 0,
        share: covers && area > 0 ? Math.round((w * h / area) * 1000) / 1000 : 0,
        box: `${Math.round(a.top)}-${Math.round(a.bottom)}`,
        noticeTop: Math.round(n.top),
    };
}

/** The notice of a fresh session: no focus taken, the two buttons in the Tab walk, no focused control under it. */
async function consentWalk(label, pagePath) {
    const s = await open('desktop');
    const name = `consent ${label} (desktop)`;
    try {
        await s.visit(pagePath);
        const { facts: f } = await noticeWait(s.page, true, 10000);
        // The checks below are about the notice with its two buttons: without them they do not run.
        if (!check(`${name}: the cookie notice shows with the Decline and Allow Cookies buttons`, f.shown && !!f.decline && !!f.allow, describeNotice(f))) return;
        const atLoad = await focusNow(s.page, { scope: COOKIE_NOTICE.notice });
        check(`${name}: the notice takes no focus when it shows`, atLoad.body || atLoad.inside === false, stop(atLoad));
        await blurToTop(s.page);
        const stops = [];
        let complete = false;
        for (let i = 0; i < 400; i++) {
            await s.page.keyboard.press('Tab');
            const facts = await focusNow(s.page, { scope: COOKIE_NOTICE.notice });
            if (facts.body) {
                if (stops.length) { complete = true; break; }
                continue;
            }
            if (stops.length && facts.key === stops[0].key) { complete = true; break; }
            stops.push({ ...facts, ...(await s.page.evaluate(noticeCover, COOKIE_NOTICE)) });
        }
        const iDecline = stops.findIndex((x) => x.button === 'decline');
        const iAllow = stops.findIndex((x) => x.button === 'allow');
        const both = iDecline >= 0 && iAllow >= 0;
        check(`${name}: Tab reaches Decline and Allow Cookies, each with a visible focus indicator`, both && showsFocus(stops[iDecline]) && showsFocus(stops[iAllow]),
            both ? `Decline at stop ${iDecline + 1} (${unseen(stops[iDecline]) || stops[iDecline].indicator}), Allow Cookies at stop ${iAllow + 1} (${unseen(stops[iAllow]) || stops[iAllow].indicator}) of ${stops.length}`
                : `Decline ${iDecline >= 0 ? 'reached' : 'not reached'}, Allow Cookies ${iAllow >= 0 ? 'reached' : 'not reached'} in ${stops.length} stops${complete ? '' : ' (the walk did not come back)'}`);
        check(`${name}: the two buttons come in the Tab order of their markup`, both && (f.declineFirst ? iDecline < iAllow : iAllow < iDecline),
            both ? `markup ${f.declineFirst ? 'Decline first' : 'Allow Cookies first'}, Tab ${iDecline < iAllow ? 'Decline first' : 'Allow Cookies first'}` : 'not both reached');
        // A stop fails when the notice covers more than half of its box: a control taller than the free
        // part of the viewport (the product gallery) may keep an edge under it and still be seen. A
        // smaller cover is listed in the detail of the passing check.
        const behind = stops.filter((x) => !x.inside && x.overlap > 1);
        const covered = behind.filter((x) => x.share > 0.5);
        const partly = behind.filter((x) => x.share <= 0.5);
        const describe = (list) => list.slice(0, 6).map((x) => `${stop(x)} ${x.box} (notice from ${x.noticeTop}, ${Math.round(x.share * 100)}% of the box)`).join(' | ');
        check(`${name}: the notice never covers more than half of the focused control of the page behind it`, stops.length > 0 && covered.length === 0,
            `${covered.length} of ${stops.length} stops more than half under the notice${covered.length ? ': ' + describe(covered) : ''}`
            + `${partly.length ? `; partly under the notice: ${describe(partly)}` : ''}${complete ? '' : '; the walk did not come back in 400 presses'}`);
    } catch (e) {
        check(`${name}: completed`, false, String(e?.message ?? e).split('\n')[0]);
    } finally {
        await closeQuietly(s, name);
    }
}

/** One answer of the notice with the keyboard in a fresh session: the notice goes, the focus, the cookies, a reload. */
async function consentAnswer(label, pagePath, button, selector, key) {
    const s = await open('desktop');
    const name = `consent ${label} (desktop), ${key} on ${button}`;
    try {
        await s.visit(pagePath);
        const { facts: f } = await noticeWait(s.page, true, 10000);
        if (!check(`${name}: the cookie notice shows with the Decline and Allow Cookies buttons`, f.shown && !!f.decline && !!f.allow, describeNotice(f))) return;
        const reached = await tabTo(s.page, (x) => x.matches, { match: `${COOKIE_NOTICE.notice} ${selector}`, max: 400 });
        if (reached) await s.page.keyboard.press(key);
        const gone = reached ? await noticeWait(s.page, false, 5000) : { ok: false };
        await s.page.waitForFunction(() => {
            let el = document.activeElement;
            while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
            return !!el && el !== document.body;
        }, null, { timeout: 1500 }).catch(() => {});
        const after = await focusNow(s.page, { scope: COOKIE_NOTICE.notice });
        check(`${name}: the notice goes and the focus is on a named element of the page`, !!reached && gone.ok && named(after) && after.inside !== true,
            reached ? `notice ${gone.ok ? 'gone' : 'still shown'}, focus ${stop(after)}` : `the ${button} button is not reached with Tab`);
        const jar = await s.ctx.cookies();
        const declined = jar.find((c) => c.name === COOKIE_NOTICE.declinedCookie);
        const consent = jar.find((c) => c.name === COOKIE_NOTICE.consentCookie);
        const cookies = `${COOKIE_NOTICE.declinedCookie} ${declined ? `"${declined.value}" ${declined.expires === -1 ? 'session' : 'expires ' + new Date(declined.expires * 1000).toISOString()}` : 'absent'}; ${COOKIE_NOTICE.consentCookie} ${consent ? `"${decodeURIComponent(consent.value)}"` : 'absent'}`;
        if (button === 'Decline') check(`${name}: ${COOKIE_NOTICE.declinedCookie} is 1 as a session cookie and no consent cookie is stored`, !!reached && declined?.value === '1' && declined.expires === -1 && !consent, cookies);
        else check(`${name}: the consent cookie is stored and no declined cookie`, !!reached && !!consent && !declined, cookies);
        await s.visit(pagePath);
        const again = await noticeWait(s.page, true, 3000);
        check(`${name}: a reload shows no notice`, !!reached && gone.ok && !again.ok, again.ok ? 'the notice shows again' : '');
    } catch (e) {
        check(`${name}: completed`, false, String(e?.message ?? e).split('\n')[0]);
    } finally {
        await closeQuietly(s, name);
    }
}

/** The cookie notice on three pages, with the cookie restriction mode on for the part. */
async function partConsent() {
    if (!runConfig) {
        skip('consent', 'needs the install directory');
        return;
    }
    try {
        await withCookieRestriction(runConfig, shell, async () => {
            for (const [label, pagePath] of COOKIE_NOTICE_PAGES) {
                await consentWalk(label, u(pagePath));
                await consentAnswer(label, u(pagePath), 'Decline', COOKIE_NOTICE.decline, 'Enter');
                await consentAnswer(label, u(pagePath), 'Allow Cookies', COOKIE_NOTICE.allow, 'Space');
            }
        });
    } catch (e) {
        check('consent: the cookie restriction mode was switched for the part and put back', false, String(e?.message ?? e).split('\n')[0]);
    }
}

/**
 * The reCAPTCHA v3 attribution under the footer newsletter form: its two links show the focus on the dark band.
 * The batteries run with the newsletter reCAPTCHA cleared, so no other part sees the attribution there.
 */
async function partRecaptchaNote() {
    const name = 'recaptcha note (desktop)';
    if (!runConfig) {
        skip('recaptcha note', 'needs the install directory');
        return;
    }
    const keyed = settingRows(shell.sql, 'recaptcha_frontend/type_recaptcha_v3/public_key').some((row) => !['', 'NULL'].includes(row.slice(row.indexOf('=') + 1)));
    if (!keyed) {
        skip('recaptcha note', 'the install has no reCAPTCHA v3 keys: the attribution is not printed');
        return;
    }
    const SETTING = 'recaptcha_frontend/type_for/newsletter';
    const LINKS = '#newsletter-validate-detail [data-hyperion-recaptcha-legal] a';
    try {
        runConfig.set(SETTING, 'recaptcha_v3');
        shell.flushCaches();
        const s = await open('desktop');
        await s.visit('/');
        const { page } = s;
        const links = await page.locator(LINKS).count();
        if (!links) {
            skip(`${name}: the links of the attribution show the focus`, 'the footer prints no newsletter form with the attribution');
        } else {
            await page.locator('#newsletter-validate-detail input[type="email"]').focus();
            const seen = [];
            for (let i = 0; i < links; i++) {
                const f = await tabTo(page, (facts) => facts.matches, { match: LINKS, max: 4 });
                if (f) seen.push(f);
            }
            const dim = seen.filter((f) => !showsFocus(f));
            check(`${name}: Tab from the email field reaches the ${links} links of the attribution`, seen.length === links, `${seen.length} of ${links}`);
            check(`${name}: each link shows a focus indicator that can be seen on the band`, seen.length > 0 && dim.length === 0,
                dim.length ? dim.map((f) => `${stop(f)} (${unseen(f)})`).join(' | ') : seen.map(stop).join(' | '));
        }
        await finish(s, name);
    } catch (e) {
        check('recaptcha note: the newsletter reCAPTCHA was switched for the part and put back', false, String(e?.message ?? e).split('\n')[0]);
    } finally {
        runConfig.restore(SETTING);
        shell.flushCaches();
    }
}

// ------------------------------------------------------------------ run
const started = Date.now();
try {
    // Guest, desktop.
    if (['skip-link', 'walk', 'drawers', 'add-to-cart', 'filters', 'custom-option'].some(want)) {
        const s = await open('desktop');
        if (want('skip-link')) await partSkipLink(s);
        if (want('walk')) await partWalk(s, [['home', '/'], ['listing', CATEGORY], ['product', u('/radiant-tee.html')], ['sign in', '/customer/account/login/']]);
        if (want('drawers')) await partDrawers(s);
        if (want('filters')) await partFilters(s);
        if (want('custom-option')) {
            await partCustomOption(s);
            await partCheckboxGroup(s);
        }
        if (want('add-to-cart')) await partAddToCart(s);
        // The mini-cart once more with a line in it: its quantity and Remove controls are walked.
        if (want('drawers')) {
            if ((await cartCount(s)) > 0 || await addByKeyboard(s)) {
                await s.visit('/');
                await popupCycle(s, { label: 'mini-cart with a line', trigger: 'hyperion-mini-cart >>> button[part="trigger"]', isOpen: MINI_CART_OPEN, scope: 'hyperion-mini-cart >>> [part="panel"]', mode: 'modal', ready: miniCartLine });
            } else check('mini-cart with a line (desktop): a product is in the cart for the walk', false, 'the cart is empty and no product could be added with the keyboard');
        }
        if (want('walk') && (await s.visit('/checkout/cart/')) === 200) await partWalk(s, [['cart', '/checkout/cart/']]);
        await finish(s, 'guest (desktop)');
    }
    // Guest, phone.
    if (['skip-link', 'walk', 'drawers', 'filters', 'scroll-regions'].some(want)) {
        const s = await open('phone');
        if (want('skip-link')) await partSkipLink(s);
        if (want('walk')) await partWalk(s, [['home', '/'], ['listing', CATEGORY], ['product', u('/radiant-tee.html')]]);
        if (want('drawers')) await partDrawers(s);
        if (want('filters')) await partFilters(s);
        if (want('scroll-regions')) await scrollRegion(s, 'content table', CONTENT_TABLE_PAGE);
        await finish(s, 'guest (phone)');
    }
    if (want('cart')) {
        const s = await open('desktop');
        await partCart(s);
        await finish(s, 'cart (desktop)');
        // On a phone the coupon step alone, in a cart of its own.
        const phone = await open('phone');
        await cartCoupon(phone);
        await finish(phone, 'cart (phone)');
    }
    if (want('checkout')) {
        const s = await open('desktop');
        const added = await addByKeyboard(s);
        if (check('order (guest, desktop): a product is added with the keyboard', !!added)) await keyboardOrder(s, 'guest');
        await finish(s, 'order (guest, desktop)');
    }
    // The customer.
    const customerParts = ['walk', 'scroll-regions', 'wishlist', 'checkout', 'tooltips'].filter(want);
    if (guestOnly && customerParts.length) {
        skip('customer sessions', `--guest: the customer parts of ${customerParts.join(', ')} were not run`);
    } else if (customerParts.length) {
        const s = await open('desktop');
        if (check('customer (desktop): the sample customer is signed in', await signIn(s), withoutStoreCode(new URL(s.page.url()).pathname))) {
            if (want('walk')) await partWalk(s, [['dashboard', '/customer/account/'], ['order list', '/sales/order/history/']]);
            if (want('wishlist')) await partWishlist(s);
            if (want('scroll-regions')) {
                await s.visit('/sales/order/history/');
                const view = await s.page.evaluate(() => document.querySelector('main a[href*="/sales/order/view/"]')?.getAttribute('href') ?? '');
                if (view) {
                    const phone = await open('phone');
                    await phone.ctx.addCookies(await s.ctx.cookies());
                    await scrollRegion(phone, 'order items', view.replace(/^https?:\/\/[^/]+/, ''));
                    await finish(phone, 'scroll region order items (phone, customer)');
                } else skip('scroll region order items (phone)', 'the customer has no order');
            }
            if (want('checkout')) {
                const fresh = await notInCart(s);
                const before = await cartLines(s.page);
                const added = await addByKeyboard(s, fresh);
                if (check('order (customer, desktop): a product is added with the keyboard', !!added)) {
                    // The order would take every line of the cart: it is placed only when the cart held nothing
                    // before, otherwise the lines another run left there would be bought and lost.
                    const hold = before.length ? `the customer's cart already held ${before.length} line(s); empty it to run this order` : '';
                    try {
                        await keyboardOrder(s, 'customer', hold);
                    } finally {
                        await s.visit('/checkout/cart/');
                        await removeCartLines(s, (await cartLines(s.page)).map((l) => l.id).filter((id) => !before.some((b) => b.id === id)));
                    }
                }
            }
            if (want('tooltips')) await partTooltips(s);
        }
        await finish(s, 'customer (desktop)');
        if (want('walk')) {
            const phone = await open('phone');
            if (await signIn(phone)) await partWalk(phone, [['dashboard', '/customer/account/']]);
            else check('customer (phone): the sample customer is signed in', false);
            await finish(phone, 'customer (phone)');
        }
    }
    // Guest sessions with the cookie restriction mode on, last: no other part sees the notice.
    if (want('consent')) await partConsent();
    // A guest session with the newsletter reCAPTCHA on, last for the same reason.
    if (want('recaptcha-note')) await partRecaptchaNote();
} catch (e) {
    check('script completed', false, String(e?.stack ?? e).split('\n').slice(0, 3).join(' '));
} finally {
    for (const s of sessions) await s.close();
    await browser.close();
    if (runConfig) {
        const notRestored = runConfig.restoreAll();
        if (notRestored.length) check('restore: settings of the run put back', false, notRestored.join(', '));
    }
}
const seconds = Math.round((Date.now() - started) / 1000);
if (dumpFile) writeFileSync(dumpFile, JSON.stringify({ base, seconds, skipOrder, results }, null, 1));
const failed = results.filter((r) => !r.ok);
const skipped = results.filter((r) => r.skipped).length;
console.log(JSON.stringify({ base, seconds, total: results.length, passed: results.length - failed.length - skipped, skipped, failed: failed.map((f) => `${f.name}: ${f.detail.slice(0, 200)}`) }, null, 2));
process.exit(failed.length ? 1 : 0);
