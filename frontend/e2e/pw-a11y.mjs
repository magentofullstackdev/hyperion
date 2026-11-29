// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Accessibility gate: axe-core, injected
// from the workspace's devDependency, scans the home page, a category, a
// product page, the login, registration and contact forms, the cart, a CMS
// page, the 404 page and the PageBuilder kitchen sink page (when the store
// has it) with its default rule set (every rule that is not experimental:
// WCAG 2.x A / AA and the best practices). Any `critical` or `serious`
// violation fails the run; `moderate` and `minor` ones are listed as
// warnings. A page error fails the page too. Open states follow: the search
// suggestions of the header, the filter drawer of a listing on a phone and
// the quick add dialog. The checkout follows with a product in the cart,
// scanned twice: as it loads, and with the billing address form open next to
// the shipping one after a press on Place Order with nothing filled in (every
// error message showing). There a duplicate id or a second main landmark
// fails the run whatever impact the rule carries.
// Then a forced colors pass (axe again, plus what axe cannot judge: the color
// swatches keep distinct backgrounds, primary buttons keep a visible edge, the
// focused control keeps a visible outline), a reduced motion pass (the
// navigation drawer, the mini-cart, the filter drawer and the quick add
// dialog are at their final place 50 ms after they open) and a target size
// pass on a phone (no interactive element under 24 x 24 CSS px without 24 px
// of spacing on a listing, a product page, the cart and the open mini-cart).
// node e2e/pw-a11y.mjs <baseUrl> [--only=<parts>] [--dump=<file>] [--shots=<dir>]
//   --only  comma separated: pages, states, checkout, forced-colors,
//           reduced-motion, targets (default: all of them)
//   --dump  writes every violation with its nodes (selector, HTML, failure summary) to a JSON file
//   --shots saves the screenshots of the forced colors pass into that directory
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
// PW_HOST_RESOLVER="MAP shop.example 10.0.0.4" resolves an install's host that is
// not in /etc/hosts.
import { createRequire } from 'node:module';
import path from 'node:path';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { ON_INTENT_ELEMENTS } from './lib/page-probes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const base = (process.argv[2] || '').replace(/\/$/, '');
const u = makeUrl(await resolveUrlSuffix(base));
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl>');
    process.exit(2);
}
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});
let axePath;
try {
    axePath = require.resolve('axe-core/axe.min.js');
} catch (_e) {
    console.error('axe-core is not installed: run `pnpm install --frozen-lockfile` in the frontend workspace (`frontend/`) first.');
    process.exit(2);
}

const NOT_FOUND = '/no-such-page-for-accessibility';
// [name, path, expected status, optional]: an optional page the store does not have (404) is skipped.
const PAGES = [
    ['home', '/', 200],
    ['category', u('/women.html'), 200],
    ['product', u('/joust-duffle-bag.html'), 200],
    ['login', '/customer/account/login/', 200],
    ['register', '/customer/account/create/', 200],
    ['contact', '/contact/', 200],
    ['cart', '/checkout/cart/', 200],
    ['cms page', '/about-us', 200],
    ['not found', NOT_FOUND, 404],
    ['kitchen sink', '/pb-kitchen-sink', 200, true],
];
const FAILING = new Set(['critical', 'serious']);
// Options are written --name=value.
const option = (name) => (process.argv.find((a) => a.startsWith(name + '=')) ?? '').slice(name.length + 1);
const PARTS = ['pages', 'states', 'checkout', 'forced-colors', 'reduced-motion', 'targets'];
const only = option('--only') ? option('--only').split(',').map((p) => p.trim()).filter(Boolean) : PARTS;
if (only.some((p) => !PARTS.includes(p))) {
    console.error('--only takes: ' + PARTS.join(', '));
    process.exit(2);
}
const want = (part) => only.includes(part);
const dumpFile = option('--dump');
const shotsDir = option('--shots') ? path.resolve(option('--shots')) : '';
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const dump = [];
const CHECKOUT_PRODUCT = u('/fusion-backpack.html');
const CATEGORY = u('/women/tops-women.html');
const CONFIGURABLE = u('/radiant-tee.html');
// Rules the checkout must pass at any impact: the two address forms share field names, and the theme owns the main landmark.
const CHECKOUT_STRICT = new Set(['duplicate-id', 'duplicate-id-aria', 'duplicate-id-active', 'landmark-no-duplicate-main', 'landmark-one-main']);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1366, height: 900 } };

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 400) : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const describeViolation = (v) => {
    const targets = v.nodes.slice(0, 3).map((n) => (Array.isArray(n.target) ? n.target.join(' >>> ') : String(n.target)));
    return `${v.id} [${v.impact}] ${v.nodes.length} node${v.nodes.length === 1 ? '' : 's'}: ${targets.join(' | ')}`;
};

