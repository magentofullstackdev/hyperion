#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
// Live check of the storefront of the optional Mage-OS 4 modules on the Hyperion theme. On an install without
// MageOS_Seo (Magento, Mage-OS 3) it prints "skipped: not Mage-OS 4" and exits 0, so it is safe in every battery.
// Parts (`--only`):
//   seo       MageOS_Seo owns the head: exactly one og:title and one Product node of structured data on a simple and
//             on a configurable product page, hreflang alternates when the website has more than one store view
//   faq       MageOS_Faq: the widget on a CMS page renders native <details> rows (closed, opened by the keyboard, text
//             that holds markup printed as text) and the page carries the matching FAQPage JSON-LD
//   feed      MageOS_ShoppingFeed: a variant link (hash form, then the query by attribute id) preselects the swatches,
//             the hidden inputs and the price; no microdata item property and no RequireJS script on the page
//   stock     Magento_InventoryStockVisualizer: with the feature on the product page prints the availability level as
//             server state under the price (aggregate, then per source), no init block, no binding, no layout shift
//             from the panel on a slow cold load
//   rma       MageOS_RMA: the order view shows the withdrawal link, the create form loads the items, an attachment is
//             uploaded and a return submitted, the history and the view page show it, a comment is posted; then the
//             same from the guest order view. Screenshots of every page go to the --shots directory
//   passkeys  MageOS_PasskeyAuth with a virtual authenticator of the browser (Chrome DevTools Protocol): add, sign in
//             with the button, conditional mediation on the sign-in page and in the checkout, rename, delete, the
//             enrollment prompt, the guest checkout with the autofill request armed. SKIP while the module is
//             disabled (it depends on Magento_TwoFactorAuth, which an install may keep off)
// Every page a part opens is also checked for zero `x-magento-init` / `data-mage-init` / `data-bind` markup; the pages
// scanned with axe may not scroll sideways at 320 CSS px.
// Usage: node e2e/pw-mageos4.mjs <baseUrl> <slotDir> [--only seo,faq,feed,stock,rma,passkeys] [--shots dir]
// <slotDir> is the Magento install directory (docker compose project with the services php-fpm and db).
// The run creates a customer, a FAQ group with its CMS page and two shipped orders (e2e/fixtures/mageos4-fixture.php)
// and removes what can be removed at the end, also on interruption (the orders stay, as in every other check);
// settings are put back as found. The sign-in reCAPTCHA type is cleared for the run (a headless browser scores too
// low for reCAPTCHA v3). Prints numbered PASS / FAIL lines and a JSON summary, exit code 1 on any failure, page
// error, HTTP 5xx or Content Security Policy violation.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHarness, sleep } from './lib/harness.mjs';
import { WCAG_TAGS, runAxeInPage, targetString } from './lib/a11y-axe.mjs';

const h = await createHarness({ usage: '<baseUrl> <slotDir> [--only seo,faq,feed,stock,rma,passkeys] [--shots dir]', parts: ['seo', 'faq', 'feed', 'stock', 'rma', 'passkeys'] });
const { base, wants, check, expectEqual, skip, compose, sql, copyToPhp, flushCaches, onCleanup, withConfig, scopedOverrides, newJourney, shot, noProblems, runScenarios } = h;

const moduleEnabled = (name) => compose('php-fpm', `cd /var/www/html && php -r '$c = include "app/etc/config.php"; echo (int) ($c["modules"]["${name}"] ?? 0);'`, 'www-data').trim() === '1';
if (!moduleEnabled('MageOS_Seo')) {
    console.log('skipped: not Mage-OS 4 (MageOS_Seo is not enabled on this install)');
    console.log('\n' + JSON.stringify({ base, total: 0, passed: 0, skipped: true, failed: [] }, null, 2));
    process.exit(0);
}

const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const FIXTURE = 'mageos4-fixture.php';
const CUSTOMER_FIXTURE = 'customer-fixture.php';
const stamp = Date.now();
const CUSTOMER = { email: `hyperion.e2e.mageos4.${stamp}@example.com`, password: `Hyp-${stamp.toString(36)}-Mos4!` };
const SIMPLE = '/joust-duffle-bag.html';
const CONFIGURABLE = '/radiant-tee.html';

const lastJson = (output) => JSON.parse(String(output).trim().split('\n').pop());
const runFixture = (name, fixtureArgs) => lastJson(compose('php-fpm', `cd /var/www/html && php /tmp/${name} /var/www/html ${fixtureArgs}`, 'www-data'));
const configRows = () => Number(sql('select count(*) from core_config_data'));
const rowsBefore = configRows();

// Markup that only RequireJS or Knockout would process: none of it may reach a Hyperion page.
const deadMarkup = (page) => page.evaluate(() => ({
    init: document.querySelectorAll('script[type="text/x-magento-init"]').length,
    mageInit: document.querySelectorAll('[data-mage-init]').length,
    bind: document.querySelectorAll('[data-bind]').length,
    require: [...document.querySelectorAll('script:not([src])')].filter((s) => /\brequire\s*\(\s*\[/.test(s.textContent ?? '')).length,
}));
const noDeadMarkup = async (page, label) => {
    const found = await deadMarkup(page);
    return check(`${label}: no x-magento-init, data-mage-init, data-bind or inline RequireJS call`, Object.values(found).every((n) => n === 0), JSON.stringify(found));
};
const pathOf = (page) => page.url().replace(base, '');
// axe on a page of a part (a violation of a rule with a WCAG tag fails at any impact), then its reflow.
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const isAccessible = async (page, label) => {
    if (!(await page.evaluate(() => !!window.axe))) await page.evaluate(axeSource);
    const violations = await page.evaluate(runAxeInPage, { tags: WCAG_TAGS, enable: [], disable: [] });
    check(`${label}: no axe violation of a WCAG rule`, violations.length === 0, violations.map((v) => `${v.id} (${v.nodes.length}): ${targetString(v.nodes[0]?.target)}`).join(' | ').slice(0, 600));
    // The same page 320 CSS px wide: only its scroll boxes may scroll sideways. A hidden name inside a box that is
    // not positioned is laid out outside it and widens the page.
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 800 });
    await sleep(400);
    const width = await page.evaluate(() => document.scrollingElement.scrollWidth);
    await page.setViewportSize(viewport);
    check(`${label}: no sideways scroll at 320 CSS px`, width <= 320, `the page is ${width} px wide`);
};
const signIn = async (page) => {
    await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
    await page.fill('#email', CUSTOMER.email);
    await page.fill('#pass', CUSTOMER.password);
    await page.click('#login-form button[type="submit"]');
    await page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 30000 }).catch(() => {});
    if (page.url().includes('/login')) throw new Error(`sign-in failed for ${CUSTOMER.email}`);
};

