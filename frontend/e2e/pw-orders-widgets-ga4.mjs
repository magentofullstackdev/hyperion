// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the order view completeness, the wishlist / compare sidebars,
// the recently viewed / compared widgets, GA4 + Google Ads, the Google Tag
// Manager container mode and Consent Mode:
//   node e2e/pw-orders-widgets-ga4.mjs https://shop.example <slotDir> [--only=<part,...>]
//
// Parts (default: all, in this order):
//   journeys   direct mode: the order, widget and sidebar journeys, plus the
//              events of the Google tag (config entry, load timing, select_item,
//              add_to_cart variants and quantity, remove_from_cart on the cart
//              page and in the mini-cart, view_cart, search, add_to_wishlist,
//              add_shipping_info, add_payment_info, sign_up, login)
//   container  hyperion/gtm/* on with a custom script origin: mount attributes,
//              data layer shapes, the gtm.js request, one purchase, the CSP header
//   consent    web/cookie/cookie_restriction on: Consent Mode basic (no choice,
//              Decline, Allow Cookies), advanced, off, then the restriction off
//   policy     the container on and csp/mode/storefront/report_only off: on the home,
//              category, product, cart and checkout pages, with nobody touching
//              the page, nothing reaches Google before the idle path, the enforced
//              policy reports no violation and the container script carries the
//              nonce of a page that has one; with the cookie restriction on,
//              nothing reaches Google before the notice is answered
//   redirect   checkout/cart/redirect_to_cart on: add_to_cart reaches the cart
//              page once through the header state answer, guest and customer
//   map        a product whose price the page hides (e2e/fixtures/sprint1-fixtures.php)
//              gives view_item and view_item_list without the price
//
// Every browser context answers the requests to Google's hosts and to the
// custom origin itself (an empty script, logged): no run sends anything to
// Google. Turns on bank transfer with instructions, the purchase order method,
// a check payee and GA4 / Ads test ids, creates the CMS page
// /hyperion-history-check (e2e/fixtures/sprint3-fixtures.php); every setting
// goes through the snapshot of e2e/lib/run-config.mjs and is put back at the
// end, also after an interruption. Places a guest order with a purchase order
// number, a customer order and a guest order in container mode. Registers
// throwaway customers (time stamped addresses); the sample customer's cart and
// wish list end as the run found them. The customer login and the registration
// need the customer_login and customer_create reCAPTCHA types cleared for the
// run (see docs/development.md). Exit code 1 on any failure; SKIP lines are
// not counted as passed.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import { makeConfigSnapshot } from './lib/config-snapshot.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});

const PARTS = ['journeys', 'container', 'consent', 'policy', 'redirect', 'map'];
const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const onlyFlag = process.argv.slice(2).find((a) => a.startsWith('--only='));
const base = (positional[0] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> <slotDir> [--only=' + PARTS.join(',') + ']');
    process.exit(2);
}
const selected = onlyFlag ? onlyFlag.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean) : PARTS;
const unknownParts = selected.filter((p) => !PARTS.includes(p));
if (unknownParts.length || !selected.length) {
    console.error(`unknown part(s): ${unknownParts.join(', ') || '(none given)'}; parts: ${PARTS.join(', ')}`);
    process.exit(2);
}
const want = (part) => selected.includes(part);
const u = makeUrl(await resolveUrlSuffix(base));
const baseHost = new URL(base).host;
const slotDir = path.resolve(positional[1] || '.');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, 'fixtures', 'sprint3-fixtures.php');
const MAP_FIXTURES = path.join(HERE, 'fixtures', 'sprint1-fixtures.php');
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };
const INSTRUCTIONS = 'Wire the amount to IBAN IT60X0542811101000000123456 within 3 days.';
const PAYEE = 'Hyperion E2E Store';
const RUN = Date.now();
const PO_NUMBER = `HYP-PO-${RUN}`;
const MEASUREMENT_ID = 'G-TEST12345';
const CONTAINER = { id: 'GTM-TEST123', origin: 'https://gtm.hyperion-e2e.test' };
const PRODUCT = u('/joust-duffle-bag.html');
const BAGS = u('/gear/bags.html');
const FRAGMENT = /\/hyperion\/(category\/filter|catalog\/search)/;