const browser = await chromium.launch({ headless: true, ...launchOptions() });
const warnings = [];

// A page with its own error list and its axe scan.
const openPage = async (contextOptions) => {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...contextOptions });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 160)));
    // The elements that load on intent (lib/page-probes.mjs) are not waited for: they stay undefined until used.
    const waitForComponents = () => page.evaluate((intent) => Promise.all(
        [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.startsWith('hyperion-') && !intent.includes(n)))]
            .map((n) => Promise.race([customElements.whenDefined(n), new Promise((r) => setTimeout(r, 3000))]))
    ), Object.keys(ON_INTENT_ELEMENTS));
    // `disabled` names axe rules that cannot judge the page in this mode.
    const scan = async (name, pagePath, status, { strict = new Set(), expected = 200, disabled = [] } = {}) => {
        await sleep(500);
        // A page under an enforced content security policy refuses the script tag: the source is evaluated there.
        if (!(await page.evaluate(() => !!window.axe))) await page.addScriptTag({ path: axePath }).catch(() => page.evaluate(readFileSync(axePath, 'utf8')));
        const axe = await page.evaluate(async (off) => {
            const r = await window.axe.run(document, { resultTypes: ['violations'], rules: Object.fromEntries(off.map((id) => [id, { enabled: false }])) });
            return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => ({ target: n.target, html: n.html, failureSummary: n.failureSummary })) }));
        }, disabled);
        dump.push({ name, path: pagePath, violations: axe });
        const failing = axe.filter((v) => FAILING.has(v.impact) || strict.has(v.id));
        const minor = axe.filter((v) => !failing.includes(v));
        for (const v of failing) {
            console.log(`  VIOLATION  ${name} ${pagePath}: ${describeViolation(v)}  (${v.help})`);
            for (const n of v.nodes.slice(0, 12)) console.log(`             ${(Array.isArray(n.target) ? n.target.join(' >>> ') : String(n.target))}  ${String(n.html).replace(/\s+/g, ' ').slice(0, 260)}  [${String(n.failureSummary).replace(/\s+/g, ' ').slice(0, 240)}]`);
        }
        for (const v of minor) {
            const line = `${name} ${pagePath}: ${describeViolation(v)}  (${v.help})`;
            warnings.push(line);
            console.log(`  WARN       ${line}`);
        }
        check(`${name} ${pagePath}: HTTP ${status}, no critical or serious axe violation`, status === expected && failing.length === 0, failing.length ? `${failing.length} failing rule${failing.length === 1 ? '' : 's'}, ${minor.length} warning${minor.length === 1 ? '' : 's'}` : `${axe.length} warning${axe.length === 1 ? '' : 's'}`);
        check(`${name} ${pagePath}: no page errors`, pageErrors.length === 0, pageErrors.join(' | '));
    };
    const visit = async (pagePath) => {
        pageErrors.length = 0;
        const response = await page.goto(base + pagePath, { waitUntil: 'networkidle' });
        // The header state and the component chunks arrive after load.
        await waitForComponents();
        return response ? response.status() : 0;
    };
    const addToCart = async (productPath) => {
        await page.goto(base + productPath, { waitUntil: 'networkidle' });
        await Promise.all([
            page.waitForResponse((r) => /checkout\/cart\/add/.test(r.url()), { timeout: 30000 }),
            page.click('#product_addtocart_form button[type="submit"]'),
        ]);
        await sleep(800);
    };
    return { ctx, page, pageErrors, scan, visit, waitForComponents, addToCart, close: () => ctx.close() };
};