// The layout shifts of a cold product page whose sources are the stock panel, its content or an element below it.
const panelShifts = async (url, mobile) => {
    const j = await newJourney({ viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 }, isMobile: mobile, hasTouch: mobile });
    const { page } = j;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: 1.5 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
        window.__panelShifts = [];
        new PerformanceObserver((list) => {
            const panel = document.querySelector('[data-hyperion-stock-visualizer]');
            for (const entry of list.getEntries()) {
                const nodes = (entry.sources ?? []).map((s) => (s.node?.nodeType === Node.TEXT_NODE ? s.node.parentElement : s.node)).filter(Boolean);
                const ours = nodes.filter((n) => panel && (panel.contains(n) || n.contains(panel) || panel.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING));
                if (!entry.hadRecentInput && ours.length) window.__panelShifts.push({ value: entry.value, nodes: ours.map((n) => `${n.localName}.${String(n.getAttribute('class') ?? '').split(/\s+/).slice(0, 2).join('.')}`) });
            }
        }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(base + url, { waitUntil: 'networkidle', timeout: 90000 });
    await sleep(1500);
    const result = await page.evaluate(() => ({
        panel: !!document.querySelector('[data-hyperion-stock-visualizer]'),
        value: window.__panelShifts.reduce((sum, s) => sum + s.value, 0),
        sources: window.__panelShifts.map((s) => `${s.value.toFixed(4)} ${s.nodes.join(' | ')}`).join('; '),
    }));
    await j.close();
    return result;
};

// The customer, the FAQ group and the orders of the run: created before the parts, so their undo steps belong to
// the run (the harness runs them at its end and on an interruption), not to the part that happens to come first.
let fixture = null;
if (['faq', 'rma', 'passkeys'].some(wants)) {
    withConfig('reCAPTCHA of the sign-in form off', { 'recaptcha_frontend/type_for/customer_login': null });
    copyToPhp(path.join(FIXTURE_DIR, FIXTURE));
    copyToPhp(path.join(FIXTURE_DIR, CUSTOMER_FIXTURE));
    onCleanup('fixture files removed', () => compose('php-fpm', `rm -f /tmp/${FIXTURE} /tmp/${CUSTOMER_FIXTURE}`));
    onCleanup('customer of the run deleted', () => console.log('customer fixture:', JSON.stringify(runFixture(CUSTOMER_FIXTURE, `${CUSTOMER.email} --remove`))));
    const customer = runFixture(CUSTOMER_FIXTURE, `${CUSTOMER.email} '${CUSTOMER.password}' --apply`);
    onCleanup('FAQ group, page, return requests and passkeys of the run removed', () => { console.log('fixture:', JSON.stringify(runFixture(FIXTURE, '--remove'))); flushCaches(); });
    try {
        fixture = runFixture(FIXTURE, `--apply ${CUSTOMER.email}`);
    } catch (e) {
        fixture = { applied: false, reason: String(e?.stdout ?? e?.message ?? e).trim().split('\n').pop() };
    }
    flushCaches();
    check('fixture: the customer, the FAQ group, its page and two complete orders exist', customer.applied === true && fixture.applied === true
        && fixture.orders?.customer?.status === 'complete' && fixture.orders?.guest?.status === 'complete', JSON.stringify(fixture).slice(0, 380));
}

