// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the UI polish: no layout shift when the mini-cart
// opens (Chromium runs with classic scrollbars here, so the shift is measured
// against a real 15px scrollbar); the header state: no request at all for a
// visitor without a session marker (the guest menu of the cached markup
// stays), one request with a marker and no header shift when it arrives; the
// same header footprint with scripting off as after the components upgrade;
// the toast: the View cart action, 6 s on screen, dismissed on mini-cart
// open, above an open drawer; 32rem mini-cart with its title, pinned footer,
// 44 px buttons, the error row of a failed fetch with Try again, the focus
// after a removal and the update of a second tab; single category landing
// content and a styled sidebar on the top-level categories; one inlined icon
// sprite that resolves every icon reference; request synchronization: a
// double click on Add to Cart adds one unit (product page and tile), the
// button shows its busy text, then "Added", without changing size and keeps
// the focus, and rapid taps on the mini-cart stepper end at the right
// quantity with one or two requests; the cart page on a phone: the fixed
// checkout bar with the order total and the checkout link (its footprint,
// the space the page reserves for it, its reveal around the summary card
// link, the state it shares with the card) and a page that never scrolls
// sideways; a toast raised while the quick add dialog is open is painted
// and clickable above it and goes back to its place when the dialog closes;
// the first key typed right after the search toggle or Ctrl+K lands in the
// search field; the signed-out page removes the recent searches and the
// recently viewed and compared products the browser kept, an ordinary page
// keeps them.
// node e2e/pw-ui-polish.mjs <baseUrl> [<slotDir>]
// With the URL only nothing is changed on the store. With the Magento install
// directory the store settings part runs too, each setting changed for its
// check and put back as found (also when the run is interrupted): wish list,
// newsletter and contact off (no link to /wishlist, no footer subscribe form,
// no /contact link on the home, category, product and account pages, guest
// and the sample customer; the header keeps its footprint with the wish list
// off), the maximum search length on the header search fields (their minimum
// stays 2), the logo size settings (their ratio at the drawn 40 px height) on
// the header and footer logo (a logo image copied into the media directory for
// that check), the layered navigation counts switched off, the vary cookie
// with the memorized toolbar settings on (stable across page views, never
// written by the session requests), and one visible
// "Out of stock" on a product taken out of stock
// (e2e/fixtures/stock-zero-fixture.php). An interrupted run removes the logo
// image and puts the stock back too. The customer login of that part needs the
// customer_login reCAPTCHA type cleared (see docs/development.md).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import { HEADER_STATE, addSessionMarker, countRequests, horizontalOverflow, noSidewaysScroll, pageHasSessionMarker, varyCookieSent, varyCookieSet } from './lib/page-probes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});
const base = (process.argv[2] || '').replace(/\/$/, '');
const u = makeUrl(await resolveUrlSuffix(base));
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> ...');
    process.exit(2);
}

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail: String(detail).slice(0, 220) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 220) : ''}`);
};
// The focused element followed through open shadow roots (evaluated in the page).
const deepActive = () => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body) return null;
    const root = el.getRootNode();
    return { tag: el.localName, part: el.getAttribute('part') || '', host: root instanceof ShadowRoot ? root.host.localName : '' };
};
// The install, for the store settings part only.
const slotDir = process.argv[3] && !process.argv[3].startsWith('--') ? path.resolve(process.argv[3]) : '';
const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const flushCaches = () => {
    magento('cache:flush > /dev/null');
    try { compose('varnish', "varnishadm ban 'req.url ~ .' > /dev/null"); } catch { /* no Varnish on this install */ }
};
const runConfig = slotDir ? makeRunConfig(sql, flushCaches) : null;
// Headless Chromium hides the scrollbars by default (overlay, 0px wide); the
// zero-shift checks need the classic 15px scrollbar a desktop browser has.
const browser = await chromium.launch({ headless: true, ignoreDefaultArgs: ['--hide-scrollbars'], ...launchOptions() });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
const page = await ctx.newPage();
const problems = [];
// Page errors and HTTP 5xx of a page; `injected` holds URL fragments of the 5xx answers a check routes on purpose.
const watchProblems = (p, injected = new Set()) => {
    p.on('pageerror', (e) => problems.push(`pageerror ${p.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
    p.on('response', (r) => { if (r.status() >= 500 && ![...injected].some((fragment) => r.url().includes(fragment))) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
};
watchProblems(page);
const toast = () => page.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim().length > 0; }, null, { timeout: 25000 }).catch(() => {});

