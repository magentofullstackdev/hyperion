// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the PDP / PLP completeness: Open Graph tags, low
// stock and quantity increments, product video, MAP on a configurable,
// bundle running total, review breakdown, grid / list switch, per-page
// limiter; one set of Open Graph tags whoever emits them (the theme, or a
// platform SEO module together with its JSON-LD Product); bundle prices under
// an including-tax catalog display, and the label of the second amount when
// the catalog shows both; the variant price in the number format of
// a decimal-comma store view and the deep link hash that preselects a
// variant there; JSON-LD (one Product or ProductGroup and one BreadcrumbList
// on product pages, one BreadcrumbList on category and CMS pages, none on the
// home page, no microdata); product breadcrumbs taken from the URL only (the
// same trail whatever category the visitor saw before, guest and customer);
// the gallery's main image candidate per viewport and density, the large
// image only after a hover, the lightbox, the arrow keys and the focus
// indicators; the variant image sets of the product page config and the
// list a color pick hands the gallery; a sparse swatch matrix (every option
// reachable, deselect, conflict reset, a single size preselected).
// node e2e/pw-catalog-completeness.mjs <baseUrl> <slotDir>
// Applies e2e/fixtures/sprint1-fixtures.php (MAP on MH01, a video on
// 24-MB01, stock config), e2e/fixtures/sparse-configurable-fixture.php (the
// configurable HYP-SPARSE and its five children) and
// e2e/fixtures/tax-display-fixture.php for the bundle tax check, and removes
// them. Exit code 1 on failure.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeConfigSnapshot } from './lib/config-snapshot.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const launchOptions = () => (process.env.PW_HOST_RESOLVER ? { args: [`--host-resolver-rules=${process.env.PW_HOST_RESOLVER}`] } : {});

const base = (process.argv[2] || '').replace(/\/$/, '');
const u = makeUrl(await resolveUrlSuffix(base));
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> ...');
    process.exit(2);
}
const slotDir = path.resolve(process.argv[3] || '.');
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sprint1-fixtures.php');
const TAX_FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'tax-display-fixture.php');
const SPARSE_FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'sparse-configurable-fixture.php');
const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail: String(detail).slice(0, 220) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 220) : ''}`);
};
function compose(service, cmd, user) {
    const userArgs = user ? ['-u', user] : [];
    return execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...userArgs, service, 'bash', '-c', cmd], { encoding: 'utf8' });
}
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const fixtures = (args) => compose('php-fpm', `cd /var/www/html && php /tmp/sprint1-fixtures.php /var/www/html ${args}`, 'www-data').trim();
const taxFixture = (args = '') => JSON.parse(compose('php-fpm', `cd /var/www/html && php /tmp/tax-display-fixture.php /var/www/html ${args}`, 'www-data').trim().split('\n').pop());
// The amount of a formatted price as a number, whatever the symbols of the store view.
const amountOf = (text) => {
    const digits = String(text).replace(/[^\d.,]/g, '');
    const decimal = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
    return decimal === -1 ? Number(digits) : Number(digits.slice(0, decimal).replace(/[.,]/g, '') + '.' + digits.slice(decimal + 1));
};
// The bundle form as the shopper sees it: every selection with its label amount and `data-price`,
// the chosen ones, the running total and the "From" amount of the price box above.
const readBundle = (page) => page.evaluate(() => {
    const el = document.querySelector('hyperion-bundle-options');
    if (!el) return null;
    const text = (node) => (node?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const options = [...el.querySelectorAll('[data-hyperion-bundle-option]')].map((fieldset) => ({
        required: !!fieldset.querySelector('[required]') || !!fieldset.querySelector('legend [aria-hidden="true"]'),
        selections: [...fieldset.querySelectorAll('[data-price][data-name]')].map((input) => ({
            name: input.getAttribute('data-name'),
            price: Number(input.getAttribute('data-price')),
            qty: Number(input.getAttribute('data-qty') || 1),
            chosen: input.tagName === 'OPTION' ? input.selected : input.checked,
            label: text(input.tagName === 'OPTION' ? input : input.closest('label')),
        })),
    }));
    return {
        base: Number(el.getAttribute('data-base-price') || 0),
        options,
        total: text(el.querySelector('[data-hyperion-bundle-total]')),
        summary: [...el.querySelectorAll('[data-hyperion-bundle-summary-list] li')].map((li) => text(li)),
        priceBox: text(document.querySelector('[data-hyperion-pdp-price]')),
    };
});
// Every JSON-LD document of the page (a `@graph` flattened), the visible breadcrumbs and the
// microdata count; runs in the page.
const readStructured = () => {
    const docs = [];
    let unreadable = 0;
    const flat = (node) => {
        if (Array.isArray(node)) return node.flatMap(flat);
        if (!node || typeof node !== 'object') return [];
        return node['@graph'] ? flat(node['@graph']) : [node];
    };
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
        try { docs.push(...flat(JSON.parse(script.textContent))); } catch { unreadable += 1; }
    }
    const crumbs = [...document.querySelectorAll('nav[data-hyperion-breadcrumbs] li')].map((li) => ({
        name: li.textContent.replace(/\s+/g, ' ').trim(),
        link: li.querySelector('a[href]')?.href ?? '',
    }));
    let variants;
    try { variants = Object.keys(JSON.parse(document.querySelector('hyperion-swatches')?.getAttribute('config') || '{}').index ?? {}).length; } catch { variants = -1; }
    return { docs, unreadable, crumbs, variants, itemscope: document.querySelectorAll('[itemscope]').length, page: location.origin + location.pathname };
};
// The category the product trail must show: the deepest active category of the product under the
// store root of the default website's default store group, ties broken by the lowest id (its admin name).
const expectedTrailCategory = (sku) => sql("select n.value from catalog_category_product cp"
    + ` join catalog_product_entity p on p.entity_id = cp.product_id and p.sku = '${sku}'`
    + ' join catalog_category_entity c on c.entity_id = cp.category_id'
    + " join eav_attribute ea on ea.attribute_code = 'is_active' and ea.entity_type_id = 3"
    + ' join catalog_category_entity_int a on a.entity_id = c.entity_id and a.attribute_id = ea.attribute_id and a.store_id = 0 and a.value = 1'
    + " join eav_attribute en on en.attribute_code = 'name' and en.entity_type_id = 3"
    + ' join catalog_category_entity_varchar n on n.entity_id = c.entity_id and n.attribute_id = en.attribute_id and n.store_id = 0'
    + " where c.path like concat('1/', (select g.root_category_id from store_website w join store_group g on g.group_id = w.default_group_id where w.is_default = 1), '/%')"
    + ' order by c.level desc, c.entity_id asc limit 1');
// What the run changed on the install, undone once in reverse order: by the `finally` of the run, or by a
// signal, an uncaught exception or an unhandled rejection (the `finally` does not run then). Each undo step is
// registered BEFORE the change it undoes.
const undoSteps = [];
const onUndo = (label, step) => {
    const entry = [label, step];
    undoSteps.push(entry);
    return () => { const index = undoSteps.indexOf(entry); if (index >= 0) undoSteps.splice(index, 1); };
};
const undoAll = () => {
    while (undoSteps.length) {
        const [label, step] = undoSteps.pop();
        try { step(); } catch (e) { console.error(`UNDO FAILED: ${label}: ${String(e?.message ?? e).split('\n')[0]}`); }
    }
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => { console.error(`\n${signal}: undoing the changes of the run`); undoAll(); process.exit(130); });
}
for (const event of ['uncaughtException', 'unhandledRejection']) {
    process.on(event, (error) => { console.error(`\n${event}: ${String(error?.stack ?? error).slice(0, 600)}\nundoing the changes of the run`); undoAll(); process.exit(1); });
}
execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', FIXTURES, 'php-fpm:/tmp/sprint1-fixtures.php']);
execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', SPARSE_FIXTURE, 'php-fpm:/tmp/sparse-configurable-fixture.php']);
// The fixture removal deletes these rows; a value the store had before the run is put back after it.
const { configSnapshot, restoreConfig } = makeConfigSnapshot(sql);
const fixtureConfig = ['sales/msrp/enabled', 'cataloginventory/options/stock_threshold_qty', 'cataloginventory/item_options/enable_qty_increments', 'cataloginventory/item_options/qty_increments']
    .map((configPath) => [configPath, configSnapshot(configPath)]);
const sparseFixture = (args = '') => JSON.parse(compose('php-fpm', `cd /var/www/html && php /tmp/sparse-configurable-fixture.php /var/www/html ${args}`, 'www-data').trim().split('\n').pop());
// First registered, last undone: the reindex and flush after every removal.
onUndo('indexes rebuilt and caches flushed', () => {
    magento('indexer:reindex catalog_product_price cataloginventory_stock inventory catalogsearch_fulltext 2>/dev/null | tail -1');
    magento('cache:flush');
});
onUndo('fixture files removed', () => compose('php-fpm', 'rm -f /tmp/sprint1-fixtures.php /tmp/sparse-configurable-fixture.php /tmp/tax-display-fixture.php'));
onUndo('stock and MAP settings restored', () => { for (const [configPath, snapshot] of fixtureConfig) restoreConfig(configPath, snapshot); });
onUndo('catalog fixtures removed', () => console.log('fixtures:', fixtures('remove')));
const applied = fixtures('apply');
console.log('fixtures:', applied);
onUndo('sparse matrix fixture removed', () => console.log('sparse matrix fixture:', JSON.stringify(sparseFixture('--remove'))));
let sparse;
try {
    sparse = sparseFixture();
} catch (e) {
    sparse = { error: String(e.message).slice(0, 200) };
}
console.log('sparse matrix fixture:', JSON.stringify(sparse).slice(0, 200));
magento('indexer:reindex catalog_product_price cataloginventory_stock inventory catalog_product_attribute catalogsearch_fulltext 2>/dev/null | tail -1');
magento('cache:flush');

const browser = await chromium.launch({ headless: true, ...launchOptions() });
async function newJourney() {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 1000 } });
    const page = await ctx.newPage();
    const problems = [];
    page.on('pageerror', (e) => problems.push(`pageerror ${page.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
    page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
    return { ctx, page, problems };
}
async function login(page) {
    await page.goto(base + '/customer/account/login/', { waitUntil: 'networkidle' });
    await page.fill('#email', CUSTOMER.email);
    await page.fill('#pass', CUSTOMER.password);
    await page.click('#login-form button[type="submit"]');
    await page.waitForURL((u) => !u.toString().includes('/login'), { timeout: 30000 }).catch(() => {});
    return !page.url().includes('/login');
}