const results = [];
const skipped = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail: String(detail).slice(0, 220) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 220) : ''}`);
};
// A check that could not run: printed with the reason, never counted as passed.
const skip = (name, reason) => {
    skipped.push({ name, reason });
    console.log(`SKIP  ${name}  -- ${reason}`);
};
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
function compose(service, cmd, user) {
    const userArgs = user ? ['-u', user] : [];
    return execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...userArgs, service, 'bash', '-c', cmd], { encoding: 'utf8' });
}
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const fixtures = (args) => compose('php-fpm', `cd /var/www/html && php /tmp/sprint3-fixtures.php /var/www/html ${args}`, 'www-data').trim();
const flush = () => magento('cache:flush');
const runConfig = makeRunConfig(sql, flush);

// The settings of the whole run; a part that changes one of them puts it back to this value.
const BASE_CONFIG = {
    'payment/banktransfer/active': '1',
    'payment/banktransfer/instructions': INSTRUCTIONS,
    'payment/purchaseorder/active': '1',
    'payment/checkmo/payable_to': PAYEE,
    'google/gtag/analytics4/active': '1',
    'google/gtag/analytics4/measurement_id': MEASUREMENT_ID,
    'google/gtag/adwords/active': '1',
    'google/gtag/adwords/conversion_id': 'AW-TEST123',
    'google/gtag/adwords/conversion_label': 'hyperion-e2e',
    'web/cookie/cookie_restriction': '0',
    'hyperion/gtm/enabled': '0',
    'hyperion/gtm/load_policy': 'interaction',
    'hyperion/gtm/consent_mode': 'basic',
    'checkout/cart/redirect_to_cart': '0',
    'hyperion/catalog/add_to_cart_from_listing': '1',
};
const PART_PATHS = ['hyperion/gtm/container_id', 'hyperion/gtm/script_origin'];
const applySettings = (values) => {
    for (const [configPath, value] of Object.entries(values)) runConfig.set(configPath, value);
    flush();
};
// Puts the settings a part changed back: to the run's value, or as the run found them.
const putBack = (paths) => {
    try {
        for (const configPath of paths) {
            if (Object.hasOwn(BASE_CONFIG, configPath)) runConfig.set(configPath, BASE_CONFIG[configPath]);
            else runConfig.restore(configPath);
        }
        flush();
    } catch (e) {
        check(`restore: ${paths.join(', ')} put back after the part`, false, firstLine(e));
    }
};

// ------------------------------------------------------------ Google route
// Google's hosts and the custom origin are answered by the script: an empty script, logged with time and address.
const GOOGLE_HOSTS = /^https?:\/\/(?:[^/]+\.)?(?:googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net)(?::\d+)?(?:[/?]|$)/i;
const GOOGLE_COM = /^https?:\/\/(?:www\.)?google\.com\/(?:ccm|pagead|ads)(?:[/?]|$)/i;
const routed = (url) => GOOGLE_HOSTS.test(url) || GOOGLE_COM.test(url) || url.startsWith(CONTAINER.origin + '/');
const GTAG_SCRIPT = /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?/;
const CONTAINER_SCRIPT = /^https:\/\/gtm\.hyperion-e2e\.test\/gtm\.js\?/;
const CONTAINER_URL = `${CONTAINER.origin}/gtm.js?id=${CONTAINER.id}`;
const EXPECTED_REQUESTS = [
    /^https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=(?:G-TEST12345|AW-TEST123)$/,
    /^https:\/\/gtm\.hyperion-e2e\.test\/gtm\.js\?id=GTM-TEST123$/,
];
const googleLog = [];
const externalHosts = new Set();

// ------------------------------------------------------------ data layer reader
// ONE reader for both shapes: an entry pushed through gtag() is an `arguments` object, the container mode pushes
// plain objects. Runs in the page (serialized with toString), so it uses nothing from this module.
function gtagEntry(raw, index) {
    const plain = (value) => {
        try {
            return value === undefined ? null : JSON.parse(JSON.stringify(value));
        } catch (_e) {
            return null;
        }
    };
    const isArgs = raw !== null && typeof raw === 'object' && (Object.prototype.toString.call(raw) === '[object Arguments]' || Array.isArray(raw));
    if (isArgs) {
        const args = Array.from(raw);
        const command = String(args[0] ?? '');
        if (command === 'event') return { kind: 'gtag', command, name: String(args[1] ?? ''), payload: plain(args[2]), index, argc: args.length };
        return { kind: 'gtag', command, name: command, arg: plain(args[1]), payload: plain(args[2]), index, argc: args.length };
    }
    if (raw !== null && typeof raw === 'object') {
        const keys = Object.keys(raw);
        const name = typeof raw.event === 'string' ? raw.event : null;
        let payload;
        if ('ecommerce' in raw) {
            payload = plain(raw.ecommerce);
        } else {
            const rest = {};
            for (const key of keys) if (key !== 'event') rest[key] = raw[key];
            payload = plain(rest);
        }
        return { kind: 'object', command: null, name, payload, index, keys, ecommerceReset: keys.length === 1 && keys[0] === 'ecommerce' && raw.ecommerce === null };
    }
    return { kind: 'other', command: null, name: null, payload: null, index };
}
// The recorder: every data layer entry of every document of the tab, kept in sessionStorage so that a check can
// read the entries of a page after it navigated away; plus the first engagement events and the time the Google
// tag script was injected. Top frame and http(s) documents only (a payment frame or about:blank denies storage).
function gtagRecorder(readEntry) {
    if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
    const KEY = 'hyperion-e2e-gtag';
    const doc = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const where = location.pathname + location.search;
    const probe = { doc, path: where, engaged: [], browserMoves: 0, scriptAt: null, scriptSrc: '', scriptNonce: '', violations: [] };
    window.__hyperionGtagProbe = probe;
    const store = (record) => {
        try {
            const list = JSON.parse(sessionStorage.getItem(KEY) || '[]');
            list.push(record);
            sessionStorage.setItem(KEY, JSON.stringify(list.slice(-600)));
        } catch (_e) {
            // storage denied: the live data layer is still readable
        }
    };
    const layer = (window.dataLayer = window.dataLayer || []);
    const push = layer.push;
    layer.push = function (...items) {
        const start = this.length;
        items.forEach((item, k) => {
            store({
                ...readEntry(item, start + k),
                doc,
                path: where,
                t: Math.round(performance.now()),
                scriptPresent: !!document.querySelector('script[data-hyperion-gtag-script]'),
            });
        });
        return push.apply(this, items);
    };
    for (const type of ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel', 'scroll', 'focusin']) {
        window.addEventListener(type, (event) => {
            // The browser reports the resting pointer to a new page as a move of zero distance: nobody made it.
            if (type === 'pointermove' && event.isTrusted && event.movementX === 0 && event.movementY === 0) {
                probe.browserMoves += 1;
                return;
            }
            if (probe.engaged.length < 20) probe.engaged.push(`${type}@${Math.round(performance.now())}`);
        }, { capture: true, passive: true });
    }
    document.addEventListener('securitypolicyviolation', (event) => {
        if (probe.violations.length < 20) probe.violations.push(`${event.effectiveDirective} ${event.blockedURI || 'inline'} (${event.disposition})`);
    });
    new MutationObserver(() => {
        if (probe.scriptAt !== null) return;
        const script = document.querySelector('script[data-hyperion-gtag-script]');
        if (script) {
            probe.scriptAt = Math.round(performance.now());
            probe.scriptSrc = script.src;
            probe.scriptNonce = script.nonce || script.getAttribute('nonce') || '';
        }
    }).observe(document, { childList: true, subtree: true });
}
const RECORDER = `(${gtagRecorder.toString()})(${gtagEntry.toString()});`;
const READ_LAYER = `(() => { const readEntry = ${gtagEntry.toString()}; return (Array.isArray(window.dataLayer) ? window.dataLayer : []).map((raw, index) => readEntry(raw, index)); })()`;
/** The live data layer of the current document, every entry through the reader. */
const layer = (page) => page.evaluate(READ_LAYER).catch(() => []);
/** Every entry the recorder kept for the tab (all documents, oldest first). */
const recorded = (page) => page.evaluate(() => {
    try {
        return JSON.parse(sessionStorage.getItem('hyperion-e2e-gtag') || '[]');
    } catch (_e) {
        return [];
    }
}).catch(() => []);
/** The recorder's probe of the current document, with its load end (relative and epoch). */
const probeState = (page) => page.evaluate(() => ({
    ...(window.__hyperionGtagProbe || {}),
    loadEnd: Math.round(performance.getEntriesByType('navigation')[0]?.loadEventEnd ?? 0),
    loadEpoch: performance.timing.loadEventEnd,
    pageNonce: ((stamped) => (stamped ? stamped.nonce || stamped.getAttribute('nonce') || '' : ''))(document.querySelector('script[nonce]:not([data-hyperion-gtag-script])')),
})).catch(() => ({}));
const isEvent = (e) => (e.kind === 'gtag' ? e.command === 'event' : e.kind === 'object' && typeof e.name === 'string' && !e.name.startsWith('gtm.'));
const named = (entries, name) => entries.filter((e) => isEvent(e) && e.name === name);
const stable = (value) => JSON.stringify(value, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v));
const sameJson = (a, b) => stable(a) === stable(b);
const brief = (entries) => entries.map((e) => `${e.kind === 'gtag' ? e.command : 'obj'}:${e.name}${e.arg !== undefined && e.kind === 'gtag' && e.command !== 'event' ? '(' + JSON.stringify(e.arg).slice(0, 30) + ')' : ''}`).join(' ').slice(0, 200);
// Kept for the existing checks: the events of the page as [name, payload].
const dataLayerEvents = async (page) => (await layer(page)).filter(isEvent).map((e) => [e.name, e.payload]);

/** Polls `fn` until it returns a truthy value or the time is up; resolves the value or null. */
async function poll(fn, timeout, interval = 100) {
    const end = Date.now() + timeout;
    for (;;) {
        let value;
        try {
            value = await fn();
        } catch (_e) {
            value = null;
        }
        if (value) return value;
        if (Date.now() >= end) return null;
        await new Promise((resolve) => setTimeout(resolve, interval));
    }
}
/** Polls the live data layer until it holds `n` events of that name; resolves them (fewer when the time ran out). */
const pollEvents = async (page, name, n, timeout) => (await poll(async () => {
    const found = named(await layer(page), name);
    return found.length >= n ? found : null;
}, timeout)) ?? named(await layer(page), name);
/** The same on the recorder (every document of the tab). */
const pollRecorded = async (page, name, n, timeout) => (await poll(async () => {
    const found = named(await recorded(page), name);
    return found.length >= n ? found : null;
}, timeout)) ?? named(await recorded(page), name);
/** A "nothing more happens for N ms" wait: the only waits by the clock, named so where they are used. */
const quiet = (page, ms) => page.waitForTimeout(ms);
/** Resolves once htmx has no request, swap or settle in progress and two frames ran. */
const settled = async (page) => {
    await page.waitForFunction(() => !document.querySelector('.htmx-request, .htmx-swapping, .htmx-settling'), null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))).catch(() => {});
};
/** The first logged Google or custom origin request of the journey whose address matches; null after the timeout. */
const waitRoute = (j, re, timeout) => poll(() => j.google.find((e) => re.test(e.url)) || null, timeout);
/** Waits for a header state answer after `mark` (the count of answers before), then for its swap. */
const headerStateAfter = async (j, mark, timeout = 15000) => {
    const answer = await poll(() => j.headerStates.length > mark, timeout);
    await settled(j.page);
    return !!answer;
};
/** Waits until no REST request of the checkout has been in flight for 800 ms (20 s at most). */
const restSettled = async (j) => {
    let quietSince = Date.now();
    const end = Date.now() + 20000;
    while (Date.now() < end) {
        if (j.pendingRest.size > 0) quietSince = Date.now();
        else if (Date.now() - quietSince >= 800) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
};
/**
 * A real click (pointer move, pointerdown, pointerup) on a point of the page that is no control, no link and not
 * the cookie notice. Resolves the point and the time of the click, or null when no such point was found.
 */
async function engage(page) {
    const point = await page.evaluate(() => {
        const avoid = 'a, button, input, select, textarea, label, summary, details, dialog, iframe, [contenteditable], [tabindex], [hx-get], [hx-post], '
            + '[role="button"], [role="link"], [role="tab"], [role="option"], [role="menuitem"], [role="switch"], [role="checkbox"], [role="radio"], '
            + '[data-hyperion-cookie-notice], hyperion-mini-cart';
        const ys = [0.45, 0.3, 0.6, 0.2].map((f) => Math.round(window.innerHeight * f));
        const xs = [4, 12, window.innerWidth - 24, Math.round(window.innerWidth / 2)];
        for (const y of ys) {
            for (const x of xs) {
                const el = document.elementFromPoint(x, y);
                if (el && !el.closest(avoid)) return { x, y, tag: el.localName };
            }
        }
        return null;
    }).catch(() => null);
    if (!point) return null;
    const at = Date.now();
    await page.mouse.click(point.x, point.y);
    return { ...point, at };
}

// ------------------------------------------------------------ browser and journeys
const browser = await chromium.launch({ headless: true, ...launchOptions() });
let blockJourneys = null;
async function newJourney(label = 'journey', options = {}) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 1000 }, ...(options.storageState ? { storageState: options.storageState } : {}) });
    const j = { label, ctx, page: null, problems: [], google: [], headerStates: [], documents: [], pendingRest: new Set() };
    await ctx.route((url) => routed(url.href), async (route) => {
        const entry = { t: Date.now(), url: route.request().url(), journey: label };
        googleLog.push(entry);
        j.google.push(entry);
        await route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }).catch(() => {});
    });
    await ctx.addInitScript({ content: RECORDER });
    ctx.on('request', (r) => {
        try {
            const url = r.url();
            if (/\/rest\//.test(url)) j.pendingRest.add(r);
            if (/^https?:/.test(url) && !routed(url) && new URL(url).host !== baseHost) externalHosts.add(new URL(url).host);
        } catch (_e) {
            // a request without a parsable address is not one of ours
        }
    });
    ctx.on('requestfinished', (r) => j.pendingRest.delete(r));
    ctx.on('requestfailed', (r) => j.pendingRest.delete(r));
    ctx.on('response', (r) => {
        try {
            if (r.url().includes('/hyperion/header/state')) {
                j.headerStates.push({ t: Date.now(), url: r.url(), status: r.status(), body: r.text().catch(() => '') });
            } else if (r.request().isNavigationRequest() && r.request().resourceType() === 'document') {
                j.documents.push({ t: Date.now(), url: r.url(), status: r.status(), body: r.text().catch(() => '') });
            }
        } catch (_e) {
            // a response of a closed page
        }
    });
    const page = await ctx.newPage();
    j.page = page;
    page.on('pageerror', (e) => j.problems.push(`pageerror ${page.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
    page.on('response', (r) => { if (r.status() >= 500) j.problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
    blockJourneys?.push(j);
    return j;
}
/** Runs one block of checks; a throw is a failed check of the block, and its contexts are closed either way. */
async function block(label, fn) {
    const opened = [];
    blockJourneys = opened;
    try {
        await fn();
    } catch (e) {
        check(`${label}: completed`, false, firstLine(e));
    } finally {
        blockJourneys = null;
        for (const j of opened) await j.ctx.close().catch(() => {});
    }
}
async function toast(page) {
    await page.waitForFunction(() => { const n = document.querySelector('#hyperion-notification'); return n && !n.hidden && n.innerText.trim().length > 0; }, null, { timeout: 25000 }).catch(() => {});
    return page.evaluate(() => { const n = document.querySelector('#hyperion-notification'); return n ? { tone: n.getAttribute('data-tone'), text: n.innerText.trim().replace(/\s+/g, ' ').slice(0, 140) } : null; });
}
async function login(page, account = CUSTOMER) {
    await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
    await page.fill('#email', account.email);
    await page.fill('#pass', account.password);
    await page.click('#login-form button[type="submit"]');
    await page.waitForURL((u) => !u.toString().includes('/login'), { timeout: 30000 }).catch(() => {});
    return !page.url().includes('/login');
}
/** Registers a throwaway customer through the storefront form; resolves whether the visitor is signed in after it. */
async function registerCustomer(page, customer) {
    await page.goto(base + '/customer/account/create/', { waitUntil: 'networkidle' });
    const form = page.locator('form:has(input[name="password_confirmation"])');
    await form.locator('input[name="firstname"]').fill('Ada');
    await form.locator('input[name="lastname"]').fill('Events');
    await form.locator('input[name="email"]').fill(customer.email);
    if (await form.locator('input[name="telephone"]').count() > 0) {
        await form.locator('input[name="telephone"]').fill('5550100');
        await form.locator('input[name="street[0]"]').fill('1 Events Street');
        await form.locator('select[name="country_id"]').selectOption('US');
        await form.locator('select[name="region_id"]').selectOption({ label: 'Michigan' });
        await form.locator('input[name="city"]').fill('Calder');
        await form.locator('input[name="postcode"]').fill('49628');
    }
    await form.locator('input[name="password"]').fill(customer.password);
    await form.locator('input[name="password_confirmation"]').fill(customer.password);
    await Promise.all([page.waitForURL(/customer\/account\/(index\/)?$/, { timeout: 45000 }).catch(() => {}), form.locator('button[type="submit"]').first().click()]);
    await page.waitForLoadState('load').catch(() => {});
    return /customer\/account\/(index\/)?$/.test(new URL(page.url()).pathname);
}
// The throwaway customer of the run: registered on first use, its session reused by the later contexts.
const newCustomer = { email: `hyperion.ga4.${RUN}@example.com`, password: `Ga4-${RUN}-events`, state: null, tried: false };
async function ensureCustomer() {
    if (newCustomer.state || newCustomer.tried) return newCustomer.state;
    newCustomer.tried = true;
    const j = await newJourney('customer registration');
    try {
        if (await registerCustomer(j.page, newCustomer)) newCustomer.state = await j.ctx.storageState();
    } catch (e) {
        console.log(`NOTE  the throwaway customer could not be registered: ${firstLine(e)}`);
    } finally {
        await j.ctx.close().catch(() => {});
    }
    return newCustomer.state;
}
const history = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), key);
async function fillGuestAddress(page) {
    const fill = async (sel, value) => { const el = page.locator(sel).first(); if (await el.count()) await el.fill(value); };
    await fill('input[type="email"][name="email"], checkout-email input[type="email"]', `po.${Date.now()}@example.com`);
    await fill('input[name="firstname"]', 'Purchase');
    await fill('input[name="lastname"]', 'Order');
    await fill('input[name="street_0"]', '1 Test Street');
    await fill('input[name="city"]', 'Calder');
    const country = page.locator('select[name="country_id"]').first();
    if (await country.count()) await country.selectOption('US');
    await page.waitForTimeout(600);
    const region = page.locator('select[name="region_id"]').first();
    if (await region.count()) await region.selectOption({ label: 'Michigan' }).catch(() => {});
    await fill('input[name="postcode"]', '49628');
    await fill('input[name="telephone"]', '5552293326');
    await page.locator('input[name="telephone"]').first().blur().catch(() => {});
}
const placeOrderState = (page) => page.evaluate(() => {
    const button = document.querySelector('place-order-button button');
    return {
        softDisabled: button?.getAttribute('aria-disabled') === 'true',
        disabled: !!button?.disabled,
        hint: document.querySelector('place-order-button [data-place-order-hint]')?.textContent.replace(/\s+/g, ' ').trim() || '',
    };
});
const waitHeaderState = (page) => page.waitForResponse((r) => r.url().includes('/hyperion/header/state'), { timeout: 20000 }).catch(() => null);
/** The recorded entries of the last document of the tab whose path matches. */
const lastDocEntries = (entries, pathTest) => {
    const docs = entries.filter((e) => pathTest(e.path || ''));
    const doc = docs.at(-1)?.doc;
    return doc ? entries.filter((e) => e.doc === doc) : [];
};
const onCheckout = (p) => /\/checkout\/?(\?|$)/.test(p) || /\/checkout\/index\/?/.test(p);
let orderId;

// ------------------------------------------------------------ checkout analytics helpers
const tierNames = (tier, row) => {
    if (typeof tier !== 'string' || tier.trim() === '') return false;
    const codes = row.id.replace(/^hc-ship-/, '');
    if (tier === codes.replace('-', '_')) return true;
    return tier.split(' - ').every((part) => part.trim() !== '' && row.text.includes(part.trim()));
};
/**
 * add_shipping_info: once after the first confirmed shipping save of the page view (when `first`), and once more
 * after the shopper picks another method, naming the new carrier and method. Resolves the method row picked and the
 * tier of its event, or null when the checkout offers a single method.
 */
async function shippingEvents(j, who, { first }) {
    const { page } = j;
    await page.waitForSelector('shipping-method-row input:checked', { timeout: 40000 }).catch(() => {});
    if (first) await pollEvents(page, 'add_shipping_info', 1, 20000);
    await restSettled(j);
    const initial = named(await layer(page), 'add_shipping_info');
    if (first) {
        const tier = initial[0]?.payload?.shipping_tier;
        check(`journeys (${who}): add_shipping_info once after the shipping step is confirmed, with a shipping_tier and the items`,
            initial.length === 1 && typeof tier === 'string' && tier.trim() !== '' && (initial[0].payload?.items?.length ?? 0) > 0,
            JSON.stringify(initial.map((e) => ({ tier: e.payload?.shipping_tier, items: e.payload?.items?.length }))));
    }
    const other = await page.evaluate(() => {
        const input = [...document.querySelectorAll('shipping-method-row input')].find((i) => !i.checked && !i.disabled);
        return input ? { id: input.id, text: (input.closest('shipping-method-row')?.textContent || '').replace(/\s+/g, ' ').trim() } : null;
    }).catch(() => null);
    const name = `journeys (${who}): add_shipping_info once more after the shipping method is changed, naming the new carrier and method`;
    if (!other || !other.id) {
        skip(name, 'the checkout offers a single shipping method for this address');
        return null;
    }
    await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && /\/shipping-information$/.test(new URL(r.url()).pathname), { timeout: 20000 }).catch(() => null),
        page.locator(`[id="${other.id}"]`).check({ timeout: 10000 }).catch(() => {}),
    ]);
    await pollEvents(page, 'add_shipping_info', initial.length + 1, 10000);
    await restSettled(j);
    await quiet(page, 1000); // nothing more for 1 s
    const after = named(await layer(page), 'add_shipping_info');
    const tier = after.at(-1)?.payload?.shipping_tier ?? '';
    check(name, after.length === initial.length + 1 && tierNames(tier, other), JSON.stringify({ before: initial.length, after: after.length, tier, row: other.text.slice(0, 80) }));
    return { row: other, tier };
}
const paymentTypes = (entries) => named(entries, 'add_payment_info').map((e) => e.payload?.payment_type ?? null);
const oncePerMethod = (types, methods) => types.length === methods.length && methods.every((m) => types.filter((t) => t === m).length === 1);