try {
    // ---- header: icons in the cached markup, no shift when the state arrives
    const ssr = await (await ctx.request.get(base + u('/joust-duffle-bag.html'))).text();
    const ssrWishlist = ssr.match(/<a id="hyperion-wishlist-count"[\s\S]*?<\/a>/)?.[0] || '';
    check('header: wishlist and compare icons are in the server markup', /<use href="#hi-heart"/.test(ssrWishlist) && /<a id="hyperion-compare-count"[\s\S]*?<use href="#hi-scale"/.test(ssr) && /<symbol id="hi-heart"/.test(ssr), ssrWishlist.length + ' chars');
    const barPositions = (p) => p.evaluate(() => {
        const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
        return { wish: r('#hyperion-wishlist-count')?.x, account: r('hyperion-dropdown[placement="bottom-end"]')?.x, cart: r('hyperion-mini-cart')?.x, menu: r('hyperion-dropdown[placement="drawer"]')?.x };
    });
    const movedKeys = (a, b) => Object.keys(a).filter((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) > 0.5);

    // A visitor without a session marker is answered by the cached page alone: no header state request, the
    // guest menu of the cached markup stays, and the action bar keeps its place.
    {
        const guestCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
        const guest = await guestCtx.newPage();
        watchProblems(guest);
        const stateRequests = countRequests(guest, (url) => HEADER_STATE.test(url));
        await guest.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'domcontentloaded' });
        const early = await barPositions(guest);
        await guest.waitForLoadState('networkidle').catch(() => {});
        await guest.waitForTimeout(3000);
        const late = await barPositions(guest);
        const menu = await guest.evaluate(() => {
            const m = document.querySelector('#hyperion-account-menu');
            return { present: !!m, signIn: !!m?.querySelector('a[href*="customer/account/login"]'), create: !!m?.querySelector('a[href*="customer/account/create"]') };
        });
        const marker = await pageHasSessionMarker(guest);
        const moved = movedKeys(early, late);
        check('header (no session marker): the page makes no header state request, the guest menu (Sign In, Create an Account) of the cached markup stays and the action bar does not move',
            stateRequests.count === 0 && !marker && menu.signIn && menu.create && moved.length === 0,
            JSON.stringify({ requests: stateRequests.count, marker, menu, moved, early, late }));
        await guestCtx.close();
    }

    // With a session marker the page asks once and the answer must not move the action bar.
    await addSessionMarker(ctx, base);
    const markedRequests = countRequests(page, (url) => HEADER_STATE.test(url));
    const stateResponse = page.waitForResponse((r) => HEADER_STATE.test(r.url()), { timeout: 20000 }).catch(() => null);
    await page.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'domcontentloaded' });
    const before = await barPositions(page);
    const arrived = await stateResponse;
    await page.waitForTimeout(500);
    const after = await barPositions(page);
    const moved = movedKeys(before, after);
    check('header (with a session marker): one header state request, and no horizontal movement of the action bar when its answer arrives', arrived !== null && markedRequests.count === 1 && moved.length === 0, JSON.stringify({ requests: markedRequests.count, before, after }));
    markedRequests.stop();

    // ---- header: the light DOM of the drawers has the footprint of the upgraded components
    const footprint = () => ({
        bar: document.querySelector('#search-toggle')?.parentElement?.getBoundingClientRect(),
        nav: document.querySelector('header nav')?.getBoundingClientRect(),
        account: document.querySelector('hyperion-dropdown[placement="bottom-end"]')?.getBoundingClientRect(),
        cart: document.querySelector('hyperion-mini-cart')?.getBoundingClientRect(),
    });
    const round = (f) => Object.fromEntries(Object.entries(f).map(([k, r]) => [k, r ? [Math.round(r.x), Math.round(r.width), Math.round(r.height)] : null]));
    const upgraded = round(await page.evaluate(footprint));
    const noScript = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 }, javaScriptEnabled: false });
    const plain = await noScript.newPage();
    await plain.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'load' });
    const beforeUpgrade = round(await plain.evaluate(footprint));
    await noScript.close();
    check('header: same footprint before the components upgrade (scripting off) and after', JSON.stringify(upgraded) === JSON.stringify(beforeUpgrade), JSON.stringify({ upgraded, beforeUpgrade }));

    // ---- mini-cart: width, no scrollbar shift, toast dismissed
    await page.click('#product_addtocart_form button[type="submit"]');
    await toast();
    // The success toast of an add: the View cart action, its timeout and the top layer.
    const toastFacts = await page.evaluate(() => {
        const n = document.querySelector('#hyperion-notification');
        const a = n?.querySelector('a[data-hyperion-notification-action]');
        let open = null;
        try { open = n ? n.matches(':popover-open') : null; } catch { /* no popover support */ }
        return { tone: n?.getAttribute('data-tone') ?? '', autoClose: n?.getAttribute('auto-close') ?? '', popover: n?.getAttribute('popover') ?? '', open, action: a ? { text: a.textContent.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') ?? '' } : null };
    });
    // The root width (not `clientWidth`, which ignores a stable gutter) and the
    // header x-position are the shift witnesses; `scrollbar` must be > 0 here.
    const widthBefore = await page.evaluate(() => ({ root: document.documentElement.getBoundingClientRect().width, header: document.querySelector('header .container')?.getBoundingClientRect().x, scrollbar: window.innerWidth - document.documentElement.clientWidth }));
    check('mini-cart: the check runs with a real scrollbar', widthBefore.scrollbar > 0, `scrollbar ${widthBefore.scrollbar}px`);
    await page.evaluate(() => document.querySelector('hyperion-mini-cart').openPanel());
    await page.waitForTimeout(500);
    const open = await page.evaluate(() => {
        const el = document.querySelector('hyperion-mini-cart');
        const panel = el.shadowRoot.querySelector('[part="panel"]');
        return {
            root: document.documentElement.getBoundingClientRect().width,
            header: document.querySelector('header .container')?.getBoundingClientRect().x,
            bodyPadding: document.body.style.paddingRight,
            panelWidth: panel.getBoundingClientRect().width,
            toastHidden: document.querySelector('#hyperion-notification')?.hidden ?? true,
            bodyOverflow: document.body.style.overflow,
            backdropZ: getComputedStyle(el.shadowRoot.querySelector('[part="backdrop"]')).zIndex,
            panelZ: getComputedStyle(panel).zIndex,
        };
    });
    check('mini-cart: panel is 32rem (512px) wide', Math.round(open.panelWidth) === 512, String(open.panelWidth));
    check('mini-cart: opening shifts the page by 0px', open.root === widthBefore.root && Math.abs(open.header - widthBefore.header) < 0.5, JSON.stringify({ widthBefore, root: open.root, header: open.header, bodyPadding: open.bodyPadding }));
    check('mini-cart: the add-to-cart toast is dismissed when the drawer opens', open.toastHidden === true, String(open.toastHidden));
    check('mini-cart: body scroll locked, panel above the backdrop', open.bodyOverflow === 'hidden' && Number(open.panelZ) > Number(open.backdropZ), JSON.stringify({ overflow: open.bodyOverflow, backdropZ: open.backdropZ, panelZ: open.panelZ }));
    // A notice raised while the drawer is open is painted above it (the toast lives in the top layer).
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'warning', text: 'Layering check', autoClose: 0 } })));
    await page.waitForTimeout(400);
    const above = await page.evaluate(() => {
        const n = document.querySelector('#hyperion-notification');
        const r = n?.getBoundingClientRect();
        const hit = r && r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
        return { visible: !!n && !n.hidden && !!r && r.width > 0, tone: n?.getAttribute('data-tone') ?? '', onTop: !!hit && (hit === n || n.contains(hit)), hit: hit ? hit.localName + (hit.id ? '#' + hit.id : '') : null };
    });
    check('toast: a notice raised while the mini-cart is open shows above the drawer (the hit test at its center lands in the toast)', above.visible && above.tone === 'warning' && above.onTop, JSON.stringify(above));
    await page.evaluate(() => { const n = document.querySelector('#hyperion-notification'); if (n) n.hidden = true; });
    await page.evaluate(() => document.querySelector('hyperion-mini-cart').close());
    await page.waitForTimeout(400);
    check('mini-cart: closing restores the body and the width', await page.evaluate((w) => document.documentElement.getBoundingClientRect().width === w && document.body.style.overflow === '' && document.body.style.paddingRight === '', widthBefore.root));
    // Browsers without scrollbar-gutter: the root grows by the scrollbar width
    // when the body overflow is hidden and the lock pads the body by that growth.
    await page.evaluate(() => { document.documentElement.style.scrollbarGutter = 'auto'; document.querySelector('hyperion-mini-cart').openPanel(); });
    await page.waitForTimeout(400);
    const noGutter = await page.evaluate(() => ({ header: document.querySelector('header .container')?.getBoundingClientRect().x, bodyPadding: document.body.style.paddingRight, root: document.documentElement.getBoundingClientRect().width }));
    await page.evaluate(() => { document.querySelector('hyperion-mini-cart').close(); document.documentElement.style.scrollbarGutter = ''; });
    await page.waitForTimeout(400);
    check('mini-cart: without a stable gutter the lock pads the body by the scrollbar width and nothing moves', Math.abs(noGutter.header - widthBefore.header) < 0.5 && noGutter.bodyPadding === `${widthBefore.scrollbar}px`, JSON.stringify(noGutter));
    check('toast: the success toast of an add carries the View cart action to the cart, stays 6 s (auto-close 6000) and shows in the top layer',
        toastFacts.tone === 'success' && toastFacts.autoClose === '6000' && !!toastFacts.action && toastFacts.action.text !== '' && /\/checkout\/cart\/?(\?|$)/.test(toastFacts.action.href) && toastFacts.popover === 'manual' && toastFacts.open === true,
        JSON.stringify(toastFacts));

    // ---- request synchronization and the Add to Cart busy state
    // A fresh visitor, so the counts start from an empty cart.
    {
        const syncCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
        const sync = await syncCtx.newPage();
        sync.on('pageerror', (e) => problems.push(`pageerror ${sync.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
        sync.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
        const finished = { add: 0, update: 0 };
        sync.on('requestfinished', (r) => {
            if (r.method() !== 'POST') return;
            if (r.url().includes('/checkout/cart/add')) finished.add++;
            if (r.url().includes('/checkout/cart/updatePost')) finished.update++;
        });
        // The add answers after 600 ms, so the busy state can be measured while it runs.
        await sync.route(/\/checkout\/cart\/add(\/|\?|$)/, async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 600));
            await route.continue();
        });
        const cartCount = () => sync.evaluate(() => Number((document.querySelector('#hyperion-mini-cart-count')?.textContent || '').trim()) || 0);
        const syncToast = () => sync.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim().length > 0; }, null, { timeout: 25000 }).then(() => true).catch(() => false);
        const buttonState = (selector) => sync.evaluate((sel) => {
            const button = document.querySelector(sel);
            const visible = (part) => { const el = button?.querySelector(part); return el ? getComputedStyle(el).visibility === 'visible' : null; };
            let active = document.activeElement;
            while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
            const rect = button?.getBoundingClientRect();
            return { width: rect?.width, height: rect?.height, label: visible('[data-hyperion-atc-label]'), busy: visible('[data-hyperion-atc-busy]'), added: visible('[data-hyperion-atc-added]'), addedState: !!button?.hasAttribute('data-hyperion-added'), focused: !!button && active === button };
        }, selector);

        // A simple product outside the bags category, so the tile below adds another line
        // (the header count may be the number of lines or the sum of the quantities).
        const pdpButton = '#product_addtocart_form button[type="submit"]';
        await sync.goto(base + u('/affirm-water-bottle.html'), { waitUntil: 'networkidle' });
        const pdpCountBefore = await cartCount();
        const idle = await buttonState(pdpButton);
        await sync.dblclick(pdpButton);
        // Within 100 ms of the click (the answer is still 500 ms away).
        const busy = await buttonState(pdpButton);
        const pdpToast = await syncToast();
        const toastShownAt = Date.now();
        // The answer gives the button its "Added" state for 1.2 s; read it once the cross-fade (the fast token) ended.
        await sync.waitForTimeout(250);
        const added = await buttonState(pdpButton);
        await sync.waitForTimeout(1500);
        const done = await buttonState(pdpButton);
        const pdpCountAfter = await cartCount();
        const toasts = await sync.evaluate(() => [...document.querySelectorAll('hyperion-notification, #hyperion-notification')].filter((n) => !n.hidden && n.innerText.trim().length > 0).length);
        check('add to cart: a double click on the product page sends one request, adds one unit and shows one toast',
            finished.add === 1 && pdpCountAfter === pdpCountBefore + 1 && pdpToast && toasts === 1,
            JSON.stringify({ requests: finished.add, before: pdpCountBefore, after: pdpCountAfter, toasts }));
        check('add to cart: the button shows the busy text while the request runs, "Added" once it answered, then the label again',
            idle.label === true && idle.busy === false && idle.added === false && !idle.addedState
                && busy.label === false && busy.busy === true
                && added.addedState && added.added === true && added.label === false && added.busy === false
                && done.label === true && done.busy === false && done.added === false && !done.addedState,
            JSON.stringify({ idle, busy, added, done }));
        check('add to cart: the button has the same size before, during, in its "Added" state and after the request',
            idle.width > 0 && [busy, added, done].every((s) => s.width === idle.width && s.height === idle.height),
            JSON.stringify({ idle: [idle.width, idle.height], busy: [busy.width, busy.height], added: [added.width, added.height], done: [done.width, done.height] }));
        check('add to cart: the submit button still has the focus after the add', done.focused === true, JSON.stringify({ during: busy.focused, after: done.focused }));
        // The success toast carries an action, so it stays 6 s.
        const toastHiddenAt = await sync.waitForFunction(() => {
            const n = document.querySelector('#hyperion-notification');
            let open = false;
            try { open = !!n?.matches(':popover-open'); } catch { /* no popover support */ }
            return !n || n.hidden || (n.hasAttribute('popover') && !open);
        }, null, { timeout: 12000, polling: 50 }).then(() => Date.now()).catch(() => 0);
        const toastShownMs = toastHiddenAt ? toastHiddenAt - toastShownAt : -1;
        check('toast: the success toast with the View cart action closes by itself after about 6 s', toastShownMs >= 5400 && toastShownMs <= 7000, `${toastShownMs} ms`);

        // A tile: the first Add to Cart form of the bags category (products without required options).
        await sync.goto(base + u('/gear/bags.html'), { waitUntil: 'networkidle' });
        const tileButton = '[data-hyperion-tiles] form[hx-post*="checkout/cart/add"] button[type="submit"]';
        if (await sync.locator(tileButton).count() > 0) {
            const tileCountBefore = await cartCount();
            const addsBefore = finished.add;
            await sync.locator(tileButton).first().dblclick();
            await syncToast();
            await sync.waitForTimeout(700);
            const tileCountAfter = await cartCount();
            check('add to cart: a double click on a tile adds one unit', finished.add === addsBefore + 1 && tileCountAfter === tileCountBefore + 1,
                JSON.stringify({ requests: finished.add - addsBefore, before: tileCountBefore, after: tileCountAfter }));
        } else {
            console.log('SKIP  add to cart: a double click on a tile adds one unit  -- the listing has no Add to Cart form ("Add to Cart from Listing Page" is off)');
        }
        await syncCtx.close();

        // Mini-cart stepper: one line at quantity 2, five taps on plus 50 ms apart.
        const stepCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
        const step = await stepCtx.newPage();
        step.on('pageerror', (e) => problems.push(`pageerror ${step.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
        step.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
        let updates = 0;
        step.on('requestfinished', (r) => { if (r.method() === 'POST' && r.url().includes('/checkout/cart/updatePost')) updates++; });
        await step.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'networkidle' });
        // A second tab of the same visitor, opened before the add: it learns about the add and asks for the header state.
        const peer = await stepCtx.newPage();
        watchProblems(peer);
        await peer.goto(base + '/', { waitUntil: 'networkidle' });
        const peerState = countRequests(peer, (url) => HEADER_STATE.test(url));
        await step.fill('#qty', '2');
        await step.click(pdpButton);
        await step.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim().length > 0; }, null, { timeout: 25000 }).catch(() => {});
        await peer.waitForResponse((r) => HEADER_STATE.test(r.url()), { timeout: 10000 }).catch(() => null);
        await peer.waitForTimeout(1500);
        const peerBadge = await peer.evaluate(() => (document.querySelector('#hyperion-mini-cart-count')?.textContent || '').trim());
        check('mini-cart: a second tab of the same visitor asks for the header state after an add in the first one and shows the new count',
            peerState.count >= 1 && peerState.count <= 2 && Number(peerBadge) > 0, JSON.stringify({ requests: peerState.count, badge: peerBadge }));
        peerState.stop();
        await peer.close();
        await step.evaluate(() => document.querySelector('hyperion-mini-cart').openPanel());
        const line = () => step.evaluate(() => {
            const root = document.querySelector('hyperion-mini-cart').shadowRoot;
            const total = root.querySelector('[data-hyperion-minicart-row-total]');
            // The first text of the row total (an "Excl. Tax" line may follow), as an integer of its digits.
            const amount = Number(((total?.firstChild?.textContent || total?.textContent || '').match(/[\d.,]+/) || [''])[0].replace(/\D/g, ''));
            return { lines: root.querySelectorAll('[data-hyperion-minicart-item]').length, qty: root.querySelector('[data-hyperion-minicart-qty]')?.value ?? '', amount, title: (root.querySelector('[data-hyperion-minicart-title]')?.textContent ?? '').replace(/\s+/g, ' ').trim() };
        });
        await step.waitForFunction(() => !!document.querySelector('hyperion-mini-cart').shadowRoot.querySelector('[data-hyperion-minicart-qty]'), null, { timeout: 20000 }).catch(() => {});
        const startLine = await line();
        const panelFacts = await step.evaluate(() => {
            const root = document.querySelector('hyperion-mini-cart').shadowRoot;
            const panel = root.querySelector('[part="panel"]')?.getBoundingClientRect();
            const footer = root.querySelector('[part="footer"]')?.getBoundingClientRect();
            const small = [...root.querySelectorAll('[part="panel"] button')].filter((b) => {
                const r = b.getBoundingClientRect();
                // Rounded like the other sizes of this script: a box laid out at a fractional position can measure a hair under 44.
                return r.width > 0 && r.height > 0 && getComputedStyle(b).visibility !== 'hidden' && (Math.round(r.width) < 44 || Math.round(r.height) < 44);
            }).map((b) => `${b.getAttribute('part') || b.getAttributeNames().find((n) => n.startsWith('data-')) || 'button'} ${b.getBoundingClientRect().width.toFixed(2)}x${b.getBoundingClientRect().height.toFixed(2)}`);
            return { panelBottom: Math.round(panel?.bottom ?? -1), footerBottom: Math.round(footer?.bottom ?? -2), labelledBy: root.querySelector('[part="panel"]')?.getAttribute('aria-labelledby') ?? '', small };
        });
        check('mini-cart: the title names the count of the cart ("Cart (2)") and labels the panel', /\(2\)/.test(startLine.title) && panelFacts.labelledBy === 'hyperion-mini-cart-title', JSON.stringify({ title: startLine.title, labelledBy: panelFacts.labelledBy }));
        check('mini-cart: the footer is pinned to the bottom of the panel', panelFacts.panelBottom > 0 && Math.abs(panelFacts.panelBottom - panelFacts.footerBottom) <= 1, JSON.stringify(panelFacts));
        check('mini-cart: every button of the panel is at least 44 x 44 px', panelFacts.small.length === 0, panelFacts.small.join(', '));
        const plus = step.locator('hyperion-mini-cart [data-hyperion-minicart-qty-step="1"]').first();
        for (let i = 0; i < 5; i++) {
            await plus.click();
            await step.waitForTimeout(50);
        }
        const tapped = await line();
        // The quiet time, the request (two at most) and the refetch of the drawer.
        await step.waitForFunction((start) => {
            const total = document.querySelector('hyperion-mini-cart').shadowRoot.querySelector('[data-hyperion-minicart-row-total]');
            const amount = Number(((total?.firstChild?.textContent || total?.textContent || '').match(/[\d.,]+/) || [''])[0].replace(/\D/g, ''));
            return amount > start;
        }, startLine.amount, { timeout: 20000 }).catch(() => {});
        await step.waitForTimeout(1200);
        const endLine = await line();
        check('mini-cart stepper: five taps 50 ms apart end at the start quantity plus five',
            startLine.lines === 1 && startLine.qty === '2' && tapped.qty === '7' && endLine.qty === '7',
            JSON.stringify({ start: startLine.qty, afterTaps: tapped.qty, end: endLine.qty }));
        check('mini-cart stepper: the row total is the one of seven units', startLine.amount > 0 && endLine.amount * 2 === startLine.amount * 7, JSON.stringify({ atTwo: startLine.amount, atSeven: endLine.amount }));
        check('mini-cart stepper: the five taps cost one or two update requests', updates >= 1 && updates <= 2, `${updates} requests`);

        // A failed drawer fetch (a routed 503): the error row with Try again; Try again renders the list.
        const FRAGMENT = '/hyperion/minicart/fragment';
        const failing = await stepCtx.newPage();
        watchProblems(failing, new Set([FRAGMENT]));
        const fail503 = (route) => route.fulfill({ status: 503, contentType: 'text/html', body: '<p>Service Unavailable</p>' });
        // One matcher object for route and unroute: Playwright removes a function route by identity.
        const fragmentUrl = (url) => url.pathname.includes(FRAGMENT);
        await failing.route(fragmentUrl, fail503);
        await failing.goto(base + '/', { waitUntil: 'networkidle' });
        await failing.evaluate(() => document.querySelector('hyperion-mini-cart').openPanel());
        const errorShown = await failing.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-error]'), null, { timeout: 15000 }).then(() => true).catch(() => false);
        const errorFacts = await failing.evaluate(() => {
            const root = document.querySelector('hyperion-mini-cart').shadowRoot;
            const error = root.querySelector('[data-hyperion-minicart-error]');
            return { role: error?.getAttribute('role') ?? '', retry: !!root.querySelector('[data-hyperion-minicart-retry]'), empty: !!root.querySelector('[data-hyperion-minicart-empty]') };
        });
        check('mini-cart: a failed fetch of the drawer shows an alert with Try again, not the empty cart', errorShown && errorFacts.role === 'alert' && errorFacts.retry && !errorFacts.empty, JSON.stringify(errorFacts));
        await failing.unroute(fragmentUrl, fail503);
        await failing.locator('hyperion-mini-cart [data-hyperion-minicart-retry]').click().catch(() => {});
        const retried = await failing.waitForFunction(() => {
            const root = document.querySelector('hyperion-mini-cart')?.shadowRoot;
            return !!root?.querySelector('[data-hyperion-minicart-item]') && !root.querySelector('[data-hyperion-minicart-error]');
        }, null, { timeout: 15000 }).then(() => true).catch(() => false);
        const retryFocus = await failing.evaluate(deepActive);
        check('mini-cart: Try again renders the lines, the alert goes and the focus is on the close button', retried && retryFocus?.part === 'close' && retryFocus.host === 'hyperion-mini-cart', JSON.stringify({ retried, focus: retryFocus }));

        // Removing the only line: the confirm question, then the focus on the close button of the empty drawer.
        await failing.locator('hyperion-mini-cart [data-hyperion-minicart-remove]').first().click().catch(() => {});
        const asked = await failing.waitForSelector('hyperion-confirm dialog[open] [data-hyperion-confirm-ok]', { timeout: 8000 }).then(() => true).catch(() => false);
        if (asked) await failing.click('hyperion-confirm dialog[open] [data-hyperion-confirm-ok]');
        const emptied = await failing.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-empty]'), null, { timeout: 20000 }).then(() => true).catch(() => false);
        await failing.waitForTimeout(300);
        const removeFocus = await failing.evaluate(deepActive);
        const drawerOpen = await failing.evaluate(() => document.querySelector('hyperion-mini-cart')?.hasAttribute('open') ?? false);
        check('mini-cart: removing the only line asks first, leaves the drawer open on the empty cart and puts the focus on its close button',
            asked && emptied && drawerOpen && removeFocus?.part === 'close' && removeFocus.host === 'hyperion-mini-cart', JSON.stringify({ asked, emptied, drawerOpen, focus: removeFocus }));
        await failing.close();
        await stepCtx.close();
    }

    // ---- cart page on a phone: the sticky checkout bar
    {
        // Mobile emulation gives the layout the whole width (overlay scrollbars), like a real phone.
        const phoneCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        const phone = await phoneCtx.newPage();
        phone.on('pageerror', (e) => problems.push(`pageerror ${phone.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
        phone.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
        // Three lines: on a phone the summary card then starts below the first screen.
        for (const productPath of ['/joust-duffle-bag.html', '/fusion-backpack.html', '/affirm-water-bottle.html']) {
            await phone.goto(base + u(productPath), { waitUntil: 'networkidle' });
            await phone.click('#product_addtocart_form button[type="submit"]');
            await phone.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim().length > 0; }, null, { timeout: 25000 }).catch(() => {});
        }
        await phone.goto(base + '/checkout/cart/', { waitUntil: 'networkidle' });
        const barFacts = () => phone.evaluate(() => {
            const bar = document.querySelector('[data-hyperion-checkout-bar]');
            const card = document.querySelector('[data-hyperion-cart-totals]');
            const rect = bar?.getBoundingClientRect();
            const cardRect = card?.getBoundingClientRect();
            const state = (a) => (a ? { href: a.getAttribute('href') ?? '', disabled: a.getAttribute('aria-disabled') ?? '', describedBy: a.getAttribute('aria-describedby') ?? '', text: a.textContent.replace(/\s+/g, ' ').trim() } : null);
            const barLink = bar?.querySelector('[data-hyperion-checkout-bar-link]');
            const cardLink = card?.querySelector('[data-hyperion-checkout-link]');
            const linkRect = barLink?.getBoundingClientRect();
            const cardLinkRect = cardLink?.getBoundingClientRect();
            const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
            const root = document.documentElement;
            return {
                bars: document.querySelectorAll('[data-hyperion-checkout-bar]').length,
                position: bar ? getComputedStyle(bar).position : '',
                display: bar ? getComputedStyle(bar).display : '',
                visibility: bar ? getComputedStyle(bar).visibility : '',
                bodyPaddingEnd: Math.round(parseFloat(getComputedStyle(document.body).paddingBlockEnd) || 0),
                cardLinkTop: Math.round(cardLinkRect?.top ?? 0),
                rect: rect ? { top: Math.round(rect.top), bottom: Math.round(rect.bottom), left: Math.round(rect.left), width: Math.round(rect.width), height: Math.round(rect.height) } : null,
                screen: { width: Math.round(root.getBoundingClientRect().width), height: window.innerHeight },
                total: text(bar?.querySelector('[data-hyperion-checkout-bar-total]')),
                cardTotal: text(card?.querySelector('[data-total="grand_total"] dd')),
                barLink: state(barLink),
                cardLink: state(cardLink),
                linkOnScreen: !!linkRect && linkRect.width > 0 && linkRect.top >= 0 && linkRect.bottom <= window.innerHeight && linkRect.left >= 0 && linkRect.right <= root.getBoundingClientRect().width + 0.5,
                linkHeight: Math.round(linkRect?.height ?? 0),
                card: cardRect ? { top: Math.round(cardRect.top), bottom: Math.round(cardRect.bottom) } : null,
                cardLinkBottom: Math.round(cardLinkRect?.bottom ?? 0),
                siblings: !!bar && !!card && bar.parentElement === card.parentElement && bar.previousElementSibling === card,
                sideways: root.scrollWidth > Math.ceil(root.getBoundingClientRect().width),
            };
        });
        // The layout viewport of every stage: a phone page must never become wider than the screen.
        const widths = [];
        const sampleWidth = async (label) => widths.push({ label, ...(await horizontalOverflow(phone)) });
        await sampleWidth('load');
        const atLoad = await barFacts();
        check(
            'cart on a phone: one checkout bar, fixed to the bottom of the screen and shown while the checkout link of the summary card is further down',
            atLoad.bars === 1 && atLoad.position === 'fixed' && atLoad.display !== 'none' && atLoad.visibility === 'visible' && !!atLoad.rect && Math.abs(atLoad.rect.bottom - atLoad.screen.height) <= 1
                && atLoad.rect.height >= 56 && atLoad.rect.height <= 96 && !!atLoad.card && atLoad.cardLinkBottom > atLoad.screen.height && !atLoad.sideways,
            JSON.stringify({ rect: atLoad.rect, screen: atLoad.screen, card: atLoad.card, position: atLoad.position, visibility: atLoad.visibility, sideways: atLoad.sideways })
        );
        check(
            'cart on a phone: the page reserves the height of the bar at its end (body bottom padding equals the bar height)',
            !!atLoad.rect && Math.abs(atLoad.bodyPaddingEnd - atLoad.rect.height) <= 1,
            JSON.stringify({ padding: atLoad.bodyPaddingEnd, bar: atLoad.rect?.height })
        );
        check(
            'cart on a phone: the bar spans the page from edge to edge',
            !!atLoad.rect && atLoad.rect.left === 0 && Math.abs(atLoad.rect.width - atLoad.screen.width) <= 1,
            JSON.stringify({ left: atLoad.rect?.left, width: atLoad.rect?.width, page: atLoad.screen.width })
        );
        check(
            'cart on a phone: the bar shows the order total of the summary card and a checkout link of at least 44 px, fully on screen',
            atLoad.total !== '' && atLoad.total === atLoad.cardTotal && !!atLoad.barLink && atLoad.barLink.text !== '' && atLoad.barLink.text === atLoad.cardLink?.text && atLoad.linkOnScreen && atLoad.linkHeight >= 44,
            JSON.stringify({ total: atLoad.total, cardTotal: atLoad.cardTotal, link: atLoad.barLink, linkHeight: atLoad.linkHeight, onScreen: atLoad.linkOnScreen })
        );
        check(
            'cart on a phone: the bar link is in the state of the summary card link (target, disabled state, description)',
            !!atLoad.barLink && !!atLoad.cardLink && atLoad.barLink.href === atLoad.cardLink.href && atLoad.barLink.disabled === atLoad.cardLink.disabled && atLoad.barLink.describedBy === atLoad.cardLink.describedBy
                && (atLoad.barLink.href !== '' || atLoad.barLink.disabled === 'true'),
            JSON.stringify({ bar: atLoad.barLink, card: atLoad.cardLink })
        );
        // The reveal: the bar hides while the card's checkout link is on screen and shows again past it. It is
        // printed right after the card, from the same block.
        await phone.evaluate(() => document.querySelector('[data-hyperion-cart-totals] [data-hyperion-checkout-link]')?.scrollIntoView({ block: 'center' }));
        await phone.waitForTimeout(500);
        await sampleWidth('card link on screen');
        const linkShown = await barFacts();
        check(
            'cart on a phone: the bar hides (visibility hidden) while the checkout link of the summary card is on screen, and it is printed right after the card',
            linkShown.siblings && linkShown.visibility === 'hidden' && linkShown.cardLinkTop >= 0 && linkShown.cardLinkBottom <= linkShown.screen.height,
            JSON.stringify({ siblings: linkShown.siblings, visibility: linkShown.visibility, cardLink: [linkShown.cardLinkTop, linkShown.cardLinkBottom], screen: linkShown.screen })
        );
        await phone.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await phone.waitForTimeout(500);
        await sampleWidth('end of the page');
        const pastLink = await barFacts();
        if (pastLink.cardLinkBottom < 0) {
            check(
                'cart on a phone: the bar shows again once the checkout link of the summary card has scrolled above the screen',
                pastLink.visibility === 'visible' && !!pastLink.rect && Math.abs(pastLink.rect.bottom - pastLink.screen.height) <= 1,
                JSON.stringify({ visibility: pastLink.visibility, bar: pastLink.rect, cardLinkBottom: pastLink.cardLinkBottom })
            );
        } else {
            console.log(`SKIP  cart on a phone: the bar shows again past the checkout link  -- the page is too short to scroll the link above the screen (link bottom ${pastLink.cardLinkBottom})`);
        }
        // A quantity change swaps the card and the bar together.
        await phone.evaluate(() => window.scrollTo(0, 0));
        await Promise.all([
            phone.waitForResponse((r) => r.url().includes('/checkout/cart/updatePost'), { timeout: 30000 }),
            phone.locator('[data-hyperion-cart-item] [data-hyperion-qty-step="1"]').first().click(),
        ]);
        await phone.waitForTimeout(1200);
        await sampleWidth('after a quantity change');
        const afterChange = await barFacts();
        check(
            'cart on a phone: after a quantity change there is still one bar and it shows the new order total',
            afterChange.bars === 1 && afterChange.total !== '' && afterChange.total === afterChange.cardTotal && afterChange.total !== atLoad.total && !!afterChange.rect && Math.abs(afterChange.rect.bottom - afterChange.screen.height) <= 1,
            JSON.stringify({ bars: afterChange.bars, before: atLoad.total, after: afterChange.total, cardTotal: afterChange.cardTotal })
        );
        const wider = widths.filter((w) => !noSidewaysScroll(w, 390));
        check('cart on a phone: the page never scrolls sideways (layout viewport 390 px, scroll width equal to the client width) at load, around the summary card, at the end and after a quantity change',
            widths.length === 4 && wider.length === 0, JSON.stringify(wider.length ? wider : widths.map((w) => `${w.label} ${w.scrollWidth}/${w.clientWidth}/${w.innerWidth}`)));
        await phone.setViewportSize({ width: 1366, height: 800 });
        await phone.waitForTimeout(200);
        const wide = await barFacts();
        check('cart on a wide screen: the bar is not displayed, the summary card carries the link', wide.display === 'none' && !!wide.cardLink?.href, JSON.stringify({ display: wide.display, card: wide.cardLink }));
        await phoneCtx.close();
    }

    // ---- category landings
    for (const path of [u('/men.html'), u('/women.html'), u('/gear.html')]) {
        await page.goto(base + path, { waitUntil: 'networkidle' });
        const facts = await page.evaluate(() => ({
            hotSellers: document.body.innerHTML.split('Hot Sellers').length - 1,
            promo: document.querySelectorAll('.blocks-promo').length,
            coreNav: document.querySelectorAll('#narrow-by-list2, .block.filter').length,
            styledNav: document.querySelectorAll('[data-hyperion-category-nav]').length,
            leftMenu: document.querySelectorAll('.sidebar .categories-menu').length,
            leftMenuStyled: (() => { const a = document.querySelector('.sidebar .categories-menu .items .item a'); return a ? getComputedStyle(a).display === 'block' : true; })(),
        }));
        check(`${path}: landing content rendered once, sidebar styled`, facts.hotSellers === 1 && facts.promo === 1 && facts.coreNav === 0 && facts.styledNav === 1 && facts.leftMenuStyled, JSON.stringify(facts));
        // Full-bleed promo images must fill their card whether they are a bare <img>, a
        // Luma `<span class="image">` or the `<picture>` HyperionImage's rewriter wraps
        // them in once a WebP companion exists (the wrapper broke the child selectors
        // of _widgets.css).
        const promoImages = await page.evaluate(() => [...document.querySelectorAll('.blocks-promo .block-promo')].flatMap((card) => {
            const img = card.querySelector(':scope > img, :scope > picture > img, :scope > .image img');
            if (!img) return [];
            const c = card.getBoundingClientRect(); const i = img.getBoundingClientRect();
            return [{ picture: !!img.closest('picture'), fills: Math.abs(c.width - i.width) < 2 && Math.abs(c.height - i.height) < 2, card: `${Math.round(c.width)}x${Math.round(c.height)}`, img: `${Math.round(i.width)}x${Math.round(i.height)}` }];
        }));
        check(`${path}: every full-bleed promo image fills its card (${promoImages.length} images, ${promoImages.filter((p) => p.picture).length} in <picture>)`, promoImages.length > 0 && promoImages.every((p) => p.fills), JSON.stringify(promoImages.filter((p) => !p.fills)));
    }
    // ---- product tile images: the browser gets a file at least as wide as the tile is drawn.
    // `sizes` states the width of the image, and that width depends on the breakpoint, on a rail beside the
    // grid and on the list mode. A width stated too narrow makes the browser pick a narrow file and stretch
    // it (a 240 px file in a 356 px tile on a 1920 px screen). A file of 600 px, the widest tile image the
    // theme makes, is accepted where the tile needs more.
    for (const [width, dpr] of [[1024, 1], [1366, 1], [1920, 1], [1366, 2], [390, 2]]) {
        const tileCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 900 }, deviceScaleFactor: dpr });
        const tilePage = await tileCtx.newPage();
        for (const [name, target] of [['category grid', u('/women/tops-women.html')], ['category list', u('/women/tops-women.html') + '?product_list_mode=list'], ['search grid', '/catalogsearch/result/?q=jacket'], ['home widgets', '/']]) {
            await tilePage.goto(base + target, { waitUntil: 'load' });
            // The images below the first row are lazy: walk the page once so each one loads.
            await tilePage.evaluate(async () => {
                for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((resolve) => setTimeout(resolve, 100)); }
                window.scrollTo(0, 0);
            });
            await tilePage.waitForFunction(() => [...document.querySelectorAll('[data-tile-image]')].every((img) => img.complete), null, { timeout: 15000 }).catch(() => {});
            // An image that never arrived, is broken or takes no box cannot be judged: it is counted and named, not left out.
            const { printed, unjudged } = await tilePage.evaluate(() => {
                const images = [...document.querySelectorAll('[data-tile-image]')];
                const state = (img) => (!img.complete ? 'not loaded' : img.naturalWidth === 0 ? 'broken' : img.getBoundingClientRect().width === 0 ? 'no box' : '');
                return { printed: images.length, unjudged: images.filter((img) => state(img) !== '').map((img) => `${state(img)}: ${(img.currentSrc || img.src).split('/').pop()}`) };
            });
            const tiles = await tilePage.evaluate(async () => Promise.all([...document.querySelectorAll('[data-tile-image]')].filter((img) => img.naturalWidth > 0 && img.getBoundingClientRect().width > 0).map(async (img) => {
                // naturalWidth is density corrected for a candidate with a width descriptor: read the file's own pixels.
                const bitmap = await createImageBitmap(await (await fetch(img.currentSrc || img.src)).blob());
                const file = bitmap.width;
                const ratio = bitmap.width / bitmap.height;
                bitmap.close();
                // An image that covers a box taller than its own shape (the list mode) is scaled by the box height:
                // the width the file is drawn at is what it has to cover, not the width of the box that crops it.
                const box = img.getBoundingClientRect();
                const drawn = getComputedStyle(img).objectFit === 'cover' ? Math.max(box.width, box.height * ratio) : box.width;
                return { drawn: Math.round(drawn), need: Math.round(drawn * window.devicePixelRatio), file };
            })));
            const stretched = tiles.filter((tile) => tile.file < tile.need * 0.98 && tile.file < 600);
            check(`tile images at ${width} px, pixel ratio ${dpr} (${name}): every one loads and none is stretched from a narrower file (${tiles.length} of ${printed} images)`,
                printed > 0 && tiles.length === printed && stretched.length === 0,
                tiles.length !== printed ? `${printed - tiles.length} of ${printed} not judged: ${unjudged.slice(0, 3).join(', ')}` : stretched.length ? `${stretched.length} stretched, first: drawn ${stretched[0].drawn} px, needs ${stretched[0].need} px, file ${stretched[0].file} px` : `drawn ${tiles[0]?.drawn} px from ${tiles[0]?.file} px`);
        }
        await tileCtx.close();
    }
    // ---- icons: one inlined sprite per page, and every sprite reference of the page resolves to one of its symbols
    for (const [name, target] of [['home', '/'], ['category', u('/women/tops-women.html')], ['product', u('/joust-duffle-bag.html')], ['cart', '/checkout/cart/']]) {
        await page.goto(base + target, { waitUntil: 'networkidle' });
        const icons = await page.evaluate(() => {
            const refs = [...document.querySelectorAll('use')].map((el) => el.getAttribute('href') || el.getAttribute('xlink:href') || '').filter((href) => href.startsWith('#'));
            const missing = [...new Set(refs.filter((href) => document.getElementById(href.slice(1))?.localName !== 'symbol'))];
            const sprites = new Set([...document.querySelectorAll('symbol[id^="hi-"]')].map((symbol) => symbol.closest('svg'))).size;
            return { refs: refs.length, missing, sprites };
        });
        check(`icons (${name} page): one inlined sprite, and every icon reference of the page points to a symbol of it`, icons.refs > 0 && icons.sprites === 1 && icons.missing.length === 0, JSON.stringify(icons));
    }

    // ---- a toast raised while the quick add dialog is open: inside the dialog, above it, operable.
    // A refused add of the dialog itself raises no toast (the dialog's alert line reports it, `pw-mobile-ux`
    // checks that): the toast here is the page's error report of any other request, raised the way the page does.
    {
        const qaCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
        try {
            const qa = await qaCtx.newPage();
            watchProblems(qa);
            await qa.goto(base + u('/women/tops-women.html'), { waitUntil: 'networkidle' });
            const trigger = qa.locator('#hyperion-product-grid a[data-hyperion-quick-add]').first();
            if ((await trigger.count()) === 0) {
                check('toast over the quick add: the category tiles carry the quick add link', false);
            } else {
                const id = await trigger.getAttribute('data-hyperion-quick-add');
                await trigger.click();
                await qa.waitForFunction((pid) => !!document.querySelector(`#hyperion-quick-add [data-hyperion-quick-add-content="${pid}"] hyperion-swatches`)?.shadowRoot?.querySelector('[part="swatch-item"]'), id, { timeout: 20000 }).catch(() => {});
                await qa.evaluate(() => document.dispatchEvent(new CustomEvent('hyperion:notify', { detail: { tone: 'error', text: 'A request of the page failed.' } })));
                await qa.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim().length > 0; }, null, { timeout: 15000 }).catch(() => {});
                await qa.waitForTimeout(400);
                const over = await qa.evaluate(() => {
                    const dialog = document.getElementById('hyperion-quick-add');
                    const n = document.getElementById('hyperion-notification');
                    const target = n?.shadowRoot?.querySelector('button.close') ?? null;
                    const r = target?.getBoundingClientRect();
                    const hit = r && r.width > 0 ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
                    return {
                        dialogOpen: !!dialog?.open, visible: !!n && !n.hidden && !!r && r.width > 0, tone: n?.getAttribute('data-tone') ?? '',
                        inside: !!dialog && !!n && dialog.contains(n),
                        onToast: !!hit && !!n && (hit === n || n.contains(hit)), hit: hit ? hit.localName + (hit.id ? '#' + hit.id : '') : null,
                    };
                });
                check('toast over the quick add: a toast raised while the dialog is open moves into it and the hit test at its close button lands in the toast, not on the backdrop',
                    over.dialogOpen && over.visible && over.inside && over.onToast, JSON.stringify(over));
                // Playwright clicks only what receives the pointer at that point: the click itself is the proof.
                const clicked = await qa.locator('#hyperion-notification button.close').click({ timeout: 5000 }).then(() => true, () => false);
                await qa.waitForTimeout(300);
                const after = await qa.evaluate(() => ({ hidden: document.getElementById('hyperion-notification')?.hidden ?? null, dialogOpen: !!document.getElementById('hyperion-quick-add')?.open }));
                check('toast over the quick add: its close button is clicked through the open dialog, hides the toast and leaves the dialog open', clicked && after.hidden === true && after.dialogOpen, JSON.stringify({ clicked, ...after }));
                await qa.keyboard.press('Escape');
                await qa.waitForTimeout(400);
                const home = await qa.evaluate(() => {
                    const dialog = document.getElementById('hyperion-quick-add');
                    const n = document.getElementById('hyperion-notification');
                    return { dialogOpen: !!dialog?.open, inside: !!dialog && !!n && dialog.contains(n), toasts: document.querySelectorAll('#hyperion-notification').length };
                });
                check('toast over the quick add: once the dialog closes the toast is back outside it, still one on the page', !home.dialogOpen && !home.inside && home.toasts === 1, JSON.stringify(home));
            }
        } finally {
            await qaCtx.close();
        }
    }

    // ---- the first key typed right after opening the search lands in the field
    {
        const sp = await ctx.newPage();
        watchProblems(sp);
        // The opener and the first key in one task: a field focused a frame later would miss the key.
        const openAndType = (open) => sp.evaluate((how) => {
            if (how === 'toggle') document.querySelector('[data-hyperion-search-toggle]')?.click();
            else document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
            const field = document.querySelector('[data-hyperion-search-panel] input[type=search]');
            const focused = !!field && document.activeElement === field;
            document.execCommand('insertText', false, 'j');
            return { focused, value: field?.value ?? null };
        }, open);
        for (const [how, label] of [['toggle', 'the toggle click'], ['shortcut', 'Ctrl+K']]) {
            await sp.goto(base + '/', { waitUntil: 'networkidle' });
            const first = await openAndType(how);
            await sp.keyboard.type('acket');
            const typed = await sp.evaluate(() => document.querySelector('[data-hyperion-search-panel] input[type=search]')?.value ?? null);
            check(`search: a key typed in the same task as ${label} lands in the field, and the word arrives whole`,
                first.focused && first.value === 'j' && typed === 'jacket', JSON.stringify({ ...first, typed }));
        }
        await sp.close();
    }

    // ---- the sign-out page removes the recent searches and the recently viewed and compared products. The
    // storefront writes the first two lists itself (a results page landing, a product page view) and an
    // ordinary page keeps them; the compared list, written only by a compare request, is seeded here.
    // The page core shows after a sign-out (`logoutSuccess`) also answers a visitor without a session, so
    // no customer has to sign in: what the page removes depends on its markup only.
    {
        const soCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
        try {
            const so = await soCtx.newPage();
            watchProblems(so);
            const HISTORY_KEYS = ['hyperion_recent_searches', 'hyperion_recently_viewed'];
            const stored = () => so.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), HISTORY_KEYS);
            const bothStored = (keys) => keys.every((key) => (localStorage.getItem(key) ?? '').length > 2);
            await so.goto(base + '/catalogsearch/result/?q=jacket', { waitUntil: 'networkidle' });
            // The results page records the search from a chunk of its own: wait for it here, before leaving.
            await so.waitForFunction((key) => (localStorage.getItem(key) ?? '').includes('jacket'), HISTORY_KEYS[0], { timeout: 10000 })
                .catch(() => {});
            await so.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'networkidle' });
            await so.waitForFunction(bothStored, HISTORY_KEYS, { timeout: 10000 }).catch(() => {});
            const written = await stored();
            await so.goto(base + '/', { waitUntil: 'networkidle' });
            const kept = await stored();
            const keptBoth = HISTORY_KEYS.every((key) => kept[key] !== null && kept[key] === written[key]);
            check('sign-out: the storefront records the recent search and the viewed product, and an ordinary page keeps both lists',
                HISTORY_KEYS.every((key) => (written[key] ?? '').includes(key === 'hyperion_recent_searches' ? 'jacket' : '"id"')) && keptBoth,
                JSON.stringify({ written: Object.fromEntries(HISTORY_KEYS.map((key) => [key, (written[key] ?? 'null').slice(0, 60)])), keptBoth }));
            const COMPARED_KEY = 'hyperion_recently_compared';
            await so.evaluate((key) => localStorage.setItem(key, JSON.stringify({ seeded: [{ id: 1 }] })), COMPARED_KEY);
            const response = await so.goto(base + '/customer/account/logoutSuccess/', { waitUntil: 'networkidle' });
            const signedOut = await so.evaluate(() => !!document.querySelector('[data-hyperion-signed-out]'));
            const after = { ...await stored(), [COMPARED_KEY]: await so.evaluate((key) => localStorage.getItem(key), COMPARED_KEY) };
            const left = Object.keys(after).filter((key) => after[key] !== null);
            check('sign-out: the signed-out page removes the recent searches and the recently viewed and compared products',
                response?.status() === 200 && signedOut && left.length === 0,
                JSON.stringify({ status: response?.status(), signedOut, left }));
        } finally {
            await soCtx.close();
        }
    }

    // ---- store settings (with the install directory only)
    if (!slotDir) {
        console.log('SKIP  store settings: wish list, newsletter and contact off, search lengths, logo size, layered navigation counts, out of stock  -- no <slotDir> argument');
    } else {
        const watchPage = (p) => {
            p.on('pageerror', (e) => problems.push(`pageerror ${p.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
            p.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
        };
        const overridden = (paths) => sql(`select concat(scope, ':', scope_id, ' ', path) from core_config_data where scope <> 'default' and path in (${paths.map((p) => `'${p}'`).join(', ')})`);
        // ---- wish list, newsletter and contact off
        const FEATURES = ['wishlist/general/active', 'newsletter/general/active', 'contact/contact/enabled'];
        const featureOverrides = overridden(FEATURES);
        if (featureOverrides) console.log(`NOTE  store or website values win over the default scope for: ${featureOverrides.replace(/\n/g, ', ')}`);
        for (const configPath of FEATURES) runConfig.set(configPath, 0);
        flushCaches();
        const featureFacts = (p) => p.evaluate(() => {
            const paths = [...document.querySelectorAll('a[href]')].map((a) => { try { return new URL(a.href, location.href).pathname; } catch { return ''; } });
            return {
                wishlistLinks: paths.filter((p) => /\/wishlist(\/|$)/.test(p)).length,
                wishlistIcon: document.querySelectorAll('#hyperion-wishlist-count').length,
                subscribe: document.querySelectorAll('form[action*="newsletter/subscriber/new"], #newsletter-validate-detail').length,
                contactLinks: paths.filter((p) => /\/contact(\/index)?\/?$/.test(p)).length,
            };
        });
        const pagesOff = [['home', '/'], ['category', u('/gear/bags.html')], ['product', u('/joust-duffle-bag.html')]];
        for (const who of ['guest', 'customer']) {
            const featureCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
            const p = await featureCtx.newPage();
            watchPage(p);
            const visits = [...pagesOff];
            if (who === 'customer') {
                await p.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
                await p.fill('input[name="login[username]"]', 'roni_cost@example.com');
                await p.fill('input[name="login[password]"]', 'roni_cost3@example.com');
                await Promise.all([p.waitForURL(/customer\/account\/?(\?.*)?$/, { timeout: 20000 }).catch(() => {}), p.click('form[action*="loginPost"] button[type="submit"]')]);
                check('features off (customer): login as the sample customer', /customer\/account\/?(\?.*)?$/.test(p.url()), p.url().replace(base, ''));
                visits.push(['account', '/customer/account/']);
            }
            for (const [name, target] of visits) {
                await p.goto(base + target, { waitUntil: 'networkidle' });
                const facts = await featureFacts(p);
                check(`wish list off (${who}, ${name} page): no link to the wish list, no wish list icon`, facts.wishlistLinks === 0 && facts.wishlistIcon === 0, JSON.stringify(facts));
                check(`newsletter off (${who}, ${name} page): no subscribe form`, facts.subscribe === 0, JSON.stringify(facts));
                check(`contact off (${who}, ${name} page): no link to the contact page`, facts.contactLinks === 0, JSON.stringify(facts));
            }
            await featureCtx.close();
        }
        // The header with the wish list off: the action bar stays where it is when the header state arrives, and
        // the markup before the components upgrade has the footprint of the upgraded header.
        {
            const offCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
            // The marker makes the page ask for the header state, whose answer must not move the bar.
            await addSessionMarker(offCtx, base);
            const p = await offCtx.newPage();
            watchPage(p);
            const positions = () => p.evaluate(() => {
                const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
                return { compare: r('#hyperion-compare-count')?.x, account: r('hyperion-dropdown[placement="bottom-end"]')?.x, cart: r('hyperion-mini-cart')?.x, menu: r('hyperion-dropdown[placement="drawer"]')?.x };
            });
            const arriving = p.waitForResponse((r) => HEADER_STATE.test(r.url()), { timeout: 20000 }).catch(() => null);
            await p.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'domcontentloaded' });
            const early = await positions();
            const arrived = await arriving;
            await p.waitForTimeout(500);
            const late = await positions();
            const shifted = Object.keys(early).filter((k) => Math.abs((early[k] ?? 0) - (late[k] ?? 0)) > 0.5);
            check('wish list off (with a session marker): the header state arrives and the action bar does not move', arrived !== null && shifted.length === 0 && (await p.locator('#hyperion-wishlist-count').count()) === 0, JSON.stringify({ arrived: arrived !== null, early, late }));
            const offUpgraded = round(await p.evaluate(footprint));
            await offCtx.close();
            const offPlainCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 }, javaScriptEnabled: false });
            const plainPage = await offPlainCtx.newPage();
            await plainPage.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'load' });
            const offPlain = round(await plainPage.evaluate(footprint));
            await offPlainCtx.close();
            check('wish list off: same header footprint before the components upgrade (scripting off) and after', JSON.stringify(offUpgraded) === JSON.stringify(offPlain), JSON.stringify({ offUpgraded, offPlain }));
        }
        for (const configPath of FEATURES) runConfig.restore(configPath);

        // ---- search length limits on the header search fields: maxlength follows the store, minlength stays 2
        // (core runs two letter queries such as "XS" whatever its minimum query length says).
        runConfig.set('catalog/search/min_query_length', 4);
        runConfig.set('catalog/search/max_query_length', 60);
        flushCaches();
        {
            const p = await ctx.newPage();
            watchPage(p);
            await p.goto(base + '/', { waitUntil: 'networkidle' });
            const fields = await p.evaluate(() => [...document.querySelectorAll('input[name="q"]')].filter((el) => !el.closest('#maincontent')).map((el) => ({ id: el.id, min: el.getAttribute('minlength'), max: el.getAttribute('maxlength') })));
            check('header search: every search field carries maxlength from the search settings (60) and keeps minlength 2 with a minimum query length of 4', fields.length > 0 && fields.every((f) => f.min === '2' && f.max === '60'), JSON.stringify(fields));
            await p.close();
        }
        runConfig.restore('catalog/search/min_query_length');
        runConfig.restore('catalog/search/max_query_length');

        // ---- logo size settings: an uploaded logo of the run (core reads it under media/logo/)
        const logoSource = compose('php-fpm', 'cd /var/www/html/pub/media && ls wysiwyg/home/home-main.jpg catalog/product/placeholder/*.jpg 2> /dev/null | head -1', 'www-data').trim();
        if (!logoSource) {
            console.log('SKIP  logo size: no image in the media directory to use as a logo');
        } else {
            const removeLogo = () => compose('php-fpm', 'rm -rf /var/www/html/pub/media/logo/hyperion-e2e', 'www-data');
            const logoRegistered = runConfig.onAbort('logo image of the run removed', removeLogo);
            try {
                compose('php-fpm', `cd /var/www/html/pub/media && mkdir -p logo/hyperion-e2e && cp ${JSON.stringify(logoSource)} logo/hyperion-e2e/logo.jpg`, 'www-data');
                runConfig.set('design/header/logo_src', 'hyperion-e2e/logo.jpg');
                const logoSize = async () => {
                    const p = await ctx.newPage();
                    await p.goto(base + '/', { waitUntil: 'networkidle' });
                    const sizes = await p.evaluate(() => {
                        const size = (img) => (img ? `${img.getAttribute('width')}x${img.getAttribute('height')}` : '');
                        return { header: size(document.querySelector('header img[src*="/logo/"]')), footer: size(document.querySelector('#hyperion-footer img[src*="/logo/"], footer img[src*="/logo/"]')) };
                    });
                    await p.close();
                    return sizes;
                };
                runConfig.set('design/header/logo_width', null);
                runConfig.set('design/header/logo_height', null);
                flushCaches();
                const fallback = await logoSize();
                check('logo: without size settings the header and footer logo are 140 x 40', fallback.header === '140x40' && (fallback.footer === '' || fallback.footer === '140x40'), JSON.stringify(fallback));
                // The settings give the aspect ratio; the logo is drawn 40 px high, so 300 x 60 becomes 200 x 40.
                runConfig.set('design/header/logo_width', 300);
                runConfig.set('design/header/logo_height', 60);
                flushCaches();
                const sized = await logoSize();
                check('logo: the header and footer logo follow the ratio of the logo settings at the drawn height (300 x 60 drawn 200 x 40)', sized.header === '200x40' && (sized.footer === '' || sized.footer === '200x40'), JSON.stringify(sized));
            } finally {
                // The image goes even when a restore throws (the run-config restores the settings again at the end).
                try {
                    for (const configPath of ['design/header/logo_src', 'design/header/logo_width', 'design/header/logo_height']) runConfig.restore(configPath);
                } finally {
                    removeLogo();
                    logoRegistered();
                }
            }
        }

        // ---- layered navigation counts
        {
            const counts = async () => {
                const p = await ctx.newPage();
                await p.goto(base + u('/women/tops-women.html'), { waitUntil: 'networkidle' });
                const found = await p.evaluate(() => {
                    const nav = document.querySelector('#hyperion-layered-nav');
                    const links = [...(nav?.querySelectorAll('a') ?? [])];
                    // A count is a span of digits of its own (with or without parentheses) inside the option link.
                    const counted = (a) => [...a.querySelectorAll('span')].some((span) => span.children.length === 0 && /^\(?\d+\)?$/.test(span.textContent.trim()));
                    return { links: links.length, withCount: links.filter(counted).length };
                });
                await p.close();
                return found;
            };
            runConfig.set('catalog/layered_navigation/display_product_count', 1);
            flushCaches();
            const shown = await counts();
            runConfig.set('catalog/layered_navigation/display_product_count', 0);
            flushCaches();
            const hidden = await counts();
            check('layered navigation: the option counts follow the product count setting (shown on 1, none on 0)', shown.withCount > 0 && hidden.links > 0 && hidden.withCount === 0, JSON.stringify({ shown, hidden }));
            runConfig.restore('catalog/layered_navigation/display_product_count');
        }

        // ---- the vary cookie with memorized toolbar settings: a sort change sets it once, the next pages keep it,
        // and the session requests of the header, the cart add and the drawer never send a value of their own (a
        // private answer may renew the value its request carried, never send another one)
        runConfig.set('catalog/frontend/remember_pagination', 1);
        try {
            flushCaches();
            const varyCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 800 } });
            try {
                const p = await varyCtx.newPage();
                watchPage(p);
                const varyCookie = async () => (await varyCtx.cookies(base)).find((c) => c.name === 'X-Magento-Vary')?.value ?? '';
                const SESSION_REQUESTS = { 'header state': HEADER_STATE, 'cart add': /\/checkout\/cart\/add(\/|\?|$)/, 'drawer fragment': /\/hyperion\/minicart\/fragment(\/|\?|$)/ };
                const seen = new Set();
                // The header reads are asynchronous: each answer is judged in a promise awaited before the check.
                const judged = [];
                p.on('response', (r) => {
                    for (const [label, pattern] of Object.entries(SESSION_REQUESTS)) {
                        if (!pattern.test(r.url())) continue;
                        seen.add(label);
                        judged.push(Promise.all([varyCookieSet(r), varyCookieSent(r)])
                            .then(([set, sent]) => (set === null || set === sent ? null : `${label} ${r.url().replace(base, '').slice(0, 80)}: sent ${sent || '(none)'}, set ${set}`))
                            .catch((e) => `${label}: headers unreadable (${String(e?.message ?? e).split('\n')[0]})`));
                    }
                });
                await p.goto(base + u('/women/tops-women.html'), { waitUntil: 'networkidle' });
                const sort = p.locator('select[name="product_list_order"]:visible').first();
                await Promise.all([p.waitForResponse((r) => /hyperion\/category\/filter/.test(r.url()), { timeout: 30000 }).catch(() => null), sort.selectOption('name')]);
                await p.waitForTimeout(800);
                const afterSort = await varyCookie();
                const views = [];
                for (const target of [u('/men/tops-men.html'), u('/gear/bags.html'), u('/joust-duffle-bag.html')]) {
                    await p.goto(base + target, { waitUntil: 'networkidle' });
                    views.push(await varyCookie());
                }
                check('vary (memorized toolbar on): a sort change sets the vary cookie once and the next three page views keep its value',
                    afterSort !== '' && views.every((v) => v === afterSort), JSON.stringify({ afterSort, views }));
                await Promise.all([p.waitForResponse((r) => SESSION_REQUESTS['cart add'].test(r.url()), { timeout: 30000 }).catch(() => null), p.click('#product_addtocart_form button[type="submit"]')]);
                await p.waitForTimeout(800);
                await Promise.all([p.waitForResponse((r) => SESSION_REQUESTS['drawer fragment'].test(r.url()), { timeout: 20000 }).catch(() => null), p.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel())]);
                await p.waitForTimeout(500);
                await p.goto(base + '/', { waitUntil: 'networkidle' });
                const writers = (await Promise.all(judged)).filter(Boolean);
                check('vary: the header state, the cart add and the mini-cart fragment answers never set a vary value other than the one their request carried',
                    writers.length === 0 && Object.keys(SESSION_REQUESTS).every((label) => seen.has(label)), JSON.stringify({ seen: [...seen], writers }));
            } finally {
                await varyCtx.close();
            }
        } finally {
            runConfig.restore('catalog/frontend/remember_pagination');
            flushCaches();
        }

        // ---- one visible "Out of stock" on an out of stock product page
        const stockSku = '24-UG07';
        execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', path.join(FIXTURE_DIR, 'stock-zero-fixture.php'), 'php-fpm:/tmp/stock-zero-fixture.php']);
        // The copy belongs to the user that ran `docker compose cp`, so the
        // file is removed as root: www-data may not delete it from /tmp.
        const restoreStock = () => {
            console.log(compose('php-fpm', `cd /var/www/html && php /tmp/stock-zero-fixture.php /var/www/html --remove ${stockSku}`, 'www-data').trim());
            compose('php-fpm', 'rm -f /tmp/stock-zero-fixture.php');
        };
        const stockRegistered = runConfig.onAbort(`stock of ${stockSku} put back`, restoreStock);
        try {
            console.log(compose('php-fpm', `cd /var/www/html && php /tmp/stock-zero-fixture.php /var/www/html --apply ${stockSku}`, 'www-data').trim());
            flushCaches();
            const stockPath = sql(`select u.request_path from url_rewrite u join catalog_product_entity e on e.entity_id = u.entity_id where u.entity_type = 'product' and e.sku = '${stockSku}' and u.redirect_type = 0 and u.metadata is null order by u.store_id limit 1`);
            const p = await ctx.newPage();
            watchPage(p);
            const response = await p.goto(`${base}/${stockPath}`, { waitUntil: 'networkidle' });
            const messages = await p.evaluate(() => {
                const walker = document.createTreeWalker(document.querySelector('#maincontent') ?? document.body, NodeFilter.SHOW_TEXT);
                const found = [];
                for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                    if (!/^\s*out of stock\s*$/i.test(node.textContent)) continue;
                    const el = node.parentElement;
                    const r = el.getBoundingClientRect();
                    const style = getComputedStyle(el);
                    if (r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && !el.closest('.sr-only')) found.push(el.localName);
                }
                return found;
            });
            check('out of stock product page: one visible "Out of stock" message', response?.status() === 200 && messages.length === 1, JSON.stringify({ status: response?.status(), path: stockPath, messages }));
            await p.close();
        } finally {
            restoreStock();
            stockRegistered();
        }
    }
    check('no page errors / HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
} finally {
    await browser.close();
    if (runConfig) {
        const notRestored = runConfig.restoreAll();
        if (notRestored.length) check('restore: settings of the run put back', false, notRestored.join(', '));
        flushCaches();
    }
}
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed: failed.map((f) => f.name) }, null, 2));
process.exit(failed.length ? 1 : 0);