try {
    const j = await newJourney();
    const { page } = j;

    // ---- Open Graph: one set of tags, from the theme or from a platform SEO module
    const pdpHtml = await (await page.context().request.get(base + u('/joust-duffle-bag.html'))).text();
    await page.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'domcontentloaded' });
    const readHead = () => {
        const metas = {};
        for (const meta of document.head.querySelectorAll('meta[property]')) {
            (metas[meta.getAttribute('property')] ??= []).push(meta.getAttribute('content') ?? '');
        }
        const types = [];
        const collect = (node) => {
            if (Array.isArray(node)) { node.forEach(collect); return; }
            if (!node || typeof node !== 'object') return;
            if (node['@type']) types.push(...[].concat(node['@type']));
            if (node['@graph']) collect(node['@graph']);
        };
        const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
        let unreadable = 0;
        for (const script of scripts) {
            try { collect(JSON.parse(script.textContent)); } catch { unreadable += 1; }
        }
        return { metas, jsonLd: { scripts: scripts.length, inHead: document.head.querySelectorAll('script[type="application/ld+json"]').length, unreadable, types } };
    };
    const head = await page.evaluate(readHead);
    const og = head.metas;
    // A platform SEO module marks its Open Graph output with og:locale; the theme never emits it.
    const ogOwner = og['og:locale'] ? 'platform SEO module' : 'theme';
    console.log(`open graph owner: ${ogOwner}; JSON-LD scripts in the head: ${head.jsonLd.inHead}`);
    const one = (property) => (og[property] ?? []).length === 1;
    const atMostOne = (property) => (og[property] ?? []).length <= 1;
    const first = (property) => (og[property] ?? [''])[0];
    check(
        `open graph: exactly one og:title, og:type, og:url and og:image on a product page (${ogOwner})`,
        ['og:title', 'og:type', 'og:url', 'og:image'].every(one)
            && ['og:description', 'product:price:amount', 'product:price:currency', 'product:availability', 'og:site_name'].every(atMostOne),
        JSON.stringify(Object.fromEntries(Object.entries(og).map(([property, values]) => [property, values.length])))
    );
    check(
        'open graph: title, type, url, image, description, price, currency, availability',
        first('og:type') === 'product' && first('og:title') === 'Joust Duffle Bag' && /joust-duffle-bag/.test(first('og:url')) && /\.(jpe?g|png|webp|avif)/i.test(first('og:image'))
            && first('og:description').length > 10 && /^\d+([.,]\d+)?$/.test(first('product:price:amount')) && (ogOwner !== 'theme' || /^\d+\.\d\d$/.test(first('product:price:amount')))
            && /^[A-Z]{3}$/.test(first('product:price:currency')) && /^(in ?stock|out ?of ?stock|oos)$/i.test(first('product:availability')),
        JSON.stringify(Object.fromEntries(Object.entries(og).map(([property, values]) => [property, values[0]]))).slice(0, 220)
    );
    if (ogOwner === 'theme') {
        check('open graph: not emitted on a category page', !/<meta\s+property="og:type"/.test(await (await page.context().request.get(base + u('/gear/bags.html'))).text()));
    } else {
        await page.goto(base + u('/gear/bags.html'), { waitUntil: 'domcontentloaded' });
        const categoryOg = (await page.evaluate(readHead)).metas;
        check(
            'open graph: the SEO module emits one set on a category page too',
            Object.entries(categoryOg).filter(([property]) => property.startsWith('og:')).every(([, values]) => values.length === 1),
            JSON.stringify(Object.fromEntries(Object.entries(categoryOg).map(([property, values]) => [property, values.length])))
        );
    }
    // ---- structured data: one JSON-LD document per kind, from the theme (or from a platform SEO module)
    const structuredOn = async (target) => {
        await page.goto(base + target, { waitUntil: 'domcontentloaded' });
        return page.evaluate(readStructured);
    };
    const ofType = (facts, ...types) => facts.docs.filter((d) => [].concat(d['@type']).some((t) => types.includes(t)));
    const listMatchesTrail = (facts, list) => {
        const items = list?.itemListElement ?? [];
        return items.length === facts.crumbs.length && items.every((item, i) => item.position === i + 1 && item.name === facts.crumbs[i].name
            && (i === items.length - 1 ? item.item === facts.page : item.item === facts.crumbs[i].link));
    };
    const offerOk = (offer) => !!offer && /^[A-Z]{3}$/.test(offer.priceCurrency || '') && (/^\d+(\.\d+)?$/.test(String(offer.price ?? '')) || /^\d+(\.\d+)?$/.test(String(offer.lowPrice ?? '')));
    // The configurable is not MH01: the MAP fixture of this run hides the prices of its offers.
    const productPages = [['simple', u('/joust-duffle-bag.html')], ['configurable', u('/radiant-tee.html')], ['bundle', u('/hyperion-travel-kit.html')]];
    for (const [kind, target] of productPages) {
        const facts = await structuredOn(target);
        const products = ofType(facts, 'Product', 'ProductGroup');
        const lists = ofType(facts, 'BreadcrumbList');
        check(`structured data (${kind} product): every JSON-LD script parses, exactly one Product or ProductGroup and one BreadcrumbList, no microdata`,
            facts.unreadable === 0 && products.length === 1 && lists.length === 1 && facts.itemscope === 0,
            JSON.stringify({ unreadable: facts.unreadable, types: facts.docs.map((d) => d['@type']), itemscope: facts.itemscope }));
        const doc = products[0] ?? {};
        const type = [].concat(doc['@type'])[0];
        if (kind === 'configurable') {
            const variants = Array.isArray(doc.hasVariant) ? doc.hasVariant : [];
            check('structured data (configurable product): a ProductGroup whose variants carry their SKU and offer, one per variant of the swatch matrix',
                type === 'ProductGroup' && !!doc.name && !!doc.productGroupID && variants.length > 0 && variants.length === facts.variants
                && variants.every((v) => !!v.sku && offerOk(v.offers)),
                JSON.stringify({ type, name: doc.name, group: doc.productGroupID, variants: variants.length, matrix: facts.variants }));
        } else {
            check(`structured data (${kind} product): a Product with name, SKU, URL, image and an offer in the store currency`,
                type === 'Product' && !!doc.name && !!doc.sku && !!doc.url && !!doc.image && offerOk(doc.offers)
                && (ogOwner !== 'theme' || kind !== 'simple' || doc.offers.priceCurrency === first('product:price:currency')),
                JSON.stringify({ type, name: doc.name, sku: doc.sku, offers: doc.offers }).slice(0, 220));
        }
        if (ogOwner === 'theme') {
            check(`structured data (${kind} product): the BreadcrumbList lists the visible crumbs, its last item is the page URL`,
                listMatchesTrail(facts, lists[0]), JSON.stringify({ crumbs: facts.crumbs.map((c) => c.name), list: (lists[0]?.itemListElement ?? []).map((i) => i.name), last: lists[0]?.itemListElement?.at(-1)?.item, page: facts.page }));
        }
    }
    check('structured data: no microdata in the server markup of the product page', !/\sitemscope[\s>=]/i.test(pdpHtml), (pdpHtml.match(/<[^>]*\sitemscope[^>]*>/i) || [''])[0].slice(0, 160));
    if (ogOwner === 'theme') {
        for (const [label, target, items] of [['category page', u('/gear/bags.html'), null], ['second category page', u('/gear/bags.html') + '?p=2', null], ['CMS page', '/about-us', 2]]) {
            const facts = await structuredOn(target);
            const lists = ofType(facts, 'BreadcrumbList');
            check(`structured data (${label}): exactly one BreadcrumbList, the visible crumbs, its last item the URL without query`,
                facts.unreadable === 0 && lists.length === 1 && ofType(facts, 'Product', 'ProductGroup').length === 0 && listMatchesTrail(facts, lists[0])
                && (items === null || lists[0].itemListElement.length === items),
                JSON.stringify({ lists: lists.length, crumbs: facts.crumbs.map((c) => c.name), last: lists[0]?.itemListElement?.at(-1)?.item, page: facts.page }));
        }
        const home = await structuredOn('/');
        check('structured data (home page): no BreadcrumbList', home.unreadable === 0 && ofType(home, 'BreadcrumbList').length === 0 && home.crumbs.length === 0, JSON.stringify(home.docs.map((d) => d['@type'])));
    } else {
        console.log('SKIP  structured data of category, CMS and home pages: a platform SEO module owns the documents');
    }

    // ---- stock notices, qty rules, video, breakdown on the PDP
    await page.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'networkidle' });
    const pdp = await page.evaluate(() => ({
        low: document.querySelector('[data-hyperion-low-stock]')?.textContent.trim() || '',
        increments: document.querySelector('[data-hyperion-qty-increments]')?.textContent.trim() || '',
        qty: { value: document.querySelector('#qty')?.value, min: document.querySelector('#qty')?.getAttribute('min'), step: document.querySelector('#qty')?.getAttribute('step'), max: document.querySelector('#qty')?.getAttribute('max') },
        videoThumbs: document.querySelector('hyperion-gallery')?.shadowRoot?.querySelectorAll('[part="thumb"][data-type="video"]').length ?? -1,
        breakdown: document.querySelector('[data-hyperion-rating-breakdown]')?.getAttribute('data-hyperion-rating-breakdown') || '',
        rows: document.querySelectorAll('[data-hyperion-rating-row]').length,
        bars: Array.from(document.querySelectorAll('[data-hyperion-rating-row] [role="progressbar"]')).map((b) => Number(b.getAttribute('aria-valuenow'))),
    }));
    check('stock: "Only N left" under the threshold', /^Only \d+ left$/.test(pdp.low), pdp.low);
    check('stock: quantity increments notice and step / min on the input', /increments of 2$/.test(pdp.increments) && pdp.qty.step === '2' && pdp.qty.min === '2' && pdp.qty.value === '2', JSON.stringify(pdp));
    const videoOk = /"video_entry":\d+|"video_entry":"exists"/.test(applied);
    check(videoOk ? 'video: a video thumbnail in the gallery' : 'video: fixture could not add a video entry (skipped)', !videoOk || pdp.videoThumbs === 1, videoOk ? String(pdp.videoThumbs) : applied.slice(0, 160));
    if (videoOk && pdp.videoThumbs === 1) {
        const frame = await page.evaluate(async () => {
            const g = document.querySelector('hyperion-gallery');
            g.shadowRoot.querySelector('[part="thumb"][data-type="video"]').click();
            await g.updateComplete;
            const src = g.shadowRoot.querySelector('[part="video-frame"]')?.getAttribute('src') || '';
            g.shadowRoot.querySelector('[part="thumb"]:not([data-type="video"])').click();
            await g.updateComplete;
            return { src, after: !!g.shadowRoot.querySelector('[part="video-frame"]') };
        });
        check('video: picking the slide mounts a nocookie iframe, leaving it unmounts it', frame.src.includes('youtube-nocookie.com/embed/') && !frame.after, JSON.stringify(frame));
    }
    const reviewCount = Number(sql("select count(distinct r.review_id) from review r join review_store rs on rs.review_id = r.review_id join rating_option_vote v on v.review_id = r.review_id join catalog_product_entity p on p.entity_id = r.entity_pk_value where p.sku = '24-MB01' and r.status_id = 1 and rs.store_id = 1") || 0);
    check(reviewCount > 0 ? 'reviews: rating breakdown with five rows and percentages that add up' : 'reviews: product has no approved reviews with votes (skipped)', reviewCount === 0 || (Number(pdp.breakdown) === reviewCount && pdp.rows === 5 && Math.abs(pdp.bars.reduce((a, b) => a + b, 0) - 100) <= 2), JSON.stringify({ reviewCount, breakdown: pdp.breakdown, rows: pdp.rows, bars: pdp.bars }));

    // ---- MAP on a configurable: swatches never reveal the real price
    await page.goto(base + '/' + sql("select request_path from url_rewrite where entity_type = 'product' and entity_id = (select entity_id from catalog_product_entity where sku = 'MH01') and store_id = 1 and redirect_type = 0 and metadata is null limit 1"), { waitUntil: 'networkidle' });
    const mapBefore = await page.evaluate(() => ({ popup: !!document.querySelector('#hyperion-product-price [data-hyperion-msrp-open]'), text: document.querySelector('#hyperion-product-price')?.innerText.replace(/\s+/g, ' ') || '' }));
    check('map: configurable renders "Click for price" instead of a price', mapBefore.popup && !/\$\d|€\d/.test(mapBefore.text.replace(/.*Click for price/, '')), mapBefore.text.slice(0, 120));
    const swatchCount = await page.locator('hyperion-swatches').count();
    if (swatchCount) {
        await page.evaluate(async () => {
            const sw = document.querySelector('hyperion-swatches');
            const cfg = JSON.parse(sw.getAttribute('config'));
            for (const attr of Object.values(cfg.attributes)) sw._selectOption(String(attr.id), String(attr.options[0].id));
            await sw.updateComplete;
        });
        await page.waitForTimeout(300);
        const mapAfter = await page.evaluate(() => ({
            popup: !!document.querySelector('#hyperion-product-price [data-hyperion-msrp-open]'),
            struck: document.querySelector('#hyperion-product-price .map-old-price')?.innerText.trim() || '',
            text: document.querySelector('#hyperion-product-price')?.innerText.replace(/\s+/g, ' ') || '',
            actual: document.querySelector('#hyperion-product-price template[data-hyperion-msrp-dialog]')?.content.querySelector('.actual-price')?.textContent.trim() || '',
        }));
        check('map: after picking a variant the real price stays hidden, the MSRP and the popup price are updated', mapAfter.popup && /99/.test(mapAfter.struck) && !/\$5\d|€5\d/.test(mapAfter.text) && /\d/.test(mapAfter.actual), JSON.stringify(mapAfter).slice(0, 220));
    }

    // ---- bundle running total
    await page.goto(base + u('/hyperion-travel-kit.html'), { waitUntil: 'networkidle' });
    const bundle = await page.evaluate(async () => {
        const el = document.querySelector('hyperion-bundle-options');
        const total = () => el.querySelector('[data-hyperion-bundle-total]').textContent.trim();
        const before = total();
        const linesBefore = el.querySelectorAll('[data-hyperion-bundle-summary-list] li').length;
        const box = el.querySelector('input[type="checkbox"]:not(:checked)');
        box?.click();
        const afterCheck = total();
        const qty = el.querySelector('[data-hyperion-bundle-qty]');
        if (qty) { qty.value = '2'; qty.dispatchEvent(new Event('input', { bubbles: true })); }
        return { before, afterCheck, afterQty: total(), linesBefore, linesAfter: el.querySelectorAll('[data-hyperion-bundle-summary-list] li').length, label: el.querySelector('[data-hyperion-bundle-summary]')?.innerText.includes('Price as configured') };
    });
    const num = (s) => Number(String(s).replace(/[^\d.,]/g, '').replace(',', '.'));
    check('bundle: "Price as configured" follows selections and quantities, with a summary list', bundle.label && bundle.linesBefore >= 1 && bundle.linesAfter === bundle.linesBefore + 1 && num(bundle.afterCheck) > num(bundle.before) && num(bundle.afterQty) > num(bundle.afterCheck), JSON.stringify(bundle));
    await page.reload({ waitUntil: 'networkidle' });
    // The option amounts of the stock tax display, to compare with the including-tax ones below.
    const bundleExcluding = await readBundle(page);
    check('bundle: the summary names the selections in plain text (no literal HTML entity)', !!bundleExcluding && bundleExcluding.summary.length >= 1 && bundleExcluding.summary.every((line) => !/&[a-z]+;|&#/i.test(line)), JSON.stringify(bundleExcluding?.summary ?? []).slice(0, 220));

    // ---- the variant price keeps the number format of a decimal-comma store view
    const commaStore = sql("select code from store where code in ('it_it', 'de_de') and is_active = 1 order by code asc limit 1");
    if (!commaStore) {
        console.log('SKIP  price format: no it_it / de_de store view on this install');
    } else {
        const k = await newJourney();
        // Core's store switch by request parameter; the store cookie keeps it for the context.
        await k.page.goto(base + u('/radiant-tee.html') + `?___store=${commaStore}`, { waitUntil: 'networkidle' });
        await k.page.waitForFunction(() => !!document.querySelector('hyperion-swatches')?.shadowRoot, null, { timeout: 15000 }).catch(() => {});
        const picked = await k.page.evaluate(async () => {
            const sw = document.querySelector('hyperion-swatches');
            if (!sw) return null;
            const cfg = JSON.parse(sw.getAttribute('config'));
            const target = document.querySelector(sw.getAttribute('price-target'));
            const text = (node) => (node?.textContent ?? '').replace(/^\s+|\s+$/g, '');
            const serverNode = target?.querySelector('[data-price-amount]');
            const server = { text: text(serverNode?.querySelector('.price') ?? serverNode), amount: Number(serverNode?.getAttribute('data-price-amount')) };
            for (const attr of Object.values(cfg.attributes)) sw._selectOption(String(attr.id), String(attr.options[0].id));
            await sw.updateComplete;
            const productId = String(sw._currentProductId ?? '');
            return {
                lang: document.documentElement.lang,
                decimalSymbol: cfg.priceFormat?.decimalSymbol ?? null,
                pattern: cfg.priceFormat?.pattern ?? null,
                server,
                productId,
                amount: Number(cfg.optionPrices?.[productId]?.finalPrice?.amount),
                client: text(target?.querySelector('span')),
            };
        });
        if (!picked || picked.decimalSymbol !== ',') {
            console.log(`SKIP  price format: store view ${commaStore} does not use a decimal comma (${JSON.stringify(picked).slice(0, 160)})`);
        } else {
            check(`price format: after a swatch pick on ${commaStore} the price uses the decimal comma`, picked.productId !== '' && /\d,\d{2}(?!\d)/.test(picked.client) && !/\d\.\d{2}(?!\d)/.test(picked.client), JSON.stringify(picked).slice(0, 220));
            const sameAmount = Math.abs(picked.server.amount - picked.amount) < 0.005;
            check(
                sameAmount
                    ? 'price format: the picked variant prints the same text the server rendered for that amount'
                    : 'price format: the picked variant has another amount than the server-rendered one (text comparison skipped)',
                !sameAmount || picked.client === picked.server.text,
                JSON.stringify({ server: picked.server, client: picked.client, amount: picked.amount })
            );
        }
        // Core's deep link hash preselects a variant at load, and its price keeps the store view's format.
        const variant = await k.page.evaluate(() => {
            const sw = document.querySelector('hyperion-swatches');
            const cfg = sw ? JSON.parse(sw.getAttribute('config')) : null;
            const [childId, options] = Object.entries(cfg?.index ?? {})[0] ?? [];
            return childId ? { childId, options, amount: Number(cfg.optionPrices?.[childId]?.finalPrice?.amount) } : null;
        });
        if (!variant) {
            check(`deep link (${commaStore}): the configurable has a variant to link`, false);
        } else {
            const hash = Object.entries(variant.options).map(([attrId, optionId]) => `${attrId}=${optionId}`).join('&');
            await k.page.goto('about:blank');
            // `___store` is kept on the URL: the store parameter sets no cookie on every install.
            await k.page.goto(base + u('/radiant-tee.html') + `?___store=${commaStore}#${hash}`, { waitUntil: 'networkidle' });
            await k.page.waitForFunction(() => document.querySelector('hyperion-swatches')?.shadowRoot?.querySelector('[part="swatch-item"]'), null, { timeout: 15000 }).catch(() => {});
            const linked = await k.page.evaluate(() => {
                const sw = document.querySelector('hyperion-swatches');
                const target = document.querySelector(sw?.getAttribute('price-target') || '#hyperion-product-price');
                return {
                    checked: [...(sw?.shadowRoot?.querySelectorAll('[part="swatch-item"][aria-checked="true"]') ?? [])].map((b) => `${b.dataset.attributeId}=${b.dataset.optionId}`).sort(),
                    productId: String(sw?._currentProductId ?? ''),
                    price: (target?.querySelector('span')?.textContent ?? '').trim(),
                };
            });
            check(`deep link (${commaStore}): the hash preselects the variant at load and its price uses the decimal comma`,
                JSON.stringify(linked.checked) === JSON.stringify(Object.entries(variant.options).map(([a, o]) => `${a}=${o}`).sort()) && linked.productId === String(variant.childId)
                && /\d,\d{2}(?!\d)/.test(linked.price) && !/\d\.\d{2}(?!\d)/.test(linked.price) && Math.abs(amountOf(linked.price) - variant.amount) < 0.011,
                JSON.stringify({ hash, ...linked, amount: variant.amount }));
            // The gallery shows the image set of the linked variant whichever of the two chunks defined first.
            await k.page.waitForFunction(() => document.querySelector('hyperion-gallery')?.hasUpdated, null, { timeout: 15000 }).catch(() => {});
            const shown = await k.page.evaluate(() => {
                const sw = document.querySelector('hyperion-swatches');
                const gallery = document.querySelector('hyperion-gallery');
                const expected = (sw?._getImagesForProduct?.(sw._resolveImageProduct()) ?? []).map((image) => image.img);
                return { expected, shown: (gallery?._current ?? []).map((image) => image.img), base: gallery ? gallery._current === gallery._base : null };
            });
            check(`deep link (${commaStore}): the gallery shows the image set of the linked variant`,
                shown.expected.length ? JSON.stringify(shown.shown) === JSON.stringify(shown.expected) : shown.base === true,
                JSON.stringify(shown).slice(0, 300));
            const before = k.problems.length;
            await k.page.goto('about:blank');
            await k.page.goto(base + u('/radiant-tee.html') + `?___store=${commaStore}#93=%E0%A4%A`, { waitUntil: 'networkidle' });
            await k.page.waitForTimeout(500);
            check(`deep link (${commaStore}): a malformed hash is ignored without a page error`, k.problems.length === before, k.problems.slice(before).join(' | '));
        }
        check('price format: no page errors / HTTP 5xx', k.problems.length === 0, k.problems.slice(0, 4).join(' | '));
        await k.ctx.close();
    }

    // ---- bundle under an including-tax catalog display: option labels, running total and price box agree
    {
        execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', TAX_FIXTURE, 'php-fpm:/tmp/tax-display-fixture.php']);
        let tax = { applied: false, reason: 'fixture did not run' };
        const forgetTaxUndo = onUndo('tax display fixture removed', () => taxFixture('--remove'));
        try {
            tax = taxFixture();
            if (!tax.applied) {
                console.log(`SKIP  bundle tax display: ${tax.reason}`);
            } else {
                magento('cache:flush');
                const k = await newJourney();
                await k.page.goto(base + u('/hyperion-travel-kit.html'), { waitUntil: 'networkidle' });
                const taxed = await readBundle(k.page);
                const factor = 1 + tax.rate / 100;
                const before = (bundleExcluding?.options ?? []).flatMap((option) => option.selections);
                const after = (taxed?.options ?? []).flatMap((option) => option.selections);
                check(
                    `bundle tax display: every option amount includes the tax (${tax.rate} %)`,
                    after.length > 0 && after.length === before.length && after.every((selection, i) => Math.abs(selection.price - before[i].price * factor) < 0.011),
                    JSON.stringify(after.map((selection, i) => [before[i]?.price, selection.price])).slice(0, 220)
                );
                check(
                    'bundle tax display: each option label prints its own amount',
                    after.length > 0 && after.every((selection) => Math.abs(amountOf(selection.label.slice(selection.label.lastIndexOf('+'))) - selection.price) < 0.006),
                    JSON.stringify(after.map((selection) => [selection.label, selection.price])).slice(0, 220)
                );
                const chosen = after.filter((selection) => selection.chosen);
                const expectedTotal = (taxed?.base ?? 0) + chosen.reduce((sum, selection) => sum + selection.price, 0);
                check(
                    'bundle tax display: the running total is the sum of the chosen option amounts',
                    chosen.length > 0 && Math.abs(amountOf(taxed.total) - expectedTotal) < 0.011,
                    JSON.stringify({ total: taxed?.total, expectedTotal, chosen: chosen.map((selection) => selection.price) })
                );
                // The price box starts "From" the cheapest selection of every required option (or the cheapest one of all).
                const required = (taxed?.options ?? []).filter((option) => option.required && option.selections.length);
                const cheapest = (option) => Math.min(...option.selections.map((selection) => selection.price));
                const expectedFrom = (taxed?.base ?? 0) + (required.length
                    ? required.reduce((sum, option) => sum + cheapest(option), 0)
                    : Math.min(...after.map((selection) => selection.price)));
                const from = amountOf((taxed?.priceBox.match(/\d[\d.,]*/) || [''])[0]);
                check(
                    'bundle tax display: the "From" amount of the price box agrees with the option amounts',
                    after.length > 0 && Math.abs(from - expectedFrom) < 0.011 * Math.max(1, required.length),
                    JSON.stringify({ priceBox: taxed?.priceBox, from, expectedFrom })
                );
                check('bundle tax display: no page errors / HTTP 5xx', k.problems.length === 0, k.problems.slice(0, 4).join(' | '));
                await k.ctx.close();
                // Including and excluding tax: core tells the second amount apart by its `data-label` alone.
                sql("update core_config_data set value = '3' where scope = 'default' and path = 'tax/display/type'");
                magento('cache:flush');
                const both = await newJourney();
                for (const [where, url, scope] of [['listing', '/gear/bags.html', '[data-hyperion-tile-price]'], ['product page', '/joust-duffle-bag.html', '[data-hyperion-pdp-price]']]) {
                    await both.page.goto(base + u(url), { waitUntil: 'networkidle' });
                    const amounts = await both.page.evaluate((selector) => [...document.querySelectorAll(`${selector} .price-container .price-excluding-tax`)]
                        .filter((el) => el.checkVisibility())
                        .map((el) => {
                            const box = el.getBoundingClientRect();
                            const including = el.parentElement.querySelector('.price-including-tax').getBoundingClientRect();
                            return {
                                named: el.dataset.label !== '' && getComputedStyle(el, '::before').content.includes(el.dataset.label),
                                under: box.top >= including.bottom - 1 && Math.abs(box.left - including.left) < 1,
                                text: el.textContent.trim(),
                            };
                        }), scope);
                    check(`both tax displays (${where}): the amount without tax is named and stands under the one with it`,
                        amounts.length > 0 && amounts.every((amount) => amount.named && amount.under),
                        `${amounts.length} amounts, first ${JSON.stringify(amounts[0] ?? null)}`);
                }
                check('both tax displays: no page errors / HTTP 5xx', both.problems.length === 0, both.problems.slice(0, 4).join(' | '));
                await both.ctx.close();
            }
        } finally {
            const removed = taxFixture('--remove');
            forgetTaxUndo();
            compose('php-fpm', 'rm -f /tmp/tax-display-fixture.php');
            magento('cache:flush');
            if (tax.applied) check('bundle tax display: the tax configuration is back as it was found', removed.removed === true, JSON.stringify(removed));
        }
    }

    // ---- gallery: the main image candidate per viewport and density, the large image, the lightbox, the keyboard
    {
        // Rendered slot x density, smallest candidate at or above it (400 / 600 / 800 / 1200, never above the largest).
        const contexts = [
            ['1440 px, density 1', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 600, true],
            ['1440 px, density 2', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, 1200, false],
            ['390 px, density 3', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, 1200, false],
        ];
        for (const [label, options, expected, desktopChecks] of contexts) {
            const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...options });
            const gp = await ctx.newPage();
            const problems = [];
            gp.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));
            const imageRequests = [];
            gp.on('request', (r) => { if (r.resourceType() === 'image') imageRequests.push(r.url()); });
            await gp.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'load' });
            await gp.waitForFunction(() => document.querySelector('hyperion-gallery')?.shadowRoot?.querySelector('[part="main"]'), null, { timeout: 15000 }).catch(() => {});
            await gp.waitForTimeout(1500);
            const facts = await gp.evaluate(() => {
                const parse = (srcset) => (srcset || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
                    const [url, w] = s.split(/\s+/);
                    return { url: new URL(url, location.href).href, w: parseInt(w, 10) };
                });
                const img = document.querySelector('img[data-hyperion-gallery-main]');
                const picture = img?.closest('picture');
                const candidates = [...(picture?.querySelectorAll('source') ?? [])].flatMap((s) => parse(s.getAttribute('srcset'))).concat(parse(img?.getAttribute('srcset')));
                const preloads = [...document.querySelectorAll('link[rel="preload"][as="image"]')];
                let gallery;
                try { gallery = JSON.parse(document.querySelector('hyperion-gallery')?.getAttribute('images') || '[]'); } catch { gallery = []; }
                const fulls = gallery.flatMap((i) => [i.full, i.fullWebp, i.fullAvif]).filter(Boolean).map((x) => new URL(x, location.href).href);
                return {
                    current: img?.currentSrc || '', slot: Math.round(img?.getBoundingClientRect().width || 0), candidates,
                    preloads: preloads.length, preloadSet: parse(preloads[0]?.getAttribute('imagesrcset')), preloadSizes: preloads[0]?.getAttribute('imagesizes') || '',
                    imgSizes: img?.getAttribute('sizes') || '', fulls, entries: gallery.length,
                };
            });
            const widthOf = (url) => facts.candidates.find((c) => c.url === url)?.w ?? null;
            const currentWidth = widthOf(facts.current);
            const candidateUrls = new Set(facts.candidates.map((c) => c.url));
            const mainRequests = [...new Set(imageRequests.filter((url) => candidateUrls.has(url)))];
            const preloadEntry = facts.preloadSet.find((c) => c.url === facts.current);
            check(`gallery (${label}): the main image loads the ${expected} px candidate, once, the same URL the preload names`,
                currentWidth === expected && mainRequests.length === 1 && mainRequests[0] === facts.current && facts.preloads === 1
                && preloadEntry?.w === expected && facts.preloadSizes === facts.imgSizes,
                JSON.stringify({ slot: facts.slot, currentWidth, requests: mainRequests.length, preloads: facts.preloads, preloadWidth: preloadEntry?.w ?? null, sizesEqual: facts.preloadSizes === facts.imgSizes }));
            if (desktopChecks) {
                const fullSet = new Set(facts.fulls);
                const fullsBefore = imageRequests.filter((url) => fullSet.has(url)).length;
                await gp.hover('hyperion-gallery [part="main"]');
                await gp.waitForTimeout(1000);
                const fullsAfter = [...new Set(imageRequests.filter((url) => fullSet.has(url)))].length;
                check('gallery (desktop): no large image before a hover on the stage, one after it', facts.fulls.length > 0 && fullsBefore === 0 && fullsAfter === 1, JSON.stringify({ fulls: facts.fulls.length, before: fullsBefore, after: fullsAfter }));
                const requestsBeforeOpen = imageRequests.length;
                const openedIn = await gp.evaluate(() => new Promise((resolve) => {
                    const button = document.querySelector('hyperion-gallery')?.shadowRoot?.querySelector('[part="expand-button"]');
                    if (!button) { resolve(-1); return; }
                    const start = performance.now();
                    button.click();
                    const tick = () => {
                        const box = document.querySelector('.pswp');
                        if (box && box.checkVisibility()) resolve(Math.round(performance.now() - start));
                        else if (performance.now() - start > 3000) resolve(-1);
                        else requestAnimationFrame(tick);
                    };
                    requestAnimationFrame(tick);
                }));
                const openingRequests = imageRequests.length - requestsBeforeOpen;
                check('gallery (desktop): the lightbox opens within 150 ms of the click with at most one new image request', openedIn >= 0 && openedIn <= 150 && openingRequests <= 1, JSON.stringify({ openedIn, openingRequests }));
                // PhotoSwipe ignores Escape while its opening animation runs: wait until it reports the open state.
                const opened = await gp.waitForFunction(() => document.querySelector('hyperion-gallery')?._lightbox?.pswp?.opener?.isOpen === true, null, { timeout: 5000 }).then(() => true).catch(() => false);
                await gp.keyboard.press('Escape');
                const closed = await gp.waitForFunction(() => !document.querySelector('.pswp')?.checkVisibility(), null, { timeout: 5000 }).then(() => true).catch(() => false);
                check('gallery (desktop): Escape closes the lightbox once it is open', opened && closed, JSON.stringify({ opened, closed }));
                const selected = () => gp.evaluate(() => [...(document.querySelector('hyperion-gallery')?.shadowRoot?.querySelectorAll('[part="thumb"]') ?? [])].findIndex((t) => t.getAttribute('aria-selected') === 'true'));
                const selectedBecomes = (index) => gp.waitForFunction((i) => [...(document.querySelector('hyperion-gallery')?.shadowRoot?.querySelectorAll('[part="thumb"]') ?? [])]
                    .findIndex((t) => t.getAttribute('aria-selected') === 'true') === i, index, { timeout: 3000 }).catch(() => {});
                // The scroll track is the tab stop of the slides (the carousel group with the arrow keys).
                await gp.locator('hyperion-gallery [part="track"]').focus();
                const at0 = await selected();
                await gp.keyboard.press('ArrowRight');
                await selectedBecomes(1);
                const at1 = await selected();
                await gp.keyboard.press('ArrowLeft');
                await selectedBecomes(0);
                const back = await selected();
                check('gallery (desktop): the arrow keys on the scroll track change the slide', facts.entries > 1 && at0 === 0 && at1 === 1 && back === 0, JSON.stringify({ entries: facts.entries, at0, at1, back }));
                // Keyboard focus through the gallery controls: each one shows a focus indicator. The ring of the
                // track is drawn on its parent stage where :has() exists, an inset ring on the track otherwise.
                const focusFacts = async () => gp.evaluate(() => {
                    const el = document.querySelector('hyperion-gallery')?.shadowRoot?.activeElement;
                    if (!el) return null;
                    const part = el.getAttribute('part');
                    const own = getComputedStyle(el);
                    const ringOn = part === 'track' && own.outlineStyle === 'none' && CSS.supports('selector(:has(*))') ? el.parentElement : el;
                    const style = getComputedStyle(ringOn);
                    return { part, ringOn: ringOn.getAttribute('part'), outline: style.outlineStyle, width: parseFloat(style.outlineWidth) || 0, shadow: style.boxShadow };
                });
                const reached = [];
                reached.push(await focusFacts());
                for (let i = 0; i < 2; i++) {
                    await gp.keyboard.press('Tab');
                    reached.push(await focusFacts());
                }
                const controls = reached.filter(Boolean);
                const parts = new Set(controls.map((c) => c.part));
                const invisible = controls.filter((c) => (c.outline === 'none' || c.width === 0) && (!c.shadow || c.shadow === 'none'));
                check('gallery (desktop): the scroll track, the expand button and a thumbnail are reached by the keyboard and each shows a focus indicator',
                    ['track', 'expand-button', 'thumb'].every((p) => parts.has(p)) && invisible.length === 0, JSON.stringify(reached));
            }
            check(`gallery (${label}): no page errors`, problems.length === 0, problems.slice(0, 3).join(' | '));
            await ctx.close();
        }
    }

    // ---- variant images: the product page config lists each image set once (`imageSets`, `images` maps a child
    // to its index) and a variant pick still hands the gallery the full list of that set
    {
        const v = await newJourney();
        await v.page.goto(base + u('/juno-jacket.html'), { waitUntil: 'networkidle' });
        await v.page.waitForFunction(() => document.querySelector('hyperion-swatches')?.shadowRoot?.querySelector('[data-option-id]'), null, { timeout: 20000 }).catch(() => {});
        const sets = await v.page.evaluate(async () => {
            const sw = document.querySelector('hyperion-swatches');
            if (!sw) return null;
            const cfg = JSON.parse(sw.getAttribute('config'));
            const updates = [];
            const changes = [];
            const onUpdate = (e) => updates.push(e.detail);
            const onChange = (e) => changes.push(e.detail);
            document.addEventListener('hyperion:gallery-update', onUpdate);
            sw.addEventListener('hyperion-swatch-change', onChange);
            const [first, ...rest] = Object.values(cfg.attributes).sort((a, b) => Number(a.position) - Number(b.position));
            const picks = [];
            for (const option of first?.options ?? []) {
                updates.length = 0;
                changes.length = 0;
                sw._selectOption(String(first.id), String(option.id));
                for (const other of rest) {
                    const o = other.options.find((x) => sw._isOptionAvailable(other.id, x.id));
                    if (o) sw._selectOption(String(other.id), String(o.id));
                }
                await sw.updateComplete;
                await new Promise((resolve) => setTimeout(resolve, 50));
                const child = changes.at(-1)?.productId ?? null;
                const index = child === null ? undefined : cfg.images?.[String(child)];
                const expected = Number.isInteger(index) ? (cfg.imageSets?.[index] ?? []).map((row) => row.img || row.full || row.thumb) : null;
                const got = updates.at(-1)?.images?.map((image) => image.img) ?? null;
                picks.push({ option: option.label, child, index, rows: expected?.length ?? null, same: !!expected && !!got && expected.length > 0 && JSON.stringify(expected) === JSON.stringify(got) });
            }
            document.removeEventListener('hyperion:gallery-update', onUpdate);
            sw.removeEventListener('hyperion-swatch-change', onChange);
            const refs = Object.values(cfg.images ?? {});
            return { sets: Array.isArray(cfg.imageSets) ? cfg.imageSets.length : -1, refs: refs.length, badRefs: refs.filter((r) => !Number.isInteger(r) || r < 0 || r >= (cfg.imageSets?.length ?? 0)).length, picks };
        });
        check('variant images: the product page config lists the image sets once and maps every child to an index into them',
            !!sets && sets.sets > 0 && sets.refs >= sets.sets && sets.badRefs === 0, JSON.stringify(sets && { sets: sets.sets, refs: sets.refs, badRefs: sets.badRefs }));
        const withImages = (sets?.picks ?? []).filter((p) => Number.isInteger(p.index));
        check('variant images: each color pick hands the gallery the full list of its image set',
            withImages.length > 0 && withImages.every((p) => p.same), JSON.stringify(sets?.picks ?? null));
        check('variant images: no page errors', v.problems.length === 0, v.problems.slice(0, 3).join(' | '));
        await v.ctx.close();
    }

    // ---- a sparse swatch matrix (fixture: Red S, Red M, Blue M, Blue L, Green L)
    if (!sparse?.id) {
        check('sparse matrix: the fixture product exists', false, JSON.stringify(sparse).slice(0, 200));
    } else {
        const k = await newJourney();
        const sparseUrl = base + u(`/${sparse.url_key}.html`);
        const A = sparse.attributes;
        const O = sparse.options;
        const key = (code, label) => `${A[code]}=${O[code][label]}`;
        const item = (code, label) => `hyperion-swatches [part="swatch-item"][data-attribute-id="${A[code]}"][data-option-id="${O[code][label]}"]`;
        const open = async () => {
            await k.page.goto(sparseUrl, { waitUntil: 'networkidle' });
            await k.page.waitForFunction(() => document.querySelector('hyperion-swatches')?.shadowRoot?.querySelector('[part="swatch-item"]'), null, { timeout: 15000 }).catch(() => {});
        };
        const state = () => k.page.evaluate(() => {
            const items = [...(document.querySelector('hyperion-swatches')?.shadowRoot?.querySelectorAll('[part="swatch-item"]') ?? [])];
            const id = (b) => `${b.dataset.attributeId}=${b.dataset.optionId}`;
            return {
                count: items.length,
                checked: items.filter((b) => b.getAttribute('aria-checked') === 'true').map(id).sort(),
                unavailable: items.filter((b) => b.getAttribute('aria-disabled') === 'true' || b.dataset.available === 'false').map(id).sort(),
                price: (document.querySelector('#hyperion-product-price')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
            };
        });
        const sorted = (...keys) => keys.sort();
        await open();
        const fresh = await state();
        const allOptions = [...new Set(sparse.children.flatMap((c) => [key('color', c.color), key('size', c.size)]))];
        check('sparse matrix: every color and every size is offered and available before a choice', fresh.count === allOptions.length && fresh.unavailable.length === 0 && fresh.checked.length === 0, JSON.stringify(fresh));
        const reachable = [];
        for (const optionKey of allOptions) {
            const [attrId, optionId] = optionKey.split('=');
            const code = attrId === String(A.color) ? 'color' : 'size';
            const label = Object.keys(O[code]).find((l) => O[code][l] === optionId);
            await open();
            await k.page.click(item(code, label));
            await k.page.waitForTimeout(150);
            if ((await state()).checked.includes(optionKey)) reachable.push(optionKey);
        }
        check('sparse matrix: every option can be chosen on its own', reachable.length === allOptions.length, `${reachable.length} of ${allOptions.length}`);
        await open();
        const priceBefore = (await state()).price;
        await k.page.click(item('color', 'Red'));
        await k.page.waitForTimeout(150);
        const picked = await state();
        await k.page.click(item('color', 'Red'));
        await k.page.waitForTimeout(150);
        const cleared = await state();
        check('sparse matrix: a second click on the chosen color deselects it and the price returns', picked.checked.includes(key('color', 'Red')) && cleared.checked.length === 0 && cleared.price === priceBefore,
            JSON.stringify({ picked: picked.checked, cleared: cleared.checked, priceBefore, priceAfter: cleared.price }));
        await k.page.click(item('color', 'Red'));
        await k.page.click(item('size', 'S'));
        await k.page.waitForTimeout(150);
        const redSmall = await state();
        check('sparse matrix: with Red chosen only its sizes stay available', JSON.stringify(redSmall.checked) === JSON.stringify(sorted(key('color', 'Red'), key('size', 'S')))
            && redSmall.unavailable.includes(key('size', 'L')) && /31[.,]00/.test(redSmall.price), JSON.stringify(redSmall));
        // An unavailable option is aria-disabled, not disabled: it stays focusable and a click picks it.
        const lDisabled = await k.page.locator(item('size', 'L')).evaluate((b) => ({ aria: b.getAttribute('aria-disabled'), disabled: b.disabled }));
        await k.page.click(item('size', 'L'), { force: true });
        await k.page.waitForTimeout(150);
        const conflict = await state();
        check('sparse matrix: choosing a size Red does not have (aria-disabled, still enabled) clears the color and keeps the new size only',
            lDisabled.aria === 'true' && lDisabled.disabled === false && JSON.stringify(conflict.checked) === JSON.stringify([key('size', 'L')]), JSON.stringify({ lDisabled, ...conflict }));
        await open();
        await k.page.click(item('color', 'Green'));
        await k.page.waitForTimeout(150);
        const green = await state();
        check('sparse matrix: a color with one size left preselects that size', JSON.stringify(green.checked) === JSON.stringify(sorted(key('color', 'Green'), key('size', 'L'))) && /35[.,]00/.test(green.price), JSON.stringify(green));
        check('sparse matrix: no page errors / HTTP 5xx', k.problems.length === 0, k.problems.slice(0, 4).join(' | '));
        await k.ctx.close();
    }

    // ---- breadcrumbs of a product page come from its URL, never from the category the visitor saw before
    {
        const expectedCategory = expectedTrailCategory('24-MB01');
        const trails = {};
        for (const who of ['guest', 'customer']) {
            const k = await newJourney();
            await k.ctx.setExtraHTTPHeaders({ 'X-Magento-Debug': '1' });
            if (who === 'customer' && !(await login(k.page))) {
                check('breadcrumbs (customer): login', false, k.page.url().replace(base, ''));
                await k.ctx.close();
                continue;
            }
            const runs = [];
            for (const category of [u('/gear.html'), u('/gear/bags.html')]) {
                await k.page.goto(base + category, { waitUntil: 'domcontentloaded' });
                // A query of its own: a MISS rendered right after this category visit.
                const response = await k.page.goto(base + u('/joust-duffle-bag.html') + `?trail=${Date.now()}`, { waitUntil: 'domcontentloaded' });
                const facts = await k.page.evaluate(readStructured);
                const list = facts.docs.find((d) => d['@type'] === 'BreadcrumbList');
                runs.push({ via: category, verdict: response?.headers()['x-magento-cache-debug'] || '', trail: facts.crumbs.map((c) => c.name), list: (list?.itemListElement ?? []).map((i) => i.name) });
            }
            const [a, b] = runs;
            trails[who] = a.trail;
            check(`breadcrumbs (${who}): the product trail is the same after visiting either of its categories, and the deepest category leads to the product`,
                a.verdict !== 'HIT' && b.verdict !== 'HIT' && a.trail.length >= 3 && JSON.stringify(a.trail) === JSON.stringify(b.trail)
                && a.trail[0] === 'Home' && a.trail.at(-1) === 'Joust Duffle Bag' && a.trail.at(-2) === expectedCategory
                // The JSON-LD list is compared when the theme prints it (a platform SEO module prints its own).
                && (ogOwner !== 'theme' || (JSON.stringify(a.list) === JSON.stringify(a.trail) && JSON.stringify(b.list) === JSON.stringify(b.trail))),
                JSON.stringify({ expectedCategory, runs }).slice(0, 220));
            if (who === 'guest') {
                const pathUrl = u('/gear/bags/joust-duffle-bag.html');
                const response = await k.page.goto(base + pathUrl + `?trail=${Date.now()}`, { waitUntil: 'domcontentloaded' });
                if (response?.status() !== 200 || !k.page.url().includes('/gear/bags/')) {
                    console.log(`SKIP  breadcrumbs: no product URL with its category path on this install (${response?.status()} ${k.page.url().replace(base, '')})`);
                } else {
                    const facts = await k.page.evaluate(readStructured);
                    check('breadcrumbs (guest): a product URL with its category path shows that category\'s trail', facts.crumbs.map((c) => c.name).join(' > ') === 'Home > Gear > Bags > Joust Duffle Bag', facts.crumbs.map((c) => c.name).join(' > '));
                }
            }
            check(`breadcrumbs (${who}): no page errors / HTTP 5xx`, k.problems.length === 0, k.problems.slice(0, 4).join(' | '));
            await k.ctx.close();
        }
        if (trails.guest && trails.customer) {
            check('breadcrumbs: a guest and a signed-in customer see the same product trail', JSON.stringify(trails.guest) === JSON.stringify(trails.customer), JSON.stringify(trails));
        }
    }

    // ---- swatch filters in the layered navigation
    await page.goto(base + u('/women/tops-women.html'), { waitUntil: 'networkidle' });
    const readSwatchFilter = (code) => {
        const list = document.querySelector(`[data-hyperion-swatch-filter="${code}"]`);
        if (!list) return null;
        const chips = Array.from(list.querySelectorAll('a[data-hyperion-swatch-option]'));
        // Target and swap are inherited from the layered navigation root; the public URL is pushed by the
        // fragment's response header, so the chip carries none of them and its href holds the filter.
        const contract = (a) => (a.getAttribute('hx-get') || '').includes('/hyperion/category/filter') && (a.getAttribute('hx-get') || '').includes(`&${code}=`)
            && a.closest('[hx-target]')?.getAttribute('hx-target') === '#hyperion-product-grid' && a.closest('[hx-swap]')?.getAttribute('hx-swap') === 'outerHTML'
            && !a.hasAttribute('hx-target') && !a.hasAttribute('hx-swap') && !a.hasAttribute('hx-push-url') && new URL(a.href).searchParams.has(code);
        return {
            kind: list.getAttribute('data-hyperion-swatch-kind'),
            chips: chips.length,
            htmx: chips.every(contract),
            labels: chips.every((a) => /^.+ \(\d+\)$/.test(a.getAttribute('aria-label') || '') && a.getAttribute('title') === a.getAttribute('aria-label')),
            types: [...new Set(chips.map((a) => a.getAttribute('data-hyperion-swatch-type')))],
            painted: chips.filter((a) => /^(#|rgb)/.test(a.querySelector('span[aria-hidden="true"]')?.style.backgroundColor || '')).length,
            round: chips.filter((a) => getComputedStyle(a.querySelector('span[aria-hidden="true"]') || a).borderRadius !== '0px').length,
            edged: chips.filter((a) => (a.querySelector('span')?.className || '').split(/\s+/).includes('border-field')).length,
            silent: chips.every((a) => a.getAttribute('data-hyperion-swatch-type') !== 'color' || a.textContent.trim() === ''),
            texts: chips.map((a) => a.textContent.trim()).filter(Boolean),
        };
    };
    const colorFilter = await page.evaluate(`(${readSwatchFilter.toString()})('color')`);
    const sizeFilter = await page.evaluate(`(${readSwatchFilter.toString()})('size')`);
    check('swatch filters: the Color filter renders color chips with a background color and no visible text', !!colorFilter && colorFilter.kind === 'visual' && colorFilter.chips > 0 && colorFilter.types.includes('color') && colorFilter.painted === colorFilter.chips && colorFilter.round === colorFilter.chips && colorFilter.silent, JSON.stringify(colorFilter).slice(0, 220));
    check('swatch filters: every color chip draws its edge in the field color, so a white chip stays visible', !!colorFilter && colorFilter.chips > 0 && colorFilter.edged === colorFilter.chips, JSON.stringify({ edged: colorFilter?.edged, chips: colorFilter?.chips }));
    check('swatch filters: the Size filter renders text pills with the swatch text', !!sizeFilter && sizeFilter.kind === 'text' && sizeFilter.chips > 0 && sizeFilter.types.join() === 'text' && sizeFilter.texts.length === sizeFilter.chips && sizeFilter.painted === 0, JSON.stringify(sizeFilter).slice(0, 220));
    check('swatch filters: every chip is a link with the HTMX contract of a text item and a "Label (count)" accessible name', !!colorFilter && !!sizeFilter && colorFilter.htmx && sizeFilter.htmx && colorFilter.labels && sizeFilter.labels);
    const tilesBefore = await page.evaluate(() => document.querySelectorAll('[data-hyperion-tile]').length);
    const firstChip = await page.evaluate(() => {
        const list = document.querySelector('[data-hyperion-swatch-filter="color"]');
        list.closest('details').open = true;
        const a = list.querySelector('a[data-hyperion-swatch-option]');
        return { option: a.getAttribute('data-hyperion-swatch-option'), label: a.getAttribute('aria-label'), count: Number((a.getAttribute('aria-label').match(/\((\d+)\)$/) || [])[1]) };
    });
    await Promise.all([
        page.waitForResponse((r) => r.url().includes('/hyperion/category/filter') && r.url().includes(`color=${firstChip.option}`)),
        page.click(`[data-hyperion-swatch-filter="color"] a[data-hyperion-swatch-option="${firstChip.option}"]`),
    ]);
    await page.waitForTimeout(800);
    const afterChip = await page.evaluate(() => ({
        url: location.search,
        tiles: document.querySelectorAll('[data-hyperion-tile]').length,
        active: document.querySelector('#hyperion-active-filters')?.innerText.replace(/\s+/g, ' ').trim() || '',
        sizeChips: document.querySelectorAll('[data-hyperion-swatch-filter="size"] a[data-hyperion-swatch-option]').length,
        colorFacet: !!document.querySelector('[data-hyperion-swatch-filter="color"]'),
        colorChip: !!document.querySelector('#hyperion-active-filters a[data-hyperion-filter="color"]'),
    }));
    const colorName = firstChip.label.replace(/ \(\d+\)$/, '');
    check('swatch filters: clicking a color chip swaps the grid, pushes the URL and shows the color in the active filters', /color=\d+/.test(afterChip.url) && afterChip.tiles > 0 && afterChip.tiles <= Math.max(firstChip.count, 1) && (afterChip.tiles !== tilesBefore || afterChip.tiles === firstChip.count) && afterChip.active.includes('Color') && afterChip.active.includes(colorName), JSON.stringify({ firstChip, tilesBefore, afterChip }).slice(0, 220));
    // The fragment swaps the layered navigation out of band with the state of the new URL: like the server
    // render of that URL, the Size pills stay and the applied Color facet leaves the list, its chip is in the state block.
    check('swatch filters: the swapped navigation keeps the Size pills, drops the applied Color facet and shows its chip', afterChip.sizeChips > 0 && !afterChip.colorFacet && afterChip.colorChip, JSON.stringify({ sizeChips: afterChip.sizeChips, colorFacet: afterChip.colorFacet, colorChip: afterChip.colorChip }));
    await page.goto(base + u('/women/tops-women.html') + afterChip.url, { waitUntil: 'networkidle' });
    const reloaded = await page.evaluate(`(${readSwatchFilter.toString()})('size')`);
    check('swatch filters: the server render with an active color keeps the Size pills and drops the Color chips', !!reloaded && reloaded.kind === 'text' && reloaded.chips > 0 && reloaded.htmx && await page.evaluate(() => !document.querySelector('[data-hyperion-swatch-filter="color"]') && (document.querySelector('#hyperion-active-filters')?.innerText || '').includes('Color')), JSON.stringify(reloaded).slice(0, 200));
    const searchHtml = await (await page.context().request.get(base + '/catalogsearch/result/?q=jacket')).text();
    const searchFilterLinks = [...searchHtml.matchAll(/hx-get="([^"]*)&(?:amp;)?cat=\d+"/g)].map((m) => m[1]);
    check(searchFilterLinks.length ? 'swatch filters: search result filters target the search fragment endpoint' : 'swatch filters: search for "jacket" has no category filter (fragment endpoint check skipped)', searchFilterLinks.every((u) => u.includes('/hyperion/catalog/search/?q=jacket')), searchFilterLinks.slice(0, 2).join(' | '));

    // ---- grid / list switch and the limiter
    await page.goto(base + u('/women/tops-women.html'), { waitUntil: 'networkidle' });
    check('listing: grid mode with a grid / list switch', await page.evaluate(() => document.querySelector('[data-hyperion-list-mode]')?.getAttribute('data-hyperion-list-mode') === 'grid' && document.querySelectorAll('[data-hyperion-view-mode-link]').length === 2));
    await Promise.all([page.waitForResponse((r) => r.url().includes('/hyperion/category/filter') && r.url().includes('product_list_mode=list')), page.click('[data-hyperion-view-mode-link="list"]')]);
    await page.waitForTimeout(800);
    const list = await page.evaluate(() => ({
        mode: document.querySelector('[data-hyperion-list-mode]')?.getAttribute('data-hyperion-list-mode'),
        url: location.search,
        descriptions: document.querySelectorAll('[data-hyperion-tile-description]').length,
        rowTiles: document.querySelectorAll('[data-hyperion-tile].flex-row').length,
        active: document.querySelector('[data-hyperion-view-mode-link="list"]')?.getAttribute('aria-current'),
    }));
    check('listing: list mode over HTMX, URL updated, horizontal cards with a description', list.mode === 'list' && /product_list_mode=list/.test(list.url) && list.rowTiles > 0 && list.active === 'true', JSON.stringify(list));
    await Promise.all([page.waitForResponse((r) => r.url().includes('/hyperion/category/filter')), page.selectOption('[data-hyperion-toolbar] select[name="product_list_order"]', 'name')]);
    await page.waitForTimeout(600);
    check('listing: a sort change keeps the list mode', await page.evaluate(() => document.querySelector('[data-hyperion-list-mode]')?.getAttribute('data-hyperion-list-mode') === 'list'));
    check('listing: a sort change pushes the page URL, never the fragment route', await page.evaluate(() => !location.pathname.startsWith('/hyperion/') && /product_list_order=name/.test(location.search)), page.url().replace(base, ''));
    // The first anchor of a tile is the image link (empty text): the tile's image alt names the product.
    const firstTileBefore = await page.evaluate(() => document.querySelector('[data-hyperion-tile] img')?.getAttribute('alt'));
    await Promise.all([page.waitForResponse((r) => r.url().includes('/hyperion/category/filter') && r.url().includes('product_list_dir=desc')), page.click('[data-hyperion-toolbar] [data-hyperion-sort-direction="desc"]')]);
    await page.waitForTimeout(600);
    const direction = await page.evaluate((before) => ({
        url: location.pathname + location.search,
        first: document.querySelector('[data-hyperion-tile] img')?.getAttribute('alt'),
        flipped: document.querySelector('[data-hyperion-tile] img')?.getAttribute('alt') !== before,
        nextToggle: document.querySelector('[data-hyperion-toolbar] [data-hyperion-sort-direction]')?.getAttribute('data-hyperion-sort-direction'),
        dirInput: document.querySelector('[data-hyperion-toolbar] input[name="product_list_dir"]')?.value,
    }), firstTileBefore);
    check('listing: the sort direction toggle swaps the grid through the fragment and pushes the page URL', !direction.url.startsWith('/hyperion/') && /product_list_dir=desc/.test(direction.url) && direction.flipped && direction.nextToggle === 'asc' && direction.dirInput === 'desc', JSON.stringify(direction));
    check('listing: list mode reachable by URL (search uses plain links)', (await (await page.context().request.get(base + '/catalogsearch/result/?q=bag&product_list_mode=list')).text()).includes('data-hyperion-list-mode="list"'));

    check('customer: login', await login(page), page.url().replace(base, ''));
    await page.goto(base + '/sales/order/history/', { waitUntil: 'networkidle' });
    const limiter = await page.evaluate(() => ({
        present: !!document.querySelector('[data-hyperion-limiter]'),
        links: Array.from(document.querySelectorAll('[data-hyperion-limiter] a')).map((a) => a.textContent.trim()),
        current: document.querySelector('[data-hyperion-limiter] [aria-current="true"]')?.textContent.trim(),
        orders: document.querySelectorAll('[data-hyperion-order-row], table tbody tr').length,
    }));
    check('pager: per-page limiter on the order history', limiter.present && limiter.current === '10' && limiter.links.includes('20') && limiter.links.includes('50'), JSON.stringify(limiter));
    const href = await page.locator('[data-hyperion-limiter] a').first().getAttribute('href');
    await page.goto(href, { waitUntil: 'networkidle' });
    check('pager: following a limiter link applies the limit', /limit=20/.test(page.url()) && await page.evaluate(() => document.querySelector('[data-hyperion-limiter] [aria-current="true"]')?.textContent.trim() === '20'), page.url().replace(base, ''));
    check('no page errors / HTTP 5xx', j.problems.length === 0, j.problems.slice(0, 4).join(' | '));
    await j.ctx.close();
} finally {
    await browser.close().catch(() => {});
    undoAll();
}
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed: failed.map((f) => f.name) }, null, 2));
console.log(`${results.length - failed.length} / ${results.length} passed`);
process.exit(failed.length ? 1 : 0);