/** A guest order of the bag paid by bank transfer (or check / money order); resolves whether the success page was reached. */
async function placeGuestOrder(j) {
    const { page } = j;
    await page.goto(base + PRODUCT, { waitUntil: 'load' });
    await page.click('#product_addtocart_form button[type="submit"]');
    await toast(page);
    await page.goto(base + '/checkout/', { waitUntil: 'load' });
    await page.waitForSelector('checkout-app', { timeout: 30000 }).catch(() => {});
    await fillGuestAddress(page);
    await page.waitForSelector('shipping-method-row input:checked', { timeout: 40000 }).catch(() => {});
    await page.waitForSelector('#hc-pay-banktransfer, #hc-pay-checkmo', { timeout: 40000 }).catch(() => {});
    const method = (await page.locator('#hc-pay-banktransfer').count()) ? 'banktransfer' : ((await page.locator('#hc-pay-checkmo').count()) ? 'checkmo' : '');
    if (!method) return { placed: false, detail: 'neither bank transfer nor check / money order is offered' };
    await page.locator(`#hc-pay-${method}`).click();
    await page.waitForFunction(() => { const b = document.querySelector('place-order-button button'); return b && b.getAttribute('aria-disabled') !== 'true' && !b.disabled; }, null, { timeout: 30000 }).catch(() => {});
    await page.locator('place-order-button button').click().catch(() => {});
    await page.waitForURL((url) => url.toString().includes('success'), { timeout: 45000 }).catch(() => {});
    return { placed: page.url().includes('success'), detail: page.url().replace(base, '') + ' ' + method };
}

// ------------------------------------------------------------ the journeys part
async function cartJourney(who, j) {
    const { page } = j;
    await page.goto(base + PRODUCT, { waitUntil: 'load' });
    await page.fill('#product_addtocart_form input[name="qty"]', '2');
    await page.click('#product_addtocart_form button[type="submit"]');
    await toast(page);
    const added = (await pollEvents(page, 'add_to_cart', 1, 10000))[0];
    const addedItem = added?.payload?.items?.[0];
    check(`journeys (${who}): add_to_cart reports the quantity added (2) and its value`,
        addedItem?.item_id === '24-MB01' && addedItem.quantity === 2 && Math.abs((added.payload.value ?? 0) - addedItem.price * 2) < 0.01, JSON.stringify(added?.payload ?? null));
    await page.goto(base + u('/fusion-backpack.html'), { waitUntil: 'load' });
    await page.click('#product_addtocart_form button[type="submit"]');
    await toast(page);

    const mark = j.headerStates.length;
    await page.goto(base + '/checkout/cart/', { waitUntil: 'load' });
    await pollEvents(page, 'view_cart', 1, 15000);
    await headerStateAfter(j, mark, 10000);
    await quiet(page, 1000); // nothing more for 1 s
    const views = named(await layer(page), 'view_cart');
    const skus = views[0]?.payload?.items?.map((i) => i.item_id) ?? [];
    check(`journeys (${who}): view_cart once on the cart page load, with the cart lines`, views.length === 1 && skus.includes('24-MB01') && skus.includes('24-MB02'), JSON.stringify({ count: views.length, skus, value: views[0]?.payload?.value }));

    const qty = page.locator('[data-hyperion-cart-item]:has-text("Fusion Backpack") input[data-hyperion-qty]').first();
    const qtyFound = (await qty.count()) > 0;
    let changed = null;
    if (qtyFound) {
        [changed] = await Promise.all([
            page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/|\/hyperion\/cart\//.test(r.url()) && !r.url().includes('/delete'), { timeout: 20000 }).catch(() => null),
            (async () => { await qty.fill('2'); await qty.dispatchEvent('change'); })(),
        ]);
        await settled(page);
        await quiet(page, 1500); // nothing more for 1.5 s
    }
    const viewsAfter = named(await layer(page), 'view_cart');
    check(`journeys (${who}): no second view_cart after a quantity change`, qtyFound && !!changed && viewsAfter.length === 1,
        JSON.stringify({ qtyFound, update: changed ? `${changed.status()} ${new URL(changed.url()).pathname}` : null, view_cart: viewsAfter.length }));

    const remove = page.locator('[data-hyperion-cart-item]:has-text("Joust Duffle Bag") [data-hyperion-cart-remove]').first();
    const removeFound = (await remove.count()) > 0;
    if (removeFound) {
        await remove.click();
        const ok = page.locator('hyperion-confirm [data-hyperion-confirm-ok]');
        await ok.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/delete/.test(r.url()), { timeout: 20000 }).catch(() => null), ok.click().catch(() => {})]);
        await pollEvents(page, 'remove_from_cart', 1, 10000);
        await quiet(page, 1000); // nothing more for 1 s
    }
    const removes = named(await layer(page), 'remove_from_cart');
    const removed = removes[0]?.payload?.items?.[0];
    check(`journeys (${who}): remove_from_cart once for a line removed on the cart page, with its SKU and quantity`,
        removeFound && removes.length === 1 && removed?.item_id === '24-MB01' && removed.quantity === 2, JSON.stringify({ removeFound, events: removes.map((e) => e.payload) }));

    await page.goto(base + PRODUCT, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof document.querySelector('hyperion-mini-cart')?.openPanel === 'function', null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel()).catch(() => {});
    const row = page.locator('hyperion-mini-cart [data-hyperion-minicart-item]:has-text("Fusion Backpack") [data-hyperion-minicart-remove]').first();
    await row.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
    const rowFound = (await row.count()) > 0;
    if (rowFound) {
        await row.click();
        const ok = page.locator('hyperion-confirm dialog[open] [data-hyperion-confirm-ok]');
        await ok.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && /\/checkout\/cart\/delete/.test(r.url()), { timeout: 20000 }).catch(() => null), ok.click().catch(() => {})]);
        await pollEvents(page, 'remove_from_cart', 1, 10000);
        await quiet(page, 1000); // nothing more for 1 s
    }
    const miniRemoves = named(await layer(page), 'remove_from_cart');
    const miniRemoved = miniRemoves[0]?.payload?.items?.[0];
    check(`journeys (${who}): remove_from_cart once for a line removed in the mini-cart, with its SKU and quantity`,
        rowFound && miniRemoves.length === 1 && miniRemoved?.item_id === '24-MB02' && miniRemoved.quantity === 2, JSON.stringify({ rowFound, events: miniRemoves.map((e) => e.payload) }));
}

async function variantJourney(who, j) {
    const { page } = j;
    const pick = async (size, color, qty) => {
        await page.goto(base + u('/breathe-easy-tank.html'), { waitUntil: 'load' });
        await page.waitForFunction(() => !!document.querySelector('hyperion-swatches')?.shadowRoot?.querySelector('[data-option-id]'), null, { timeout: 20000 }).catch(() => {});
        const swatches = page.locator('hyperion-swatches').first();
        await swatches.getByRole('radio', { name: size, exact: true }).click({ timeout: 10000 });
        await swatches.getByRole('radio', { name: color, exact: true }).click({ timeout: 10000 });
        if (qty > 1) await page.fill('#product_addtocart_form input[name="qty"]', String(qty));
        await page.click('#product_addtocart_form button[type="submit"]');
        await toast(page);
        const found = await pollEvents(page, 'add_to_cart', 1, 10000);
        return found[0]?.payload ?? null;
    };
    let firstAdd = null;
    let secondAdd = null;
    let error = '';
    try {
        firstAdd = await pick('S', 'Purple', 1);
        secondAdd = await pick('M', 'White', 2);
    } catch (e) {
        error = firstLine(e);
    }
    const a = firstAdd?.items?.[0];
    const b = secondAdd?.items?.[0];
    check(`journeys (${who}): add_to_cart names the variant added and the quantity added when one configurable is added in two variants`,
        a?.item_id === 'WT09-S-Purple' && b?.item_id === 'WT09-M-White' && b.quantity === 2 && Math.abs((secondAdd.value ?? 0) - b.price * 2) < 0.01,
        error || JSON.stringify({ first: a ?? null, second: b ?? null, value: secondAdd?.value }));
}

