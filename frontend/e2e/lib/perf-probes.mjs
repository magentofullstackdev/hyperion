// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// The interaction and load probes of pw-perf.mjs (PW_PERF_PROBES). Phone profile: 390x844 at three device
// pixels per CSS pixel, touch. Every measurement is taken twice, for two different questions:
//
//   inpMs       CPU throttled 4x (CDP): the worst `PerformanceEventTiming.duration` of the interaction, in
//               steps of 8 ms, observed from 16 ms on. `<16` means that no event took longer than one frame.
//   longTasks   the same run: the tasks over 50 ms that started within a second of the interaction.
//   feedbackMs  not throttled: from the first event of the interaction to the first frame in which the page
//               shows its result, network included (typing includes the typing itself). It follows the throttled
//               run on the same addresses, so a public fragment comes from Varnish, not from PHP.
//   requests    the store's own calls from the interaction until the page has been quiet for two seconds.
//
// No order is placed. Guest carts stay in the store.

import { X509Certificate, createHash } from 'node:crypto';
import { connect } from 'node:tls';

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true };
const CPU_RATE = 4;
const GRID = '#hyperion-product-grid';
const CART_ROW = 'li[data-item-id]';
// A step that leaves nothing to see: its requests and its event timing count.
const NO_RESULT = 'return true;';
export const PROBE_PARTS = ['load', 'interactions', 'checkout'];

/**
 * Chromium keeps nothing in its HTTP cache that came with a certificate error, so a second load from a store with
 * a self-signed certificate would be a first one. Launch options that trust exactly the key this store shows.
 */