await runScenarios({
    seo: async () => {
        const j = await newJourney();
        const { page } = j;
        const stores = Number(sql("select count(*) from store where store_id > 0 and is_active = 1"));
        for (const [kind, url] of [['simple', SIMPLE], ['configurable', CONFIGURABLE]]) {
            await page.goto(base + url, { waitUntil: 'networkidle' });
            const head = await page.evaluate(() => {
                const types = [];
                let invalid = 0;
                for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
                    try {
                        const doc = JSON.parse(script.textContent ?? '');
                        for (const node of [].concat(doc?.['@graph'] ?? doc)) types.push(...[].concat(node?.['@type'] ?? []));
                    } catch { invalid++; }
                }
                return {
                    ogTitle: document.querySelectorAll('meta[property="og:title"]').length,
                    ogLocale: document.querySelectorAll('meta[property="og:locale"]').length,
                    products: types.filter((type) => type === 'Product' || type === 'ProductGroup').length,
                    invalid,
                    hreflang: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map((l) => [l.getAttribute('hreflang'), l.href]),
                };
            });
            check(`${kind} product: exactly one og:title, printed by the SEO module`, head.ogTitle === 1 && head.ogLocale === 1, JSON.stringify(head).slice(0, 200));
            check(`${kind} product: exactly one product node of structured data, every JSON-LD document parses`, head.products === 1 && head.invalid === 0, JSON.stringify({ products: head.products, invalid: head.invalid }));
            if (stores > 1) {
                const codes = head.hreflang.map(([code]) => code);
                check(`${kind} product: hreflang alternates, one per code, absolute addresses`, codes.length > 1 && new Set(codes).size === codes.length && head.hreflang.every(([, href]) => /^https?:\/\//.test(href)), JSON.stringify(head.hreflang).slice(0, 300));
            } else {
                console.log(`NOTE       seo: ${kind} product: one store view on this install, hreflang alternates are not expected (found ${head.hreflang.length})`);
            }
            await noDeadMarkup(page, `${kind} product`);
        }
        noProblems(j, 'seo');
        await j.close();
    },

    faq: async () => {
        if (!moduleEnabled('MageOS_Faq')) return skip('FAQ widget', 'MageOS_Faq is not enabled');
        const f = fixture;
        const j = await newJourney();
        const { page } = j;
        const response = await page.goto(base + f.page, { waitUntil: 'networkidle' });
        const facts = await page.evaluate(() => {
            const root = document.querySelector('[data-hyperion-faq]');
            const rows = [...(root?.querySelectorAll('details') ?? [])];
            const jsonLd = [];
            for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
                try {
                    const doc = JSON.parse(script.textContent ?? '');
                    for (const node of [].concat(doc?.['@graph'] ?? doc)) if ([].concat(node?.['@type'] ?? []).includes('FAQPage')) jsonLd.push(node);
                } catch { /* counted by the seo part */ }
            }
            return {
                heading: root?.querySelector('h2')?.textContent?.trim() ?? '',
                rows: rows.map((row) => ({
                    open: row.open,
                    question: row.querySelector('summary')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
                    answer: row.querySelector('summary ~ *')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
                    summaryHeight: Math.round(row.querySelector('summary')?.getBoundingClientRect().height ?? 0),
                    childElements: row.querySelectorAll('summary b, summary i, summary ~ * b, summary ~ * i').length,
                })),
                lunaClasses: document.querySelectorAll('.mageos-faq, .mageos-faq__item').length,
                faqPages: jsonLd.length,
                questions: jsonLd.flatMap((node) => [].concat(node.mainEntity ?? []).map((q) => [q?.name ?? '', q?.acceptedAnswer?.text ?? ''])),
            };
        });
        check('the CMS page with the widget answers 200', response?.status() === 200, String(response?.status()));
        expectEqual('the widget prints its heading and one closed <details> row per entry, in order', { heading: facts.heading, rows: facts.rows.map((r) => [r.question, r.open]) },
            { heading: 'Hyperion e2e questions', rows: f.faq.entries.map(([question]) => [question, false]) });
        check('markup in a question or an answer is printed as text', facts.rows.every((r) => r.childElements === 0) && facts.rows[2]?.question.includes('<b>markup</b>'), JSON.stringify(facts.rows[2] ?? null));
        check('the rows use the theme template (44 px summary, none of the module\'s unstyled classes)', facts.rows.length > 0 && facts.rows.every((r) => r.summaryHeight >= 44) && facts.lunaClasses === 0, JSON.stringify({ heights: facts.rows.map((r) => r.summaryHeight), moduleClasses: facts.lunaClasses }));
        expectEqual('the page carries one FAQPage document with the same questions and answers', { faqPages: facts.faqPages, questions: facts.questions }, { faqPages: 1, questions: f.faq.entries });
        // Keyboard: the summary is a native control.
        await page.locator('[data-hyperion-faq] summary').first().focus();
        await page.keyboard.press('Enter');
        const opened = await page.evaluate(() => {
            const row = document.querySelector('[data-hyperion-faq] details');
            const answer = row?.querySelector('summary ~ *');
            return { open: !!row?.open, visible: !!answer?.checkVisibility?.({ visibilityProperty: true }), focused: document.activeElement === row?.querySelector('summary') };
        });
        expectEqual('Enter on a question opens its answer and keeps the focus on the question', opened, { open: true, visible: true, focused: true });
        await isAccessible(page, 'FAQ page with an open answer');
        await shot(page, 'mageos4-faq');
        await noDeadMarkup(page, 'FAQ page');
        noProblems(j, 'faq');
        await j.close();
    },

    feed: async () => {
        if (!moduleEnabled('MageOS_ShoppingFeed')) return skip('shopping feed variant link', 'MageOS_ShoppingFeed is not enabled');
        const j = await newJourney();
        const { page } = j;
        await page.goto(base + CONFIGURABLE, { waitUntil: 'networkidle' });
        // A variant chosen from the product's own data, not from what the page preselects.
        const plan = await page.evaluate(() => {
            const el = document.querySelector('hyperion-swatches');
            let config;
            try { config = JSON.parse(el?.getAttribute('config') ?? 'null'); } catch { config = null; }
            const attributes = Object.values(config?.attributes ?? {});
            const productId = attributes[0]?.options?.at(-1)?.products?.at(-1) ?? null;
            const picks = Object.fromEntries(attributes.map((attr) => [String(attr.id), String(attr.options.find((o) => (o.products ?? []).map(String).includes(String(productId)))?.id ?? '')]));
            return { flag: el?.hasAttribute('preselect-from-url') ?? false, productId, picks, price: config?.optionPrices?.[productId]?.finalPrice?.amount ?? null };
        });
        check('the product page marks its swatches for the feed links', plan.flag === true && plan.productId !== null && Object.values(plan.picks).every(Boolean), JSON.stringify(plan));
        const selection = () => page.evaluate(() => {
            const el = document.querySelector('hyperion-swatches');
            return {
                checked: [...(el?.shadowRoot?.querySelectorAll('[part="swatch-item"][aria-checked="true"]') ?? [])].map((b) => b.getAttribute('data-option-id') ?? b.closest('[data-option-id]')?.getAttribute('data-option-id') ?? ''),
                inputs: Object.fromEntries([...document.querySelectorAll('#product_addtocart_form input[name^="super_attribute["]')].map((i) => [i.name.replace(/\D/g, ''), i.value])),
                price: document.querySelector('#hyperion-product-price')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
            };
        });
        const amountShown = (text) => plan.price !== null && text.replace(/[^\d.,]/g, ' ').split(' ').some((n) => Number(n.replace(',', '')) === Number(plan.price));
        const query = new URLSearchParams(plan.picks).toString();
        for (const [form, url] of [['hash', `${CONFIGURABLE}?aid=${plan.productId}#${query}`], ['query by attribute id', `${CONFIGURABLE}?${query}`]]) {
            await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
            await page.goto(base + url, { waitUntil: 'networkidle' });
            await page.waitForFunction(() => customElements.get('hyperion-swatches') && document.querySelector('hyperion-swatches')?.shadowRoot, null, { timeout: 15000 }).catch(() => {});
            await sleep(300);
            const found = await selection();
            expectEqual(`${form} link: the options of the variant are checked and posted with the form`, { checked: [...found.checked].sort(), inputs: found.inputs }, { checked: Object.values(plan.picks).sort(), inputs: plan.picks });
            check(`${form} link: the price box shows the variant's price`, amountShown(found.price), `${found.price} (variant ${plan.productId}: ${plan.price})`);
        }
        await shot(page, 'mageos4-feed-variant-link');
        const markup = await page.evaluate(() => ({ itemprop: document.querySelectorAll('[itemprop]').length, itemscope: document.querySelectorAll('[itemscope]').length }));
        expectEqual('no microdata on the product page (the product is described by JSON-LD)', markup, { itemprop: 0, itemscope: 0 });
        await noDeadMarkup(page, 'configurable product with a variant link');
        await page.goto(base + SIMPLE + '#1=2', { waitUntil: 'networkidle' });
        await noDeadMarkup(page, 'simple product with a link fragment');
        noProblems(j, 'feed');
        await j.close();
    },

    stock: async () => {
        if (!moduleEnabled('Magento_InventoryStockVisualizer')) return skip('stock visualizer', 'Magento_InventoryStockVisualizer is not enabled');
        const paths = ['enabled', 'display_type', 'scope', 'mode', 'show_source_labels', 'hide_empty_sources'].map((key) => `cataloginventory/stock_visualizer/${key}`);
        const scoped = scopedOverrides(paths);
        if (scoped.length) return skip('stock visualizer', `a setting of the part is stored for a website or a store view: ${scoped.join(', ')}`);
        const j = await newJourney();
        const { page } = j;
        const panel = () => page.evaluate(() => {
            const root = document.querySelector('[data-hyperion-stock-visualizer]');
            if (!root) return null;
            const price = document.querySelector('#hyperion-product-price');
            const form = document.querySelector('#product_addtocart_form');
            const level = root.querySelector('[data-hyperion-stock-level]');
            return {
                title: root.querySelector('h2')?.textContent?.trim() ?? '',
                named: root.getAttribute('aria-labelledby') === root.querySelector('h2')?.id,
                level: level?.getAttribute('data-hyperion-stock-level') ?? '',
                word: level?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
                sources: [...root.querySelectorAll('[data-hyperion-stock-source]')].map((row) => [row.getAttribute('data-hyperion-stock-source'), row.textContent.replace(/\s+/g, ' ').trim()]),
                afterPrice: !!price && !!(price.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING),
                beforeForm: !form || !!(root.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING),
                controls: root.querySelectorAll('button, a, input, script').length,
                moduleMarkup: document.querySelectorAll('.stock-visualizer, .sva').length,
            };
        });
        await page.goto(base + SIMPLE, { waitUntil: 'networkidle' });
        check('feature off (as found or by default): no panel', (await panel()) === null || sql(`select count(*) from core_config_data where path = '${paths[0]}' and value = '1'`) !== '0');

        withConfig('stock visualizer on, level display, one availability', { [paths[0]]: '1', [paths[1]]: 'level', [paths[2]]: 'aggregate' });
        for (const [kind, url] of [['simple', SIMPLE], ['configurable', CONFIGURABLE]]) {
            await page.goto(base + url, { waitUntil: 'networkidle' });
            const found = await panel();
            check(`${kind} product: the panel prints a named section with the level as a word, under the price and above the form`,
                !!found && found.title !== '' && found.named && ['high', 'medium', 'low', 'out'].includes(found.level) && found.word.length > 3 && found.afterPrice && found.beforeForm, JSON.stringify(found));
            check(`${kind} product: server state only (no control, no script, none of the module's own markup)`, !!found && found.controls === 0 && found.moduleMarkup === 0, JSON.stringify({ controls: found?.controls, moduleMarkup: found?.moduleMarkup }));
            await noDeadMarkup(page, `${kind} product with the stock visualizer`);
            await isAccessible(page, `${kind} product with the stock visualizer`);
            await shot(page, `mageos4-stock-${kind}`);
        }
        withConfig('stock visualizer per source with labels', { [paths[2]]: 'per_source', [paths[4]]: '1', [paths[5]]: '0' });
        await page.goto(base + SIMPLE, { waitUntil: 'networkidle' });
        const perSource = await panel();
        check('simple product, per source: one row per source with its name and its level as a word', !!perSource && perSource.sources.length >= 1 && perSource.sources.every(([level, text]) => ['high', 'medium', 'low', 'out'].includes(level) && text.length > 3), JSON.stringify(perSource?.sources ?? null));
        await noDeadMarkup(page, 'simple product with the per source rows');
        await isAccessible(page, 'simple product with the per source rows');
        await shot(page, 'mageos4-stock-per-source');
        // The panel stands above the options and the form: a first paint without its box moves all of them.
        for (const viewport of ['desktop', 'phone']) {
            const found = await panelShifts(SIMPLE, viewport === 'phone');
            check(`simple product, per source (${viewport}, slow network, 4x slower CPU): no layout shift from the panel or below it`, found.panel && found.value === 0, `${found.value.toFixed(4)} ${found.sources}`);
        }
        noProblems(j, 'stock');
        await j.close();
    },

    rma: async () => {
        if (!moduleEnabled('MageOS_RMA')) return skip('returns', 'MageOS_RMA is not enabled');
        const SWITCH = 'rma/general/enabled';
        if (scopedOverrides([SWITCH]).length) return skip('returns', `${SWITCH} is stored for a website or a store view`);
        const f = fixture;
        if (!f?.applied) return skip('returns', 'the orders of the run could not be created');
        const dir = mkdtempSync(path.join(os.tmpdir(), 'hyperion-rma-'));
        onCleanup('attachment files of the run removed', () => rmSync(dir, { recursive: true, force: true }));
        const photo = path.join(dir, 'hyperion-return-photo.png');
        const refused = path.join(dir, 'hyperion-return-note.xyz');
        const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
        writeFileSync(photo, pixel);
        writeFileSync(refused, 'not an allowed attachment type');
        const returnsOf = (orderId) => sql(`select count(*) from rma_entity where order_id = ${Number(orderId)}`);
        const linkFacts = (page, route) => page.evaluate((r) => {
            const link = document.querySelector(`[data-hyperion-order-extra-actions] a[href*="${r}"], [data-hyperion-order-buttons] a[href*="${r}"]`);
            if (!link) return null;
            const box = link.getBoundingClientRect();
            const style = getComputedStyle(link);
            return { text: link.textContent.trim(), title: link.getAttribute('title') ?? '', href: link.getAttribute('href') ?? '', border: parseFloat(style.borderTopWidth) > 0, height: Math.round(box.height), visible: box.width > 0 && box.height > 0 };
        }, route);
        // Fills what both forms share: the first item that can be returned, one unit, its condition, reason, resolution.
        const fillRequest = async (page) => {
            await page.waitForSelector('[data-hyperion-rma-item]', { timeout: 20000 });
            const row = page.locator('[data-hyperion-rma-item]').filter({ has: page.locator('[data-hyperion-rma-item-select]:not([disabled])') }).first();
            await row.locator('[data-hyperion-rma-item-select]').check();
            await row.locator('[data-hyperion-rma-item-qty]').fill('1');
            const condition = row.locator('[data-hyperion-rma-item-condition]');
            if (await condition.count() && await condition.locator('option').count() > 1) await condition.selectOption({ index: 1 });
            await page.selectOption('[data-hyperion-rma-reason]', { index: 1 });
            await page.selectOption('[data-hyperion-rma-resolution]', { index: 1 });
            return row.getAttribute('data-hyperion-rma-item');
        };
        const itemRows = (page) => page.evaluate(() => [...document.querySelectorAll('[data-hyperion-rma-item]')].map((row) => ({
            id: row.getAttribute('data-hyperion-rma-item'),
            text: row.textContent.replace(/\s+/g, ' ').trim().slice(0, 90),
            named: [...row.querySelectorAll('input, select')].every((field) => (field.getAttribute('aria-labelledby') ?? field.getAttribute('aria-label') ?? '') !== '' || !!field.labels?.length),
        })));

        // ---- the signed-in customer
        const j = await newJourney();
        const { page } = j;
        await signIn(page);
        const orderUrl = `${base}/sales/order/view/order_id/${f.orders.customer.id}/`;
        await page.goto(orderUrl, { waitUntil: 'networkidle' });
        const off = await linkFacts(page, 'rma/customer/create');
        const wasOn = sql(`select count(*) from core_config_data where path = '${SWITCH}' and value = '1'`) !== '0';
        check('returns off (as found): the order page shows no withdrawal link', wasOn || off === null, JSON.stringify(off));
        withConfig('returns on', { [SWITCH]: '1' });
        await page.goto(orderUrl, { waitUntil: 'networkidle' });
        const link = await linkFacts(page, 'rma/customer/create');
        check('customer order page: the withdrawal link is a bordered action beside the order actions and names its target',
            !!link && link.visible && link.border && link.height >= 24 && link.text !== '' && link.title !== '' && link.href.includes(`order_id/${f.orders.customer.id}`), JSON.stringify(link));
        await noDeadMarkup(page, 'customer order page');
        await isAccessible(page, 'customer order page with the withdrawal link');
        await shot(page, 'rma-01-customer-order-view');

        await page.click('[data-hyperion-order-extra-actions] a[href*="rma/customer/create"]');
        await page.waitForSelector('[data-hyperion-rma-create]', { timeout: 20000 });
        await page.waitForSelector('[data-hyperion-rma-item]', { timeout: 20000 }).catch(() => {});
        const rows = await itemRows(page);
        const selected = await page.locator('[data-hyperion-rma-order]').inputValue();
        check('create page: the order of the link is selected and its items are listed, every field named', selected === String(f.orders.customer.id) && rows.length === 2 && rows.every((r) => r.named), JSON.stringify({ selected, rows }));
        await page.selectOption('[data-hyperion-rma-reason]', { index: 1 });
        await page.selectOption('[data-hyperion-rma-resolution]', { index: 1 });
        await page.click('[data-hyperion-rma-submit]');
        await sleep(400);
        const refusal = await page.evaluate(() => ({ alert: document.querySelector('[data-hyperion-rma-alert]')?.textContent?.trim() ?? '', role: document.querySelector('[data-hyperion-rma-alert]')?.getAttribute('role') }));
        check('create page: a request without an item is held and said in the alert line', refusal.alert.length > 5 && refusal.role === 'alert' && pathOf(page).includes('/rma/customer/create') && returnsOf(f.orders.customer.id) === '0', JSON.stringify(refusal));

        const itemId = await fillRequest(page);
        await page.setInputFiles('[data-hyperion-rma-file]', refused);
        await sleep(500);
        const typeRefused = await page.evaluate(() => ({ alert: document.querySelector('[data-hyperion-rma-file-alert]')?.textContent?.trim() ?? '', files: document.querySelectorAll('[data-hyperion-rma-file-item]').length }));
        check('create page: a file of a type the store does not accept is refused in words and not listed', typeRefused.alert.length > 5 && typeRefused.files === 0, JSON.stringify(typeRefused));
        const upload = page.waitForResponse((r) => r.url().includes('/rma/customer_attachment/upload'), { timeout: 30000 }).catch(() => null);
        await page.setInputFiles('[data-hyperion-rma-file]', photo);
        const uploadResponse = await upload;
        const uploadBody = uploadResponse ? await uploadResponse.json().catch(() => null) : null;
        await page.waitForSelector('[data-hyperion-rma-file-item]', { timeout: 15000 }).catch(() => {});
        const attached = await page.evaluate(() => {
            let list;
            try { list = JSON.parse(document.querySelector('[data-hyperion-rma-attachments]')?.value ?? '[]'); } catch { list = []; }
            const remove = document.querySelector('[data-hyperion-rma-file-remove]');
            return { list, shown: [...document.querySelectorAll('[data-hyperion-rma-file-item]')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()), removeNamed: !!remove && ((remove.getAttribute('aria-label') ?? remove.textContent).trim().length > 3) };
        });
        check('create page: the upload answers with a temporary file name the server made up, kept for the submit and listed with a named Remove button',
            uploadBody?.success === true && /^[a-f0-9]{32}\.png$/.test(uploadBody?.file?.file ?? '') && attached.list.length === 1 && attached.list[0]?.file === uploadBody.file.file
            && attached.list[0]?.name === 'hyperion-return-photo.png' && attached.shown.length === 1 && attached.shown[0].includes('hyperion-return-photo.png') && attached.removeNamed,
            JSON.stringify({ upload: uploadBody, attached }).slice(0, 420));
        await noDeadMarkup(page, 'create page');
        const told = await page.waitForFunction((name) => document.querySelector('#hyperion-announce-polite')?.textContent.includes(name), attached.list[0]?.name ?? '-', { timeout: 5000 }).then(() => true).catch(() => false);
        check('create page: the uploaded file is announced by the status region of the page', told, await page.evaluate(() => document.querySelector('#hyperion-announce-polite')?.textContent ?? 'no region'));
        await isAccessible(page, 'create page with the items, a refused file and an uploaded one');
        await shot(page, 'rma-02-customer-create');

        await Promise.all([page.waitForURL((url) => url.toString().includes('/rma/customer/view/'), { timeout: 30000 }).catch(() => {}), page.click('[data-hyperion-rma-submit]')]);
        await page.waitForLoadState('networkidle').catch(() => {});
        const rmaId = sql(`select entity_id from rma_entity where order_id = ${Number(f.orders.customer.id)} order by entity_id desc limit 1`);
        const stored = rmaId ? {
            items: sql(`select concat(order_item_id, ':', round(qty_requested)) from rma_item where rma_id = ${Number(rmaId)}`),
            attachments: sql(`select concat(file_name, ':', file_size) from rma_attachment where rma_id = ${Number(rmaId)}`),
            customer: sql(`select customer_id from rma_entity where entity_id = ${Number(rmaId)}`),
        } : null;
        expectEqual('the return is stored with the chosen item, one unit, the attachment and the customer', stored, { items: `${itemId}:1`, attachments: `hyperion-return-photo.png:${pixel.length}`, customer: String(f.customer_id) });
        const view = await page.evaluate(() => ({
            page: !!document.querySelector('[data-hyperion-rma-view]'),
            status: document.querySelector('[data-hyperion-rma-status]')?.textContent?.trim() ?? '',
            items: [...document.querySelectorAll('[data-hyperion-rma-view-items] tbody tr')].map((row) => row.textContent.replace(/\s+/g, ' ').trim().slice(0, 80)),
            attachments: [...document.querySelectorAll('[data-hyperion-rma-attachment]')].map((a) => [a.textContent.trim(), a.getAttribute('href') ?? '']),
            headings: [...document.querySelectorAll('main h1, main h2, main h3')].map((el) => el.tagName + ':' + el.textContent.trim()).slice(0, 6),
        }));
        check('view page: the request with its status, the returned item and the attachment as a download link', pathOf(page).includes('/rma/customer/view/') && view.page && view.status !== '' && view.items.length === 1
            && view.attachments.length === 1 && view.attachments[0][0] === 'hyperion-return-photo.png' && view.attachments[0][1].includes('rma/customer_attachment/download'), JSON.stringify(view).slice(0, 420));
        const download = view.attachments[0] ? await page.request.get(view.attachments[0][1]).catch(() => null) : null;
        check('view page: the attachment downloads', download?.status() === 200 && (await download.body()).length === pixel.length, String(download?.status()));
        await noDeadMarkup(page, 'view page');
        await isAccessible(page, 'view page');
        await shot(page, 'rma-03-customer-view');

        const words = `Hyperion e2e comment ${stamp} <b>plain</b>`;
        await page.fill('[data-hyperion-rma-comment]', words);
        await Promise.all([
            page.waitForResponse((r) => r.url().includes('/rma/customer_comment/save'), { timeout: 30000 }).catch(() => null),
            page.click('[data-hyperion-rma-comment-submit]'),
        ]);
        await page.waitForFunction((text) => [...document.querySelectorAll('[data-hyperion-rma-comment-item]')].some((li) => li.textContent.includes(text)), `Hyperion e2e comment ${stamp}`, { timeout: 20000 }).catch(() => {});
        const thread = await page.evaluate(() => ({
            items: [...document.querySelectorAll('[data-hyperion-rma-comment-item]')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()),
            markup: document.querySelectorAll('[data-hyperion-rma-comment-item] b').length,
            field: document.querySelector('[data-hyperion-rma-comment]')?.value ?? null,
        }));
        check('view page: a comment is saved and shown in the thread after the page reloads, its markup as text, the field empty again',
            thread.items.length === 1 && thread.items[0].includes(words) && thread.markup === 0 && thread.field === '' && pathOf(page).includes('/rma/customer/view/'), JSON.stringify(thread).slice(0, 300));
        await isAccessible(page, 'view page with a comment');
        await shot(page, 'rma-04-customer-view-comment');

        await page.goto(base + '/rma/customer/history/', { waitUntil: 'networkidle' });
        const history = await page.evaluate(() => ({
            rows: [...document.querySelectorAll('[data-hyperion-rma-row]')].map((row) => ({
                id: row.getAttribute('data-hyperion-rma-row'), status: row.querySelector('[data-hyperion-rma-status]')?.textContent?.trim() ?? '',
                view: row.querySelector('[data-hyperion-rma-view-link]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '', href: row.querySelector('[data-hyperion-rma-view-link]')?.getAttribute('href') ?? '',
            })),
            region: !!document.querySelector('[data-hyperion-rma-history-table]')?.closest('[role="region"][tabindex="0"]'),
            create: !!document.querySelector('[data-hyperion-rma-create-link]'),
        }));
        check('history page: the request is a table row with its status and a View link that names the return, inside a named scroll region',
            history.rows.length === 1 && history.rows[0].status !== '' && history.rows[0].view.includes(history.rows[0].id) && history.rows[0].href.includes(`/id/${rmaId}`) && history.region && history.create, JSON.stringify(history));
        await noDeadMarkup(page, 'history page');
        await isAccessible(page, 'history page');
        await shot(page, 'rma-05-customer-history');
        noProblems(j, 'returns, customer');
        await j.close();

        // ---- the guest, through the order lookup
        const g = await newJourney();
        const guest = g.page;
        await guest.goto(base + '/sales/guest/form/', { waitUntil: 'networkidle' });
        await guest.fill('form[name="guest_post"] [name="oar_order_id"]', f.orders.guest.increment_id);
        await guest.fill('form[name="guest_post"] [name="oar_billing_lastname"]', f.orders.guest.lastname);
        await guest.selectOption('form[name="guest_post"] [name="oar_type"]', 'email').catch(() => {});
        await guest.fill('form[name="guest_post"] [name="oar_email"]', f.orders.guest.email);
        await Promise.all([guest.waitForURL((url) => url.toString().includes('/sales/guest/view'), { timeout: 30000 }).catch(() => {}), guest.click('form[name="guest_post"] button[type="submit"]')]);
        await guest.waitForLoadState('networkidle').catch(() => {});
        const guestLink = await linkFacts(guest, 'rma/guest/create');
        check('guest order page: the withdrawal link is a bordered action beside Print Order', pathOf(guest).includes('/sales/guest/view') && !!guestLink && guestLink.visible && guestLink.border && guestLink.text !== '', JSON.stringify(guestLink));
        await noDeadMarkup(guest, 'guest order page');
        await isAccessible(guest, 'guest order page with the withdrawal link');
        await shot(guest, 'rma-06-guest-order-view');
        await guest.click('[data-hyperion-order-buttons] a[href*="rma/guest/create"]');
        await guest.waitForSelector('[data-hyperion-rma-guest-create]', { timeout: 20000 }).catch(() => {});
        await guest.waitForSelector('[data-hyperion-rma-item]', { timeout: 20000 }).catch(() => {});
        const guestRows = await itemRows(guest);
        const guestPage = await guest.evaluate(() => ({ h1: document.querySelectorAll('h1').length, file: document.querySelectorAll('input[type="file"]').length, order: document.querySelector('[data-hyperion-rma-guest-create]')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) ?? '' }));
        check('guest create page: the order and its items, every field named, one page heading, no attachment field (the module offers none to guests)',
            guestRows.length === 2 && guestRows.every((r) => r.named) && guestPage.h1 === 1 && guestPage.file === 0 && guestPage.order.includes(f.orders.guest.increment_id), JSON.stringify({ guestRows, guestPage }));
        const guestItem = await fillRequest(guest);
        await noDeadMarkup(guest, 'guest create page');
        await isAccessible(guest, 'guest create page');
        await shot(guest, 'rma-07-guest-create');
        await Promise.all([guest.waitForURL((url) => url.toString().includes('/sales/guest/view'), { timeout: 30000 }).catch(() => {}), guest.click('[data-hyperion-rma-submit]')]);
        await guest.waitForLoadState('networkidle').catch(() => {});
        const guestRma = sql(`select entity_id from rma_entity where order_id = ${Number(f.orders.guest.id)} and customer_id is null order by entity_id desc limit 1`);
        const guestStored = guestRma ? sql(`select concat(order_item_id, ':', round(qty_requested)) from rma_item where rma_id = ${Number(guestRma)}`) : null;
        expectEqual('guest: the return is stored for the order without a customer, with the chosen item', guestStored, `${guestItem}:1`);
        await guest.waitForFunction(() => (document.querySelector('hyperion-messages')?.textContent ?? '').trim().length > 5, null, { timeout: 8000 }).catch(() => {});
        const after = await guest.evaluate(() => (document.querySelector('hyperion-messages')?.textContent ?? '').replace(/\s+/g, ' ').trim());
        check('guest: back on the order page with the confirmation message', pathOf(guest).includes('/sales/guest/view') && after.length > 5, `${pathOf(guest)} | ${after.slice(0, 120)}`);
        await shot(guest, 'rma-08-guest-submitted');
        noProblems(g, 'returns, guest');
        await g.close();
    },

    passkeys: async () => {
        if (!moduleEnabled('MageOS_PasskeyAuth')) return skip('passkeys', 'MageOS_PasskeyAuth is disabled (it needs Magento_TwoFactorAuth: enable both, run setup:upgrade, then this part)');
        const SWITCH = 'customer/passkey/enabled';
        if (scopedOverrides([SWITCH, 'customer/passkey/prompt_after_login']).length) return skip('passkeys', 'a passkey setting is stored for a website or a store view');
        const f = fixture;
        if (!f?.applied) return skip('passkeys', 'the customer of the run could not be created');
        withConfig('passkeys on, with the prompt after sign-in', { [SWITCH]: '1', 'customer/passkey/prompt_after_login': '1' });
        const stored = () => sql(`select concat(count(*), ':', coalesce(max(friendly_name), '')) from passkey_credential where customer_id = ${Number(f.customer_id)}`);
        const j = await newJourney();
        const { page } = j;
        // A platform authenticator of the browser itself: it holds discoverable credentials, verifies the user and
        // answers every request at once.
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('WebAuthn.enable');
        const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
        const held = async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length;
        const visible = (selector) => page.evaluate((sel) => !!document.querySelector(sel)?.checkVisibility?.({ visibilityProperty: true }), selector);
        const loginFacts = () => page.evaluate(() => {
            const host = document.querySelector('[data-hyperion-passkey-login]');
            const button = host?.querySelector('[data-hyperion-passkey-signin]');
            const alert = host?.querySelector('[data-hyperion-passkey-alert]');
            return {
                defined: !!customElements.get('hyperion-passkey'),
                panel: !!host?.querySelector('[data-hyperion-passkey-panel]')?.checkVisibility?.({ visibilityProperty: true }),
                button: button?.querySelector('[data-hyperion-passkey-label]')?.textContent?.trim() ?? '',
                token: document.querySelector('#email')?.getAttribute('autocomplete') ?? '',
                alert: alert?.textContent?.trim() ?? '',
                alertRole: alert?.getAttribute('role') ?? '',
                focusOnButton: document.activeElement === button,
                busy: button?.getAttribute('aria-busy') ?? '',
            };
        });
        const signedIn = async () => {
            const response = await page.request.get(base + '/customer/account/', { maxRedirects: 0 }).catch(() => null);
            return response?.status() === 200;
        };

        // ---- the sign-in page, before any passkey exists
        const optionsAsked = [];
        page.on('request', (request) => { if (/passkey\/[a-z_]+\/options/i.test(request.url())) optionsAsked.push(`${request.method()} ${new URL(request.url()).pathname} @ ${new URL(page.url()).pathname}`); });
        await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!document.querySelector('[data-hyperion-passkey-panel]')?.checkVisibility?.({ visibilityProperty: true }), null, { timeout: 15000 }).catch(() => {});
        const before = await loginFacts();
        check('sign-in page: the passkey button is shown under the form and the email field offers passkeys in its autofill',
            before.defined && before.panel && before.button !== '' && before.token.split(/\s+/).includes('webauthn') && before.token.split(/\s+/).includes('username') && before.alert === '' && before.alertRole === 'alert', JSON.stringify(before));
        check('sign-in page: a passkey request for the autofill is armed when the page opens', optionsAsked.length >= 1, optionsAsked.join(' | '));
        await noDeadMarkup(page, 'sign-in page with passkeys');
        await page.click('[data-hyperion-passkey-signin]');
        await page.waitForFunction(() => (document.querySelector('[data-hyperion-passkey-login] [data-hyperion-passkey-alert]')?.textContent ?? '').trim() !== '', null, { timeout: 20000 }).catch(() => {});
        const refused = await loginFacts();
        check('sign-in page: with no passkey on the device the button says so in its alert line, stays usable and keeps the focus',
            refused.alert.length > 10 && refused.focusOnButton && refused.busy !== 'true' && pathOf(page).includes('/customer/account/login'), JSON.stringify(refused));
        await isAccessible(page, 'sign-in page with the passkey button and its alert');

        // ---- password sign-in: the prompt on the account pages
        await signIn(page);
        await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!document.querySelector('[data-hyperion-passkey-prompt]')?.checkVisibility?.(), null, { timeout: 15000 }).catch(() => {});
        const prompt = await page.evaluate(() => {
            const host = document.querySelector('[data-hyperion-passkey-prompt]');
            return {
                shown: !!host?.checkVisibility?.(),
                inContent: !!host?.closest('#hyperion-account-content'),
                beforeHeadingContent: !!host && !!document.querySelector('#hyperion-account-content')?.firstElementChild?.contains(host) || host?.parentElement?.id === 'hyperion-account-content',
                title: host?.querySelector('h2')?.textContent?.trim() ?? '',
                link: host?.querySelector('[data-hyperion-passkey-prompt-link]')?.getAttribute('href') ?? '',
            };
        });
        check('account page: a customer without a passkey sees the prompt inside the content region, with a link to the passkeys page', prompt.shown && prompt.inContent && prompt.title !== '' && prompt.link.includes('/passkey/account'), JSON.stringify(prompt));
        await noDeadMarkup(page, 'account page with the passkey prompt');
        await isAccessible(page, 'account page with the passkey prompt');
        await shot(page, 'mageos4-passkey-prompt');
        await page.click('[data-hyperion-passkey-prompt-dismiss]');
        await sleep(300);
        const dismissed = await page.evaluate(() => ({ shown: !!document.querySelector('[data-hyperion-passkey-prompt]')?.checkVisibility?.(), focus: document.activeElement?.id ?? '', snooze: localStorage.getItem('passkey_enrollment_dismissed_at') !== null }));
        expectEqual('account page: "Not now" hides the prompt, remembers it and moves the focus to the page heading', dismissed, { shown: false, focus: 'hyperion-account-heading', snooze: true });
        await page.reload({ waitUntil: 'networkidle' });
        await sleep(1500);
        check('account page: the prompt stays away after a reload', !(await visible('[data-hyperion-passkey-prompt]')));

        // ---- the passkeys page: add, rename
        await page.goto(base + '/passkey/account/', { waitUntil: 'networkidle' });
        const empty = await page.evaluate(() => ({
            empty: !!document.querySelector('[data-hyperion-passkey-empty]')?.checkVisibility?.(), rows: document.querySelectorAll('[data-hyperion-passkey-row]').length,
            suggested: document.querySelector('[data-hyperion-passkey-new-name]')?.value ?? '', labelled: !!document.querySelector('[data-hyperion-passkey-new-name]')?.labels?.length,
            menu: [...document.querySelectorAll('a[href*="/passkey/account"]')].some((a) => a.getAttribute('aria-current') === 'page' || a.closest('[aria-current]')),
        }));
        check('passkeys page: the empty state and a labelled name field that suggests the device', empty.empty && empty.rows === 0 && empty.labelled && empty.suggested !== '', JSON.stringify(empty));
        await noDeadMarkup(page, 'passkeys page');
        await isAccessible(page, 'passkeys page, empty');
        await page.fill('[data-hyperion-passkey-new-name]', 'Hyperion e2e key');
        await page.click('[data-hyperion-passkey-add]');
        await page.waitForFunction(() => document.querySelectorAll('[data-hyperion-passkey-row]').length === 1, null, { timeout: 30000 }).catch(() => {});
        const added = await page.evaluate(() => ({
            rows: [...document.querySelectorAll('[data-hyperion-passkey-row]')].map((row) => row.querySelector('[data-hyperion-passkey-name]')?.textContent?.trim() ?? ''),
            empty: !!document.querySelector('[data-hyperion-passkey-empty]')?.checkVisibility?.(),
            buttons: [...document.querySelectorAll('[data-hyperion-passkey-row] button:not([data-hyperion-passkey-rename-save]):not([data-hyperion-passkey-rename-cancel])')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()),
            alert: document.querySelector('[data-hyperion-passkey-manage] [data-hyperion-passkey-alert]')?.textContent?.trim() ?? '',
        }));
        expectEqual('passkeys page: Add a Passkey registers one with the browser and the store and lists it under its name', { rows: added.rows, empty: added.empty, alert: added.alert, stored: stored(), held: await held() },
            { rows: ['Hyperion e2e key'], empty: false, alert: '', stored: '1:Hyperion e2e key', held: 1 });
        check('passkeys page: the row buttons name their passkey', added.buttons.length === 2 && added.buttons.every((text) => text.includes('Hyperion e2e key')), JSON.stringify(added.buttons));
        await page.click('[data-hyperion-passkey-row] [data-hyperion-passkey-rename]');
        await sleep(200);
        const renameOpen = await page.evaluate(() => document.activeElement?.matches?.('[data-hyperion-passkey-rename-field]') === true);
        await page.fill('[data-hyperion-passkey-rename-field]', 'Bad <name>');
        await page.click('[data-hyperion-passkey-rename-save]');
        await sleep(600);
        const badName = await page.evaluate(() => (document.querySelector('[data-hyperion-passkey-manage] [data-hyperion-passkey-alert]')?.textContent ?? '').trim());
        check('passkeys page: Rename opens on its field; a name with markup characters is refused in words and nothing is saved', renameOpen && badName.length > 5 && stored() === '1:Hyperion e2e key', JSON.stringify({ renameOpen, badName, stored: stored() }));
        await page.fill('[data-hyperion-passkey-rename-field]', 'Hyperion renamed key');
        await page.click('[data-hyperion-passkey-rename-save]');
        await page.waitForFunction(() => document.querySelector('[data-hyperion-passkey-row] [data-hyperion-passkey-name]')?.textContent?.trim() === 'Hyperion renamed key', null, { timeout: 15000 }).catch(() => {});
        const renamed = await page.evaluate(() => ({
            name: document.querySelector('[data-hyperion-passkey-row] [data-hyperion-passkey-name]')?.textContent?.trim() ?? '',
            form: !!document.querySelector('[data-hyperion-passkey-rename-form]')?.checkVisibility?.(),
            focus: document.activeElement?.matches?.('[data-hyperion-passkey-rename]') === true,
            buttons: [...document.querySelectorAll('[data-hyperion-passkey-row] [data-hyperion-passkey-row-name]')].map((el) => el.textContent.trim()),
        }));
        expectEqual('passkeys page: a new name is saved, shown in the row and in its button names, the focus back on Rename', { ...renamed, stored: stored() },
            { name: 'Hyperion renamed key', form: false, focus: true, buttons: ['Hyperion renamed key', 'Hyperion renamed key'], stored: '1:Hyperion renamed key' });
        await isAccessible(page, 'passkeys page with a passkey');
        await shot(page, 'mageos4-passkeys-page');

        // ---- sign out, sign in with the passkey
        await page.goto(base + '/customer/account/logout/', { waitUntil: 'networkidle' });
        await page.waitForURL((url) => !url.toString().includes('/logout/'), { timeout: 15000 }).catch(() => {});
        await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
        // With a passkey on the device the autofill request can be answered by the virtual authenticator itself.
        const byAutofill = await page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 4000 }).then(() => true).catch(() => false);
        if (byAutofill) {
            console.log('NOTE       passkeys: the virtual authenticator answered the autofill request of the sign-in page by itself');
        } else {
            await page.waitForFunction(() => !!document.querySelector('[data-hyperion-passkey-panel]')?.checkVisibility?.({ visibilityProperty: true }), null, { timeout: 15000 }).catch(() => {});
            await Promise.all([page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 30000 }).catch(() => {}), page.click('[data-hyperion-passkey-signin]')]);
        }
        await page.waitForLoadState('networkidle').catch(() => {});
        check(`sign-in page: ${byAutofill ? 'the passkey offered by the autofill' : 'Sign in with Passkey'} signs the customer in and opens the account`, await signedIn() && pathOf(page).includes('/customer/account') && !pathOf(page).includes('/login'), pathOf(page));
        await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
        await sleep(1500);
        const account = await page.evaluate((email) => ({ prompt: !!document.querySelector('[data-hyperion-passkey-prompt]')?.checkVisibility?.(), email: document.body.textContent.includes(email) }), CUSTOMER.email);
        expectEqual('account page: it is the customer of the passkey, and a customer who has one sees no prompt', account, { prompt: false, email: true });

        // ---- the checkout of a guest
        await page.goto(base + '/customer/account/logout/', { waitUntil: 'networkidle' });
        await page.waitForURL((url) => !url.toString().includes('/logout/'), { timeout: 15000 }).catch(() => {});
        // No passkey is offered while the guest part runs: an authenticator without credentials leaves the request pending.
        const kept = (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials;
        await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
        await page.goto(base + SIMPLE, { waitUntil: 'networkidle' });
        await Promise.all([page.waitForResponse((r) => r.url().includes('/checkout/cart/add') && r.request().method() === 'POST', { timeout: 30000 }).catch(() => null), page.click('#product_addtocart_form [data-hyperion-atc]')]);
        const asked = optionsAsked.length;
        await page.goto(base + '/checkout/', { waitUntil: 'load' });
        await page.waitForSelector('checkout-email input[type="email"]', { timeout: 40000 }).catch(() => {});
        await page.waitForFunction(() => (document.querySelector('checkout-email input[type="email"]')?.getAttribute('autocomplete') ?? '').includes('webauthn'), null, { timeout: 15000 }).catch(() => {});
        await page.fill('checkout-email input[type="email"]', 'hyperion.e2e.passkey.guest@example.com').catch(() => {});
        await page.keyboard.press('Tab');
        await sleep(1500);
        const checkout = await page.evaluate(() => {
            const host = document.querySelector('[data-hyperion-passkey-conditional]');
            const field = document.querySelector('checkout-email input[type="email"]');
            return { host: !!host, upgraded: !!host && host.matches(':defined'), hostShown: !!host?.checkVisibility?.(), token: field?.getAttribute('autocomplete') ?? '', typed: field?.value ?? '', app: !!document.querySelector('checkout-app') };
        });
        check('guest checkout: the email field of the checkout offers passkeys in its autofill, keeps the token while it is typed into, and a request is armed',
            checkout.host && checkout.upgraded && !checkout.hostShown && checkout.token.split(/\s+/).includes('webauthn') && checkout.token.split(/\s+/).includes('email') && checkout.typed.includes('@example.com') && optionsAsked.length > asked, JSON.stringify({ ...checkout, asked: optionsAsked.slice(asked) }));
        await noDeadMarkup(page, 'guest checkout with passkeys');

        // ---- the button: the page opens while the device holds no passkey (the autofill request stays pending),
        // the passkey comes back, and the press replaces the pending request by one of its own.
        await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
        await page.waitForFunction(() => !!document.querySelector('[data-hyperion-passkey-panel]')?.checkVisibility?.({ visibilityProperty: true }), null, { timeout: 15000 }).catch(() => {});
        const askedBeforePress = optionsAsked.length;
        for (const credential of kept) await cdp.send('WebAuthn.addCredential', { authenticatorId, credential });
        await Promise.all([page.waitForURL((url) => !url.toString().includes('/login'), { timeout: 30000 }).catch(() => {}), page.click('[data-hyperion-passkey-signin]').catch(() => {})]);
        await page.waitForLoadState('networkidle').catch(() => {});
        check('sign-in page: Sign in with Passkey asks for a request of its own and signs the customer in', optionsAsked.length > askedBeforePress && await signedIn() && !pathOf(page).includes('/login'), `${pathOf(page)} | ${optionsAsked.slice(askedBeforePress).join(' | ')}`);

        // ---- delete
        await page.goto(base + '/passkey/account/', { waitUntil: 'networkidle' });
        await page.click('[data-hyperion-passkey-row] [data-hyperion-passkey-delete]').catch(() => {});
        const asks = await page.waitForFunction(() => document.querySelector('hyperion-confirm dialog')?.open === true, null, { timeout: 10000 }).then(() => true).catch(() => false);
        const question = await page.evaluate(() => document.querySelector('hyperion-confirm dialog')?.textContent?.replace(/\s+/g, ' ').trim() ?? '');
        if (asks) await page.click('hyperion-confirm [data-hyperion-confirm-ok]');
        await page.waitForFunction(() => document.querySelectorAll('[data-hyperion-passkey-row]').length === 0, null, { timeout: 15000 }).catch(() => {});
        await sleep(400);
        const deleted = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-hyperion-passkey-row]').length, empty: !!document.querySelector('[data-hyperion-passkey-empty]')?.checkVisibility?.(), focus: document.activeElement?.matches?.('[data-hyperion-passkey-add]') === true }));
        check('passkeys page: Delete asks in the page dialog and names the passkey', asks && question.includes('Hyperion renamed key'), question.slice(0, 160));
        expectEqual('passkeys page: the confirmed delete removes the passkey, shows the empty state and moves the focus to Add a Passkey', { ...deleted, stored: stored() }, { rows: 0, empty: true, focus: true, stored: '0:' });
        await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId }).catch(() => {});
        noProblems(j, 'passkeys');
        await j.close();
    },

}, () => ({ configRows: { before: rowsBefore, after: configRows() } }));
