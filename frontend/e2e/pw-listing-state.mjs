// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check that a listing keeps its layered filters through every control:
// sort, direction, grid / list switch, page size, pager, Back and Forward,
// Load more and the automatic loading, on a category and on the search
// results; that two quick filter clicks end in one consistent state; that a
// page number far past the end answers 200; the first and last page links of
// the pager (with and without JavaScript, and the frame skip link); the
// layered navigation of a category in the "Empty" page layout (outside the
// grid, once in every fragment); the toolbar values remembered by
// "Remember Category Pagination" in the listing fragments, and the vary
// cookie when a remembered page size goes back to the listing default (one
// value from the toolbar redirect on, the shared answers cached for it); a
// tile setting changed with only the page cache cleaned reaches the next
// cold category page and the product widget tiles of the home page (the
// grid block cache follows the tile settings).
//
// Guest by default; `--with-customer` repeats the remembered values for
// roni_cost@example.com (needs the customer_login reCAPTCHA relaxed). The
// settings the run switches (`hyperion/catalog/infinite_scroll` and its cap,
// `catalog/frontend/remember_pagination`, `design/pagination/pagination_frame`
// and `pagination_frame_skip`, `hyperion/catalog/tile_hide_rating_mobile`)
// and the page layout of the category used for
// the "Empty" layout are put back as they were found, also when the run is
// interrupted.
// node e2e/pw-listing-state.mjs <baseUrl> <slotDir> [shotsDir] [--with-customer]
// <slotDir> is the Magento install directory (the Docker Compose project of the store).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeRunConfig } from './lib/run-config.mjs';
import { varyCookieSet } from './lib/page-probes.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const base = (positional[0] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base) || flags.some((f) => f !== '--with-customer')) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> <slotDir> [shotsDir] [--with-customer]');
    process.exit(2);
}
const withCustomer = flags.includes('--with-customer');
const u = makeUrl(await resolveUrlSuffix(base));
const slotDir = path.resolve(positional[1] || '.');
const shots = positional[2] ? path.resolve(positional[2]) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 260) : ''}`);
};
const skip = (name, reason) => console.log(`SKIP  ${name}: ${reason}`);
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8' });
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const ban = () => { try { compose('varnish', "varnishadm ban 'req.url ~ .' >/dev/null"); } catch { /* no varnish */ } };
const flush = () => { magento('cache:clean config full_page block_html >/dev/null'); ban(); };
// A page layout change reaches the layout cache too.
const flushAll = () => { magento('cache:flush >/dev/null'); ban(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Every setting the run changes is snapshotted on its first change and put back by restoreAll().
const runConfig = makeRunConfig(sql, flushAll);
const INFINITE = 'hyperion/catalog/infinite_scroll';
const AUTO_PAGES = 'hyperion/catalog/infinite_scroll_auto_pages';
const REMEMBER = 'catalog/frontend/remember_pagination';
const FRAME = 'design/pagination/pagination_frame';
const FRAME_SKIP = 'design/pagination/pagination_frame_skip';
const TILE_RATING = 'hyperion/catalog/tile_hide_rating_mobile';
let currentMode = '';
const setMode = (mode, cap) => {
    if (mode === currentMode && cap === undefined) return;
    runConfig.set(INFINITE, mode);
    if (cap !== undefined) runConfig.set(AUTO_PAGES, cap);
    flush();
    currentMode = mode;
};
/** Settings stored for a website or a store view win over the default scope the run writes. */
const scopedOverrides = (paths) => sql(`select concat(scope, ':', scope_id, ' ', path) from core_config_data where scope <> 'default' and path in (${paths.map((p) => `'${p}'`).join(', ')})`);

const JACKETS = u('/women/tops-women/jackets-women.html');
const TOPS = u('/women/tops-women.html');
const MEN_TOPS = u('/men/tops-men.html');
const BAGS = u('/gear/bags.html');
const searchPath = (query) => `/catalogsearch/result/?q=${encodeURIComponent(query)}`;
// The search queries tried in order until one offers a filter option that spans more than one page.
const SEARCH_QUERIES = ['jacket', 'tee', 'pant', 'strap', 'top', 'bag'];
const GRID = '#hyperion-product-grid';
const TILES = `${GRID} [data-hyperion-tiles] > li`;
const NAV = '#hyperion-layered-nav';
const BUTTON = '[data-hyperion-load-more-button]';
const NEXT = `${GRID} nav a[aria-label="Next page"]`;
const PAGER = `${GRID} nav[aria-label="Pagination"]`;
const LIMIT = `${GRID} select[name="product_list_limit"]`;
const FRAGMENT = /\/hyperion\/(category\/filter|catalog\/search)/;

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const helper = await ctx.newPage();
const problems = [];
let loads = 0;
page.on('load', () => { loads++; });
const watch = (p) => {
    p.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));
    p.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 80)}`); });
};
watch(page);
watch(helper);