// A trigger of the quick add contract, fixed in a corner (the tiles get theirs in a later release); returns
// whether the dialog opened with the product's options.
const openQuickAdd = async (page) => {
    const productId = await page.evaluate(() => (document.querySelector('hyperion-quick-add') ? document.querySelector('[data-hyperion-tile]:has([data-hyperion-tile-color])')?.getAttribute('data-product-id') ?? '' : null));
    if (productId === null) return { skipped: 'the listing prints no quick add dialog (the quick add is off)' };
    await page.evaluate((id) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'hyperion-e2e-quick-add';
        b.textContent = 'Quick add';
        b.setAttribute('data-hyperion-quick-add', id);
        b.style.cssText = 'position: fixed; inset-block-end: 8px; inset-inline-start: 8px; z-index: 2147483000;';
        document.body.appendChild(b);
    }, productId);
    await page.hover('#hyperion-e2e-quick-add').catch(() => {});
    await page.click('#hyperion-e2e-quick-add');
    const opened = await page.waitForSelector('dialog#hyperion-quick-add[open]', { timeout: 15000 }).then(() => true).catch(() => false);
    return { productId, opened };
};
const quickAddLoaded = (page) => page.waitForFunction(() => {
    const content = document.querySelector('dialog#hyperion-quick-add [data-hyperion-quick-add-content]');
    return !!content && content.checkVisibility();
}, null, { timeout: 20000 }).then(() => true).catch(() => false);