async function journeysPart() {
    const cartLinesOf = (email) => Number(sql(`select count(*) from quote_item qi join quote q on q.entity_id = qi.quote_id join customer_entity c on c.entity_id = q.customer_id where c.email = '${email}' and q.is_active = 1 and qi.parent_item_id is null`) || 0);
    const wishItemsOf = (email) => Number(sql(`select count(*) from wishlist_item wi join wishlist w on w.wishlist_id = wi.wishlist_id join customer_entity c on c.entity_id = w.customer_id where c.email = '${email}'`) || 0);
    const sampleCartBefore = cartLinesOf(CUSTOMER.email);

    // ------------------------------------------------------------ guest: GA4, history, compare sidebar
    await block('guest: GA4, history, compare sidebar', async () => {
        const j = await newJourney('guest widgets');
        const { page } = j;
        await page.goto(base + PRODUCT, { waitUntil: 'networkidle' });
        check('gtag: element mounted with the test measurement id', await page.evaluate(() => document.querySelector('hyperion-gtag')?.getAttribute('measurement-id')) === MEASUREMENT_ID);
        let events = await dataLayerEvents(page);
        check('gtag: view_item on the product page', events.some(([n, p]) => n === 'view_item' && p.items?.[0]?.item_id === '24-MB01'), JSON.stringify(events[0]).slice(0, 160));
        const configs = (await layer(page)).filter((e) => e.kind === 'gtag' && e.command === 'config' && e.arg === MEASUREMENT_ID);
        check('journeys: the config entry of the measurement id has no second argument', configs.length === 1 && configs[0].argc === 2, JSON.stringify(configs.map((c) => ({ argc: c.argc, payload: c.payload }))));
        check('gtag: no gtag.js in the server markup (lazy load)', !/googletagmanager\.com\/gtag\/js/.test(await (await page.context().request.get(base + PRODUCT)).text()));
        await page.mouse.click(5, 5);
        await page.waitForTimeout(300);
        check('gtag: gtag.js requested after idle / the first interaction', await page.evaluate(() => !!document.querySelector('script[data-hyperion-gtag-script]')));
        let viewed = await history(page, 'hyperion_recently_viewed');
        const scope = Object.keys(viewed)[0] || '';
        check('history: first product recorded as recently viewed', !!scope && viewed[scope]?.[0]?.sku === '24-MB01', scope);
        await page.click('#product_addtocart_form button[type="submit"]');
        await toast(page);
        await page.waitForTimeout(500);
        events = await dataLayerEvents(page);
        check('gtag: add_to_cart after the HTMX add', events.some(([n, p]) => n === 'add_to_cart' && p.items?.[0]?.item_id === '24-MB01' && p.value > 0), JSON.stringify(events.find(([n]) => n === 'add_to_cart') || events.map((e) => e[0])).slice(0, 160));

        await page.goto(base + u('/fusion-backpack.html'), { waitUntil: 'networkidle' });
        viewed = await history(page, 'hyperion_recently_viewed');
        check('history: second product first in the list, first one kept', viewed[scope]?.[0]?.sku === '24-MB02' && viewed[scope]?.[1]?.sku === '24-MB01', (viewed[scope] || []).map((i) => i.sku).join(','));
        // No product page of the sample data carries the widget: the one of the history page is swapped into this page,
        // where it must list the first product only.
        const ownWidget = await page.evaluate(async (url) => {
            const historyPage = new DOMParser().parseFromString(await (await fetch(url)).text(), 'text/html');
            const markup = historyPage.querySelector('hyperion-recently-viewed[kind="viewed"]')?.outerHTML;
            if (markup) window.htmx.swap('#maincontent', markup, { swapStyle: 'beforeend' });
            return !!markup;
        }, base + '/hyperion-history-check');
        await page.waitForFunction(() => document.querySelector('#maincontent hyperion-recently-viewed article a[href]') !== null, null, { timeout: 15000 }).catch(() => {});
        const ownItems = await page.evaluate(() => [...document.querySelectorAll('#maincontent hyperion-recently-viewed article')].map((a) => a.querySelector('a[href]')?.getAttribute('href') ?? ''));
        check('history: current product excluded from its own widget', ownWidget && ownItems.length === 1 && ownItems[0].includes('joust-duffle-bag'), `widget ${ownWidget}, items ${ownItems.join(' ') || 'none'}`);

        await page.goto(base + BAGS, { waitUntil: 'networkidle' });
        events = await dataLayerEvents(page);
        check('gtag: view_item_list on the category page', events.some(([n, p]) => n === 'view_item_list' && p.items?.length > 0 && String(p.item_list_id).startsWith('category_')), JSON.stringify(events.find(([n]) => n === 'view_item_list') || events.map((e) => e[0])).slice(0, 120));
        check('compare sidebar: hidden while nothing is compared', await page.evaluate(() => document.querySelector('hyperion-compare-sidebar')?.hidden === true));
        const compareToggle = page.locator('[data-hyperion-tile][data-product-id] hyperion-list-toggle[kind="compare"] button').first();
        const comparedId = await page.locator('[data-hyperion-tile][data-product-id]').first().getAttribute('data-product-id');
        await Promise.all([page.waitForResponse((r) => r.url().includes('/catalog/product_compare/add')), compareToggle.click()]);
        await page.waitForTimeout(800);
        const sidebarRows = await page.evaluate(() => Array.from(document.querySelectorAll('hyperion-compare-sidebar li[data-hyperion-product-id]')).map((li) => li.getAttribute('data-hyperion-product-id')));
        check('compare sidebar: shows the compared product without a request of its own', sidebarRows.length === 1 && sidebarRows[0] === comparedId, sidebarRows.join(','));
        const compared = await history(page, 'hyperion_recently_compared');
        check('history: compared product recorded as recently compared', String(compared[scope]?.[0]?.id) === comparedId, JSON.stringify(compared[scope]?.[0]?.name));
        await Promise.all([page.waitForResponse((r) => r.url().includes('/catalog/product_compare/remove')), page.click('hyperion-compare-sidebar [data-hyperion-compare-sidebar-remove]')]);
        await page.waitForTimeout(800);
        check('compare sidebar: hidden again after Remove', await page.evaluate(() => document.querySelector('hyperion-compare-sidebar')?.hidden === true));

        await page.goto(base + '/hyperion-history-check', { waitUntil: 'networkidle' });
        const widgets = await page.evaluate(() => ({
            viewed: Array.from(document.querySelectorAll('hyperion-recently-viewed[kind="viewed"] article')).map((a) => a.querySelector('a[href]')?.getAttribute('href')),
            viewedCart: document.querySelectorAll('hyperion-recently-viewed[kind="viewed"] form[hx-post*="checkout/cart/add"]').length,
            compared: Array.from(document.querySelectorAll('hyperion-recently-viewed[kind="compared"] article')).map((a) => a.getAttribute('data-hyperion-product-id')),
            deadInit: document.querySelectorAll('script[type="text/x-magento-init"], [data-mage-init]').length,
        }));
        check('widget: recently viewed grid lists both products, newest first', widgets.viewed.length === 2 && widgets.viewed[0].includes('fusion-backpack'), widgets.viewed.join(' '));
        check('widget: add to cart buttons on the viewed grid', widgets.viewedCart === 2, String(widgets.viewedCart));
        check('widget: recently compared sidebar lists the compared product', widgets.compared.length === 1 && widgets.compared[0] === comparedId, widgets.compared.join(','));
        check('widget: no x-magento-init left by the core widgets', widgets.deadInit === 0, String(widgets.deadInit));
        check('guest: no page errors / HTTP 5xx', j.problems.length === 0, j.problems.slice(0, 4).join(' | '));
    });

    // ------------------------------------------------------------ guest: check payee, purchase order number
    await block('guest: purchase order', async () => {
        const j = await newJourney('guest purchase order');
        const { page } = j;
        const orderBodies = [];
        page.on('request', (r) => {
            if (r.method() === 'POST' && /\/payment-information$/.test(r.url())) {
                try { orderBodies.push(JSON.parse(r.postData() ?? 'null')); } catch { orderBodies.push(null); }
            }
        });
        await page.goto(base + PRODUCT, { waitUntil: 'networkidle' });
        await page.click('#product_addtocart_form button[type="submit"]');
        await toast(page);
        await page.goto(base + '/checkout/', { waitUntil: 'networkidle' });
        await page.waitForSelector('checkout-app', { timeout: 30000 }).catch(() => {});
        await fillGuestAddress(page);
        await page.waitForSelector('shipping-method-row', { timeout: 40000 }).catch(() => {});
        await page.waitForSelector('#hc-pay-purchaseorder', { timeout: 40000 }).catch(() => {});
        await shippingEvents(j, 'guest', { first: true });

        // A method the page already selected is no choice of the shopper: a click on it reports nothing.
        const chosen = [];
        const choose = async (method) => {
            const radio = page.locator(`#hc-pay-${method}`);
            if (!(await radio.isChecked().catch(() => false))) chosen.push(method);
            await radio.click();
        };
        if (await page.locator('#hc-pay-checkmo').count()) {
            await choose('checkmo');
            const payee = await page.locator('hc-payment-offline [data-payment-check-payable-to]').first().textContent({ timeout: 10000 }).catch(() => '');
            check('checkout: the check payee is visible when Check / Money order is selected', (payee || '').trim() === PAYEE, payee || '(none)');
        } else {
            console.log('SKIP  checkout: check payee (Check / Money order is not offered on this install)');
        }

        check('checkout: purchase order offered', await page.locator('#hc-pay-purchaseorder').count() === 1);
        await choose('purchaseorder');
        await poll(async () => oncePerMethod(paymentTypes(await layer(page)), chosen), 10000);
        await quiet(page, 1000); // nothing more for 1 s
        const typesChosen = paymentTypes(await layer(page));
        check('journeys (guest): add_payment_info once per payment method chosen in the list', oncePerMethod(typesChosen, chosen), JSON.stringify({ chosen, events: typesChosen }));
        await page.waitForSelector('hc-payment-form input[name="po_number"]', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(1500);
        let state = await placeOrderState(page);
        check('purchase order: Place Order is soft disabled while the number is empty', state.softDisabled && !state.disabled, JSON.stringify(state));
        await page.locator('place-order-button button').click({ force: true }).catch(() => {});
        await page.waitForSelector('place-order-button [data-place-order-hint]', { timeout: 10000 }).catch(() => {});
        state = await placeOrderState(page);
        check('purchase order: an early press names the purchase order number and places nothing',
            /purchase order number/i.test(state.hint) && !page.url().includes('success') && orderBodies.length === 0, state.hint || '(no hint)');
        check('purchase order: the empty field is marked invalid with its message',
            await page.evaluate(() => {
                const input = document.querySelector('hc-payment-form input[name="po_number"]');
                return input?.getAttribute('aria-invalid') === 'true' && /purchase order number/i.test(input.closest('hc-text-input')?.textContent || '');
            }));

        await page.locator('hc-payment-form input[name="po_number"]').fill(PO_NUMBER);
        await page.waitForFunction(() => document.querySelector('place-order-button button')?.getAttribute('aria-disabled') !== 'true', null, { timeout: 15000 }).catch(() => {});
        state = await placeOrderState(page);
        check('purchase order: Place Order opens once the number is typed', !state.softDisabled && !state.disabled, JSON.stringify(state));
        await page.locator('place-order-button button').click().catch(() => {});
        await page.waitForURL((url) => url.toString().includes('success'), { timeout: 45000 }).catch(() => {});
        const banner = await page.evaluate(() => [...document.querySelectorAll('error-banner, hc-section-status')].map((el) => el.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '));
        check('purchase order: guest order placed', page.url().includes('success'), banner || page.url().replace(base, ''));
        const body = orderBodies.find((b) => b && b.paymentMethod);
        check('purchase order: the number travels as a top-level field of the payment',
            body?.paymentMethod?.po_number === PO_NUMBER && !('additional_data' in (body?.paymentMethod ?? {})), JSON.stringify(body?.paymentMethod ?? null));
        const checkoutTypes = paymentTypes(lastDocEntries(await recorded(page), onCheckout));
        check('journeys (guest): the order attempt reports no payment method a second time', page.url().includes('success') && oncePerMethod(checkoutTypes, chosen), JSON.stringify({ chosen, events: checkoutTypes }));
        const poOrderId = await page.evaluate(() => (document.body.innerText.match(/#\s*(\d{9})/) || [])[1] || '');
        let stored;
        try { stored = poOrderId ? fixtures(`po ${poOrderId}`) : ''; } catch (e) { stored = `fixture failed: ${String(e.message).slice(0, 80)}`; }
        check('purchase order: the order carries the typed number', poOrderId !== '' && stored === PO_NUMBER, `${poOrderId}: ${stored}`);
        check('guest purchase order: no page errors / HTTP 5xx', j.problems.length === 0, j.problems.slice(0, 4).join(' | '));
    });

    // ------------------------------------------------------------ customer: wishlist sidebar, bank transfer order, order view
    await block('customer: wishlist, bank transfer order, order view', async () => {
        const j = await newJourney('customer');
        const { page } = j;
        sql(`delete wi from wishlist_item wi join wishlist w on w.wishlist_id = wi.wishlist_id join customer_entity c on c.entity_id = w.customer_id where c.email = '${CUSTOMER.email}'`);
        check('customer: login', await login(page), page.url().replace(base, ''));
        await pollRecorded(page, 'login', 1, 15000);
        await quiet(page, 1000); // nothing more for 1 s
        const landingLogins = named(await recorded(page), 'login');
        check('journeys (customer): login once on the first page after the sign-in, with {method: "Magento"}',
            landingLogins.length === 1 && sameJson(landingLogins[0].payload, { method: 'Magento' }), JSON.stringify(landingLogins.map((e) => ({ path: e.path, payload: e.payload }))));
        await page.goto(base + u('/fusion-backpack.html'), { waitUntil: 'networkidle' });
        await waitHeaderState(page);
        const laterLogins = named(await recorded(page), 'login');
        check('journeys (customer): no login again on the next page', landingLogins.length === 1 && laterLogins.length === 1, JSON.stringify(laterLogins.map((e) => e.path)));
        await page.click('hyperion-list-toggle[kind="wishlist"] button[type="submit"]');
        const w = await toast(page);
        check('customer: product added to the wishlist', w?.tone === 'success', JSON.stringify(w));
        await pollEvents(page, 'add_to_wishlist', 1, 10000);
        await quiet(page, 1000); // nothing more for 1 s
        const wished = named(await layer(page), 'add_to_wishlist');
        check('journeys (customer): add_to_wishlist once for the product added to the wish list', wished.length === 1 && wished[0].payload?.items?.[0]?.item_id === '24-MB02', JSON.stringify(wished.map((e) => e.payload)));
        await page.goto(base + BAGS, { waitUntil: 'networkidle' });
        await waitHeaderState(page);
        await page.waitForTimeout(600);
        const wishRows = await page.evaluate(() => Array.from(document.querySelectorAll('hyperion-wishlist-sidebar li[data-hyperion-product-id]')).map((li) => li.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)));
        check('wishlist sidebar: lists the wishlist item from the header state', wishRows.length === 1 && /Fusion Backpack/.test(wishRows[0]), wishRows.join(' | '));
        check('wishlist sidebar: add-to-cart form and remove form present', await page.evaluate(() => !!document.querySelector('hyperion-wishlist-sidebar form[action*="wishlist/index/cart"] input[name="item"]') && !!document.querySelector('hyperion-wishlist-sidebar form[hx-post*="wishlist/index/remove"]')));
        check('sidebar column: visible while a sidebar has content', await page.evaluate(() => getComputedStyle(document.querySelector('.sidebar-additional')).display !== 'none'));
        page.once('dialog', (d) => d.accept());
        await page.click('hyperion-wishlist-sidebar [data-hyperion-wishlist-sidebar-remove]');
        const confirmButton = page.locator('hyperion-confirm button[data-hyperion-confirm-ok], hyperion-confirm dialog button:has-text("OK"), hyperion-confirm dialog button:has-text("Yes")').first();
        if (await confirmButton.count()) await confirmButton.click().catch(() => {});
        await page.waitForResponse((r) => r.url().includes('/wishlist/index/remove'), { timeout: 20000 }).catch(() => null);
        await page.waitForTimeout(800);
        check('wishlist sidebar: hidden after Remove', await page.evaluate(() => document.querySelector('hyperion-wishlist-sidebar')?.hidden === true));

        // The cart line that moves to the wish list reports its product too.
        await page.goto(base + u('/fusion-backpack.html'), { waitUntil: 'networkidle' });
        await page.click('#product_addtocart_form button[type="submit"]');
        await toast(page);
        await page.goto(base + '/checkout/cart/', { waitUntil: 'networkidle' });
        await page.locator('[data-hyperion-cart-item]:has(a[href*="fusion-backpack"]) [hx-post*="wishlist/index/fromcart"]').first().click();
        await pollEvents(page, 'add_to_wishlist', 1, 15000);
        await quiet(page, 1000); // nothing more for 1 s
        const moved = named(await layer(page), 'add_to_wishlist');
        check('journeys (customer): add_to_wishlist once for the cart line moved to the wish list', moved.length === 1 && moved[0].payload?.items?.[0]?.item_id === '24-MB02', JSON.stringify(moved.map((e) => e.payload)));
        sql(`delete wi from wishlist_item wi join wishlist w on w.wishlist_id = wi.wishlist_id join customer_entity c on c.entity_id = w.customer_id where c.email = '${CUSTOMER.email}'`);

        await page.goto(base + PRODUCT, { waitUntil: 'networkidle' });
        await page.click('#product_addtocart_form button[type="submit"]');
        await toast(page);
        await page.goto(base + '/checkout/', { waitUntil: 'networkidle' });
        const begin = (await dataLayerEvents(page)).find(([n]) => n === 'begin_checkout');
        check('gtag: begin_checkout on the checkout page', !!begin && begin[1].items?.length > 0 && begin[1].value > 0, JSON.stringify(begin?.[1]).slice(0, 120));
        await page.waitForSelector('shipping-method-row', { timeout: 40000 }).catch(() => {});
        await page.waitForSelector('#hc-pay-banktransfer', { timeout: 40000 }).catch(() => {});
        check('checkout: bank transfer offered', await page.locator('#hc-pay-banktransfer').count() === 1);
        const changedMethod = await shippingEvents(j, 'customer', { first: false });
        // A returning quote: the checkout opens again with the shipping method already saved on the quote, so the
        // order attempt of this page view is the place that reports it. A shipping save sent by the reloaded page
        // reports it as well, so those saves are counted for the detail.
        await restSettled(j);
        const docBeforeReload = (await probeState(page)).doc ?? null;
        const reloadSaves = [];
        const countReloadSave = (r) => {
            if (r.method() === 'POST' && /\/shipping-information$/.test(new URL(r.url()).pathname)) reloadSaves.push(r.url());
        };
        page.on('request', countReloadSave);
        await page.reload({ waitUntil: 'load' });
        await page.waitForSelector('checkout-app', { timeout: 30000 }).catch(() => {});
        await page.waitForSelector('shipping-method-row input:checked', { timeout: 40000 }).catch(() => {});
        await page.waitForSelector('#hc-pay-banktransfer', { timeout: 40000 }).catch(() => {});
        await restSettled(j);
        const docAfterReload = (await probeState(page)).doc ?? null;
        await page.locator('#hc-pay-banktransfer').click();
        const shownInstructions = await page.locator('hc-payment-offline [data-payment-instructions]').first().textContent({ timeout: 10000 }).catch(() => '');
        check('checkout: bank transfer instructions shown for the selected method before the order',
            (shownInstructions || '').includes('IBAN IT60X0542811101000000123456') && !page.url().includes('success'), (shownInstructions || '(none)').slice(0, 100));
        await page.waitForTimeout(1500);
        await page.locator('place-order-button button').click().catch(() => {});
        await page.waitForURL((u) => u.toString().includes('success'), { timeout: 45000 }).catch(() => {});
        check('checkout: bank transfer order placed', page.url().includes('success'), page.url().replace(base, ''));
        const customerTypes = paymentTypes(lastDocEntries(await recorded(page), onCheckout));
        check('journeys (customer): add_payment_info once for bank transfer (chosen in the list or reported at the order attempt)', page.url().includes('success') && oncePerMethod(customerTypes, ['banktransfer']), JSON.stringify(customerTypes));
        orderId = await page.evaluate(() => (document.body.innerText.match(/#\s*(\d{9})/) || [])[1] || '');
        const successEvents = await dataLayerEvents(page);
        const purchase = successEvents.find(([n]) => n === 'purchase');
        const conversion = successEvents.find(([n]) => n === 'conversion');
        check('gtag: purchase on the success page with the order number', !!purchase && purchase[1].transaction_id === orderId && purchase[1].items?.length > 0, JSON.stringify(purchase?.[1]).slice(0, 160));
        check('gtag: Google Ads conversion sent with the purchase', !!conversion && conversion[1].send_to === 'AW-TEST123/hyperion-e2e' && conversion[1].transaction_id === orderId, JSON.stringify(conversion?.[1]));
        page.off('request', countReloadSave);
        const reloadedView = docAfterReload ? (await recorded(page)).filter((e) => e.doc === docAfterReload) : [];
        const reloadShips = named(reloadedView, 'add_shipping_info');
        const reloadPays = named(reloadedView, 'add_payment_info');
        const reloadTier = reloadShips[0]?.payload?.shipping_tier;
        const reloadTierOk = changedMethod ? tierNames(reloadTier, changedMethod.row) : typeof reloadTier === 'string' && reloadTier.trim() !== '';
        // The payment method is picked by hand on the reloaded page: the method the quote holds is reported first.
        const shippingFirst = reloadShips.length === 1 && reloadPays.length === 1 && reloadedView.indexOf(reloadShips[0]) < reloadedView.indexOf(reloadPays[0]);
        check('journeys (customer): a checkout reloaded with the shipping method already on the quote sends exactly one add_shipping_info naming that method, then one add_payment_info, before the purchase',
            page.url().includes('success') && !!purchase && !!docAfterReload && docAfterReload !== docBeforeReload && reloadShips.length === 1 && reloadPays.length === 1 && reloadTierOk && shippingFirst && reloadSaves.length === 0,
            JSON.stringify({ shippingFirst, reloaded: !!docAfterReload && docAfterReload !== docBeforeReload, shipping: reloadShips.map((e) => e.payload?.shipping_tier ?? null), expectedTier: changedMethod?.tier ?? null, payment: paymentTypes(reloadedView), savesAfterReload: reloadSaves.length, purchase: !!purchase }));
        if (reloadSaves.length) console.log(`NOTE  the reloaded checkout sent ${reloadSaves.length} shipping save(s) of its own, so its add_shipping_info may come from that save: the check above fails, because it would not prove the report of a method the quote already held`);
        check('success page: no x-magento-init from the core Ads blocks', await page.evaluate(() => document.querySelectorAll('script[type="text/x-magento-init"], [data-mage-init]').length) === 0);

        console.log(fixtures(`comment ${orderId}`));
        await page.goto(base + '/sales/order/history/', { waitUntil: 'networkidle' });
        const viewUrl = await page.evaluate(() => Array.from(document.querySelectorAll('a[href*="/sales/order/view/"]')).map((a) => a.href).find((h) => h) || '');
        await page.goto(viewUrl || base + '/sales/order/history/', { waitUntil: 'networkidle' });
        const view = await page.evaluate(() => ({
            payment: document.querySelector('[data-hyperion-payment-details]')?.innerText.replace(/\s+/g, ' ').trim() || '',
            title: document.body.innerText.includes('Bank Transfer Payment'),
            comments: document.querySelector('[data-hyperion-order-comments]')?.innerText.replace(/\s+/g, ' ').trim() || '',
            coreComments: document.querySelectorAll('.order-comments, .order-details-items .comments').length,
        }));
        check('order view: payment title and bank transfer instructions', view.title && view.payment.includes('IBAN IT60X0542811101000000123456'), view.payment.slice(0, 100));
        check('order view: visible status comment with its date', /Hyperion e2e says: your parcel ships tomorrow/.test(view.comments) && /\d{4}|\d{1,2},/.test(view.comments), view.comments.slice(0, 100));
        check('order view: no core comments markup', view.coreComments === 0);
        check('customer: no page errors / HTTP 5xx', j.problems.length === 0, j.problems.slice(0, 4).join(' | '));
    });

    // ------------------------------------------------------------ guest order view of the same order
    await block('guest order view', async () => {
        const j = await newJourney('guest order view');
        const { page } = j;
        await page.goto(base + '/sales/guest/form/', { waitUntil: 'networkidle' });
        await page.fill('[name="oar_order_id"]', orderId);
        await page.fill('[name="oar_billing_lastname"]', 'Costello');
        await page.selectOption('[name="oar_type"]', 'email');
        await page.fill('[name="oar_email"]', CUSTOMER.email);
        await page.click('#oar-widget-orders-and-returns-form button[type="submit"]');
        await page.waitForURL((u) => u.toString().includes('/sales/guest/view/'), { timeout: 30000 }).catch(() => {});
        const guest = await page.evaluate(() => ({
            url: location.pathname,
            payment: document.querySelector('[data-hyperion-payment-details]')?.innerText.replace(/\s+/g, ' ').trim() || '',
            comments: document.querySelector('[data-hyperion-order-comments]')?.innerText.replace(/\s+/g, ' ').trim() || '',
            infoInShell: !!document.querySelector('[data-hyperion-order-view] [data-hyperion-payment-details]'),
        }));
        check('guest order view: reached', guest.url.includes('/sales/guest/view/'), guest.url);
        check('guest order view: instructions inside the order shell', guest.infoInShell && guest.payment.includes('IBAN'), guest.payment.slice(0, 80));
        check('guest order view: visible comment', /Hyperion e2e says/.test(guest.comments), guest.comments.slice(0, 80));
        check('guest: no page errors / HTTP 5xx', j.problems.length === 0, j.problems.slice(0, 4).join(' | '));
    });

    // ------------------------------------------------------------ guest: when the Google tag loads
    await block('guest: load timing of the Google tag', async () => {
        const idle = await newJourney('timing idle');
        await idle.page.goto(base + PRODUCT, { waitUntil: 'load' });
        const loadEpoch = await poll(async () => (await probeState(idle.page)).loadEpoch || null, 5000);
        const request = loadEpoch ? await waitRoute(idle, GTAG_SCRIPT, Math.max(0, loadEpoch + 15500 - Date.now())) : null;
        const idleProbe = await probeState(idle.page);
        const delta = request && loadEpoch ? request.t - loadEpoch : null;
        check('journeys: with nobody touching the page, gtag/js leaves no sooner than the load event plus 4 s (300 ms margin) and within 15 s',
            delta !== null && delta >= 3700 && delta <= 15000 && (idleProbe.engaged ?? []).length === 0,
            JSON.stringify({ requestAfterLoadMs: delta, injectedAfterLoadMs: idleProbe.scriptAt != null ? idleProbe.scriptAt - idleProbe.loadEnd : null, engaged: idleProbe.engaged }));

        const active = await newJourney('timing interaction');
        await active.page.goto(base + PRODUCT, { waitUntil: 'load' });
        await quiet(active.page, 1500); // nothing for 1.5 s: the tag must still wait
        const early = active.google.filter((e) => GTAG_SCRIPT.test(e.url)).length;
        const point = await engage(active.page);
        const after = point ? await waitRoute(active, GTAG_SCRIPT, 1500) : null;
        check('journeys: gtag/js waits for the first pointerdown and leaves within 1 s of it',
            early === 0 && !!point && !!after && after.t - point.at <= 1000, JSON.stringify({ before: early, point, afterMs: after && point ? after.t - point.at : null }));
    });

    // ------------------------------------------------------------ guest: select_item
    await block('guest: select_item', async () => {
        const j = await newJourney('select item');
        const { page } = j;
        await page.goto(base + BAGS, { waitUntil: 'load' });
        const list = (await pollEvents(page, 'view_item_list', 1, 10000))[0] ?? null;
        const atc = page.locator('[data-hyperion-tile] form[hx-post*="checkout/cart/add"] button[type="submit"]').first();
        const atcFound = (await atc.count()) > 0;
        if (atcFound) {
            await atc.click();
            await toast(page);
            await pollEvents(page, 'add_to_cart', 1, 10000);
            await quiet(page, 1000); // nothing more for 1 s
        }
        const afterButton = await layer(page);
        check('journeys: the Add to Cart button of a tile sends add_to_cart and no select_item', atcFound && named(afterButton, 'select_item').length === 0 && named(afterButton, 'add_to_cart').length === 1,
            atcFound ? brief(afterButton.filter(isEvent)) : 'no Add to Cart form in a tile of the category page');
        const target = await page.evaluate(() => {
            const tiles = [...document.querySelectorAll('[data-hyperion-tile][data-hyperion-product-meta]')];
            const index = tiles.length > 1 ? 1 : 0;
            const tile = tiles[index];
            if (!tile) return null;
            let meta;
            try { meta = JSON.parse(tile.getAttribute('data-hyperion-product-meta')); } catch (_e) { meta = null; }
            return { index, sku: meta?.sku ?? '', href: tile.querySelector('h2 a[href]')?.getAttribute('href') ?? '' };
        });
        if (!target || !target.href) {
            check('journeys: select_item once for a tile link on a category page, with the list of the page and the clicked item', false, 'no tile with a product link and a product record on the category page');
            return;
        }
        const docBefore = (await probeState(page)).doc;
        await Promise.all([
            page.waitForURL((url) => url.href.includes(target.href.replace(/^https?:\/\/[^/]+/, '')), { timeout: 20000 }).catch(() => {}),
            page.locator('[data-hyperion-tile][data-hyperion-product-meta]').nth(target.index).locator('h2 a[href]').click(),
        ]);
        await page.waitForLoadState('load').catch(() => {});
        const selects = named((await recorded(page)).filter((e) => e.doc === docBefore), 'select_item');
        const item = selects[0]?.payload?.items?.[0];
        const listItem = list?.payload?.items?.find((i) => i.item_id === target.sku) ?? null;
        check('journeys: select_item once for a tile link on a category page, with the list of the page and the clicked item',
            selects.length === 1 && !!list && selects[0].payload?.item_list_id === list.payload?.item_list_id && selects[0].payload?.item_list_name === list.payload?.item_list_name
                && item?.item_id === target.sku && (!listItem || (item.index === listItem.index && item.price === listItem.price)),
            JSON.stringify({ sku: target.sku, events: selects.map((e) => e.payload), list: list ? { id: list.payload?.item_list_id, name: list.payload?.item_list_name, entry: listItem } : null }));
    });

    // ------------------------------------------------------------ guest: search
    await block('guest: search events', async () => {
        const TERM = 'bag';
        const NO_RESULTS = `zqxw${RUN % 100000}`;
        const j = await newJourney('search');
        const { page } = j;
        await page.goto(base + '/', { waitUntil: 'load' });
        // The header field sits in a panel that stays hidden until the search
        // toggle opens it, so a shopper's path is: toggle, type, Enter. When
        // that path fails the results address is opened directly and the
        // reason goes into the detail of the first check.
        let typed = false;
        let fallback = null;
        const input = page.locator('#header-search-input');
        const toggle = page.locator('[data-hyperion-search-toggle]').first();
        try {
            if (!(await input.count())) throw new Error('no #header-search-input on the home page');
            if (!(await input.isVisible())) {
                if (!(await toggle.count())) throw new Error('the search field is hidden and the page has no search toggle');
                await toggle.click({ timeout: 5000 });
            }
            await input.waitFor({ state: 'visible', timeout: 5000 });
            await input.fill(TERM, { timeout: 5000 });
            await Promise.all([page.waitForURL(/catalogsearch\/result/, { timeout: 20000 }).then(() => { typed = true; }).catch(() => {}), input.press('Enter', { timeout: 5000 })]);
            if (!typed) fallback = 'Enter in the search field did not reach the results page within 20 s';
        } catch (e) {
            fallback = String(e?.message || e).split('\n')[0];
        }
        if (!typed) await page.goto(base + `/catalogsearch/result/?q=${encodeURIComponent(TERM)}`, { waitUntil: 'load' });
        await page.waitForLoadState('load').catch(() => {});
        await pollEvents(page, 'search', 1, 10000);
        await quiet(page, 1000); // nothing more for 1 s
        let entries = await layer(page);
        const expected = { search_term: TERM };
        // `view_search_results` is the event GA4's enhanced measurement sends by itself for an
        // address with the `q` parameter: the storefront must leave it to the stream.
        const once = (list) => named(list, 'search').length === 1 && named(list, 'view_search_results').length === 0
            && sameJson(named(list, 'search')[0].payload, expected);
        check('journeys: search once on a results page, with the typed term, and no view_search_results', once(entries),
            JSON.stringify({ typed, ...(fallback ? { fallback: `results address opened directly: ${fallback}` } : {}), search: named(entries, 'search').map((e) => e.payload), results: named(entries, 'view_search_results').length }));
        const clicked = await page.evaluate(() => {
            const link = document.querySelector('#hyperion-layered-nav details[data-hyperion-filter] a[hx-get]');
            if (!link) return false;
            link.closest('details').open = true;
            link.click();
            return true;
        }).catch(() => false);
        let fragment = null;
        if (clicked) {
            fragment = await page.waitForResponse((r) => FRAGMENT.test(r.url()), { timeout: 20000 }).catch(() => null);
            await settled(page);
            await quiet(page, 1000); // nothing more for 1 s
        }
        entries = await layer(page);
        check('journeys: no second search and no view_search_results after a filter', clicked && !!fragment && once(entries),
            JSON.stringify({ clicked, fragment: fragment ? fragment.status() : null, search: named(entries, 'search').length, results: named(entries, 'view_search_results').length }));
        await page.goto(base + `/catalogsearch/result/?q=${encodeURIComponent(NO_RESULTS)}`, { waitUntil: 'load' });
        await pollEvents(page, 'search', 1, 10000);
        await quiet(page, 1000); // nothing more for 1 s
        entries = await layer(page);
        const none = named(entries, 'search');
        const noneResults = named(entries, 'view_search_results');
        check('journeys: a results page without results still sends search with the term, and no view_search_results',
            none.length === 1 && noneResults.length === 0 && sameJson(none[0].payload, { search_term: NO_RESULTS }),
            JSON.stringify({ search: none.map((e) => e.payload), results: noneResults.length }));
    });

    // ------------------------------------------------------------ guest: wish list add sends the shopper to sign in
    await block('guest: wish list add', async () => {
        const j = await newJourney('guest wish list');
        const { page } = j;
        await page.goto(base + u('/fusion-backpack.html'), { waitUntil: 'load' });
        const toggle = page.locator('hyperion-list-toggle[kind="wishlist"] button[type="submit"]').first();
        const found = (await toggle.count()) > 0;
        if (found) {
            await Promise.all([page.waitForURL(/customer\/account\/login/, { timeout: 20000 }).catch(() => {}), toggle.click()]);
            await page.waitForLoadState('load').catch(() => {});
            await quiet(page, 1500); // nothing for 1.5 s on the sign-in page
        }
        const onLogin = /customer\/account\/login/.test(page.url());
        const wished = named(await recorded(page), 'add_to_wishlist');
        check('journeys (guest): no add_to_wishlist when the wish list add sends the guest to the sign-in page', found && onLogin && wished.length === 0,
            JSON.stringify({ found, url: page.url().replace(base, ''), events: wished.length }));
    });

    // ------------------------------------------------------------ new customer: sign_up
    await block('new customer: sign_up', async () => {
        const j = await newJourney('sign up');
        const { page } = j;
        newCustomer.tried = true;
        const registered = await registerCustomer(page, newCustomer);
        if (registered) newCustomer.state = await j.ctx.storageState();
        await pollRecorded(page, 'sign_up', 1, 15000);
        await quiet(page, 1000); // nothing more for 1 s
        let entries = await recorded(page);
        check('journeys (new customer): sign_up once on the first page after the registration, with {method: "Magento"}',
            registered && named(entries, 'sign_up').length === 1 && sameJson(named(entries, 'sign_up')[0].payload, { method: 'Magento' }),
            JSON.stringify({ registered, url: page.url().replace(base, ''), sign_up: named(entries, 'sign_up').map((e) => ({ path: e.path, payload: e.payload })) }));
        const mark = j.headerStates.length;
        await page.goto(base + '/', { waitUntil: 'load' });
        await headerStateAfter(j, mark, 10000);
        await quiet(page, 1000); // nothing more for 1 s
        entries = await recorded(page);
        check('journeys (new customer): no login in the registration visit and no second sign_up on the next page',
            registered && named(entries, 'sign_up').length === 1 && named(entries, 'login').length === 0,
            JSON.stringify({ sign_up: named(entries, 'sign_up').length, login: named(entries, 'login').map((e) => e.path) }));
    });

    // ------------------------------------------------------------ cart events and variants, guest and customer
    await block('guest: cart events', async () => cartJourney('guest', await newJourney('guest cart')));
    await block('customer: cart events', async () => {
        const state = await ensureCustomer();
        if (!state) {
            skip('journeys (customer): cart events (add_to_cart quantity, view_cart, remove_from_cart)', 'the throwaway customer could not be registered (reCAPTCHA on customer_create?)');
            return;
        }
        await cartJourney('customer', await newJourney('customer cart', { storageState: state }));
    });
    await block('guest: variants', async () => variantJourney('guest', await newJourney('guest variants')));
    await block('customer: variants', async () => {
        const state = await ensureCustomer();
        if (!state) {
            skip('journeys (customer): add_to_cart of two variants', 'the throwaway customer could not be registered (reCAPTCHA on customer_create?)');
            return;
        }
        await variantJourney('customer', await newJourney('customer variants', { storageState: state }));
    });

    const sampleCartAfter = cartLinesOf(CUSTOMER.email);
    const sampleWishAfter = wishItemsOf(CUSTOMER.email);
    if (sampleCartBefore === 0) {
        check('journeys: the sample customer\'s cart and wish list end as the run found them (the run removes what it added)', sampleCartAfter === 0 && sampleWishAfter === 0,
            JSON.stringify({ cartBefore: sampleCartBefore, cartAfter: sampleCartAfter, wishAfter: sampleWishAfter }));
    } else {
        skip('journeys: the sample customer\'s cart ends as the run found it', `the cart held ${sampleCartBefore} line(s) before the run: the bank transfer order of the journey orders them too (now ${sampleCartAfter}, wish list ${sampleWishAfter})`);
    }
}

// ------------------------------------------------------------ the container part
async function containerPart() {
    applySettings({ 'hyperion/gtm/enabled': '1', 'hyperion/gtm/container_id': CONTAINER.id, 'hyperion/gtm/script_origin': CONTAINER.origin });
    try {
        await block('container: page', async () => {
            const j = await newJourney('container');
            const { page } = j;
            const response = await page.goto(base + PRODUCT, { waitUntil: 'load' });
            await poll(async () => (await layer(page)).length > 0, 8000);
            const mount = await page.evaluate(() => {
                const el = document.querySelector('hyperion-gtag');
                return el ? {
                    container: el.getAttribute('container-id'),
                    origin: el.getAttribute('script-origin'),
                    measurement: el.getAttribute('measurement-id') ?? null,
                    ads: el.getAttribute('ads-id') ?? null,
                    label: el.getAttribute('ads-label') ?? null,
                } : null;
            });
            check('container: the mount carries container-id and script-origin, and no measurement-id, ads-id or ads-label',
                mount?.container === CONTAINER.id && mount.origin === CONTAINER.origin && !mount.measurement && !mount.ads && !mount.label, JSON.stringify(mount));
            const entries = await layer(page);
            check('container: the data layer holds no js and no config entry', entries.length > 0 && !entries.some((e) => e.kind === 'gtag' && (e.command === 'js' || e.command === 'config')), brief(entries));
            const at = entries.findIndex((e) => e.kind === 'object' && e.name === 'view_item');
            const previous = at > 0 ? entries[at - 1] : null;
            check('container: an ecommerce event is an {ecommerce: null} entry followed by {event, ecommerce}',
                at > 0 && previous?.ecommerceReset === true && [...entries[at].keys].sort().join(',') === 'ecommerce,event' && (entries[at].payload?.items?.length ?? 0) > 0,
                JSON.stringify({ at, previous: previous ? previous.keys : null, entry: at >= 0 ? entries[at].keys : null }));
            check('container: view_item exactly once and never through gtag("event")', named(entries, 'view_item').length === 1 && !entries.some((e) => e.kind === 'gtag' && e.command === 'event'), brief(entries));
            await quiet(page, 1500); // nothing for 1.5 s: the container must still wait
            const early = j.google.length;
            const point = await engage(page);
            const request = point ? await waitRoute(j, CONTAINER_SCRIPT, 2000) : null;
            check('container: the script URL is <origin>/gtm.js?id=<container>, requested after the first interaction and not before',
                early === 0 && !!request && request.url === CONTAINER_URL && request.t - point.at <= 1000, JSON.stringify({ before: early, url: request?.url ?? null, afterMs: request && point ? request.t - point.at : null, log: j.google.map((e) => e.url) }));
            const probe = await probeState(page);
            const start = (await recorded(page)).find((e) => e.doc === probe.doc && e.kind === 'object' && e.name === 'gtm.js' && typeof e.payload?.['gtm.start'] === 'number');
            check('container: the gtm.start entry is pushed before the script is injected', !!start && start.scriptPresent === false && probe.scriptAt !== null && probe.scriptSrc === CONTAINER_URL,
                JSON.stringify({ start: start ? { t: start.t, scriptPresent: start.scriptPresent } : null, scriptAt: probe.scriptAt, src: probe.scriptSrc }));
            const headers = response ? await response.allHeaders().catch(() => ({})) : {};
            const csp = [headers['content-security-policy'], headers['content-security-policy-report-only']].filter(Boolean).join(';');
            if (!csp) {
                skip('container: the CSP header of a page allows the custom origin in script-src', 'the install sends neither Content-Security-Policy nor Content-Security-Policy-Report-Only');
            } else {
                const scriptSrc = csp.split(/[;,\n]/).map((d) => d.trim()).filter((d) => /^script-src(?:-elem)?\s/.test(d));
                check('container: the CSP header of a page allows the custom origin in script-src', scriptSrc.some((d) => d.includes('gtm.hyperion-e2e.test')),
                    scriptSrc.map((d) => d.slice(0, 60)).join(' | ') || 'no script-src directive');
            }
        });
        await block('container: guest order', async () => {
            const j = await newJourney('container order');
            const order = await placeGuestOrder(j);
            if (order.placed) await pollEvents(j.page, 'purchase', 1, 10000);
            await quiet(j.page, 1000); // nothing more for 1 s
            const entries = await layer(j.page);
            check('container: a guest order gives exactly one purchase entry and no Ads conversion entry',
                order.placed && named(entries, 'purchase').length === 1 && !entries.some((e) => e.name === 'conversion'), `${order.detail}: ${brief(entries.filter(isEvent))}`);
        });
    } finally {
        putBack(['hyperion/gtm/enabled', ...PART_PATHS]);
    }
}

// ------------------------------------------------------------ the consent part
const DENIED = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' };
const isConsent = (e) => e?.kind === 'gtag' && e.command === 'consent';
const isUpdate = (e) => isConsent(e) && e.arg === 'update';
const deniedDefault = (e) => isConsent(e) && e.arg === 'default' && Object.entries(DENIED).every(([k, v]) => e.payload?.[k] === v) && e.payload?.wait_for_update === 500;
const allGranted = (e) => isUpdate(e) && Object.keys(DENIED).every((k) => e.payload?.[k] === 'granted');
const mountState = (page) => page.evaluate(() => {
    const el = document.querySelector('hyperion-gtag');
    return el ? { mode: el.getAttribute('consent-mode'), required: el.hasAttribute('consent-required'), policy: el.getAttribute('load-policy') } : null;
}).catch(() => null);
const noticeState = (page) => page.evaluate(() => {
    const visible = (el) => !!el && !el.closest('[hidden]') && el.getBoundingClientRect().height > 0;
    const n = document.querySelector('[data-hyperion-cookie-notice]');
    return { present: !!n, shown: visible(n), allow: visible(n?.querySelector('[data-hyperion-cookie-allow]')), decline: visible(n?.querySelector('[data-hyperion-cookie-decline]')) };
}).catch(() => ({ present: false, shown: false, allow: false, decline: false }));
/** Opens the product page in a new journey and waits for the component's first entries. */
async function consentPage(label) {
    const j = await newJourney(label);
    await j.page.goto(base + PRODUCT, { waitUntil: 'load' });
    await poll(async () => (await layer(j.page)).length > 0, 8000);
    return j;
}
async function consentPart() {
    applySettings({ 'web/cookie/cookie_restriction': '1', 'hyperion/gtm/consent_mode': 'basic' });
    try {
        await block('consent basic: no choice', async () => {
            const j = await consentPage('consent basic');
            const { page } = j;
            const entries = await layer(page);
            check('consent (basic): the first data layer entry is the denied default with wait_for_update 500', deniedDefault(entries[0]), JSON.stringify(entries[0] ?? null).slice(0, 200));
            const notice = (await poll(async () => { const n = await noticeState(page); return n.shown ? n : null; }, 5000)) ?? await noticeState(page);
            check('consent (basic): the cookie notice shows Decline and Allow Cookies', notice.shown && notice.allow && notice.decline, JSON.stringify(notice));
            const mount = await mountState(page);
            const point = await engage(page);
            await quiet(page, 6000); // nothing reaches Google for 6 s after the click
            check('consent (basic, no choice yet): the mount is in basic mode and no Google request leaves after a click and 6 s',
                mount?.mode === 'basic' && mount.required && !!point && j.google.length === 0, JSON.stringify({ mount, point, google: j.google.map((e) => e.url) }));
        });
        await block('consent basic: Decline', async () => {
            const j = await consentPage('consent decline');
            const { page } = j;
            await poll(async () => (await noticeState(page)).shown, 5000);
            const decline = page.locator('[data-hyperion-cookie-notice] [data-hyperion-cookie-decline]');
            if (!(await decline.count())) {
                check('consent (basic): Decline closes the notice and stores hyperion_cookie_declined=1 as a session cookie', false, 'no [data-hyperion-cookie-decline] button in the notice');
                skip('consent (basic, declined): no Google request after a click and 6 s, consent entries still only the default', 'no Decline button');
                skip('consent (basic, declined): the notice stays closed on the next page, nothing reaches Google', 'no Decline button');
                return;
            }
            await decline.click();
            const closed = await poll(async () => !(await noticeState(page)).shown, 3000);
            const cookie = (await j.ctx.cookies()).find((c) => c.name === 'hyperion_cookie_declined');
            const consentCookie = (await j.ctx.cookies()).find((c) => c.name === 'user_allowed_save_cookie');
            check('consent (basic): Decline closes the notice and stores hyperion_cookie_declined=1 as a session cookie',
                !!closed && cookie?.value === '1' && cookie.expires === -1 && !consentCookie, JSON.stringify({ closed: !!closed, cookie: cookie ? { value: cookie.value, expires: cookie.expires, path: cookie.path } : null, consentCookie: !!consentCookie }));
            await engage(page);
            await quiet(page, 6000); // nothing reaches Google for 6 s after the click
            const entries = await layer(page);
            const consents = entries.filter(isConsent);
            check('consent (basic, declined): no Google request after a click and 6 s, consent entries still only the default',
                j.google.length === 0 && consents.length === 1 && deniedDefault(consents[0]), JSON.stringify({ google: j.google.map((e) => e.url), consents: consents.map((e) => e.arg) }));
            await page.goto(base + BAGS, { waitUntil: 'load' });
            await quiet(page, 1500); // the notice decides on load: it must stay closed
            const next = await noticeState(page);
            const nextEntries = await layer(page);
            check('consent (basic, declined): the notice stays closed on the next page, nothing reaches Google, no update entry',
                next.present && !next.shown && j.google.length === 0 && !nextEntries.some(isUpdate), JSON.stringify({ next, google: j.google.length, consents: nextEntries.filter(isConsent).map((e) => e.arg) }));
        });
        await block('consent basic: Allow Cookies', async () => {
            const j = await consentPage('consent allow');
            const { page } = j;
            await poll(async () => (await noticeState(page)).shown, 5000);
            const allow = page.locator('[data-hyperion-cookie-notice] [data-hyperion-cookie-allow]');
            const found = (await allow.count()) > 0;
            if (found) await allow.click();
            const update = found ? await poll(async () => (await layer(page)).find(allGranted) ?? null, 3000) : null;
            const request = found ? await waitRoute(j, GTAG_SCRIPT, 3000) : null;
            const entries = await layer(page);
            check('consent (basic): Allow Cookies pushes one update with the four signals granted after the default, and the Google tag loads',
                found && !!update && deniedDefault(entries[0]) && update.index > 0 && entries.filter(isUpdate).length === 1 && !!request,
                JSON.stringify({ found, consents: entries.filter(isConsent).map((e) => `${e.arg}@${e.index}`), request: request?.url ?? null }));
        });

        applySettings({ 'hyperion/gtm/consent_mode': 'advanced' });
        await block('consent advanced', async () => {
            const j = await consentPage('consent advanced');
            const { page } = j;
            const first = await layer(page);
            const mount = await mountState(page);
            check('consent (advanced): the first data layer entry is the denied default', mount?.mode === 'advanced' && deniedDefault(first[0]), JSON.stringify({ mount, first: first[0] ?? null }).slice(0, 200));
            const point = await engage(page);
            const request = point ? await waitRoute(j, GTAG_SCRIPT, 2000) : null;
            const entries = await layer(page);
            check('consent (advanced): the Google tag loads after an interaction with the default still denied and no update',
                !!request && !entries.some(isUpdate) && deniedDefault(entries[0]), JSON.stringify({ request: request?.url ?? null, consents: entries.filter(isConsent).map((e) => e.arg) }));
        });

        applySettings({ 'hyperion/gtm/consent_mode': 'off' });
        await block('consent off', async () => {
            const j = await consentPage('consent off');
            const { page } = j;
            const mount = await mountState(page);
            const entries = await layer(page);
            check('consent (off): the mount is in off mode and the data layer holds no consent entry', mount?.mode === 'off' && entries.length > 0 && !entries.some(isConsent), JSON.stringify({ mount, entries: brief(entries) }));
            // Without Consent Mode the cookie notice still decides: the script waits for Allow Cookies.
            const notice = (await poll(async () => { const n = await noticeState(page); return n.shown ? n : null; }, 5000)) ?? await noticeState(page);
            const point = await engage(page);
            await quiet(page, 6000); // nothing reaches Google or the custom origin for 6 s after the click
            check('consent (off, no choice yet): the notice shows and no request reaches a Google host or the custom origin after a click and 6 s',
                !!mount?.required && notice.shown && !!point && j.google.length === 0, JSON.stringify({ required: !!mount?.required, notice: notice.shown, point, google: j.google.map((e) => e.url) }));
            const allow = page.locator('[data-hyperion-cookie-notice] [data-hyperion-cookie-allow]');
            const found = notice.allow && (await allow.count()) > 0;
            if (found) await allow.click();
            const request = found ? await waitRoute(j, GTAG_SCRIPT, 3000) : null;
            const after = await layer(page);
            check('consent (off): Allow Cookies loads the Google tag and the data layer still holds no consent entry',
                found && !!request && !after.some(isConsent), JSON.stringify({ allowShown: found, request: request?.url ?? null, consents: after.filter(isConsent).map((e) => `${e.arg}@${e.index}`) }));
        });

        applySettings({ 'web/cookie/cookie_restriction': '0', 'hyperion/gtm/consent_mode': 'basic' });
        await block('cookie restriction off', async () => {
            const j = await consentPage('restriction off');
            const { page } = j;
            const mount = await mountState(page);
            const entries = await layer(page);
            check('consent (restriction off): the mount has no consent-required and the data layer no consent entry', !!mount && mount.mode === 'basic' && !mount.required && entries.length > 0 && !entries.some(isConsent), JSON.stringify({ mount, entries: brief(entries) }));
            await quiet(page, 1500); // nothing for 1.5 s: the tag follows the interaction policy
            const early = j.google.filter((e) => GTAG_SCRIPT.test(e.url)).length;
            const point = await engage(page);
            const request = point ? await waitRoute(j, GTAG_SCRIPT, 1500) : null;
            check('consent (restriction off): the Google tag follows the load policy (none before the first interaction, within 1 s of it)',
                early === 0 && !!request && request.t - point.at <= 1000, JSON.stringify({ before: early, afterMs: request && point ? request.t - point.at : null }));
        });
    } finally {
        putBack(['web/cookie/cookie_restriction', 'hyperion/gtm/consent_mode']);
    }
}

// ------------------------------------------------------------ the redirect part
const tileButtonFor = (sku) => `[data-hyperion-tile][data-hyperion-product-meta*='"sku":"${sku}"'] form[hx-post*="checkout/cart/add"] button[type="submit"]`;
/** The SKU of the bag tile, or of the first tile with an Add to Cart form when the bag is not on the first page. */
// ------------------------------------------------------------ the policy part
const POLICY_PAGES = [['home', '/'], ['category', BAGS], ['product', PRODUCT], ['cart', '/checkout/cart/'], ['checkout', '/checkout/']];
/** The load end of the current document as an epoch, once the load event has ended. */
const loadEnded = (page) => poll(async () => (await probeState(page)).loadEpoch || null, 8000);
async function policyPart() {
    applySettings({ 'hyperion/gtm/enabled': '1', 'hyperion/gtm/container_id': CONTAINER.id, 'hyperion/gtm/script_origin': CONTAINER.origin, 'csp/mode/storefront/report_only': '0' });
    try {
        await block('policy: pages under the enforced policy', async () => {
            const seed = await newJourney('policy cart');
            await seed.page.goto(base + PRODUCT, { waitUntil: 'load' });
            await seed.page.click('#product_addtocart_form button[type="submit"]');
            await toast(seed.page);
            const storageState = await seed.ctx.storageState();
            await seed.ctx.close();
            // The pages are measured in a context of their own, with the cart of the first one: no pointer,
            // key or focus of the journey that filled the cart reaches them.
            const j = await newJourney('policy', { storageState });
            j.problems.push(...seed.problems);
            const { page } = j;
            let nonces = 0;
            for (const [name, address] of POLICY_PAGES) {
                j.google.length = 0;
                const response = await page.goto(base + address, { waitUntil: 'load' });
                const headers = response ? await response.allHeaders().catch(() => ({})) : {};
                const loadEpoch = await loadEnded(page);
                // Nobody touches the page: the script may leave on the idle path only.
                const request = loadEpoch ? await waitRoute(j, CONTAINER_SCRIPT, Math.max(0, loadEpoch + 15500 - Date.now())) : null;
                const probe = await probeState(page);
                const delta = request && loadEpoch ? request.t - loadEpoch : null;
                check(`policy (${name}): with nobody touching the page, nothing reaches Google before the container script, which leaves no sooner than the load event plus 4 s (300 ms margin)`,
                    delta !== null && delta >= 3700 && delta <= 15000 && (probe.engaged ?? []).length === 0 && j.google[0] === request,
                    JSON.stringify({ requestAfterLoadMs: delta, engaged: probe.engaged, browserMoves: probe.browserMoves, first: j.google[0]?.url ?? null }));
                check(`policy (${name}): the policy is enforced and reports no violation`,
                    !!headers['content-security-policy'] && (probe.violations ?? ['no probe']).length === 0,
                    JSON.stringify({ enforced: !!headers['content-security-policy'], violations: probe.violations }));
                if (probe.pageNonce) {
                    nonces += 1;
                    check(`policy (${name}): the container script carries the nonce of the page`, probe.scriptNonce === probe.pageNonce,
                        JSON.stringify({ script: probe.scriptNonce ? 'a nonce' : 'no nonce', same: probe.scriptNonce === probe.pageNonce }));
                }
            }
            check('policy: at least the checkout page has a nonce to hand on', nonces > 0, `${nonces} page(s) with a nonce`);
            check('policy: no page errors / HTTP 5xx', j.problems.length === 0, j.problems.slice(0, 4).join(' | '));
        });
        applySettings({ 'web/cookie/cookie_restriction': '1', 'hyperion/gtm/consent_mode': 'basic' });
        await block('policy: the cookie notice not answered', async () => {
            const j = await newJourney('policy consent');
            await j.page.goto(base + PRODUCT, { waitUntil: 'load' });
            const loadEpoch = await loadEnded(j.page);
            await quiet(j.page, Math.max(0, (loadEpoch || Date.now()) + 8000 - Date.now())); // past the idle path of an untouched page
            const probe = await probeState(j.page);
            check('policy: before the cookie notice is answered nothing reaches Google, also past the idle path of an untouched page (8 s)',
                !!loadEpoch && j.google.length === 0 && (probe.engaged ?? []).length === 0, JSON.stringify({ google: j.google.map((e) => e.url), engaged: probe.engaged }));
        });
    } finally {
        putBack(['hyperion/gtm/enabled', ...PART_PATHS, 'csp/mode/storefront/report_only', 'web/cookie/cookie_restriction', 'hyperion/gtm/consent_mode']);
    }
}

async function tileSku(page) {
    return page.evaluate(() => {
        const tiles = [...document.querySelectorAll('[data-hyperion-tile][data-hyperion-product-meta]')].filter((t) => t.querySelector('form[hx-post*="checkout/cart/add"] button[type="submit"]'));
        const skus = tiles.map((t) => { try { return JSON.parse(t.getAttribute('data-hyperion-product-meta')).sku; } catch (_e) { return ''; } }).filter(Boolean);
        return skus.includes('24-MB01') ? '24-MB01' : (skus[0] ?? '');
    }).catch(() => '');
}
async function redirectPart() {
    const sources = {
        tile: async (page, sku) => {
            await page.goto(base + BAGS, { waitUntil: 'load' });
            const chosen = sku || await tileSku(page);
            const button = page.locator(tileButtonFor(chosen)).first();
            if (!chosen || !(await button.count())) throw new Error(`no tile Add to Cart form for ${chosen || 'any product'} on the category page`);
            return { sku: chosen, button };
        },
        'product page': async (page) => {
            await page.goto(base + PRODUCT, { waitUntil: 'load' });
            return { sku: '24-MB01', button: page.locator('#product_addtocart_form button[type="submit"]') };
        },
    };
    const identities = [
        ['guest', async () => newJourney('redirect guest')],
        ['customer', async () => { const state = await ensureCustomer(); return state ? newJourney('redirect customer', { storageState: state }) : null; }],
    ];
    // The toast path first: the payload each add gives with the redirect off.
    const reference = {};
    const tileSkus = {};
    for (const [who, open] of identities) {
        await block(`redirect off (${who})`, async () => {
            const j = await open();
            if (!j) {
                console.log(`NOTE  redirect (${who}): no throwaway customer, the customer cases are skipped`);
                return;
            }
            for (const [where, prepare] of Object.entries(sources)) {
                const { sku, button } = await prepare(j.page, '');
                if (where === 'tile') tileSkus[who] = sku;
                await button.click();
                await toast(j.page);
                const adds = await pollEvents(j.page, 'add_to_cart', 1, 10000);
                reference[`${who} ${where}`] = adds.length === 1 ? adds[0].payload : null;
                console.log(`reference (${who}, ${where}, toast path): ${adds.length} add_to_cart ${JSON.stringify(adds[0]?.payload ?? null).slice(0, 160)}`);
            }
        });
    }
    applySettings({ 'checkout/cart/redirect_to_cart': '1' });
    try {
        for (const [who, open] of identities) {
            await block(`redirect on (${who})`, async () => {
                const j = await open();
                if (!j) {
                    skip(`redirect (${who}): add_to_cart reaches the cart page once`, 'the throwaway customer could not be registered (reCAPTCHA on customer_create?)');
                    return;
                }
                const { page } = j;
                for (const [where, prepare] of Object.entries(sources)) {
                    const label = `redirect (${who}, ${where})`;
                    const { button } = await prepare(page, where === 'tile' ? tileSkus[who] : '');
                    const headerMark = j.headerStates.length;
                    const docMark = j.documents.length;
                    await Promise.all([page.waitForURL(/\/checkout\/cart\/?(\?|$)/, { timeout: 30000 }).catch(() => {}), button.click()]);
                    await page.waitForLoadState('load').catch(() => {});
                    const onCart = /\/checkout\/cart\/?$/.test(new URL(page.url()).pathname);
                    await pollEvents(page, 'add_to_cart', 1, 15000);
                    await headerStateAfter(j, headerMark, 10000);
                    await quiet(page, 1000); // nothing more for 1 s
                    const adds = named(await layer(page), 'add_to_cart');
                    check(`${label}: the add lands on the cart page and its data layer gets exactly one add_to_cart`, onCart && adds.length === 1, JSON.stringify({ url: page.url().replace(base, ''), count: adds.length }));
                    const expected = reference[`${who} ${where}`] ?? null;
                    check(`${label}: the payload equals the one the same add gives with the redirect off`, adds.length === 1 && expected !== null && sameJson(adds[0].payload, expected),
                        JSON.stringify({ cart: adds[0]?.payload ?? null, toast: expected }).slice(0, 220));
                    const headerBodies = await Promise.all(j.headerStates.slice(headerMark).map((h) => h.body));
                    const cartDoc = j.documents.slice(docMark).filter((d) => /\/checkout\/cart\/?(\?|$)/.test(new URL(d.url).pathname + new URL(d.url).search)).at(-1);
                    const cartHtml = cartDoc ? await cartDoc.body : '';
                    const RECORD = 'data-hyperion-gtag-event="add_to_cart"';
                    const inHeader = headerBodies.some((b) => b.includes(RECORD));
                    check(`${label}: the record came with the header state answer and the cart HTML holds no add_to_cart record`, inHeader && !!cartDoc && !cartHtml.includes(RECORD),
                        JSON.stringify({ headerAnswers: headerBodies.length, inHeader, cartDocument: cartDoc ? cartDoc.status : null, inCartHtml: cartHtml.includes(RECORD) }));
                    const reloadMark = j.headerStates.length;
                    await page.reload({ waitUntil: 'load' });
                    await headerStateAfter(j, reloadMark, 10000);
                    await quiet(page, 1500); // nothing for 1.5 s after the reload
                    const again = named(await layer(page), 'add_to_cart');
                    check(`${label}: a reload of the cart sends no add_to_cart (after one on the first load)`, adds.length === 1 && again.length === 0, JSON.stringify({ first: adds.length, reload: again.length }));
                }
            });
        }
        applySettings({ 'web/cookie/cookie_restriction': '1', 'hyperion/gtm/consent_mode': 'basic' });
        await block('redirect with consent basic', async () => {
            const j = await newJourney('redirect consent');
            const { page } = j;
            const { button } = await sources.tile(page, tileSkus.guest || '');
            await Promise.all([page.waitForURL(/\/checkout\/cart\/?(\?|$)/, { timeout: 30000 }).catch(() => {}), button.click()]);
            await page.waitForLoadState('load').catch(() => {});
            await pollEvents(page, 'add_to_cart', 1, 15000);
            await quiet(page, 3000); // nothing reaches Google for 3 s without a choice
            const adds = named(await layer(page), 'add_to_cart');
            check('redirect (guest, consent basic): the add_to_cart entry is in the cart page\'s data layer and nothing reaches Google before a choice',
                adds.length === 1 && j.google.length === 0, JSON.stringify({ count: adds.length, google: j.google.map((e) => e.url) }));
            const allow = page.locator('[data-hyperion-cookie-notice] [data-hyperion-cookie-allow]');
            const found = (await allow.count()) > 0 && await allow.isVisible().catch(() => false);
            if (found) await allow.click();
            const request = found ? await waitRoute(j, GTAG_SCRIPT, 3000) : null;
            check('redirect (guest, consent basic): after Allow Cookies the tag loads with the add_to_cart entry queued', adds.length === 1 && !!request, JSON.stringify({ allowShown: found, request: request?.url ?? null }));
        });
    } finally {
        putBack(['checkout/cart/redirect_to_cart', 'web/cookie/cookie_restriction', 'hyperion/gtm/consent_mode']);
    }
}

// ------------------------------------------------------------ the map part
async function mapPart() {
    const { configSnapshot, restoreConfig } = makeConfigSnapshot(sql);
    const FIXTURE_CONFIG = ['sales/msrp/enabled', 'cataloginventory/options/stock_threshold_qty', 'cataloginventory/item_options/enable_qty_increments', 'cataloginventory/item_options/qty_increments'];
    const snapshots = FIXTURE_CONFIG.map((configPath) => [configPath, configSnapshot(configPath)]);
    const mapFixture = (args) => compose('php-fpm', `cd /var/www/html && php /tmp/sprint1-fixtures.php /var/www/html ${args}`, 'www-data').trim();
    const reindex = (codes) => magento(`indexer:reindex ${codes} 2>/dev/null | tail -1`);
    // Every step runs even when another one fails; resolves the labels of the failed steps.
    const undo = () => {
        const failedSteps = [];
        const steps = [
            ['MAP fixture removed', () => console.log('map fixture:', mapFixture('remove'))],
            ['MAP and stock settings restored', () => { for (const [configPath, snapshot] of snapshots) restoreConfig(configPath, snapshot); }],
            ['indexes rebuilt', () => reindex('catalog_product_price cataloginventory_stock inventory catalogsearch_fulltext')],
            ['caches flushed', () => flush()],
            ['MAP fixture file removed', () => compose('php-fpm', 'rm -f /tmp/sprint1-fixtures.php')],
        ];
        for (const [label, step] of steps) {
            try {
                step();
            } catch (e) {
                failedSteps.push(`${label}: ${firstLine(e)}`);
            }
        }
        return failedSteps;
    };
    const NAME = 'map: view_item and view_item_list leave out the price the page hides';
    execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', MAP_FIXTURES, 'php-fpm:/tmp/sprint1-fixtures.php']);
    const unregister = runConfig.onAbort('MAP fixture removed', () => { undo(); });
    try {
        // The precondition is what the fixture did (MAP "on gesture" on every child of MH01), never what the page
        // or its analytics record print: those come out of the price gate under test, so a regression of the gate
        // is a failed check here, not a skipped one.
        let applied = '';
        let childrenUnderMap = 0;
        try {
            applied = mapFixture('apply');
            console.log('map fixture:', applied);
            childrenUnderMap = Number(JSON.parse(applied.split('\n').filter(Boolean).at(-1) || '{}').msrp_children ?? 0);
            reindex('catalog_product_price cataloginventory_stock inventory catalog_product_attribute catalogsearch_fulltext');
            flush();
        } catch (e) {
            skip(NAME, `the MAP fixture (MAP on MH01) could not be applied: ${firstLine(e).slice(0, 120)}`);
            return;
        }
        if (!(childrenUnderMap > 0)) {
            skip(NAME, `the MAP fixture could not be applied: it put no child of MH01 under MAP (${applied.slice(0, 120)})`);
            return;
        }
        const productPath = sql("select request_path from url_rewrite where entity_type = 'product' and entity_id = (select entity_id from catalog_product_entity where sku = 'MH01') and store_id = 1 and redirect_type = 0 and metadata is null limit 1");
        if (!productPath) {
            skip(NAME, 'no URL of MH01 in the default store view');
            return;
        }
        // What the shopper sees: the minimum advertised price box of Magento_Msrp/templates/product/price/msrp.phtml
        // (`data-hyperion-msrp` is "gesture" for a price shown on request). Reported in the detail only.
        const msrpBox = (root) => {
            const box = root?.querySelector('[data-hyperion-msrp]');
            return box ? box.getAttribute('data-hyperion-msrp') : null;
        };
        await block('map', async () => {
            const j = await newJourney('map');
            const { page } = j;
            await page.goto(`${base}/${productPath}`, { waitUntil: 'load' });
            const shown = await page.evaluate(`(${msrpBox.toString()})(document.querySelector('#hyperion-product-price') || document)`).catch(() => null);
            const view = (await pollEvents(page, 'view_item', 1, 10000))[0] ?? null;
            const item = view?.payload?.items?.[0];
            check('map: view_item of a product whose price the page hides carries no price and no value', !!item && !('price' in item) && !('value' in (view.payload ?? {})),
                JSON.stringify({ msrpBox: shown, record: view?.payload ?? null }).slice(0, 220));
            const name = item?.item_name || 'Chaz Kangeroo Hoodie';
            await page.goto(base + `/catalogsearch/result/?q=${encodeURIComponent(name)}`, { waitUntil: 'load' });
            const tile = await page.evaluate(`(() => {
                const msrpBox = ${msrpBox.toString()};
                const tile = [...document.querySelectorAll('[data-hyperion-tile][data-hyperion-product-meta]')].find((t) => { try { return JSON.parse(t.getAttribute('data-hyperion-product-meta')).sku === 'MH01'; } catch (_e) { return false; } });
                return { found: !!tile, msrpBox: tile ? msrpBox(tile) : null };
            })()`).catch(() => ({ found: false, msrpBox: null }));
            const list = (await pollEvents(page, 'view_item_list', 1, 10000))[0] ?? null;
            const listItem = list?.payload?.items?.find((i) => i.item_id === 'MH01') ?? null;
            check('map: the view_item_list item of that product carries no price', !!listItem && !('price' in listItem),
                JSON.stringify({ tile: tile.found, msrpBox: tile.msrpBox, item: listItem, list: !!list }).slice(0, 220));
        });
    } finally {
        const failedSteps = undo();
        unregister();
        if (failedSteps.length) check('restore: MAP fixture removed and settings put back', false, failedSteps.join(' | '));
    }
}

// ------------------------------------------------------------ run
let pageCreated = false;
const unregisterPage = runConfig.onAbort('history page removed', () => {
    if (pageCreated) console.log(fixtures('remove'));
    compose('php-fpm', 'rm -f /tmp/sprint3-fixtures.php');
});
try {
    console.log(`parts: ${selected.join(', ')}`);
    const scoped = sql(`select concat(scope, ':', scope_id, ' ', path) from core_config_data where scope <> 'default' and path in (${[...Object.keys(BASE_CONFIG), ...PART_PATHS].map((p) => `'${p}'`).join(', ')})`);
    if (scoped) console.log(`NOTE  settings stored for a website or a store view win over the default scope this run writes: ${scoped.split('\n').join(', ')}`);
    execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', FIXTURES, 'php-fpm:/tmp/sprint3-fixtures.php']);
    for (const [configPath, value] of Object.entries(BASE_CONFIG)) runConfig.set(configPath, value);
    if (want('journeys')) {
        pageCreated = true;
        console.log(fixtures('page'));
    }
    flush();
    console.log('config set: bank transfer, purchase order, check payee, GA4 + Ads test ids, direct mode, cookie restriction off, redirect to cart off' + (pageCreated ? ', history page' : ''));
    const partFunctions = { journeys: journeysPart, container: containerPart, consent: consentPart, policy: policyPart, redirect: redirectPart, map: mapPart };
    for (const part of PARTS) {
        if (!want(part)) continue;
        console.log(`== part: ${part}`);
        try {
            await partFunctions[part]();
        } catch (e) {
            check(`${part}: part completed`, false, firstLine(e));
        }
    }
} catch (e) {
    check('script completed', false, firstLine(e));
} finally {
    // Every step runs even when another one throws; a step that fails is a failed check.
    const steps = [
        ['browser closed', () => browser.close()],
        ['settings restored', () => { const failedPaths = runConfig.restoreAll(); if (failedPaths.length) throw new Error(failedPaths.join(', ')); }],
        ['fixtures removed', () => { if (pageCreated) console.log(fixtures('remove')); }],
        ['fixture file removed', () => compose('php-fpm', 'rm -f /tmp/sprint3-fixtures.php')],
        ['cache flushed', () => flush()],
    ];
    let restored = true;
    for (const [label, step] of steps) {
        try {
            await step();
        } catch (e) {
            restored = false;
            check(`restore: ${label}`, false, firstLine(e));
        }
    }
    unregisterPage();
    console.log(restored ? 'config restored' : 'config NOT fully restored, see the failed restore checks');
}
const unexpected = googleLog.filter((e) => !EXPECTED_REQUESTS.some((re) => re.test(e.url)));
check('route: every request to a Google host or to the custom origin was answered by the script and was one the script expected', unexpected.length === 0,
    `${googleLog.length} answered; unexpected: ${[...new Set(unexpected.map((e) => e.url.slice(0, 90)))].join(' | ') || 'none'}`);
if (externalHosts.size) console.log(`NOTE  other hosts contacted by the pages (not answered by the script): ${[...externalHosts].sort().join(', ')}`);
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, parts: selected, total: results.length, passed: results.length - failed.length, skipped: skipped.length, failed: failed.map((f) => f.name), skippedChecks: skipped.map((s) => s.name) }, null, 2));
console.log(`${results.length - failed.length} / ${results.length} passed, ${skipped.length} skipped`);
process.exit(failed.length ? 1 : 0);