/** What the shopper sees of the listing: the toolbar count, the tile names, the address bar, the active filter chips. */
const readState = (p) => p.evaluate(([grid, tiles, nav]) => {
    const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
    const countLine = text(document.querySelector(`${grid} [data-hyperion-toolbar] p`));
    return {
        count: Number((countLine.match(/\d+/) || [NaN])[0]),
        tileNames: [...document.querySelectorAll(`${tiles} h2 a`)].map(text),
        url: location.href,
        filterChips: [...document.querySelectorAll(`${nav} a[data-hyperion-filter]`)].map((a) => a.getAttribute('data-hyperion-filter')),
    };
}, [GRID, TILES, NAV]);
const sameState = (a, b) => a.count === b.count && a.url === b.url && a.tileNames.join('|') === b.tileNames.join('|') && a.filterChips.join('|') === b.filterChips.join('|');
const brief = (s) => `${s.count} products, ${s.tileNames.length} tiles, chips [${s.filterChips.join(',')}], ${s.url.replace(base, '')}`;
const subsetOf = (names, expected) => names.length > 0 && names.every((n) => expected.includes(n));
const hasParam = (url, name, value) => {
    const v = new URL(url).searchParams.get(name);
    return value === undefined ? v !== null : v === String(value);
};
/** Resolves once htmx has finished the swap the answer started (no element is requesting, swapping or settling) and two frames ran. */
const swapSettled = async (p) => {
    await p.waitForFunction(() => !document.querySelector('.htmx-request, .htmx-swapping, .htmx-settling'), null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
/** Runs an action that issues a listing fragment request and waits until its swap has settled; resolves with the answer. */
const swapOn = async (p, action) => {
    const [response] = await Promise.all([p.waitForResponse((r) => FRAGMENT.test(r.url()), { timeout: 20000 }), action()]);
    await swapSettled(p);
    return response;
};
/**
 * The cache verdict of an answer: the edge rewrites `Cache-Control` for the
 * browser, the origin's value travels in `X-Magento-Cache-Control` on a debug
 * exchange (`X-Magento-Debug: 1`).
 */
const cacheVerdict = (headers) => headers['x-magento-cache-control'] || headers['cache-control'] || '';
const DEBUG = { 'X-Magento-Debug': '1' };
const swap = (action) => swapOn(page, action);
const pageSizes = (p) => p.evaluate(() => [...document.querySelectorAll('[data-hyperion-toolbar] select[name="product_list_limit"] option')].map((o) => Number(o.value)).filter((n) => n > 0));
const historyLength = (p = page) => p.evaluate(() => history.length);

/**
 * The filter options the layered navigation offers: request variable, value
 * (read from the option's own link, never assumed) and product count.
 */
const filterOptions = (p) => p.evaluate((nav) => [...document.querySelectorAll(`${nav} details[data-hyperion-filter]`)].flatMap((details) => {
    const name = details.getAttribute('data-hyperion-filter');
    return [...details.querySelectorAll('a[hx-get]')].map((a, index) => {
        const numbers = ((a.getAttribute('aria-label') || a.textContent || '').match(/\d+/g) || []).map(Number);
        return { name, index, value: new URL(a.href).searchParams.get(name), count: numbers.length ? numbers[numbers.length - 1] : 0 };
    }).filter((o) => o.value);
}), NAV);
const clickOption = (option, p = page) => p.evaluate(([nav, o]) => {
    const details = document.querySelector(`${nav} details[data-hyperion-filter="${o.name}"]`);
    details.open = true;
    details.querySelectorAll('a[hx-get]')[o.index].click();
}, [NAV, option]);
/**
 * The first option of the preferred filter (any filter otherwise, in the
 * order of the navigation) with more than minCount products and, when the
 * listing total is given, fewer products than the whole listing.
 */
const pickOption = (options, preferred, minCount = 0, total = Infinity) => {
    const usable = options.filter((o) => o.count > minCount && o.count < total);
    return preferred.map((name) => usable.find((o) => o.name === name)).find(Boolean) || usable[0] || null;
};
/** Every product name of a filtered listing, from full page loads of its public URL. */
const expectedSet = async (publicUrl) => {
    const url = new URL(publicUrl);
    for (const name of ['p', 'product_list_limit', 'product_list_order', 'product_list_dir', 'product_list_mode']) url.searchParams.delete(name);
    await helper.goto(url.href, { waitUntil: 'domcontentloaded' });
    const largest = Math.max(0, ...(await pageSizes(helper)));
    if (largest) url.searchParams.set('product_list_limit', String(largest));
    const names = [];
    let total = 0;
    for (let p = 1; p <= 12; p++) {
        url.searchParams.set('p', String(p));
        await helper.goto(url.href, { waitUntil: 'domcontentloaded' });
        const state = await readState(helper);
        if (Number.isFinite(state.count)) total = state.count;
        const fresh = state.tileNames.filter((n) => !names.includes(n));
        names.push(...fresh);
        if (!fresh.length || names.length >= total) break;
    }
    return { names, total };
};
/**
 * Every hx-get of the toolbar, the pager and Load more carries the filter;
 * a link that removes a filter (a chip of the chips row, a Clear all link)
 * is told apart by what it is: it drops the filter it names (Clear all:
 * every filter) and keeps the others.
 */
const controlsCarry = (name, value) => page.evaluate(([grid, n, v]) => {
    const controls = [...document.querySelectorAll(`${grid} [data-hyperion-toolbar] [hx-get], ${grid} nav[aria-label="Pagination"] [hx-get], #hyperion-load-more [hx-get]`)];
    const isRemoval = (el) => el.matches('[data-hyperion-filter-chips] [data-hyperion-filter], [data-hyperion-filter-clear]');
    const query = (el) => new URL(el.getAttribute('hx-get'), location.href).searchParams;
    const carriers = controls.filter((el) => !isRemoval(el));
    const removals = controls.filter(isRemoval);
    const wrongRemoval = (el) => {
        const named = el.getAttribute('data-hyperion-filter');
        return named === null || named === n ? query(el).get(n) !== null : query(el).get(n) !== v;
    };
    return {
        total: carriers.length,
        missing: carriers.filter((el) => query(el).get(n) !== v).map((el) => el.getAttribute('hx-get')),
        removals: removals.length,
        wrongRemovals: removals.filter(wrongRemoval).map((el) => el.getAttribute('hx-get')),
    };
}, [GRID, name, value]);
const carryDetail = (c) => `${c.total} controls, missing: ${c.missing.slice(0, 2).join(' ')}; ${c.removals} removal link(s), wrong: ${c.wrongRemovals.slice(0, 2).join(' ')}`;

/** Checks 6 to 9 on the listing the page shows (one filter active, more than one page): pager, Back, Forward, the static URLs. */
const pagerAndHistory = async (label, option, expected, skipReason = '') => {
    const first = await readState(page);
    if (skipReason) {
        skip(`${label}: pager, Back and Forward on the filtered listing`, skipReason);
        return;
    }
    if ((await page.locator(NEXT).count()) === 0) {
        check(`${label}: the filtered listing has a second page to walk to`, false, brief(first));
        return;
    }
    await swap(() => page.click(NEXT));
    const second = await readState(page);
    check(`${label}: the next page shows filtered products only, none of page 1, and the address keeps the filter and the page`,
        second.count === first.count && subsetOf(second.tileNames, expected.names) && !second.tileNames.some((n) => first.tileNames.includes(n))
        && hasParam(second.url, option.name, option.value) && hasParam(second.url, 'p', 2) && second.filterChips.length === 1, brief(second));
    const carried = await controlsCarry(option.name, option.value);
    check(`${label}: every toolbar and pager request URL carries the active filter, and every filter removal link drops only the filter it names`,
        carried.total > 2 && carried.missing.length === 0 && carried.removals > 0 && carried.wrongRemovals.length === 0, carryDetail(carried));

    const loadsBefore = loads;
    // The entry was pushed by htmx: the browser only pops the state, the page then reloads the public URL itself.
    await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.goBack()]);
    await page.waitForLoadState('networkidle');
    const back = await readState(page);
    const dom = await page.evaluate(() => {
        const sheets = [...document.querySelectorAll('link[data-hyperion-theme-css]')];
        return {
            dialogs: document.querySelectorAll('hyperion-confirm dialog').length,
            sheets: sheets.length,
            distinct: new Set(sheets.map((l) => l.href)).size,
            media: sheets.map((l) => l.media),
            snapshot: sessionStorage.getItem('htmx-history-cache'),
            navigation: performance.getEntriesByType('navigation')[0]?.type || '',
        };
    });
    check(`${label}: Back reloads the previous public URL as a document and shows the state it had`, loads === loadsBefore + 1 && sameState(back, first), `${loads - loadsBefore} load(s), ${dom.navigation}, ${brief(back)}`);
    check(`${label}: after Back the page is a fresh one (one confirm dialog, one theme stylesheet with media all, no htmx history snapshot)`,
        dom.dialogs === 1 && dom.sheets >= 1 && dom.sheets === dom.distinct && dom.media.every((m) => m === 'all') && dom.snapshot === null, JSON.stringify(dom));
    await Promise.all([page.waitForEvent('load', { timeout: 20000 }), page.goForward()]);
    await page.waitForLoadState('networkidle');
    const forward = await readState(page);
    check(`${label}: Forward shows the second page again`, sameState(forward, second), brief(forward));
};