export async function trustStore(base, options) {
    const { protocol, hostname, port } = new URL(base);
    if (protocol !== 'https:') return options;
    const key = await new Promise((resolve) => {
        const socket = connect({ host: hostname, port: Number(port) || 443, servername: hostname, rejectUnauthorized: false, timeout: 5000 }, () => {
            const { raw } = socket.getPeerCertificate();
            socket.end();
            resolve(createHash('sha256').update(new X509Certificate(raw).publicKey.export({ type: 'spki', format: 'der' })).digest('base64'));
        });
        // Not reachable by this name from here (PW_HOST_RESOLVER): the load table then says "jsFromCache": 0.
        for (const event of ['error', 'timeout']) socket.on(event, () => { socket.destroy(); resolve(null); });
    });
    return key === null ? options : { ...options, args: [...(options.args ?? []), `--ignore-certificate-errors-spki-list=${key}`] };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Runs before the page's own scripts: collects event timings and long tasks, times a result on request. */
function instrument() {
    const probe = { events: [], tasks: [], first: null, shown: null };
    window.__perfProbe = probe;
    const observe = (type, list, options) => {
        try { new PerformanceObserver((l) => list.push(...l.getEntries().map((e) => ({ name: e.name, start: e.startTime, ms: e.duration })))).observe({ type, buffered: true, ...options }); } catch { /* not supported */ }
    };
    observe('event', probe.events, { durationThreshold: 16 });
    observe('longtask', probe.tasks);
    // `done` returns true once the page shows the result.
    probe.arm = (done) => {
        Object.assign(probe, { events: [], tasks: [], first: null, shown: null });
        observe('event', probe.events, { durationThreshold: 16 });
        observe('longtask', probe.tasks);
        const armed = performance.now();
        const start = (event) => { probe.first ??= event.timeStamp; };
        for (const type of ['pointerdown', 'keydown', 'change']) window.addEventListener(type, start, { capture: true, once: true });
        const tick = () => {
            if (probe.first !== null && done()) { probe.shown = performance.now(); return; }
            if (performance.now() - armed < 20000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    };
}

/**
 * @param {object} o
 * @param {import('@playwright/test').Browser} o.browser
 * @param {string} o.base store URL without a trailing slash
 * @param {(path: string) => string} o.u adds the URL suffix of the store
 * @param {string[]} o.parts of PROBE_PARTS
 */
export async function runPerfProbes({ browser, base, u, parts }) {
    const category = u('/women/tops-women.html');
    const configurable = u('/chaz-kangeroo-hoodie.html');
    const simple = u('/joust-duffle-bag.html');
    const failures = [];

    const open = async (path, throttled) => {
        const ctx = await browser.newContext(PHONE);
        await ctx.addInitScript(instrument);
        const page = await ctx.newPage();
        const requests = [];
        const running = new Set();
        let lastCall = 0;
        const isCall = (request) => request.url().startsWith(base) && ['xhr', 'fetch'].includes(request.resourceType());
        const ended = (request) => { if (running.delete(request)) lastCall = Date.now(); };
        page.on('request', (request) => { if (isCall(request)) { running.add(request); lastCall = Date.now(); } });
        page.on('requestfailed', ended);
        page.on('requestfinished', (request) => {
            if (!isCall(request)) return;
            ended(request);
            const path = new URL(request.url()).pathname;
            const timing = request.timing();
            requests.push({ call: `${request.method()} ${path.replace(/^\/rest\/[^/]+\/V1\//, 'REST ').replace(/(carts\/)[A-Za-z0-9]{20,}/, '$1:id')}`, ms: Math.round(timing.responseEnd - timing.requestStart) });
        });
        await page.goto(base + path, { waitUntil: 'networkidle' });
        /** Waits until no call has run for `ms`, 15 seconds at most. */
        const quiet = async (ms) => {
            const from = Date.now();
            while ((running.size > 0 || Date.now() - Math.max(from, lastCall) < ms) && Date.now() - from < 15000) await sleep(50);
        };
        const cdp = await ctx.newCDPSession(page);
        const throttle = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate });
        return { ctx, page, requests, quiet, throttle: throttled ? throttle : async () => {} };
    };

    /** One interaction on an open page: `act` performs it, `shows` (a function body) tells that its result is there. */
    const measure = async ({ page, requests, quiet, throttle }, { act, shows }) => {
        await quiet(300);
        if (shows !== NO_RESULT && await page.evaluate(`(() => { ${shows} })()`)) throw new Error('the page shows the result before the interaction');
        await throttle(CPU_RATE);
        // An expression, not `new Function` in the page: the policy of the checkout may forbid eval.
        await page.evaluate(`window.__perfProbe.arm(() => { ${shows} })`);
        const from = requests.length;
        await act(page);
        await page.waitForFunction(() => window.__perfProbe.shown !== null, null, { timeout: 15000 });
        // Longer than any delay of the storefront's own calls (1.5 s): a step without a request has none.
        await quiet(2000);
        await throttle(1);
        const result = await page.evaluate(() => {
            const { first, shown, events, tasks } = window.__perfProbe;
            return { feedback: Math.round(shown - first), inp: Math.max(0, ...events.filter((e) => e.start >= first - 1).map((e) => e.ms)), tasks: tasks.filter((t) => t.start >= first - 1 && t.start < shown + 1000).map((t) => Math.round(t.ms)) };
        });
        return { ...result, requests: requests.slice(from).map(({ call, ms }) => `${call} ${ms} ms`) };
    };

    /** Runs a list of interactions of one journey, throttled and then not, each on a fresh visitor. */
    const journey = async (path, prepare, steps) => {
        const rows = steps.map(({ name }) => ({ name }));
        for (const throttled of [true, false]) {
            const session = await open(path, throttled);
            try {
                await prepare?.(session.page);
                for (const [i, step] of steps.entries()) {
                    try {
                        await step.before?.(session.page);
                        const m = await measure(session, step);
                        // A native list is set by the script, not pressed: no event to time.
                        if (throttled) Object.assign(rows[i], { inpMs: step.native ? null : m.inp === 0 ? '<16' : m.inp, longTasks: m.tasks });
                        else Object.assign(rows[i], { ...(step.silent ? {} : { feedbackMs: m.feedback }), requests: m.requests });
                    } catch (error) {
                        failures.push(`${step.name} (${throttled ? 'throttled' : 'not throttled'}): ${String(error.message).split('\n')[0]}`);
                    }
                }
            } finally {
                await session.ctx.close();
            }
        }
        return rows;
    };

    const tap = (selector) => (page) => page.locator(selector).first().tap();
    const visible = (selector) => `return !!document.querySelector(${JSON.stringify(selector)})?.checkVisibility();`;
    // The drawer renders its lines in its shadow root.
    const cartNode = (selector) => `document.querySelector('hyperion-mini-cart').shadowRoot.querySelector('${selector}')`;
    const defined = (name) => (page) => page.waitForFunction((n) => !!customElements.get(n), name, { timeout: 20000 });
    const swapped = `const old = document.querySelector('${GRID} [data-perf-old]'); return !old && !!document.querySelector('${GRID} [data-hyperion-tiles] > li');`;
    const markGrid = (page) => page.evaluate((grid) => document.querySelector(`${grid} [data-hyperion-tiles]`).setAttribute('data-perf-old', ''), GRID);
    const toast = `const n = document.querySelector('#hyperion-notification'); return !!n && !n.hidden && n.innerText.trim() !== '';`;
    const escape = async (page) => { await page.keyboard.press('Escape'); await sleep(500); };
    const addToCart = async (page) => {
        await page.locator('#product_addtocart_form button[type="submit"]').first().tap();
        await page.waitForFunction(`(() => { ${toast} })()`, null, { timeout: 20000 });
    };

    const interactions = async () => [
        ...await journey('/', null, [
            { name: 'open the menu', act: tap('hyperion-dropdown[placement="drawer"] [slot="trigger"]'), shows: `return document.querySelector('hyperion-dropdown[placement="drawer"]').hasAttribute('open');` },
            { name: 'type in the search', before: async (page) => { await escape(page); await page.locator('#search-toggle').tap(); await sleep(400); }, act: (page) => page.keyboard.type('jack', { delay: 60 }), shows: visible('[data-hyperion-suggest-section="products"]') },
        ]),
        ...await journey(simple, null, [
            { name: 'add to cart', act: tap('#product_addtocart_form button[type="submit"]'), shows: toast },
            { name: 'open the mini-cart', before: () => sleep(800), act: tap('hyperion-mini-cart [slot="trigger"]'), shows: `return ${cartNode(CART_ROW)}?.checkVisibility();` },
            { name: 'raise a quantity in the mini-cart', before: () => sleep(500), act: tap(`hyperion-mini-cart ${CART_ROW} [data-hyperion-minicart-qty-step="1"]`), shows: `return ${cartNode(`${CART_ROW} [data-hyperion-minicart-qty]`)}?.value === '2';` },
        ]),
        ...await journey(configurable, defined('hyperion-swatches'), [
            { name: 'open the gallery zoom', before: defined('hyperion-gallery'), act: tap('hyperion-gallery [part="expand-button"]'), shows: visible('.pswp') },
            { name: 'select a swatch', before: async (page) => { await sleep(600); await escape(page); }, act: tap('hyperion-swatches [data-option-id]'), shows: `return !!document.querySelector('hyperion-swatches').shadowRoot.querySelector('[data-option-id][aria-checked="true"]');` },
        ]),
        ...await journey(simple, null, [
            { name: 'add from the sticky bar', before: async (page) => { await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight / 2, behavior: 'instant' })); await sleep(900); }, act: tap('[data-hyperion-sticky-atc] [data-hyperion-atc]'), shows: toast },
        ]),
        ...await journey(category, null, [
            { name: 'change the sort order', native: true, before: markGrid, act: (page) => page.selectOption(`${GRID} select[name="product_list_order"]`, 'name'), shows: swapped },
            { name: 'open the filter drawer', before: () => sleep(500), act: tap('[data-hyperion-filter-open]'), shows: `return document.querySelector('#hyperion-filter-drawer').hasAttribute('open');` },
            {
                name: 'open a filter group',
                before: async (page) => {
                    await sleep(600);
                    await page.evaluate(() => document.querySelector('#hyperion-filter-drawer details[data-hyperion-filter]:not([open])').setAttribute('data-perf-group', ''));
                },
                act: tap('#hyperion-filter-drawer details[data-perf-group] summary'),
                shows: `return document.querySelector('#hyperion-filter-drawer details[data-perf-group]').open;`,
            },
            { name: 'apply a filter', before: markGrid, act: tap('#hyperion-filter-drawer details[data-perf-group] a[hx-get]'), shows: swapped },
        ]),
        ...await journey(category, null, [
            { name: 'open the quick add', act: tap('[data-hyperion-tile] a[data-hyperion-quick-add]'), shows: `const d = document.querySelector('dialog#hyperion-quick-add'); return !!d?.open && !!d.querySelector('[data-hyperion-quick-add-content]');` },
        ]),
    ];

    // The load of a page on a warm HTTP cache (`jsFromCache` says how warm), throttled; the middle of three.
    const load = async () => {
        const rows = {};
        for (const [name, path] of [['home', '/'], ['category', category], ['product', configurable]]) {
            const runs = [];
            for (let i = 0; i < 3; i++) {
                const { ctx, page } = await open(path, false);
                const next = await ctx.newPage();
                await page.close();
                const cdp = await ctx.newCDPSession(next);
                await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE });
                await next.goto(base + path, { waitUntil: 'networkidle' });
                await sleep(1000);
                runs.push(await next.evaluate(() => {
                    const size = (test) => performance.getEntriesByType('resource').filter((r) => test.test(r.name));
                    // `encodedBodySize` counts a file from the HTTP cache too, `transferSize` does not.
                    const kb = (list) => +(list.reduce((sum, r) => sum + r.encodedBodySize, 0) / 1024).toFixed(1);
                    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
                    const tasks = window.__perfProbe.tasks;
                    const js = size(/\.m?js(\?|$)/);
                    return { fcpMs: Math.round(fcp), longTasks: tasks.map((t) => Math.round(t.ms)), tbtMs: Math.round(tasks.filter((t) => t.start + t.ms > fcp).reduce((sum, t) => sum + Math.max(0, t.ms - 50), 0)), jsRequests: js.length, jsFromCache: js.filter((r) => r.transferSize === 0 && r.encodedBodySize > 0).length, jsKB: kb(js), cssKB: kb(size(/\.css(\?|$)/)) };
                }));
                await ctx.close();
            }
            const middle = median(runs.map((r) => r.tbtMs));
            rows[name] = runs.find((r) => r.tbtMs === middle);
        }
        return rows;
    };

    // The guest checkout up to, never including, Place Order (needs two shipping methods of different price): requests per step, the document's TTFB.
    const checkout = async () => {
        const field = (name) => `#hc-shipping-${name}`;
        const total = 'summary-totals [data-total="grand_total"] dd';
        const prepare = async (page) => {
            await addToCart(page);
            await page.goto(`${base}/checkout/`, { waitUntil: 'networkidle' });
            await page.waitForSelector('#hc-contact-email', { timeout: 40000 });
        };
        const steps = [
            { name: 'type in a field', before: (page) => page.locator(field('firstname')).tap(), act: (page) => page.keyboard.type('Load', { delay: 60 }), silent: true, shows: `return document.querySelector('${field('firstname')}').value === 'Load';` },
            { name: 'leave the email', before: (page) => page.fill('#hc-contact-email', `perf.${Date.now()}@example.com`), act: (page) => page.keyboard.press('Tab'), silent: true, shows: NO_RESULT },
            {
                name: 'complete the address',
                before: async (page) => {
                    await page.fill(field('lastname'), 'Probe');
                    await page.selectOption(field('country_id'), 'US');
                    await page.fill(field('street_0'), '1 Flow Street');
                    await page.fill(field('city'), 'Calder');
                    await page.selectOption(field('region_id'), { label: 'Michigan' });
                    await page.fill(field('telephone'), '5552293326');
                    await page.locator(field('postcode')).tap();
                },
                // The last field the rates need.
                act: (page) => page.keyboard.type('49628', { delay: 60 }),
                shows: `return !!document.querySelector('input[id^="hc-ship-"]:checked') && document.querySelector('[data-hyperion-place-order] button')?.getAttribute('aria-busy') !== 'true';`,
            },
            {
                name: 'choose another shipping method',
                before: async (page) => { await sleep(2500); await page.evaluate((sel) => { window.__perfTotal = document.querySelector(sel)?.textContent; }, total); },
                act: tap('input[id^="hc-ship-"]:not(:checked):not([disabled])'),
                shows: `const now = document.querySelector('${total}')?.textContent; return !!now && now !== window.__perfTotal;`,
            },
            { name: 'open the billing address', before: () => sleep(1500), act: tap('label[for$="billing_same_as_shipping"]'), shows: visible('#hc-billing-firstname') },
            { name: 'close the billing address', before: () => sleep(800), act: tap('label[for$="billing_same_as_shipping"]'), shows: `return !document.querySelector('#hc-billing-firstname')?.checkVisibility();` },
            { name: 'change the country', native: true, silent: true, before: () => sleep(800), act: (page) => page.selectOption(field('country_id'), 'IT'), shows: NO_RESULT },
        ];
        const rows = await journey(simple, prepare, steps);
        const { ctx, page } = await open(simple, false);
        await addToCart(page);
        const ttfbMs = [];
        for (let i = 0; i < 4; i++) {
            // Not before the page is quiet: PHP answers one request of a session at a time, so a load that
            // starts while the page before still asks would measure that wait.
            await page.goto(`${base}/checkout/`, { waitUntil: 'networkidle' });
            ttfbMs.push(await page.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return Math.round(n.responseStart - n.requestStart); }));
        }
        await ctx.close();
        return { steps: rows, ttfbMs };
    };

    const run = { load, interactions, checkout };
    const result = { profile: `390x844 at 3x, touch; inpMs, longTasks and the load table with the CPU throttled ${CPU_RATE}x`, taken: new Date().toISOString() };
    for (const part of parts) result[part] = await run[part]();
    return { ...result, failures };
}