try {
    if (want('pages')) {
        const p = await openPage(DESKTOP);
        for (const [name, pagePath, expected, optional] of PAGES) {
            const status = await p.visit(pagePath);
            if (optional && status === 404) {
                console.log(`SKIP  ${name} ${pagePath}: the store has no such page`);
                continue;
            }
            await p.scan(name, pagePath, status, { expected });
        }
        await p.close();
    }

    if (want('states')) {
        // The search suggestions of the header, open with results.
        {
            const p = await openPage(DESKTOP);
            const status = await p.visit('/');
            await p.page.click('#search-toggle');
            await p.page.locator('#header-search-input').pressSequentially('bag', { delay: 60 });
            const shown = await p.page.waitForFunction(() => [...document.querySelectorAll('#hyperion-suggest-listbox [role="option"]')].some((o) => o.checkVisibility()), null, { timeout: 15000 }).then(() => true).catch(() => false);
            check('search suggestions: the header search shows options for "bag"', shown);
            await p.scan('search suggestions open', '/', status);
            await p.close();
        }
        // The filter drawer of a listing on a phone.
        {
            const p = await openPage(PHONE);
            const status = await p.visit(CATEGORY);
            await p.page.click('[data-hyperion-filter-open]');
            const opened = await p.page.waitForFunction(() => document.querySelector('#hyperion-filter-drawer')?.hasAttribute('open'), null, { timeout: 10000 }).then(() => true).catch(() => false);
            await sleep(600);
            check('filter drawer (phone): the Filters button opens the drawer', opened);
            await p.scan('filter drawer open (phone)', CATEGORY, status);
            await p.close();
        }
        // The quick add dialog with the options of a configurable product.
        {
            const p = await openPage(DESKTOP);
            const status = await p.visit(CATEGORY);
            const quick = await openQuickAdd(p.page);
            if (quick.skipped) {
                console.log(`SKIP  quick add dialog open: ${quick.skipped}`);
            } else {
                const loaded = quick.opened && await quickAddLoaded(p.page);
                check('quick add: the dialog opens with the options of the product', loaded, JSON.stringify(quick));
                await p.scan('quick add dialog open', CATEGORY, status);
            }
            await p.close();
        }
    }

    // ---- the checkout, with a product in the cart
    if (want('checkout')) {
        const p = await openPage(DESKTOP);
        const { page } = p;
        try {
            await p.addToCart(CHECKOUT_PRODUCT);
            p.pageErrors.length = 0;
            const response = await page.goto(base + '/checkout/', { waitUntil: 'networkidle' });
            const status = response ? response.status() : 0;
            const placeOrder = page.locator('[data-hyperion-place-order] button');
            await placeOrder.waitFor({ timeout: 45000 });
            await p.waitForComponents();
            await p.scan('checkout', '/checkout/', status, { strict: CHECKOUT_STRICT });

            // Both address forms, then the press that reveals every error of the incomplete forms.
            p.pageErrors.length = 0;
            const sameAsShipping = page.locator('hc-checkbox[name="billing_same_as_shipping"] input[type="checkbox"]');
            if (await sameAsShipping.isChecked()) await sameAsShipping.click();
            const billingOpen = await page.waitForSelector('#hc-billing-firstname', { timeout: 15000 }).then(() => true).catch(() => false);
            // The control is aria-disabled until the forms are complete and still answers a press.
            await placeOrder.click({ force: true });
            const errorsShown = await page.waitForSelector('checkout-app [aria-invalid="true"]', { timeout: 15000 }).then(() => true).catch(() => false);
            await sleep(700);
            const state = await page.evaluate(() => ({
                forms: document.querySelectorAll('checkout-app address-form').length,
                invalid: document.querySelectorAll('checkout-app [aria-invalid="true"]').length,
                focus: document.activeElement ? document.activeElement.localName + (document.activeElement.id ? '#' + document.activeElement.id : '') : '',
            }));
            check('checkout /checkout/: the billing address form opens next to the shipping one and a press on Place Order shows the errors of the incomplete forms', billingOpen && errorsShown && state.forms === 2, JSON.stringify(state));
            await p.scan('checkout, both address forms and the errors of an early press', '/checkout/', status, { strict: CHECKOUT_STRICT });
        } catch (e) {
            check('checkout scans completed', false, e.message);
        }
        await p.close();
    }

    // ---- forced colors: axe, then what it cannot judge
    if (want('forced-colors')) {
        const p = await openPage({ ...DESKTOP, forcedColors: 'active' });
        const { page } = p;
        for (const [name, pagePath] of [['home', '/'], ['category', CATEGORY], ['product', CONFIGURABLE], ['cart', '/checkout/cart/']]) {
            const status = await p.visit(pagePath);
            // In forced colors the system colors replace the author colors that axe's contrast rule reads.
            await p.scan(`forced colors: ${name}`, pagePath, status, { disabled: ['color-contrast'] });
            const facts = await page.evaluate(() => {
                const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
                // The color swatches of the product page (shadow root of the option picker) and the color dots of the tiles.
                const picker = document.querySelector('hyperion-swatches')?.shadowRoot;
                const swatches = picker ? [...picker.querySelectorAll('button[style*="background"]')].filter(visible).map((b) => getComputedStyle(b).backgroundColor) : [];
                const dots = [...document.querySelectorAll('[data-hyperion-tile-color]')].filter(visible).map((a) => getComputedStyle(a).backgroundColor);
                const edgeless = [...document.querySelectorAll('.btn-primary, [data-hyperion-atc]')].filter(visible).filter((b) => {
                    const s = getComputedStyle(b);
                    return parseFloat(s.borderTopWidth) === 0 && (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) === 0);
                }).map((b) => (b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30));
                return { swatches: swatches.length, swatchColors: new Set(swatches).size, dots: dots.length, dotColors: new Set(dots).size, edgeless };
            });
            if (facts.swatches > 1) check(`forced colors (${name}): the color swatches keep distinct backgrounds`, facts.swatchColors > 1, JSON.stringify(facts));
            if (facts.dots > 1) check(`forced colors (${name}): the color dots of the tiles keep distinct backgrounds`, facts.dotColors > 1, JSON.stringify(facts));
            check(`forced colors (${name}): every primary button keeps a visible edge (border or outline)`, facts.edgeless.length === 0, JSON.stringify(facts.edgeless));
            // The keyboard focus: the first focusable controls of the page keep a visible outline.
            await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
            const outlines = [];
            for (let i = 0; i < 4; i++) {
                await page.keyboard.press('Tab');
                outlines.push(await page.evaluate(() => {
                    let el = document.activeElement;
                    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
                    if (!el || el === document.body) return null;
                    const s = getComputedStyle(el);
                    return { el: el.localName + (el.id ? '#' + el.id : ''), style: s.outlineStyle, width: parseFloat(s.outlineWidth) };
                }));
            }
            const focused = outlines.filter(Boolean);
            check(`forced colors (${name}): the focused control keeps a visible outline (four Tab presses)`, focused.length > 0 && focused.every((o) => o.style !== 'none' && o.width > 0), JSON.stringify(focused));
            if (shotsDir) await page.screenshot({ path: path.join(shotsDir, `forced-colors-${name}.png`) }).catch(() => {});
        }
        await p.close();
    }

    // ---- reduced motion: the panels are at their final place right after they open
    if (want('reduced-motion')) {
        const p = await openPage({ ...PHONE, reducedMotion: 'reduce' });
        const { page } = p;
        const panelRect = (selector) => page.evaluate((sel) => {
            const host = document.querySelector(sel);
            const el = host?.shadowRoot?.querySelector('[part="panel"]') ?? host;
            const r = el?.getBoundingClientRect();
            return r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(',') : '';
        }, selector);
        const settledAt50 = async (label, selector, open, close) => {
            await page.evaluate(open, selector);
            await sleep(50);
            const early = await panelRect(selector);
            await sleep(600);
            const late = await panelRect(selector);
            await page.evaluate(close, selector);
            await sleep(400);
            check(`reduced motion (phone): ${label} is at its final place 50 ms after it opens`, early !== '' && early === late, `${early} -> ${late}`);
        };
        await p.visit('/');
        await settledAt50('the navigation drawer', '.page-header hyperion-dropdown[placement="drawer"], header hyperion-dropdown[placement="drawer"]', (sel) => document.querySelector(sel).show(), (sel) => document.querySelector(sel).close());
        await settledAt50('the mini-cart', 'hyperion-mini-cart', (sel) => document.querySelector(sel).openPanel(), (sel) => document.querySelector(sel).close());
        await p.visit(CATEGORY);
        await settledAt50('the filter drawer', '#hyperion-filter-drawer', (sel) => document.querySelector(sel).show(), (sel) => document.querySelector(sel).close());
        const quick = await openQuickAdd(page);
        if (quick.skipped) {
            console.log(`SKIP  reduced motion (phone): the quick add dialog  -- ${quick.skipped}`);
        } else {
            await sleep(50);
            const motion = await page.evaluate(() => {
                const d = document.querySelector('dialog#hyperion-quick-add');
                const s = d ? getComputedStyle(d) : null;
                return s ? { translate: s.translate, transform: s.transform, opacity: s.opacity } : null;
            });
            check('reduced motion (phone): the quick add dialog shows without a slide (no translate, full opacity) 50 ms after it opens',
                quick.opened && !!motion && ['none', '0px', '0px 0px'].includes(motion.translate) && ['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(motion.transform) && Number(motion.opacity) === 1,
                JSON.stringify({ ...quick, motion }));
            await page.keyboard.press('Escape');
        }
        check('reduced motion (phone): no page errors', p.pageErrors.length === 0, p.pageErrors.join(' | '));
        await p.close();
    }

    // ---- target size on a phone: 24 x 24 CSS px, or 24 px of spacing around a smaller target
    if (want('targets')) {
        const p = await openPage(PHONE);
        const { page } = p;
        const undersized = (scope) => page.evaluate((scopeSelector) => {
            const SELECTOR = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="tab"], [role="switch"]';
            const roots = [];
            const collect = (root) => {
                roots.push(root);
                for (const el of root.querySelectorAll('*')) if (el.shadowRoot) collect(el.shadowRoot);
            };
            const start = scopeSelector ? document.querySelector(scopeSelector)?.shadowRoot : document;
            if (!start) return { targets: 0, offenders: ['scope not found'] };
            collect(start);
            const flat = (el) => (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : el.parentElement);
            const inertOrHidden = (el) => {
                for (let n = el; n; n = flat(n)) {
                    if (n.nodeType !== 1) continue;
                    if (n.hasAttribute('inert') || n.getAttribute('aria-hidden') === 'true') return true;
                }
                return false;
            };
            // Inline links inside a sentence are exempt, as are controls that are not drawn (visually hidden inputs
            // whose label is the target).
            const exempt = (el) => {
                const s = getComputedStyle(el);
                if (el.localName === 'a' && s.display === 'inline' && (el.parentElement?.textContent ?? '').trim().length > (el.textContent ?? '').trim().length + 1) return true;
                if (el.localName === 'input' && (Number(s.opacity) === 0 || el.getBoundingClientRect().width <= 2)) return true;
                return false;
            };
            const targets = roots.flatMap((root) => [...root.querySelectorAll(SELECTOR)]).filter((el) => {
                if (el.disabled || el.closest('[hidden]')) return false;
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0 || !el.checkVisibility({ visibilityProperty: true })) return false;
                return !inertOrHidden(el) && !exempt(el);
            }).map((el) => ({ el, r: el.getBoundingClientRect() }));
            const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];
            const distanceToRect = ([x, y], r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
            const small = (t) => t.r.width < 24 || t.r.height < 24;
            const related = (a, b) => a.contains(b) || b.contains(a);
            const describe = (t) => `${t.el.localName}${t.el.id ? '#' + t.el.id : ''}${t.el.getAttribute('part') ? '[part=' + t.el.getAttribute('part') + ']' : ''} "${(t.el.getAttribute('aria-label') || t.el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24)}" ${Math.round(t.r.width)}x${Math.round(t.r.height)}`;
            const offenders = targets.filter(small).filter((t) => {
                const c = center(t.r);
                return targets.some((o) => o !== t && !related(o.el, t.el) && (distanceToRect(c, o.r) < 12 || (small(o) && Math.hypot(c[0] - center(o.r)[0], c[1] - center(o.r)[1]) < 24)));
            }).map(describe);
            return { targets: targets.length, offenders };
        }, scope);
        await p.addToCart(CHECKOUT_PRODUCT);
        for (const [name, pagePath] of [['listing', CATEGORY], ['product', CONFIGURABLE], ['cart', '/checkout/cart/']]) {
            await p.visit(pagePath);
            const found = await undersized(null);
            check(`target size (phone, ${name}): no interactive element under 24 x 24 px without 24 px of spacing`, found.targets > 0 && found.offenders.length === 0, `${found.targets} targets; ${found.offenders.slice(0, 8).join(' | ')}`);
        }
        await page.evaluate(() => document.querySelector('hyperion-mini-cart')?.openPanel());
        await page.waitForFunction(() => !!document.querySelector('hyperion-mini-cart')?.shadowRoot?.querySelector('[data-hyperion-minicart-item]'), null, { timeout: 20000 }).catch(() => {});
        await sleep(600);
        const drawer = await undersized('hyperion-mini-cart');
        check('target size (phone, open mini-cart): no control of the drawer under 24 x 24 px without 24 px of spacing', drawer.targets > 0 && drawer.offenders.length === 0, `${drawer.targets} targets; ${drawer.offenders.slice(0, 8).join(' | ')}`);
        await p.close();
    }
} catch (e) {
    check('script completed', false, e.message);
} finally {
    await browser.close();
}
if (dumpFile) {
    writeFileSync(dumpFile, JSON.stringify(dump, null, 2));
    console.log(`violations written to ${dumpFile}`);
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed, warnings: warnings.length }, null, 2));
process.exit(failed.length ? 1 : 0);