/** The pager of the grid: the first and last page links, the frame skip links, the current page. */
const pagerLinks = (p) => p.evaluate((pager) => {
    const nav = document.querySelector(pager);
    const links = [...(nav?.querySelectorAll('a') || [])];
    const hidden = (a) => (a.querySelector('.sr-only')?.textContent || '').replace(/\s+/g, ' ').trim();
    const describe = (a) => (a ? { text: a.textContent.replace(/\s+/g, ' ').trim(), href: a.href, hxGet: a.getAttribute('hx-get') } : null);
    return {
        first: describe(links.find((a) => hidden(a) === 'First page')),
        last: describe(links.find((a) => hidden(a) === 'Last page')),
        jumps: links.filter((a) => /^Go to page \d+$/.test(hidden(a))).map(describe),
        current: (nav?.querySelector('[aria-current="page"]')?.textContent || '').trim(),
    };
}, PAGER);
const paramOf = (url, name) => (url ? new URL(url, base).searchParams.get(name) : undefined);
/** A part of the run that records its own failure and lets the next one run. */
const section = async (name, run) => {
    try {
        await run();
    } catch (e) {
        check(`${name}: ran to its end`, false, String(e?.message ?? e).split('\n')[0]);
    }
};
/** The page layout of a category at store 0, as stored, and the way to put it back. */
const pageLayoutFixture = (categoryId) => {
    const attributeId = sql("select attribute_id from eav_attribute where attribute_code = 'page_layout' and entity_type_id = (select entity_type_id from eav_entity_type where entity_type_code = 'catalog_category')");
    if (!/^\d+$/.test(attributeId)) throw new Error(`page_layout attribute of categories not found (${attributeId})`);
    const where = `attribute_id = ${attributeId} and store_id = 0 and entity_id = ${Number(categoryId)}`;
    const raw = sql(`select if(value is null, 'N', concat('V', hex(value))) from catalog_category_entity_varchar where ${where}`);
    const found = raw === '' ? null : raw === 'N' ? { value: null } : { value: Buffer.from(raw.slice(1), 'hex').toString('utf8') };
    const apply = (layout) => sql(`insert into catalog_category_entity_varchar (attribute_id, store_id, entity_id, value) values (${attributeId}, 0, ${Number(categoryId)}, '${layout}') on duplicate key update value = '${layout}'`);
    const undo = () => {
        if (found === null) sql(`delete from catalog_category_entity_varchar where ${where}`);
        else sql(`update catalog_category_entity_varchar set value = ${found.value === null ? 'NULL' : `unhex('${Buffer.from(found.value, 'utf8').toString('hex')}')`} where ${where}`);
    };
    return { apply, undo, found };
};
const login = async (p) => {
    await p.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
    await p.fill('input[name="login[username]"]', 'roni_cost@example.com');
    await p.fill('input[name="login[password]"]', 'roni_cost3@example.com');
    await Promise.all([p.waitForURL(/customer\/account\/?/, { timeout: 20000 }), p.click('form[action*="loginPost"] button[type="submit"]')]);
    return /customer\/account/.test(p.url());
};
const tileCount = (p) => p.locator(TILES).count();
/** The pager link whose visually hidden text is `label` ("First page", "Last page"). */
const pagerLink = (p, label) => p.locator(`${PAGER} a`).filter({ has: p.locator('.sr-only', { hasText: new RegExp(`^${label}$`) }) }).first();
const selectedLimit = (p) => p.locator(LIMIT).inputValue().catch(() => '');

let undoLayout = null;
let unregisterLayout = () => {};
// A signal is handled by run-config (registered undo steps, then every setting); an error nobody caught
// (an event handler, a promise nobody awaited) must put the store back as well before the process dies.
for (const event of ['uncaughtException', 'unhandledRejection']) {
    process.on(event, (error) => {
        console.error(`\n${event}: ${String(error?.stack ?? error).slice(0, 800)}\nrestoring the install`);
        if (undoLayout) { try { undoLayout(); } catch (e) { console.error(`RESTORE FAILED: page layout: ${String(e?.message ?? e).split('\n')[0]}`); } }
        runConfig.restoreAll();
        try { flushAll(); } catch { /* the caches are flushed by the next run */ }
        process.exit(1);
    });
}
try {
    // ---- category: sort, direction, mode and page size keep the filter
    setMode('disabled');
    await page.goto(base + JACKETS, { waitUntil: 'networkidle' });
    const unfiltered = await readState(page);
    const jacketOptions = await filterOptions(page);
    const color = pickOption(jacketOptions, ['color']);
    if (!color) throw new Error('the category offers no layered filter: ' + brief(unfiltered));
    await swap(() => clickOption(color));
    const filtered = await readState(page);
    check('category: a filter click narrows the listing, puts the filter in the address and shows its chip',
        filtered.count < unfiltered.count && filtered.count > 0 && hasParam(filtered.url, color.name, color.value) && filtered.filterChips.join() === color.name,
        `${unfiltered.count} -> ${brief(filtered)}`);
    const expected = await expectedSet(filtered.url);
    const keeps = (state) => state.count === filtered.count && subsetOf(state.tileNames, expected.names)
        && hasParam(state.url, color.name, color.value) && state.filterChips.join() === color.name;

    await page.focus(`${GRID} select[name="product_list_order"]`);
    await swap(() => page.selectOption(`${GRID} select[name="product_list_order"]`, 'price'));
    let state = await readState(page);
    check('category: sorting by price keeps the filter (count, products, address, chip)', keeps(state) && hasParam(state.url, 'product_list_order', 'price'), brief(state));
    // The status line is written a moment after the swap (a live region announces a change of its text).
    await page.waitForFunction((grid) => {
        const text = (document.querySelector(grid)?.getAttribute('data-hyperion-listing-count-text') || '').trim();
        return text !== '' && (document.querySelector('[data-hyperion-listing-status]')?.textContent || '').trim() === text;
    }, GRID, { timeout: 3000 }).catch(() => {});
    const afterSort = await page.evaluate((grid) => {
        const root = document.querySelector(grid);
        return {
            focusOnSort: !!document.activeElement?.matches(`${grid} select[name="product_list_order"]`),
            gridLive: root?.getAttribute('aria-live') ?? null,
            countText: (root?.getAttribute('data-hyperion-listing-count-text') || '').trim(),
            status: (document.querySelector('[data-hyperion-listing-status]')?.textContent || '').trim(),
        };
    }, GRID);
    check('category: after a sort swap the focus is on the sort select of the new grid', afterSort.focusOnSort, JSON.stringify(afterSort));
    check('category: the grid is no live region; the listing status line reads the count of the new grid', afterSort.gridLive === null && afterSort.countText !== '' && afterSort.status === afterSort.countText, JSON.stringify(afterSort));

    await swap(() => page.click(`${GRID} [data-hyperion-sort-direction]`));
    state = await readState(page);
    check('category: the direction toggle keeps the filter and the sort order', keeps(state) && hasParam(state.url, 'product_list_dir') && hasParam(state.url, 'product_list_order', 'price'), brief(state));

    if ((await page.locator(`${GRID} [data-hyperion-view-mode-link="list"]`).count()) > 0) {
        await swap(() => page.click(`${GRID} [data-hyperion-view-mode-link="list"]`));
        state = await readState(page);
        check('category: the list view switch keeps the filter', keeps(state) && hasParam(state.url, 'product_list_mode', 'list')
            && (await page.getAttribute(`${GRID} [data-hyperion-tiles]`, 'data-hyperion-list-mode')) === 'list', brief(state));
    } else {
        skip('category: grid / list switch', 'the store shows one view mode');
    }

    const smallest = Math.min(...(await pageSizes(page)));
    await swap(() => page.selectOption(LIMIT, String(smallest)));
    state = await readState(page);
    check('category: the smallest page size keeps the filter and the count', keeps(state) && state.tileNames.length <= smallest && hasParam(state.url, 'product_list_limit', smallest), `limit ${smallest}, ${brief(state)}`);
    if (shots) await page.screenshot({ path: path.join(shots, 'listing_state_category.png'), fullPage: false });

    // ---- category: pager, Back, Forward on a filtered listing with several pages
    await page.goto(base + TOPS, { waitUntil: 'networkidle' });
    const topsLimit = Math.min(...(await pageSizes(page)));
    const size = pickOption(await filterOptions(page), ['size', 'color'], topsLimit);
    if (!size) throw new Error('no filter option of the category spans more than one page');
    await swap(() => clickOption(size));
    await swap(() => page.selectOption(LIMIT, String(topsLimit)));
    const topsFiltered = await readState(page);
    const topsExpected = await expectedSet(topsFiltered.url);
    check('category: the filtered listing counts what its public URL lists', topsFiltered.count === topsExpected.total && topsExpected.names.length === topsExpected.total, `${topsFiltered.count} / ${topsExpected.total} / ${topsExpected.names.length} names`);
    await pagerAndHistory('category', size, topsExpected);

    // ---- Load more and the automatic loading append filtered products only
    const filteredTops = `${base}${TOPS}?${encodeURIComponent(size.name)}=${encodeURIComponent(size.value)}`;
    setMode('button');
    await page.goto(filteredTops, { waitUntil: 'networkidle' });
    let before = await readState(page);
    let carried = await controlsCarry(size.name, size.value);
    const appendUrl = (await page.getAttribute(BUTTON, 'hx-get')) || '';
    check('load more: the link requests the next page of the filtered listing, and every other control carries the filter',
        carried.missing.length === 0 && carried.wrongRemovals.length === 0 && /[?&]append=1/.test(appendUrl) && /[?&]p=2/.test(appendUrl) && hasParam(new URL(appendUrl, base).href, size.name, size.value),
        `${appendUrl}; ${carryDetail(carried)}`);
    let lengthBefore = await historyLength();
    await swap(() => page.click(BUTTON));
    let after = await readState(page);
    let statusLine = ((await page.locator('[data-hyperion-load-more-status]').textContent()) || '').replace(/\s+/g, ' ').trim();
    let statusTotal = Number((statusLine.match(/\d+/g) || []).pop());
    check('load more: the appended tiles are filtered products, the status counts the filtered total and the address names page 2 of the filtered listing (replaced, not pushed)',
        after.tileNames.length > before.tileNames.length && subsetOf(after.tileNames, topsExpected.names) && new Set(after.tileNames).size === after.tileNames.length
        && statusTotal === topsExpected.total && hasParam(after.url, size.name, size.value) && hasParam(after.url, 'p', 2) && !hasParam(after.url, 'append')
        && new URL(after.url).pathname === new URL(before.url).pathname && (await historyLength()) === lengthBefore,
        `${before.tileNames.length} -> ${after.tileNames.length} tiles, "${statusLine}", ${after.url.replace(base, '')}`);

    setMode('scroll', 1);
    await page.goto(filteredTops, { waitUntil: 'networkidle' });
    before = await readState(page);
    lengthBefore = await historyLength();
    await Promise.all([
        page.waitForResponse((r) => FRAGMENT.test(r.url()) && /append=1/.test(r.url()), { timeout: 20000 }),
        page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)),
    ]);
    await swapSettled(page);
    after = await readState(page);
    check('automatic loading: reaching the end appends filtered products only and the address names page 2 of the filtered listing',
        after.tileNames.length > before.tileNames.length && subsetOf(after.tileNames, topsExpected.names)
        && hasParam(after.url, size.name, size.value) && hasParam(after.url, 'p', 2) && (await historyLength()) === lengthBefore,
        `${before.tileNames.length} -> ${after.tileNames.length} tiles, ${after.url.replace(base, '')}`);
    setMode('disabled');

    // ---- two quick filter clicks: the second wins, the first is aborted
    await page.goto(base + JACKETS, { waitUntil: 'networkidle' });
    const pair = (await filterOptions(page)).filter((o) => o.name === color.name).slice(0, 2);
    if (pair.length < 2) {
        check('two quick filter clicks: the filter offers two options', false, `${pair.length} option(s) of ${color.name}`);
    } else {
        const issued = [];
        const finished = [];
        const onRequest = (r) => { if (FRAGMENT.test(r.url())) issued.push(r.url()); };
        const onFinished = (r) => { if (FRAGMENT.test(r.url())) finished.push(r.url()); };
        page.on('request', onRequest);
        page.on('requestfinished', onFinished);
        // The answers are held back so the first request is still in flight when the second click lands.
        await page.route(FRAGMENT, async (route) => {
            try {
                const response = await route.fetch();
                await sleep(700);
                await route.fulfill({ response });
            } catch { /* the page aborted the request */ }
        });
        await page.evaluate(([nav, a, b]) => {
            const details = document.querySelector(`${nav} details[data-hyperion-filter="${a.name}"]`);
            details.open = true;
            const links = details.querySelectorAll('a[hx-get]');
            const second = links[b.index];
            links[a.index].click();
            setTimeout(() => second.click(), 50);
        }, [NAV, pair[0], pair[1]]);
        // A slow install may need more than the held 700 ms: wait for the surviving answer, then for its swap.
        for (let waited = 0; finished.length === 0 && waited < 15000; waited += 100) await sleep(100);
        await sleep(1500);
        await page.unroute(FRAGMENT);
        page.off('request', onRequest);
        page.off('requestfinished', onFinished);
        const raced = await readState(page);
        const racedExpected = await expectedSet(`${base}${JACKETS}?${encodeURIComponent(pair[1].name)}=${encodeURIComponent(pair[1].value)}`);
        const dimmed = await page.evaluate((grid) => document.querySelector(grid)?.classList.contains('htmx-request') || false, GRID);
        check('two quick filter clicks: the grid, the chips and the address all describe the second click',
            hasParam(raced.url, pair[1].name, pair[1].value) && raced.count === racedExpected.total && subsetOf(raced.tileNames, racedExpected.names)
            && raced.filterChips.join() === pair[1].name, brief(raced));
        check('two quick filter clicks: the first request is aborted, one answer is swapped and the grid is not left dimmed',
            issued.length === 2 && finished.length === 1 && hasParam(finished[0], pair[1].name, pair[1].value) && !dimmed, `${issued.length} issued, ${finished.length} finished, dimmed ${dimmed}`);
    }

    // ---- a page far past the end with a page size the store does not offer
    const categoryId = ((await (await ctx.request.get(base + JACKETS)).text()).match(/hyperion\/category\/filter\/?\?id=(\d+)/) || [])[1];
    const farPage = await ctx.request.get(`${base}${JACKETS}?product_list_limit=1&p=9000`, { maxRedirects: 0 });
    const farFragment = await ctx.request.get(`${base}/hyperion/category/filter/?id=${categoryId}&product_list_limit=1&p=9000`, { maxRedirects: 0 });
    const farSearch = await ctx.request.get(`${base}${searchPath(SEARCH_QUERIES[0])}&product_list_limit=1&p=9000`, { maxRedirects: 0 });
    check('a page number far past the end with an unknown page size answers 200 on the category, its fragment and the search results',
        farPage.status() === 200 && farFragment.status() === 200 && farSearch.status() === 200 && !!categoryId, `${farPage.status()} / ${farFragment.status()} / ${farSearch.status()}, category ${categoryId}`);

    // ---- search results: one filter through sort, page size, pager, Back, Forward
    // The filter option is chosen by its count: more products than the smallest page size (a second
    // page exists) and fewer than the whole result (the click narrows it). The category filter first.
    let query = '';
    let searchAll = null;
    let searchLimit = 0;
    let searchFilter = null;
    const offered = [];
    for (const candidate of SEARCH_QUERIES) {
        await page.goto(base + searchPath(candidate), { waitUntil: 'networkidle' });
        const all = await readState(page);
        const sizes = await pageSizes(page);
        const options = await filterOptions(page);
        offered.push(`${candidate}: ${Number.isFinite(all.count) ? all.count : 0} products, largest option ${Math.max(0, ...options.map((o) => (o.count < all.count ? o.count : 0)))}`);
        if (!sizes.length || !options.length) continue;
        const limit = Math.min(...sizes);
        const spanning = pickOption(options, ['cat'], limit, all.count);
        if (spanning) {
            [query, searchAll, searchLimit, searchFilter] = [candidate, all, limit, spanning];
            break;
        }
        // Kept in case no query has a second page: the first query whose results can at least be narrowed.
        const narrowing = pickOption(options, ['cat'], 0, all.count);
        if (narrowing && !searchFilter) [query, searchAll, searchLimit, searchFilter] = [candidate, all, limit, narrowing];
    }
    if (!searchFilter) throw new Error('no search query offers a layered filter that narrows its results: ' + offered.join('; '));
    const searchSkip = searchFilter.count > searchLimit ? '' : `no filter option of the tried queries has more than ${searchLimit} products (${offered.join('; ')})`;
    if (page.url() !== base + searchPath(query)) await page.goto(base + searchPath(query), { waitUntil: 'networkidle' });
    console.log(`search: query "${query}", filter ${searchFilter.name}=${searchFilter.value} (${searchFilter.count} of ${searchAll.count} products), page size ${searchLimit}`);
    await swap(() => clickOption(searchFilter));
    const searchFiltered = await readState(page);
    check('search: a filter click narrows the results, keeps the query, puts the filter in the address and shows its chip',
        searchFiltered.count < searchAll.count && searchFiltered.count > 0 && hasParam(searchFiltered.url, 'q', query)
        && hasParam(searchFiltered.url, searchFilter.name, searchFilter.value) && searchFiltered.filterChips.join() === searchFilter.name, `${searchAll.count} -> ${brief(searchFiltered)}`);
    const searchExpected = await expectedSet(searchFiltered.url);
    const searchKeeps = (s) => s.count === searchFiltered.count && subsetOf(s.tileNames, searchExpected.names) && hasParam(s.url, 'q', query)
        && hasParam(s.url, searchFilter.name, searchFilter.value) && s.filterChips.join() === searchFilter.name;
    await swap(() => page.selectOption(`${GRID} select[name="product_list_order"]`, 'price'));
    state = await readState(page);
    check('search: sorting by price keeps the filter and the query', searchKeeps(state) && hasParam(state.url, 'product_list_order', 'price'), brief(state));
    await swap(() => page.selectOption(LIMIT, String(searchLimit)));
    state = await readState(page);
    check('search: the smallest page size keeps the filter and the count', searchKeeps(state) && state.tileNames.length <= searchLimit && hasParam(state.url, 'product_list_limit', searchLimit), `limit ${searchLimit}, ${brief(state)}`);
    await pagerAndHistory('search', searchFilter, searchExpected, searchSkip);
    if (shots) await page.screenshot({ path: path.join(shots, 'listing_state_search.png'), fullPage: false });

    // ---- the pager: first and last page links, with and without JavaScript, and the frame skip link
    await section('pager', async () => {
        const overridden = scopedOverrides([FRAME, FRAME_SKIP]);
        if (overridden !== '') {
            skip('pager: first and last page links', `the pagination frame is set for a website or store view (${overridden.split('\n').join(', ')}): the default scope the run writes would not apply`);
            return;
        }
        setMode('disabled');
        // A frame of three pages leaves page 1 and the last page outside the frame of a middle page.
        runConfig.set(FRAME, 3);
        runConfig.set(FRAME_SKIP, 0);
        flushAll();
        await page.goto(base + TOPS, { waitUntil: 'networkidle' });
        const limit = Math.min(...(await pageSizes(page)));
        const total = (await readState(page)).count;
        const last = Math.ceil(total / limit);
        if (!(last >= 5)) {
            skip('pager: first and last page links', `${total} products at ${limit} per page make ${last} page(s), five are needed`);
            return;
        }
        const middle = `${base}${TOPS}?p=3&product_list_limit=${limit}`;
        await page.goto(middle, { waitUntil: 'networkidle' });
        const links = await pagerLinks(page);
        check('pager: a middle page links the first and the last page, named as such, with the grid fragment request',
            links.first?.text === 'First page 1' && !!links.first.hxGet && [null, '1'].includes(paramOf(links.first.hxGet, 'p')) && [null, '1'].includes(paramOf(links.first.href, 'p'))
            && links.last?.text === `Last page ${last}` && paramOf(links.last.hxGet, 'p') === String(last) && paramOf(links.last.href, 'p') === String(last)
            && links.current === '3' && links.jumps.length === 0, JSON.stringify(links).slice(0, 260));
        await swap(() => pagerLink(page, 'Last page').click());
        const onLast = await pagerLinks(page);
        const focusOnGrid = await page.evaluate((grid) => !!document.activeElement?.matches(grid), GRID);
        check('pager: the last page link swaps the grid to the last page, which is the current page, and the focus is on the grid',
            onLast.current === String(last) && hasParam(page.url(), 'p', last) && focusOnGrid, `current ${onLast.current}, focus on grid ${focusOnGrid}, ${page.url().replace(base, '')}`);

        const plain = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 }, javaScriptEnabled: false });
        try {
            const nojs = await plain.newPage();
            watch(nojs);
            await nojs.goto(middle, { waitUntil: 'domcontentloaded' });
            const plainLinks = await pagerLinks(nojs);
            await Promise.all([nojs.waitForEvent('load', { timeout: 20000 }), pagerLink(nojs, 'Last page').click()]);
            const plainLast = await pagerLinks(nojs);
            check('pager: without JavaScript the first and last page links are plain links to the public pages',
                plainLinks.first?.text === 'First page 1' && plainLinks.last?.text === `Last page ${last}` && !FRAGMENT.test(plainLinks.last.href)
                && plainLast.current === String(last) && hasParam(nojs.url(), 'p', last), `${JSON.stringify(plainLinks).slice(0, 160)}, then ${nojs.url().replace(base, '')}`);
        } finally {
            await plain.close();
        }

        runConfig.set(FRAME_SKIP, 3);
        flushAll();
        await page.goto(`${base}${TOPS}?p=${last}&product_list_limit=${limit}`, { waitUntil: 'networkidle' });
        const skipped = await pagerLinks(page);
        const jump = skipped.jumps.find((j) => /^Go to page \d+/.test(j.text));
        const jumpPage = jump ? jump.text.match(/^Go to page (\d+)/)[1] : '';
        check('pager: with a frame skip the ellipsis before the frame is a link to the page a skip away',
            !!jump && Number(jumpPage) > 1 && Number(jumpPage) < last && paramOf(jump.href, 'p') === jumpPage && paramOf(jump.hxGet, 'p') === jumpPage && skipped.first?.text === 'First page 1',
            JSON.stringify(skipped).slice(0, 260));
        runConfig.restore(FRAME);
        runConfig.restore(FRAME_SKIP);
        flushAll();
    });

    // ---- the "Empty" page layout: the layered navigation stays outside the grid
    await section('empty layout', async () => {
        setMode('button');
        const bagsHtml = await (await ctx.request.get(base + BAGS)).text();
        const bagsId = (bagsHtml.match(/hyperion\/category\/filter\/?\?id=(\d+)/) || [])[1];
        if (!bagsId) throw new Error('the bags category has no grid fragment URL');
        const layout = pageLayoutFixture(bagsId);
        undoLayout = () => { layout.undo(); flushAll(); };
        unregisterLayout = runConfig.onAbort(`page layout of category ${bagsId}`, layout.undo);
        layout.apply('empty');
        flushAll();
        const navPlacement = (p) => p.evaluate(([grid, nav]) => {
            const g = document.querySelector(grid);
            const n = document.querySelector(nav);
            return { empty: document.body.classList.contains('page-layout-empty'), nav: !!n, navs: document.querySelectorAll(nav).length, insideGrid: !!(g && n && g.contains(n)), tiles: document.querySelectorAll(`${grid} [data-hyperion-tile]`).length };
        }, [GRID, NAV]);
        await page.goto(base + BAGS, { waitUntil: 'networkidle' });
        const full = await navPlacement(page);
        check('empty layout: the category page prints the layered navigation once, outside the product grid', full.empty && full.nav && full.navs === 1 && !full.insideGrid && full.tiles > 0, JSON.stringify(full));
        const option = (await filterOptions(page))[0];
        if (!option) throw new Error('the bags category offers no layered filter');
        await page.goto(`${base}${BAGS}?${encodeURIComponent(option.name)}=${encodeURIComponent(option.value)}`, { waitUntil: 'networkidle' });
        const filteredFull = await navPlacement(page);
        check('empty layout: a filtered page load keeps the layered navigation, outside the grid', filteredFull.empty && filteredFull.navs === 1 && !filteredFull.insideGrid && filteredFull.tiles > 0, JSON.stringify(filteredFull));
        const navCount = (text) => (text.match(/id="hyperion-layered-nav"/g) || []).length;
        const fragment = await (await ctx.request.get(`${base}/hyperion/category/filter/?id=${bagsId}`, { headers: { 'HX-Request': 'true' } })).text();
        const appended = await (await ctx.request.get(`${base}/hyperion/category/filter/?id=${bagsId}&p=2&append=1`, { headers: { 'HX-Request': 'true' } })).text();
        check('empty layout: the grid fragment and the Load more fragment carry the layered navigation once (the out of band copy)',
            navCount(fragment) === 1 && navCount(appended) === 1 && /id="hyperion-layered-nav"[^>]*hx-swap-oob|hx-swap-oob[^>]*id="hyperion-layered-nav"/.test(fragment.replace(/\s+/g, ' ')),
            `grid fragment ${navCount(fragment)}, Load more fragment ${navCount(appended)}`);
        undoLayout();
        undoLayout = null;
        unregisterLayout();
        setMode('disabled');
    });

    // ---- remembered toolbar values in the listing fragments
    const remembered = async (label, p, memoryCtx) => {
        const topsUrl = base + TOPS;
        // Core answers a toolbar URL that it remembers with a redirect to the referring page.
        await p.goto(`${topsUrl}?product_list_limit=24`, { waitUntil: 'networkidle', referer: topsUrl });
        check(`${label}: a page size chosen on a full page is remembered (the category lists 24)`, (await tileCount(p)) === 24 && (await selectedLimit(p)) === '24',
            `${await tileCount(p)} tiles, limit ${await selectedLimit(p)}, ${p.url().replace(base, '')}`);
        const option = pickOption(await filterOptions(p), ['cat'], 12);
        if (!option) throw new Error('no filter option of the category has more than 12 products');
        const filterAnswer = await swapOn(p, () => clickOption(option, p));
        check(`${label}: a filter swap lists the products by the remembered page size and the toolbar shows it`,
            (await tileCount(p)) === Math.min(option.count, 24) && (await selectedLimit(p)) === '24' && FRAGMENT.test(filterAnswer.url()),
            `${option.name}=${option.value} (${option.count}): ${await tileCount(p)} tiles, limit ${await selectedLimit(p)}`);
        const changed = await swapOn(p, () => p.selectOption(LIMIT, '36'));
        const changedHeaders = await changed.allHeaders();
        const changedVerdict = cacheVerdict(changedHeaders);
        check(`${label}: a page size change in a fragment is private and hands the new vary cookie to the browser`,
            !/public/.test(changedVerdict) && (/private/.test(changedVerdict) || changedHeaders['x-magento-cache-debug'] === 'UNCACHEABLE') && /X-Magento-Vary=/.test(changedHeaders['set-cookie'] || ''),
            `${changedVerdict}, ${changedHeaders['x-magento-cache-debug']}; cookie ${/X-Magento-Vary=/.test(changedHeaders['set-cookie'] || '')}`);
        const other = await p.context().newPage();
        watch(other);
        await other.goto(base + MEN_TOPS, { waitUntil: 'networkidle' });
        check(`${label}: another category opened afterwards lists 36 products and shows 36`, (await tileCount(other)) === 36 && (await selectedLimit(other)) === '36',
            `${await tileCount(other)} tiles, limit ${await selectedLimit(other)}`);
        await other.close();
        const again = async () => {
            const r = await memoryCtx.request.get(changed.url(), { headers: { 'HX-Request': 'true', ...DEBUG }, maxRedirects: 0 });
            return { status: r.status(), headers: r.headers() };
        };
        const repeat = await again();
        const repeatSecond = await again();
        check(`${label}: the same page size request again is public and a cache HIT the second time`,
            repeat.status === 200 && /public/.test(cacheVerdict(repeat.headers)) && repeatSecond.headers['x-magento-cache-debug'] === 'HIT',
            `${repeat.status} ${cacheVerdict(repeat.headers)}, then ${repeatSecond.headers['x-magento-cache-debug']}`);
    };
    // ---- the vary cookie when a remembered page size goes back to the listing default: from the toolbar
    // redirect on every answer sets one value (or none), and the shared answers are cached for it
    const varySequence = async (label, p, seqCtx) => {
        const cookie = async () => (await seqCtx.cookies(base)).find((c) => c.name === 'X-Magento-Vary')?.value ?? '';
        let pending = [];
        // The header reads are asynchronous: each answer of a step is judged in a promise awaited by the step.
        const onResponse = (r) => {
            pending.push(varyCookieSet(r).then((value) => (value === null ? null : { url: r.url().replace(base, '').slice(0, 80), value })).catch(() => null));
        };
        p.on('response', onResponse);
        const steps = [];
        const step = async (name, run) => {
            pending = [];
            // A fragment step hands back what its answer set (`{ vary }`); a navigation step returns its own result.
            const extra = await run();
            await p.waitForLoadState('networkidle').catch(() => {});
            const set = [...(await Promise.all(pending)).filter(Boolean), ...(Array.isArray(extra?.vary) ? extra.vary : [])];
            steps.push({ name, cookie: await cookie(), set });
        };
        // A shared fragment through the context's request client (its answers do not reach the page listener).
        const fragment = async (path) => {
            const r = await seqCtx.request.get(base + path, { headers: { 'HX-Request': 'true', ...DEBUG }, maxRedirects: 0 });
            const value = await varyCookieSet(r);
            return { status: r.status(), cache: r.headers()['x-magento-cache-debug'] ?? '', set: value === null ? [] : [{ url: path, value }] };
        };
        try {
            await step('listing', () => p.goto(base + TOPS, { waitUntil: 'networkidle' }));
            const sizes = await pageSizes(p);
            let listingDefault = '';
            try { listingDefault = magento('config:show catalog/frontend/grid_per_page').trim(); } catch { /* read from the toolbar below */ }
            if (!sizes.includes(Number(listingDefault))) listingDefault = String(sizes[0] ?? '');
            const larger = String(Math.max(...sizes));
            if (!listingDefault || larger === listingDefault) throw new Error(`the toolbar offers no page size besides the default (${sizes.join(', ')})`);
            // A display currency other than the current one (the default), so the value stays non-empty from here
            // on. The switcher marks the current currency on its button; the configured default stands in when no
            // button carries the mark.
            const offered = await p.evaluate(() => [...document.querySelectorAll('form[action*="directory/currency/switch"]')].map((form) => ({
                code: form.querySelector('input[name="currency"]')?.value ?? '',
                current: form.querySelector('button[aria-current="true"]') !== null,
            })).filter((c) => c.code !== ''));
            let current = offered.find((c) => c.current)?.code ?? '';
            if (!current) {
                try { current = magento('config:show currency/options/default').trim(); } catch { /* no default read: any offered code differs from '' */ }
            }
            const currency = offered.find((c) => c.code !== current)?.code ?? null;
            if (currency) {
                await step(`currency ${currency}`, () => Promise.all([
                    p.waitForEvent('load', { timeout: 20000 }),
                    p.evaluate((code) => document.querySelector(`form[action*="directory/currency/switch"] input[name="currency"][value="${code}"]`)?.form.requestSubmit(), currency),
                ]));
            } else {
                console.log(`NOTE  ${label}: one display currency only${offered.length ? ` (${offered.map((c) => c.code).join(', ')}, current ${current})` : ''}, the currency step is skipped and the value may be empty from the default page size on`);
            }
            // Core answers a remembered toolbar change with a redirect to the referring page.
            await step(`page size ${larger}`, () => p.goto(`${base}${TOPS}?product_list_limit=${larger}`, { waitUntil: 'networkidle', referer: base + TOPS }));
            await step(`page size ${listingDefault} (the default)`, () => p.goto(`${base}${TOPS}?product_list_limit=${listingDefault}`, { waitUntil: 'networkidle', referer: base + TOPS }));
            const menTops = { first: null, second: null };
            await step('another category', async () => { menTops.first = await p.goto(base + MEN_TOPS, { waitUntil: 'networkidle' }); });
            const menu = { first: null, second: null };
            await step('navigation fragment', async () => { menu.first = await fragment('/hyperion/navigation/menu/'); return { vary: menu.first.set }; });
            await step('bags', () => p.goto(base + BAGS, { waitUntil: 'networkidle' }));
            await step('product page', () => p.goto(base + u('/joust-duffle-bag.html'), { waitUntil: 'networkidle' }));
            await step('navigation fragment again', async () => { menu.second = await fragment('/hyperion/navigation/menu/'); return { vary: menu.second.set }; });
            await step('another category again', async () => { menTops.second = await p.goto(base + MEN_TOPS, { waitUntil: 'networkidle' }); });
            const from = steps.findIndex((s) => s.name.endsWith('(the default)'));
            const afterLarger = steps[from - 1];
            const settled = steps.slice(from);
            const value = settled[0].cookie;
            const others = settled.flatMap((s) => s.set.filter((x) => x.value !== value).map((x) => `${s.name}: ${x.url} set ${x.value}`));
            check(`${label}: from the redirect of the default page size on, every page and fragment keeps one vary value and no answer sets another or deletes it`,
                settled.every((s) => s.cookie === value) && others.length === 0 && value !== afterLarger.cookie && (!currency || value !== ''),
                JSON.stringify({ value, before: afterLarger.cookie, others: others.slice(0, 3), cookies: settled.map((s) => `${s.name}=${s.cookie.slice(0, 8)}`) }));
            const menHit = menTops.second ? (await menTops.second.allHeaders())['x-magento-cache-debug'] ?? '' : '';
            check(`${label}: with that value the navigation fragment and the second view of another category are cache HITs`,
                menu.second?.status === 200 && menu.second.cache === 'HIT' && menHit === 'HIT',
                `menu ${menu.first?.cache} then ${menu.second?.cache}, category ${menTops.first ? (await menTops.first.allHeaders())['x-magento-cache-debug'] : '?'} then ${menHit}`);
        } finally {
            p.off('response', onResponse);
        }
    };
    await section('remembered', async () => {
        const overridden = scopedOverrides([REMEMBER]);
        if (overridden !== '') {
            skip('remembered: toolbar values', `${REMEMBER} is set for a website or store view (${overridden.split('\n').join(', ')})`);
            return;
        }
        setMode('disabled');
        runConfig.set(REMEMBER, 1);
        flushAll();
        // Debug exchanges, so the fragment answers the browser receives carry the origin's cache verdict.
        const guest = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 }, extraHTTPHeaders: DEBUG });
        try {
            const p = await guest.newPage();
            watch(p);
            await remembered('remembered (guest)', p, guest);
        } finally {
            await guest.close();
        }
        if (withCustomer) {
            const customer = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 }, extraHTTPHeaders: DEBUG });
            try {
                const p = await customer.newPage();
                watch(p);
                check('remembered (customer): login', await login(p), p.url().replace(base, ''));
                await remembered('remembered (customer)', p, customer);
            } finally {
                await customer.close();
            }
        } else {
            skip('remembered (customer)', 'run with --with-customer (needs the customer_login reCAPTCHA relaxed)');
        }
        // The vary sequence in fresh contexts (nothing remembered yet).
        for (const who of withCustomer ? ['guest', 'customer'] : ['guest']) {
            const seqCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 }, extraHTTPHeaders: DEBUG });
            try {
                const p = await seqCtx.newPage();
                watch(p);
                if (who === 'customer' && !check('remembered default vary (customer): login', await login(p), p.url().replace(base, ''))) continue;
                await varySequence(`remembered default vary (${who})`, p, seqCtx);
            } catch (e) {
                check(`remembered default vary (${who}): ran to its end`, false, String(e?.message ?? e).split('\n')[0]);
            } finally {
                await seqCtx.close();
            }
        }
        if (!withCustomer) skip('remembered default vary (customer)', 'run with --with-customer (needs the customer_login reCAPTCHA relaxed)');
        runConfig.restore(REMEMBER);
        flushAll();
        const fresh = await browser.newContext({ ignoreHTTPSErrors: true });
        try {
            const r = await fresh.request.get(`${base}/hyperion/category/filter/?id=${categoryId}&product_list_limit=24`, { headers: { 'HX-Request': 'true', ...DEBUG }, maxRedirects: 0 });
            const headers = r.headers();
            check('remembered off: a listing fragment with a page size stays public and creates no session for a client without cookies',
                r.status() === 200 && /public/.test(cacheVerdict(headers)) && !/PHPSESSID=|X-Magento-Vary=/.test(headers['set-cookie'] || ''),
                `${r.status()} ${cacheVerdict(headers)}; set-cookie ${(headers['set-cookie'] || '(none)').split(';')[0]}`);
        } finally {
            await fresh.close();
        }
    });

    // ---- a tile setting reaches the next cold listing and the home page widget tiles with only the page cache
    // cleaned: the grid and widget block caches carry the tile settings in their key
    await section('tile settings', async () => {
        const overridden = scopedOverrides([TILE_RATING]);
        if (overridden !== '') {
            skip('tile settings: page cache clean only', `${TILE_RATING} is set for a website or store view (${overridden.split('\n').join(', ')})`);
            return;
        }
        // The attribute on the tile article, never the selector of the same name in the inline critical sheet.
        const markers = (html) => (html.match(/\sdata-hyperion-tile-rating-md(?=[\s>])/g) || []).length;
        const tiles = (html) => (html.match(/\sdata-hyperion-tile(?=[\s>])/g) || []).length;
        const read = async (c, path) => {
            const r = await c.request.get(base + path, { headers: DEBUG });
            const html = await r.text();
            return { status: r.status(), cache: r.headers()['x-magento-cache-debug'] ?? '', tiles: tiles(html), markers: markers(html) };
        };
        // What a configuration save leaves behind: the stored value is read again (config) and the page cache is
        // refreshed (full_page and the edge); the block cache stays as it is.
        const pageCacheOnly = () => { magento('cache:clean config full_page >/dev/null'); ban(); };
        const visitors = [['guest', await browser.newContext({ ignoreHTTPSErrors: true })]];
        try {
            if (withCustomer) {
                const customerCtx = await browser.newContext({ ignoreHTTPSErrors: true });
                visitors.push(['customer', customerCtx]);
                const p = await customerCtx.newPage();
                watch(p);
                check('tile settings (customer): login', await login(p), p.url().replace(base, ''));
                await p.close();
            } else {
                skip('tile settings (customer)', 'run with --with-customer (needs the customer_login reCAPTCHA relaxed)');
            }
            runConfig.set(TILE_RATING, 1);
            flushAll();
            const states = { warm: {}, off: {}, on: {} };
            // Twice: the first view fills the block caches, the second is served from them.
            for (const [who, c] of visitors) {
                for (const path of [TOPS, '/']) await read(c, path);
                states.warm[who] = { category: await read(c, TOPS), home: await read(c, '/') };
            }
            runConfig.set(TILE_RATING, 0);
            pageCacheOnly();
            for (const [who, c] of visitors) states.off[who] = { category: await read(c, TOPS), home: await read(c, '/') };
            runConfig.set(TILE_RATING, 1);
            pageCacheOnly();
            for (const [who, c] of visitors) states.on[who] = { category: await read(c, TOPS), home: await read(c, '/') };
            for (const [who] of visitors) {
                const { warm, off, on } = { warm: states.warm[who], off: states.off[who], on: states.on[who] };
                const marked = (x) => x.status === 200 && x.tiles > 0 && x.markers === x.tiles;
                const unmarked = (x) => x.status === 200 && x.tiles > 0 && x.markers === 0;
                check(`tile settings (${who}): with the rating row hidden on phones every category and home page widget tile carries the phone marker`,
                    marked(warm.category) && marked(warm.home), JSON.stringify(warm));
                check(`tile settings (${who}): switched off with only the page cache cleaned, the next cold category page and the home page widget tiles drop the marker`,
                    unmarked(off.category) && unmarked(off.home), JSON.stringify(off));
                check(`tile settings (${who}): switched on again the same way, both carry it again`, marked(on.category) && marked(on.home), JSON.stringify(on));
            }
        } finally {
            for (const [, c] of visitors) await c.close();
            runConfig.restore(TILE_RATING);
            flushAll();
        }
    });

    check('no page errors / HTTP 5xx', problems.length === 0, problems.slice(0, 3).join(' | '));
} catch (e) {
    check('script completed', false, e.message);
} finally {
    if (undoLayout) {
        try { undoLayout(); unregisterLayout(); console.log('restored: page layout of the bags category'); } catch (e) { console.error(`RESTORE FAILED: page layout: ${String(e?.message ?? e).split('\n')[0]}`); }
    }
    const failedRestores = runConfig.restoreAll();
    try { flushAll(); } catch { /* the caches are flushed by the next run */ }
    if (failedRestores.length) check('settings restored', false, failedRestores.join(', '));
    await browser.close();
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
console.log(`${results.length - failed.length} / ${results.length} passed`);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed }, null, 2));
process.exit(failed.length ? 1 : 0);
