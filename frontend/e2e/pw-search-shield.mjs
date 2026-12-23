// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of Hyperion Search and the anti-abuse shield: the two-column
// autocomplete (sidebar with
// recent searches from localStorage, popular searches and categories; product
// column with the engine total, "View All (+N)", the 4-column grid on desktop
// that is a list on a phone, bold query highlighting, no review stars) and its
// two cache layers (Varnish HIT, app cache hit), the SKU badge, typo tolerance
// on the results page, promoted SKUs, stop words, the zero-results fallback,
// Varnish query sorting, the marketing parameters (one cache object, never
// counted by the limiter), the filter guard (unknown parameters dropped, too
// many filters refused, robots directive), the suggest freshness (a
// cached answer of a word no product matched shows the product created and
// indexed afterwards, through the app cache and Varnish), the search engine
// outage (the script stops the `opensearch` service of the install, checks
// that the listing fragments and the suggest answer a degraded response no
// cache keeps, starts the service again and waits until listings show
// products) and the rate limiter (429 with Retry-After, junk toolbar values
// counted; the results page answers its 429 as a small HTML page, htmx and
// script calls as plain text; the review list pages of the product page have a
// budget of their own). The combobox part drives the header field: roles and
// aria-expanded, the arrow keys, Enter and Escape, no request for one
// character, at most two requests while typing fast (the older aborted), the
// instant panel of an empty field (a public fragment, a Varnish HIT), the
// phone sheet that locks the page, and a hover prefetch probe of the
// speculation rules (a category link yes, the cart no; Chromium only).
// The search popularity request: a results page on core's cacheable path
// carries the marker, its view from the page cache (a Varnish HIT) moves the
// popularity of the term by one through the browser's request, a second view
// inside the dedupe window does not, an automated browser without the test
// attribute sends nothing, a bad form key is refused (422) and a GET is
// refused without counting; above its budget the endpoint answers 429.
// Settings changed for the run are restored and the fixture products
// removed; the rate limit checks run last because the client's budget stays
// spent for the rest of the 10 second window.
// node e2e/pw-search-shield.mjs <baseUrl> <slotDir>
// <slotDir> is the Magento install directory (the Docker Compose project of the store).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeConfigSnapshot } from './lib/config-snapshot.mjs';
import { noEdge, NO_EDGE_REASON } from './lib/edge-mode.mjs';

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
const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'search-freshness-fixture.php');
// A word no sample product carries: the suggest answers it with no product until the fixture creates one.
const FRESH_WORD = 'hyperionfreshnesscheck';
// The term of the popularity checks: only the fixture product of the same word matches it, and its search term row
// belongs to the run (removed before and after).
const POP_WORD = 'hyperionpopularitycheck';
// The attribute that lets the popularity request leave an automated browser.
const BEACON_TEST_ATTRIBUTE = 'data-hyperion-beacon-test';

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
const configSet = (p, v) => magento(`config:set ${p} ${JSON.stringify(String(v))} >/dev/null`);
const configUnset = (p) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e "DELETE FROM core_config_data WHERE path = '${p}' AND scope = 'default' AND scope_id = 0" 2>/dev/null`);
const flush = () => { magento('cache:flush >/dev/null'); try { compose('varnish', "varnishadm ban 'req.url ~ .' >/dev/null"); } catch { /* no varnish */ } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ENGINE_SERVICE = 'opensearch';
const composeServices = () => {
    try { return execFileSync('docker', ['compose', '--project-directory', slotDir, 'config', '--services'], { encoding: 'utf8' }).split('\n').map((l) => l.trim()); } catch { return []; }
};
const engine = (action) => execFileSync('docker', ['compose', '--project-directory', slotDir, action, ENGINE_SERVICE], { stdio: 'ignore' });
const engineHealth = () => {
    try { return JSON.parse(compose('php-fpm', `curl -s -m 5 http://${ENGINE_SERVICE}:9200/_cluster/health`)).status || ''; } catch { return ''; }
};
const fixture = (action) => JSON.parse(compose('php-fpm', `php /tmp/search-freshness-fixture.php /var/www/html ${action} ${FRESH_WORD}`, 'www-data').trim().split('\n').pop());
const removeFixture = () => { try { fixture('remove'); } catch (e) { console.error('fixture removal failed: ' + String(e.message).slice(0, 200)); } };
const TOUCHED = ['hyperion_search/general/fuzziness', 'hyperion_search/general/promoted_skus', 'hyperion_search/general/stop_words',
    'hyperion/security/search_suggest_limit', 'hyperion/security/catalog_filter_limit', 'hyperion/security/review_list_limit',
    'catalog/search/max_count_cacheable_search_terms', 'hyperion/security/search_log_limit'];
const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
const { configSnapshot, restoreConfig } = makeConfigSnapshot((query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`));
// The settings as stored before the run: a setting that only had its config.xml default gets no row at the end.
const original = Object.fromEntries(TOUCHED.map((p) => [p, configSnapshot(p)]));
const restore = () => {
    for (const p of TOUCHED) restoreConfig(p, original[p]);
    flush();
};

const browser = await chromium.launch({ headless: true, ...launchOptions() });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror ${page.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
// X-Magento-Debug asks the VCL for the debug exchange: the cache verdict
// (x-magento-cache-debug) and the Hyperion markers are stripped otherwise.
const get = async (p, headers = {}) => {
    const r = await ctx.request.get(base + p, { headers: { 'X-Magento-Debug': '1', ...headers }, maxRedirects: 0 });
    return { status: r.status(), headers: r.headers(), text: await r.text() };
};
// Magento escapes attribute values with numeric entities (&#x7B; ...) besides the named ones.
const decodeAttr = (v) => v.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const tileSkus = (html) => [...html.matchAll(/data-hyperion-product-meta="([^"]+)"/g)].map((m) => {
    try { return JSON.parse(decodeAttr(m[1])).sku; } catch { return null; }
}).filter(Boolean);
const headingText = (html) => decodeAttr(((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || ['', ''])[1]).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// What the run changed on the install, undone once in reverse order: by the `finally` of the run, or by a
// signal, an uncaught exception or an unhandled rejection (the `finally` does not run then). The search
// engine comes back first, whatever stopped the run.
let engineStopped = false;
const undoSteps = [
    ['settings restored', () => restore()],
    ['fixture product removed', () => removeFixture()],
    ['search engine started', () => { if (engineStopped) { engine('start'); engineStopped = false; } }],
];
let undone = false;
const undoAll = () => {
    if (undone) return;
    undone = true;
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
execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', FIXTURE, 'php-fpm:/tmp/search-freshness-fixture.php']);
try {
    // A product left behind by an aborted run would answer the freshness query from the start.
    removeFixture();
    flush();
    // A search records its term (with its result count) in the store's search terms: the "bag"
    // term feeds the popular searches section below on a store nobody searched yet.
    await get('/catalogsearch/result/?q=bag');
    // ---- autocomplete: sections, Varnish, app cache
    const first = await get('/hyperion/search/suggest?q=bag');
    const sections = [...first.text.matchAll(/data-hyperion-suggest-section="([a-z]+)"/g)].map((m) => m[1]);
    check('suggest: terms, categories and products for "bag"', first.status === 200 && ['terms', 'categories', 'products'].every((s) => sections.includes(s)), JSON.stringify(sections));
    check('suggest: category rows show their path', /Gear \/ (<[^>]+>)*Bag/.test(first.text), (first.text.match(/Gear \/ [\s\S]{0,80}/) || [''])[0].replace(/<[^>]+>/g, ''));
    check('suggest: product cards carry thumbnail, name and price, no review stars', /data-hyperion-suggest-section="products"[\s\S]*<img src="[^"]+"[\s\S]*line-clamp-2[\s\S]*font-bold text-secondary/.test(first.text) && !/review|rating/i.test(first.text));
    const shown = Number((first.text.match(/data-hyperion-suggest-shown="(\d+)"/) || [])[1]);
    const total = Number((first.text.match(/data-hyperion-suggest-total="(\d+)"/) || [])[1]);
    const productItems = (first.text.match(/data-hyperion-product-id="\d+"/g) || []).length;
    check('suggest: four products of the engine total, "Products (N)" in the heading', shown === 4 && productItems === 4 && total > shown && new RegExp(`Products\\s*<span[^>]*>\\(${total}\\)</span>`).test(first.text), `${shown} of ${total}`);
    const viewAll = decodeAttr(((first.text.match(/data-hyperion-suggest-view-all>([\s\S]*?)<\/a>/) || ['', ''])[1])).trim();
    check('suggest: "View All (+N)" counts the products the dropdown hides', viewAll === `View All (+${total - shown})`, viewAll);
    const strongBag = /<strong class="font-bold text-primary">bag<\/strong>/i;
    const productsBlock = (first.text.match(/data-hyperion-suggest-section="products"[\s\S]*$/) || [''])[0];
    const sideBlock = (first.text.match(/data-hyperion-suggest-aside[\s\S]*?<\/aside>/) || [''])[0];
    check('suggest: the query is bold in product names, popular terms and category paths', strongBag.test(productsBlock) && (sideBlock.match(/<strong class="font-bold text-primary">bag<\/strong>/gi) || []).length >= 2 && /Gear \/ <strong class="font-bold text-primary">Bag<\/strong>s/.test(sideBlock), `${(first.text.match(/<strong class="font-bold text-primary">/g) || []).length} highlights`);
    // The recent searches list ships empty (lib/search-history.js fills it from localStorage); the
    // popular term options carry the term attribute too, so a click on one records it as a search.
    const recentBlock = (first.text.match(/<section data-hyperion-recent-searches hidden>[\s\S]*?<\/section>/) || [''])[0];
    const termsBlock = (first.text.match(/data-hyperion-suggest-section="terms"[\s\S]*?<\/section>/) || [''])[0];
    const termAttrs = (first.text.match(/data-hyperion-recent-term="/g) || []).length;
    const termOptions = (termsBlock.match(/role="option"/g) || []).length;
    check('suggest: the recent searches section ships hidden and empty (client-side only), the term attribute sits on the popular term options only',
        recentBlock !== '' && /data-hyperion-recent-searches-list><\/ul>/.test(recentBlock) && !/data-hyperion-recent-term/.test(recentBlock)
        && termOptions > 0 && (termsBlock.match(/data-hyperion-recent-term="/g) || []).length === termOptions && termAttrs === termOptions,
        `recent section ${recentBlock !== ''}, term attributes ${termAttrs}, popular term options ${termOptions}`);
    // Desktop grid vs phone list, and the recent searches pills from localStorage.
    const openSearch = async (text) => {
        await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
        await page.click('[data-hyperion-search-toggle]');
        await page.locator('#header-search-input').pressSequentially(text, { delay: 60 });
        await page.waitForSelector('[data-hyperion-search-suggest]', { timeout: 15000 });
    };
    const layout = () => page.evaluate(() => {
        const list = document.querySelector('[data-hyperion-suggest-products]');
        const item = list?.firstElementChild;
        const aside = document.querySelector('[data-hyperion-suggest-aside]');
        const recent = document.querySelector('[data-hyperion-recent-searches]');
        // The pills only: the popular term options carry the same term attribute.
        const pills = [...document.querySelectorAll('[data-hyperion-recent-searches-list] [data-hyperion-recent-term]')].map((a) => a.getAttribute('data-hyperion-recent-term'));
        const box = (el) => el?.getBoundingClientRect();
        // The products list is a subgrid of the box: its resolved template is no list of four
        // tracks, so the columns are counted from the card positions of the first row.
        const cards = list ? [...list.querySelectorAll(':scope > [data-hyperion-product-id]')].map((c) => c.getBoundingClientRect()) : [];
        const firstTop = cards.length ? Math.min(...cards.map((r) => r.top)) : 0;
        const firstRowLefts = new Set(cards.filter((r) => Math.abs(r.top - firstTop) < 1).map((r) => Math.round(r.left)));
        return {
            display: list ? getComputedStyle(list).display : '', columns: firstRowLefts.size,
            itemDirection: item ? getComputedStyle(item).flexDirection : '', asideLeftOfMain: !!aside && !!list && box(aside).right <= box(list).left + 1,
            asideAboveMain: !!aside && !!list && box(aside).bottom <= box(list).top + 1, recentHidden: recent ? recent.hidden : null, pills,
            width: document.querySelector('[data-hyperion-search-suggest]')?.getBoundingClientRect().width || 0,
        };
    });
    await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.removeItem('hyperion_recent_searches'));
    await openSearch('bag');
    const desktop = await layout();
    check('layout: desktop (1366px) is a two-column dropdown with a 4-column product grid', desktop.display === 'grid' && desktop.columns === 4 && desktop.itemDirection === 'column' && desktop.asideLeftOfMain && desktop.width > 900, JSON.stringify(desktop));
    check('recent searches: hidden while the shopper never searched', desktop.recentHidden === true && desktop.pills.length === 0, JSON.stringify(desktop.pills));
    await page.keyboard.press('Enter');
    await page.waitForURL(/catalogsearch\/result/, { timeout: 15000 });
    const stored = await page.evaluate(() => localStorage.getItem('hyperion_recent_searches'));
    check('recent searches: a submitted search is recorded in localStorage', /"bag"/.test(stored || ''), stored);
    await openSearch('ba');
    const withPills = await layout();
    check('recent searches: pills from localStorage, hydrated after the swap, the server HTML untouched', withPills.recentHidden === false && withPills.pills.includes('bag') && /data-hyperion-recent-searches-list><\/ul>/.test((await get('/hyperion/search/suggest?q=ba')).text), JSON.stringify(withPills.pills));
    await page.setViewportSize({ width: 390, height: 844 });
    const phone = await layout();
    check('layout: below 1024px the same markup is a vertical stack with a compact product list', phone.display !== 'grid' && phone.itemDirection === 'row' && phone.asideAboveMain, JSON.stringify({ display: phone.display, itemDirection: phone.itemDirection, asideAboveMain: phone.asideAboveMain }));
    await page.setViewportSize({ width: 1366, height: 900 });

    // ---- combobox: roles, keyboard, requests
    const suggestRequests = [];
    const failedSuggest = new Set();
    const onSuggestRequest = (req) => {
        if (!req.url().includes('/hyperion/search/suggest')) return;
        suggestRequests.push({ req, q: new URL(req.url()).searchParams.get('q') ?? '' });
    };
    const onSuggestFailed = (req) => { if (req.url().includes('/hyperion/search/suggest')) failedSuggest.add(req); };
    page.on('request', onSuggestRequest);
    page.on('requestfailed', onSuggestFailed);
    const comboState = () => page.evaluate(() => {
        const input = document.getElementById('header-search-input');
        const toggle = document.querySelector('[data-hyperion-search-toggle]');
        const listbox = document.getElementById('hyperion-suggest-listbox');
        const activeId = input?.getAttribute('aria-activedescendant') || '';
        const active = activeId ? document.getElementById(activeId) : null;
        // Controls in the accessibility tree: the image links of the cards are aria-hidden and out of the Tab sequence.
        const controls = listbox ? [...listbox.querySelectorAll('a, button, input, select, textarea, form, [tabindex]')].filter((el) => !el.closest('[aria-hidden="true"]')) : [];
        const actions = [...document.querySelectorAll('[data-hyperion-suggest-actions] button, [data-hyperion-suggest-actions] a')];
        return {
            role: input?.getAttribute('role'), controls: input?.getAttribute('aria-controls'), inputExpanded: input?.getAttribute('aria-expanded'),
            // aria-controls names the listbox while it is in the page, and is absent otherwise.
            controlsListbox: !!listbox && input?.getAttribute('aria-controls') === listbox.id,
            controlsValid: !input?.hasAttribute('aria-controls') || document.getElementById(input.getAttribute('aria-controls'))?.getAttribute('role') === 'listbox',
            toggleExpanded: toggle?.getAttribute('aria-expanded'), panelHidden: document.getElementById('search-panel')?.hidden ?? null,
            listboxRole: listbox?.getAttribute('role') || '', activeId, activeRole: active?.getAttribute('role') || '', activeMarked: !!active?.hasAttribute('data-active'),
            activeHref: active?.getAttribute('href') || '', onlyOptions: controls.every((el) => el.getAttribute('role') === 'option'),
            actionsOutside: actions.every((el) => !listbox?.contains(el)), focusOnToggle: document.activeElement === toggle,
            focusOnInput: document.activeElement === input,
            status: document.getElementById('header-search-status')?.textContent.trim() || '',
            visibleOptions: listbox ? [...listbox.querySelectorAll('[role="option"]')].filter((o) => o.checkVisibility()).length : 0,
        };
    });
    await page.goto(base + '/', { waitUntil: 'load' });
    const closedState = await comboState();
    check('combobox: the field is a combobox, collapsed before the panel opens, controlling no element that is missing',
        closedState.role === 'combobox' && closedState.controlsValid && closedState.inputExpanded === 'false' && closedState.toggleExpanded === 'false',
        JSON.stringify({ role: closedState.role, controls: closedState.controls, input: closedState.inputExpanded, toggle: closedState.toggleExpanded }));
    // Opening the panel with an empty field asks for the instant panel once.
    suggestRequests.length = 0;
    await page.click('[data-hyperion-search-toggle]');
    await page.waitForSelector('[data-hyperion-suggest-instant]', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
    const instantPanel = await page.evaluate(() => {
        const root = document.querySelector('[data-hyperion-suggest-instant]');
        const visible = (sel) => !!root && [...root.querySelectorAll(sel)].some((el) => el.checkVisibility());
        return { present: !!root, entries: visible('[data-hyperion-suggest-section="terms"] [role="option"]') || visible('[data-hyperion-recent-searches-list] [role="option"]') };
    });
    const emptyRequests = suggestRequests.filter((r) => r.q === '').length;
    check('combobox: the empty field shows the instant panel (recent or popular searches) without typing, from one request',
        instantPanel.present && instantPanel.entries && emptyRequests === 1, `${JSON.stringify(instantPanel)}, ${emptyRequests} empty-query requests`);
    suggestRequests.length = 0;
    await page.locator('#header-search-input').pressSequentially('b', { delay: 60 });
    await page.waitForTimeout(700);
    check('combobox: one character issues no suggest request', suggestRequests.filter((r) => r.q !== '').length === 0, suggestRequests.map((r) => r.q).join(','));
    await page.locator('#header-search-input').fill('');
    suggestRequests.length = 0;
    failedSuggest.clear();
    // Faster than the debounce of the field: one request, at most two of which the older is aborted.
    await page.locator('#header-search-input').pressSequentially('jacket', { delay: 25 });
    await page.waitForSelector('[data-hyperion-search-suggest]', { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(600);
    const typed = suggestRequests.filter((r) => r.q !== '');
    check('combobox: fast typing issues at most two suggest requests and the older one is aborted',
        typed.length >= 1 && typed.length <= 2 && (typed.length === 1 || failedSuggest.has(typed[0].req)) && typed[typed.length - 1].q === 'jacket',
        `${typed.map((r) => r.q).join(',')}; aborted ${typed.filter((r) => failedSuggest.has(r.req)).length}`);
    const openState = await comboState();
    check('combobox: the open popup is a listbox of options only, named by aria-controls, the card actions follow it outside the listbox',
        openState.inputExpanded === 'true' && openState.toggleExpanded === 'true' && openState.listboxRole === 'listbox' && openState.controlsListbox && openState.onlyOptions && openState.actionsOutside,
        JSON.stringify({ input: openState.inputExpanded, toggle: openState.toggleExpanded, listbox: openState.listboxRole, controls: openState.controls, onlyOptions: openState.onlyOptions, actionsOutside: openState.actionsOutside }));
    check('combobox: the status line counts the suggestions', new RegExp(`^${openState.visibleOptions} suggestions$`).test(openState.status), `"${openState.status}", ${openState.visibleOptions} options`);
    await page.keyboard.press('ArrowDown');
    const down1 = await comboState();
    await page.keyboard.press('ArrowDown');
    const down2 = await comboState();
    await page.keyboard.press('ArrowUp');
    const up1 = await comboState();
    check('combobox: ArrowDown and ArrowUp move aria-activedescendant over the options, the field keeps the focus',
        down1.activeRole === 'option' && down1.activeMarked && down2.activeRole === 'option' && down2.activeId !== down1.activeId && up1.activeId === down1.activeId && up1.focusOnInput,
        `${down1.activeId} > ${down2.activeId} > ${up1.activeId}, focus in field ${up1.focusOnInput}`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    const escaped = await comboState();
    check('combobox: Escape closes the panel, collapses both controls and focuses the toggle',
        escaped.panelHidden === true && escaped.inputExpanded === 'false' && escaped.toggleExpanded === 'false' && escaped.focusOnToggle && escaped.activeId === '',
        JSON.stringify({ hidden: escaped.panelHidden, input: escaped.inputExpanded, toggle: escaped.toggleExpanded, focus: escaped.focusOnToggle }));
    await page.click('[data-hyperion-search-toggle]');
    await page.locator('#header-search-input').fill('');
    await page.locator('#header-search-input').pressSequentially('bag', { delay: 60 });
    await page.waitForSelector('[data-hyperion-search-suggest]', { timeout: 15000 });
    await page.waitForTimeout(300);
    await page.keyboard.press('ArrowDown');
    const chosen = await comboState();
    const chosenUrl = chosen.activeHref ? new URL(chosen.activeHref, base).href : '';
    await Promise.all([page.waitForURL((url) => url.href === chosenUrl, { timeout: 15000 }).catch(() => {}), page.keyboard.press('Enter')]);
    check('combobox: Enter follows the active option', chosenUrl !== '' && page.url() === chosenUrl, `${chosen.activeId} ${chosenUrl.replace(base, '')} -> ${page.url().replace(base, '')}`);
    page.off('request', onSuggestRequest);
    page.off('requestfailed', onSuggestFailed);

    // ---- the empty query fragment is public: a Varnish HIT on the second request
    const instantFirst = await get('/hyperion/search/suggest?q=');
    const instantSecond = await get('/hyperion/search/suggest?q=');
    check('suggest: the empty query answers the instant panel, public and a Varnish HIT on the second request',
        instantFirst.status === 200 && /data-hyperion-suggest-instant/.test(instantFirst.text) && instantSecond.headers['x-magento-cache-debug'] === 'HIT'
        && /public/.test(instantSecond.headers['x-magento-cache-control'] || ''),
        `${instantFirst.status} ${instantFirst.headers['x-magento-cache-debug']} then ${instantSecond.headers['x-magento-cache-debug']}, origin ${instantSecond.headers['x-magento-cache-control']}`);

    // ---- phone: the open panel is a sheet that locks the page
    {
        const phoneCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
        const phonePage = await phoneCtx.newPage();
        phonePage.on('pageerror', (e) => problems.push(`pageerror (phone) ${phonePage.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
        await phonePage.goto(base + '/', { waitUntil: 'load' });
        await phonePage.tap('[data-hyperion-search-toggle]');
        await phonePage.waitForTimeout(500);
        const sheet = await phonePage.evaluate(() => {
            const panel = document.getElementById('search-panel');
            const close = panel?.querySelector('[data-hyperion-search-close]')?.getBoundingClientRect();
            return {
                open: panel ? !panel.hidden : false, position: panel ? getComputedStyle(panel).position : '',
                locked: document.body.hasAttribute('data-hyperion-scroll-locked'), inert: !!document.querySelector('main')?.closest('[inert]'),
                focus: document.activeElement?.id || '', close: close ? Math.min(close.width, close.height) : 0,
            };
        });
        check('phone: the search panel opens as a fixed sheet, the body scroll locked, the page behind inert, focus in the field',
            sheet.open && sheet.position === 'fixed' && sheet.locked && sheet.inert && sheet.focus === 'header-search-input' && sheet.close >= 44, JSON.stringify(sheet));
        await phonePage.tap('[data-hyperion-search-close]');
        await phonePage.waitForTimeout(300);
        const closedSheet = await phonePage.evaluate(() => ({
            hidden: document.getElementById('search-panel')?.hidden ?? null, locked: document.body.hasAttribute('data-hyperion-scroll-locked'),
            inert: !!document.querySelector('main')?.closest('[inert]'), focus: document.activeElement?.matches?.('[data-hyperion-search-toggle]') ?? false, scrollY: window.scrollY,
        }));
        check('phone: the close button closes the sheet, unlocks the page and focuses the toggle without scrolling',
            closedSheet.hidden === true && !closedSheet.locked && !closedSheet.inert && closedSheet.focus && closedSheet.scrollY === 0, JSON.stringify(closedSheet));
        await phoneCtx.close();
    }

    // ---- hover prefetch through the speculation rules (Chromium): a category link is prefetched, the cart is not
    {
        const prefetchPage = await ctx.newPage();
        const cdp = await ctx.newCDPSession(prefetchPage);
        const sent = new Map();
        const purposes = new Map();
        await cdp.send('Network.enable');
        cdp.on('Network.requestWillBeSent', (e) => {
            sent.set(e.requestId, e.request.url);
            const purpose = e.request.headers['Sec-Purpose'] || e.request.headers['sec-purpose'];
            if (purpose) purposes.set(e.requestId, purpose);
        });
        cdp.on('Network.requestWillBeSentExtraInfo', (e) => {
            const purpose = e.headers['Sec-Purpose'] || e.headers['sec-purpose'];
            if (purpose) purposes.set(e.requestId, purpose);
        });
        await prefetchPage.goto(base + '/', { waitUntil: 'load' });
        const rules = await prefetchPage.evaluate(() => {
            const script = document.querySelector('script[type="speculationrules"]');
            try { return script ? JSON.parse(script.textContent) : null; } catch { return null; }
        });
        if (!rules?.prefetch) {
            console.log('SKIP  hover prefetch: the page carries no prefetch speculation rule');
        } else {
            const categoryUrl = new URL(u('/gear/bags.html'), base).href;
            const cartUrl = new URL('/checkout/cart/', base).href;
            // Links of our own at the top of the page: the document rules match inserted links too.
            await prefetchPage.evaluate(([category, cart]) => {
                const box = document.createElement('div');
                box.style.cssText = 'position:fixed;top:120px;left:20px;z-index:9999;background:#fff;padding:8px';
                for (const [id, href] of [['hyperion-probe-category', category], ['hyperion-probe-cart', cart]]) {
                    const a = document.createElement('a');
                    a.id = id; a.href = href; a.textContent = id; a.style.cssText = 'display:block;padding:8px';
                    box.appendChild(a);
                }
                document.body.appendChild(box);
            }, [categoryUrl, cartUrl]);
            const prefetched = (url) => [...sent.entries()].some(([id, u2]) => u2 === url && /prefetch/.test(purposes.get(id) || ''));
            await prefetchPage.hover('#hyperion-probe-category');
            await prefetchPage.waitForTimeout(1500);
            await prefetchPage.hover('#hyperion-probe-cart');
            await prefetchPage.waitForTimeout(1500);
            check('hover prefetch: a category link is prefetched on hover (Sec-Purpose: prefetch)', prefetched(categoryUrl), [...purposes.values()].join(',') || 'no request with Sec-Purpose');
            check('hover prefetch: the cart link is never prefetched', !prefetched(cartUrl) && ![...sent.values()].includes(cartUrl), [...sent.values()].filter((x) => x.includes('/checkout/')).join(','));
        }
        await cdp.detach().catch(() => {});
        await prefetchPage.close();
    }
    const second = await get('/hyperion/search/suggest?q=bag');
    check('suggest: second identical request is a Varnish HIT', second.headers['x-magento-cache-debug'] === 'HIT' && first.headers['x-magento-cache-debug'] === 'MISS', `${first.headers['x-magento-cache-debug']} then ${second.headers['x-magento-cache-debug']}`);
    check('suggest: browsers never store it (no-store), Varnish MISS/HIT only', /no-store/.test(second.headers['cache-control'] || ''), second.headers['cache-control']);
    const normalized = await get('/hyperion/search/suggest?q=%20BAG%20%20');
    check('suggest: " BAG  " is the same query (app cache hit on a Varnish miss)', normalized.headers['x-magento-cache-debug'] === 'MISS' && normalized.headers['x-hyperion-suggest-cache'] === 'hit' && normalized.text === first.text, `${normalized.headers['x-magento-cache-debug']} / app ${normalized.headers['x-hyperion-suggest-cache']}`);
    const sku = await get('/hyperion/search/suggest?q=24-mb0');
    check('suggest: a SKU query shows the SKU badge', /data-hyperion-suggest-sku/.test(sku.text) && /24-MB0\d/.test(sku.text), (sku.text.match(/24-MB0\d/) || [''])[0]);
    const short = await get('/hyperion/search/suggest?q=b');
    check('suggest: a one-letter query is an empty public fragment', short.status === 200 && short.text.trim() === '', `${short.status} ${short.text.length} chars`);

    // ---- typo tolerance on the results page
    const fuzzyOn = await get('/catalogsearch/result/?q=jost+dufle');
    check('fuzziness: "jost dufle" finds the Joust Duffle Bag', /Joust Duffle Bag/.test(fuzzyOn.text), String(tileSkus(fuzzyOn.text).slice(0, 3)));
    configSet('hyperion_search/general/fuzziness', 'off'); flush();
    const fuzzyOff = await get('/catalogsearch/result/?q=jost+dufle');
    check('fuzziness: off, the same query has no product', tileSkus(fuzzyOff.text).length === 0 && /no results/i.test(fuzzyOff.text), String(tileSkus(fuzzyOff.text).length));
    // The engine's phrase suggester proposes a nearby term (it differs per engine version: "josi duffle",
    // "jost double"); the page shows that term's products instead of a dead end.
    const similarBlock = (fuzzyOff.text.match(/data-hyperion-zero-results-similar[\s\S]*?<\/section>/) || [''])[0];
    check('zero results: the engine\'s spelling suggestion fills the page with products', /similar term &quot;[^&]+&quot;/.test(similarBlock) && (similarBlock.match(/<li /g) || []).length > 0, `${(similarBlock.match(/similar term &quot;[^&]+&quot;/) || ['no similar section'])[0]}, ${(similarBlock.match(/<li /g) || []).length} products`);
    configSet('hyperion_search/general/fuzziness', 'auto'); flush();

    // ---- promoted SKU: the last tile of "bag" becomes the first
    const plain = await get('/catalogsearch/result/?q=bag');
    const skus = tileSkus(plain.text);
    const promoted = skus[skus.length - 1];
    configSet('hyperion_search/general/promoted_skus', promoted); flush();
    const boosted = await get('/catalogsearch/result/?q=bag');
    check('promoted SKU: the promoted product leads the results', skus.length > 3 && tileSkus(boosted.text)[0] === promoted && skus[0] !== promoted, `${promoted}: position ${skus.indexOf(promoted) + 1} -> 1 of ${skus.length}`);
    const unrelated = await get('/catalogsearch/result/?q=hoodie');
    check('promoted SKU: never added to results it does not match', !tileSkus(unrelated.text).includes(promoted), String(tileSkus(unrelated.text).slice(0, 3)));
    configUnset('hyperion_search/general/promoted_skus'); flush();

    // ---- stop words
    configSet('hyperion_search/general/stop_words', 'the, for'); flush();
    const stopped = await get('/catalogsearch/result/?q=the+bag+for');
    const heading = headingText(stopped.text);
    check('stop words: "the bag for" is searched (and shown) as "bag"', /'bag'$/.test(heading) && tileSkus(stopped.text).length > 0, `heading "${heading}", ${tileSkus(stopped.text).length} tiles`);
    configUnset('hyperion_search/general/stop_words'); flush();

    // ---- zero results fallback
    const zero = await get('/catalogsearch/result/?q=zzzzqqq+yyyyqqq');
    check('zero results: nonsense still gets the popular categories, never a dead end', tileSkus(zero.text).length === 0 && /data-hyperion-zero-results-popular/.test(zero.text) && /Popular categories/.test(zero.text));

    // ---- Varnish query sorting
    const categoryPath = u('/men/tops-men.html');
    const a = await get(categoryPath + '?product_list_order=name&p=1');
    const b = await get(categoryPath + '?p=1&product_list_order=name');
    check('varnish: the parameter order does not matter (second order is a HIT)', a.headers['x-magento-cache-debug'] === 'MISS' && b.headers['x-magento-cache-debug'] === 'HIT', `${a.headers['x-magento-cache-debug']} then ${b.headers['x-magento-cache-debug']}`);

    // ---- marketing parameters: stripped at the edge, so a click from an ad lands on the cached page
    await get(categoryPath);
    const adFirst = await get(categoryPath + '?gad_source=1&gbraid=0AAAAAC&srsltid=AfmBOop');
    const adSecond = await get(categoryPath + '?srsltid=AfmBOoq&gad_source=5&gbraid=0AAAAAD');
    if (noEdge) {
        // The VCL strips them from the cache key; the built-in cache keeps each value as an entry of its own.
        console.log(`SKIP  marketing parameters: one cached page whatever their values: ${NO_EDGE_REASON} (${adFirst.headers['x-magento-cache-debug']} then ${adSecond.headers['x-magento-cache-debug']})`);
        check('marketing parameters: a category URL with gad_source, gbraid and srsltid answers the page', adFirst.status === 200 && adSecond.status === 200, `${adFirst.status} then ${adSecond.status}`);
    } else {
        check('marketing parameters: a category URL with gad_source, gbraid and srsltid is a Varnish HIT whatever their values', adFirst.status === 200 && adSecond.status === 200 && adSecond.headers['x-magento-cache-debug'] === 'HIT', `${adFirst.headers['x-magento-cache-debug']} then ${adSecond.headers['x-magento-cache-debug']}`);
    }

    // ---- filter guard
    const bogus = await get(categoryPath + '?filtro1=x&filtro2=y');
    check('filter guard: bogus parameters are dropped and the page renders', bogus.status === 200 && /<h1/.test(bogus.text) && !/filtro1/.test(bogus.text), `${bogus.status}, filtro1 in markup: ${/filtro1/.test(bogus.text)}`);
    const categoryHtml = (await get(categoryPath)).text;
    const color = (categoryHtml.match(/[?&]color=(\d+)/) || [])[1];
    const size = (categoryHtml.match(/[?&]size=(\d+)/) || [])[1];
    const two = await get(`${categoryPath}?color=${color}&size=${size}`);
    check('filter guard: two filters serve the page with noindex (header and meta)', two.status === 200 && /noindex/.test(two.headers['x-robots-tag'] || '') && /<meta name="robots" content="NOINDEX,NOFOLLOW"/.test(two.text), `${two.headers['x-robots-tag']}`);
    const one = await get(`${categoryPath}?color=${color}`);
    check('filter guard: one filter stays indexable', one.status === 200 && !/noindex/.test(one.headers['x-robots-tag'] || '') && !/NOINDEX/.test(one.text));
    const six = await get(`${categoryPath}?color=${color}&size=${size}&material=1&style_general=2&pattern=3&climate=4`);
    check('filter guard: six filters are refused (400, noindex, before the layout)', six.status === 400 && /noindex/.test(six.headers['x-robots-tag'] || ''), `${six.status} ${six.headers['x-robots-tag']}`);
    const categoryId = (categoryHtml.match(/hyperion\/category\/filter\/?\?id=(\d+)|[?&]id=(\d+)/) || [])[1];
    const fragmentSix = categoryId ? await get(`/hyperion/category/filter?id=${categoryId}&color=${color}&size=${size}&material=1&style_general=2&pattern=3&climate=4`) : { status: 0 };
    check('filter guard: the layered navigation fragment refuses six filters too', fragmentSix.status === 400, `id ${categoryId}: ${fragmentSix.status}`);

    // ---- suggest freshness: an answer cached before a product existed carries no product tag, so only
    // the index run can drop it (Cache::flush() from the fulltext indexer plugin, app cache + Varnish BAN)
    // An answer that finds nothing is public (the edge keeps it) and is not written to the application
    // cache, so another spelling of the same unknown word is computed again.
    const freshPath = `/hyperion/search/suggest?q=${FRESH_WORD}`;
    const staleFirst = await get(freshPath);
    const staleSecond = await get(freshPath);
    const staleVariant = await get(`/hyperion/search/suggest?q=%20${FRESH_WORD.toUpperCase()}%20`);
    const noProduct = (r) => r.status === 200 && !/data-hyperion-product-id="\d+"/.test(r.text) && !/HYP-FRESH-/.test(r.text);
    check('freshness: an unknown word is answered with no product, kept at the edge and not written to the application cache', noProduct(staleFirst) && noProduct(staleSecond) && staleSecond.headers['x-magento-cache-debug'] === 'HIT' && noProduct(staleVariant) && staleVariant.headers['x-hyperion-suggest-cache'] !== 'hit', `${staleFirst.headers['x-magento-cache-debug']} then ${staleSecond.headers['x-magento-cache-debug']}, variant app ${staleVariant.headers['x-hyperion-suggest-cache']}`);
    let created = null;
    try {
        created = fixture('apply');
        // An install may index by schedule, so the stock, price, EAV and category indexes of the new
        // product are rebuilt too (the search container filters on them); the fulltext reindex
        // comes last. No flush of our own: that reindex must have dropped the cached answers.
        magento('indexer:reindex cataloginventory_stock catalog_product_price catalog_product_attribute catalog_category_product catalogsearch_fulltext >/dev/null');
        const freshSame = await get(freshPath);
        const freshVariant = await get(`/hyperion/search/suggest?q=%20${FRESH_WORD.toUpperCase()}%20`);
        // The query is highlighted inside the product name (<strong>), so compare the text without tags.
        const shows = (r) => r.status === 200 && r.text.replace(/<[^>]+>/g, '').includes(created.name) && /data-hyperion-product-id="\d+"/.test(r.text);
        check('freshness: after the product is created and indexed the same URL is a Varnish MISS (BAN) with the product, and the app cache was flushed too', shows(freshSame) && freshSame.headers['x-magento-cache-debug'] === 'MISS' && freshSame.headers['x-hyperion-suggest-cache'] !== 'hit' && shows(freshVariant) && freshVariant.headers['x-hyperion-suggest-cache'] === 'hit', `${created.sku}: same ${freshSame.headers['x-magento-cache-debug']} / app ${freshSame.headers['x-hyperion-suggest-cache'] || 'miss'}, variant app ${freshVariant.headers['x-hyperion-suggest-cache'] || 'miss'}, shown ${shows(freshSame)}`);
    } finally {
        removeFixture();
        flush();
    }

    // ---- search popularity: core counts a term on the server only when its results page is not cacheable; a page
    // served from the cache carries a marker and the browser posts the term (once per client, store and term in the
    // dedupe window). A fresh term with results: the fixture product of POP_WORD, the term row removed first.
    const popPath = `/catalogsearch/result/?q=${POP_WORD}`;
    const popStoreId = Number(sql('SELECT default_store_id FROM store_group WHERE group_id = (SELECT default_group_id FROM store_website WHERE is_default = 1)'));
    const popularity = () => {
        const v = sql(`SELECT popularity FROM search_query WHERE query_text = '${POP_WORD}' AND store_id = ${popStoreId}`);
        return v === '' ? null : Number(v);
    };
    const settledPopularity = async (expected) => {
        let value = popularity();
        for (let i = 0; i < 20 && value !== expected; i++) {
            await sleep(250);
            value = popularity();
        }
        return value;
    };
    const dropPopTerm = () => sql(`DELETE FROM search_query WHERE query_text = '${POP_WORD}'`);
    const popFixture = (action) => JSON.parse(compose('php-fpm', `php /tmp/search-freshness-fixture.php /var/www/html ${action} ${POP_WORD}`, 'www-data').trim().split('\n').pop());
    undoSteps.push(['popularity product and term removed', () => {
        try { popFixture('remove'); } finally { dropPopTerm(); }
    }]);
    // What the rate limit check at the end of the run needs: the endpoint, a context and its form key.
    const popLog = { url: '', formKey: '', ctx: null };
    try {
        popFixture('remove');
        dropPopTerm();
        // Every term with results is on core's cacheable path, however many terms the store recorded.
        configSet('catalog/search/max_count_cacheable_search_terms', '100000');
        const popProduct = popFixture('apply');
        magento('indexer:reindex cataloginventory_stock catalog_product_price catalog_product_attribute catalog_category_product catalogsearch_fulltext >/dev/null');
        flush();
        const beaconCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 }, extraHTTPHeaders: { 'X-Magento-Debug': '1' } });
        popLog.ctx = beaconCtx;
        // Playwright sets navigator.webdriver: the e2e hook on the document element lets the request leave. Set
        // before the deferred scripts run (readyState "interactive"), long before the lib reads it.
        await beaconCtx.addInitScript((attribute) => {
            if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
            const mark = () => document.documentElement?.setAttribute(attribute, '');
            mark();
            document.addEventListener('readystatechange', mark);
        }, BEACON_TEST_ATTRIBUTE);
        const viaBeaconCtx = async (p) => {
            const r = await beaconCtx.request.get(base + p, { headers: { 'X-Magento-Debug': '1' }, maxRedirects: 0 });
            return { status: r.status(), headers: r.headers(), text: await r.text() };
        };
        const marker = (html) => {
            const span = (html.match(/<span\b[^>]*\bdata-hyperion-search-beacon\b[^>]*>/) || [''])[0];
            const attr = (name) => decodeAttr((span.match(new RegExp(`\\b${name}="([^"]*)"`)) || ['', ''])[1]);
            return span ? { url: attr('data-url'), q: attr('data-q'), hidden: /\shidden[\s>=]/.test(span) } : null;
        };

        // The first search of the term: no row yet, so core takes the path it counts itself and nothing is stored.
        const firstView = await viaBeaconCtx(popPath);
        const afterFirst = popularity();
        check('popularity: the first search of a fresh term is counted by core and its page is not stored, without the marker',
            popProduct.id > 0 && firstView.status === 200 && tileSkus(firstView.text).includes(popProduct.sku) && afterFirst === 1 && marker(firstView.text) === null
            && /no-cache|no-store|private/.test(firstView.headers['x-magento-cache-control'] || ''),
            `${popProduct.sku}: ${firstView.status}, ${tileSkus(firstView.text).length} tiles, popularity ${afterFirst}, origin ${firstView.headers['x-magento-cache-control']}`);
        // The uncacheable answer left a marker object at the edge: drop it, so the next answer is stored.
        try { compose('varnish', `varnishadm ban 'req.url ~ ${POP_WORD}' >/dev/null`); } catch { /* no varnish */ }
        await sleep(500);
        const cachedMiss = await viaBeaconCtx(popPath);
        const cachedHit = await viaBeaconCtx(popPath);
        const printed = marker(cachedHit.text);
        popLog.url = printed?.url ?? '';
        check('popularity: on the cacheable path the page is stored and carries the hidden marker with the endpoint and the term, core counts nothing',
            cachedMiss.headers['x-magento-cache-debug'] === 'MISS' && cachedHit.headers['x-magento-cache-debug'] === 'HIT' && !!printed && printed.hidden
            && /\/hyperion\/search\/log\/$/.test(printed.url) && printed.q === POP_WORD && popularity() === afterFirst,
            `${cachedMiss.headers['x-magento-cache-debug']} then ${cachedHit.headers['x-magento-cache-debug']}, marker ${JSON.stringify(printed)}, popularity ${popularity()}`);
        const withSort = await viaBeaconCtx(`${popPath}&product_list_order=name`);
        check('popularity: a results URL with another parameter carries no marker (core counts it on the server)',
            withSort.status === 200 && marker(withSort.text) === null, `${withSort.status}, marker ${JSON.stringify(marker(withSort.text))}`);

        // The browser's view of the stored page: one request, the popularity moves by one.
        const beaconPage = await beaconCtx.newPage();
        beaconPage.on('pageerror', (e) => problems.push(`pageerror (popularity) ${beaconPage.url().replace(base, '')}: ${e.message.slice(0, 120)}`));
        beaconPage.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 100)}`); });
        const isLog = (req) => req.method() === 'POST' && /\/hyperion\/search\/log\/?$/.test(new URL(req.url()).pathname);
        const viewInBrowser = async () => {
            const sent = beaconPage.waitForRequest(isLog, { timeout: 15000 }).catch(() => null);
            const answered = beaconPage.waitForResponse((r) => isLog(r.request()), { timeout: 15000 }).catch(() => null);
            const nav = await beaconPage.goto(base + popPath, { waitUntil: 'load' });
            const request = await sent;
            const response = request ? await answered : null;
            const body = request?.postData() ?? null;
            return {
                verdict: nav ? (await nav.allHeaders())['x-magento-cache-debug'] ?? '' : '', sent: !!request,
                // The body is multipart form data; a beacon body Playwright cannot read is null.
                body: body === null ? 'unread' : (body.includes('name="q"') && body.includes(POP_WORD) && body.includes('name="form_key"') ? 'q and form_key' : 'incomplete'),
                status: response ? response.status() : 'not observed',
            };
        };
        const before = popularity();
        const view1 = await viewInBrowser();
        const afterView1 = await settledPopularity(before + 1);
        check('popularity: a view served by Varnish (HIT) posts the term once and its popularity moves by one',
            view1.verdict === 'HIT' && view1.sent && view1.body !== 'incomplete' && (view1.status === 204 || view1.status === 'not observed') && afterView1 === before + 1,
            `${JSON.stringify(view1)}, popularity ${before} -> ${afterView1}`);
        const view2 = await viewInBrowser();
        await sleep(3000);
        const afterView2 = popularity();
        check('popularity: a second view inside the dedupe window posts again and the popularity stays',
            view2.verdict === 'HIT' && view2.sent && (view2.status === 204 || view2.status === 'not observed') && afterView2 === afterView1,
            `${JSON.stringify(view2)}, popularity ${afterView1} -> ${afterView2}`);
        await beaconPage.close();

        // An automated browser without the test attribute sends nothing (the main context has no init script).
        const quietRequests = [];
        const onQuietRequest = (req) => { if (isLog(req)) quietRequests.push(req.url()); };
        page.on('request', onQuietRequest);
        await page.goto(base + popPath, { waitUntil: 'load' });
        await page.waitForTimeout(4000);
        page.off('request', onQuietRequest);
        const quietMarker = await page.evaluate(() => !!document.querySelector('[data-hyperion-search-beacon]'));
        check('popularity: an automated browser without the test attribute posts nothing', quietMarker && quietRequests.length === 0, `marker ${quietMarker}, ${quietRequests.length} request(s)`);

        // The endpoint itself: a valid form key is answered 204 private and noindex (a dedupe hit here), a bad one 422,
        // a GET is refused (the form key check answers first, 422; with a valid key the route takes no GET, 404).
        popLog.formKey = (await beaconCtx.cookies()).find((c) => c.name === 'form_key')?.value ?? '';
        if (!popLog.formKey) {
            popLog.formKey = 'E2e' + Math.random().toString(36).slice(2, 15).padEnd(13, '0');
            await beaconCtx.addCookies([{ name: 'form_key', value: popLog.formKey, url: base }]);
        }
        const logUrl = popLog.url || `${base}/hyperion/search/log/`;
        const post = (formKey) => beaconCtx.request.post(logUrl, { multipart: { q: POP_WORD, form_key: formKey }, headers: { 'X-Magento-Debug': '1' }, maxRedirects: 0 });
        const cacheControl = (r) => r.headers()['x-magento-cache-control'] || r.headers()['cache-control'] || '';
        const valid = await post(popLog.formKey);
        check('popularity: the endpoint answers 204 without a body, no-store and noindex, and a repeat inside the window writes nothing',
            valid.status() === 204 && (await valid.text()) === '' && /no-store/.test(cacheControl(valid)) && /noindex/.test(valid.headers()['x-robots-tag'] || '') && popularity() === afterView2,
            `${valid.status()}, ${cacheControl(valid)}, robots ${valid.headers()['x-robots-tag']}, popularity ${popularity()}`);
        const refused = await post('wrongformkey0000');
        check('popularity: a bad form key is refused with 422, private and not stored, and counts nothing',
            refused.status() === 422 && /private/.test(cacheControl(refused)) && /no-store/.test(cacheControl(refused)) && popularity() === afterView2,
            `${refused.status()}, ${cacheControl(refused)}, popularity ${popularity()}`);
        const asGet = await beaconCtx.request.get(logUrl, { headers: { 'X-Magento-Debug': '1' }, maxRedirects: 0 });
        check('popularity: a GET of the endpoint is refused (422 or 404) and counts nothing',
            [404, 422].includes(asGet.status()) && popularity() === afterView2, `${asGet.status()}, popularity ${popularity()}`);
    } catch (e) {
        check('popularity: the checks ran to the end', false, String(e?.message ?? e).split('\n')[0]);
    } finally {
        // The product goes now; the term row stays until the end of the run (the rate limit check posts the same term).
        try { popFixture('remove'); } catch (e) { console.error('popularity product removal failed: ' + String(e.message).slice(0, 200)); }
        restoreConfig('catalog/search/max_count_cacheable_search_terms', original['catalog/search/max_count_cacheable_search_terms']);
        flush();
    }

    // ---- search engine outage: a listing that cannot load is a degraded answer, shown once and never stored
    if (!composeServices().includes(ENGINE_SERVICE)) {
        console.log(`SKIP  engine outage: the install has no "${ENGINE_SERVICE}" service to stop`);
    } else {
        // Request URLs no earlier check asked for: neither Varnish nor the block cache holds them.
        const outage = {
            categoryPage: `${categoryPath}?product_list_order=name&product_list_dir=desc&product_list_mode=list`,
            categoryFragment: `/hyperion/category/filter?id=${categoryId}&product_list_order=name&product_list_dir=desc`,
            searchFragment: '/hyperion/catalog/search?q=jacket&product_list_order=name&product_list_dir=desc',
            suggest: '/hyperion/search/suggest?q=jack',
        };
        const readyProbe = `${categoryPath}?product_list_order=price&product_list_dir=desc`;
        const tileCount = (html) => (html.match(/<li class="flex"(?: data-hyperion-tile-deferred)?>/g) || []).length;
        const verdict = (r) => r.headers['x-magento-cache-debug'] || '';
        const isDegradedFragment = (r) => r.status === 200 && /data-hyperion-listing-error/.test(r.text) && /load the products right now/.test(r.text)
            && tileCount(r.text) === 0 && !r.headers['hx-push-url'] && /no-store|private/.test(r.headers['cache-control'] || '');
        flush();
        let down = {};
        let ready = false;
        try {
            engineStopped = true;
            engine('stop');
            await sleep(1500);
            for (const [name, url] of Object.entries(outage)) {
                down[name] = [await get(url), await get(url)];
            }
        } finally {
            engine('start');
            engineStopped = false;
            // Up means: the cluster reports yellow or green AND a listing shows products again.
            for (let i = 0; i < 60 && !ready; i++) {
                await sleep(3000);
                if (!/^(yellow|green)$/.test(engineHealth())) continue;
                const probe = await get(`${readyProbe}&p=1&_=${i}`);
                ready = probe.status === 200 && tileCount(probe.text) > 0;
            }
        }
        check('engine outage: the search engine is back and listings show products', ready);
        const summary = (pair) => pair.map((r) => `${r.status} ${verdict(r) || '-'}`).join(' then ');
        check('engine outage: the category fragment answers the "try again" message, pushes no URL and is not stored',
            down.categoryFragment?.every(isDegradedFragment) && verdict(down.categoryFragment[1]) !== 'HIT', summary(down.categoryFragment || []));
        check('engine outage: the search fragment answers the "try again" message, pushes no URL and is not stored',
            down.searchFragment?.every(isDegradedFragment) && verdict(down.searchFragment[1]) !== 'HIT', summary(down.searchFragment || []));
        check('engine outage: the category page is never stored and never shows an empty listing as if it were the answer',
            down.categoryPage?.every((r) => verdict(r) !== 'HIT' && !/No products match your selection/.test(r.text)), summary(down.categoryPage || []));
        check('engine outage: the suggest answer computed without the engine is stored in neither cache layer',
            down.suggest?.every((r) => r.status === 200 && verdict(r) !== 'HIT' && r.headers['x-hyperion-suggest-cache'] !== 'hit'
                && /no-store|private/.test(r.headers['cache-control'] || '')) && !/data-hyperion-product-id="\d+"/.test(down.suggest[1].text), summary(down.suggest || []));
        // No flush and no ban of our own from here: whatever a cache kept during the outage would still be served.
        if (ready) {
            const after = {};
            for (const [name, url] of Object.entries(outage)) after[name] = await get(url);
            check('engine outage: afterwards the same URLs show products (nothing empty was stored)',
                tileCount(after.categoryPage.text) > 0 && tileCount(after.categoryFragment.text) > 0 && tileCount(after.searchFragment.text) > 0
                && /data-hyperion-product-id="\d+"/.test(after.suggest.text) && !/data-hyperion-listing-error/.test(after.categoryFragment.text + after.searchFragment.text),
                `page ${tileCount(after.categoryPage.text)}, fragment ${tileCount(after.categoryFragment.text)}, search ${tileCount(after.searchFragment.text)} tiles, suggest ${/data-hyperion-product-id/.test(after.suggest.text)}`);
        }
    }

    // ---- rate limiter (last: the budget of this client stays spent for the window)
    configSet('hyperion/security/search_suggest_limit', '8'); configSet('hyperion/security/catalog_filter_limit', '5'); flush();
    // The limiter counts in 10 second windows of the server clock (same host as this
    // script): start right after a boundary so the whole burst lands in one window.
    await sleep(10000 - (Date.now() % 10000) + 150);
    // Marketing parameters are no reason to count a category page: thirty ad clicks pass a budget of five.
    const adStatuses = [];
    for (let i = 0; i < 30; i++) {
        adStatuses.push((await get(`${categoryPath}?gad_source=1&gbraid=click${i}&srsltid=s${i}`)).status);
    }
    check('rate limiter: thirty category requests with marketing parameters inside one window are not limited', adStatuses.every((st) => st === 200), adStatuses.join(','));
    await sleep(10000 - (Date.now() % 10000) + 150);
    const junkStatuses = [];
    for (let i = 0; i < 9; i++) {
        junkStatuses.push((await get(`${categoryPath}?product_list_order=junk${Date.now()}${i}`)).status);
    }
    check('rate limiter: category pages with a sort order the store does not have are served canonical and counted', junkStatuses.filter((st) => st === 429).length >= 3 && junkStatuses.slice(0, 5).every((st) => st === 200), junkStatuses.join(','));
    await sleep(10000 - (Date.now() % 10000) + 150);
    const statuses = [];
    let limited = null;
    for (let i = 0; i < 14; i++) {
        const r = await get(`/hyperion/search/suggest?q=zz${Date.now()}${i}`);
        statuses.push(r.status);
        if (r.status === 429 && !limited) limited = r;
    }
    check('rate limiter: a burst of uncached suggest requests is cut off with 429', statuses.filter((s) => s === 429).length >= 4 && statuses.slice(0, 8).every((s) => s === 200), statuses.join(','));
    check('rate limiter: 429 carries Retry-After 10, no-store and noindex', limited && limited.headers['retry-after'] === '10' && /no-store/.test(limited.headers['cache-control']) && /noindex/.test(limited.headers['x-robots-tag'] || ''), limited ? JSON.stringify({ retry: limited.headers['retry-after'], cc: limited.headers['cache-control'] }) : 'no 429');
    // The results page is a browser page route: its 429 is a small HTML document; the same
    // request sent by htmx or a script gets the plain text answer of the fragments. A budget of
    // three keeps the whole burst inside one window, whatever a results page costs to render.
    configSet('hyperion/security/search_suggest_limit', '3'); flush();
    await sleep(10000 - (Date.now() % 10000) + 150);
    const pageStatuses = [];
    let pageLimited = null;
    for (let i = 0; i < 5; i++) {
        const r = await get(`/catalogsearch/result/?q=jacket${Date.now()}${i}`);
        pageStatuses.push(r.status);
        if (r.status === 429 && !pageLimited) pageLimited = r;
    }
    let htmxLimited = null;
    let xhrLimited = null;
    if (pageLimited) {
        htmxLimited = await get(`/catalogsearch/result/?q=jacket${Date.now()}h`, { 'HX-Request': 'true' });
        xhrLimited = await get(`/catalogsearch/result/?q=jacket${Date.now()}x`, { 'X-Requested-With': 'XMLHttpRequest' });
    }
    check('rate limiter: the results page answers 429 as an HTML page with a heading and a link home',
        !!pageLimited && pageStatuses.slice(0, 3).every((st) => st === 200) && /^text\/html/.test(pageLimited.headers['content-type'] || '')
        && pageLimited.headers['retry-after'] === '10' && /private/.test(pageLimited.headers['cache-control'] || '') && /no-store/.test(pageLimited.headers['cache-control'] || '')
        && /<h1>Too many requests<\/h1>/.test(pageLimited.text) && pageLimited.text.includes(`<a href="${base}/">`) && !/<script/i.test(pageLimited.text),
        pageLimited ? `${pageStatuses.join(',')}; ${pageLimited.headers['content-type']}, ${pageLimited.headers['cache-control']}, ${pageLimited.text.length} bytes` : pageStatuses.join(','));
    const plain429 = (r) => !!r && r.status === 429 && /^text\/plain/.test(r.headers['content-type'] || '') && r.text.trim() === 'Too Many Requests' && r.headers['retry-after'] === '10';
    check('rate limiter: the same page asked by htmx or by a script gets the plain text 429', plain429(htmxLimited) && plain429(xhrLimited),
        [htmxLimited, xhrLimited].map((r) => (r ? `${r.status} ${r.headers['content-type']}` : 'not asked')).join(' / '));

    // The review list pages of the product page: thirty per window (the default), then 429.
    // Sequential requests (the counter is not atomic); a burst that did not fit into one window
    // is repeated with a budget of ten, which proves the same rule.
    const reviewProductHtml = (await get(u('/joust-duffle-bag.html'))).text;
    const reviewProductId = (reviewProductHtml.match(/name="product" value="(\d+)"/) || [])[1];
    const reviewBurst = async (limit) => {
        configSet('hyperion/security/review_list_limit', String(limit)); flush();
        await sleep(10000 - (Date.now() % 10000) + 150);
        const startWindow = Math.floor(Date.now() / 10000);
        const statuses = [];
        let limited = null;
        let firstAnswer = null;
        for (let i = 0; i <= limit; i++) {
            const r = await get(`/hyperion/review_product/listajax?product_id=${reviewProductId}&p=2`);
            statuses.push(r.status);
            if (i === 0) firstAnswer = r;
            if (r.status === 429 && !limited) limited = r;
        }
        return { limit, statuses, limited, firstAnswer, oneWindow: Math.floor(Date.now() / 10000) === startWindow };
    };
    if (!reviewProductId) {
        check('rate limiter: the review list route serves its budget of a window privately and answers 429 on the next request', false, 'no product id on /joust-duffle-bag.html');
    } else {
        let burst = await reviewBurst(30);
        if (!burst.oneWindow) burst = await reviewBurst(10);
        const { limit, statuses, limited, firstAnswer } = burst;
        check('rate limiter: the review list route serves its budget of a window privately and answers 429 on the next request',
            burst.oneWindow && statuses.slice(0, limit).every((st) => st === 200) && statuses[limit] === 429
            && /private/.test(firstAnswer?.headers['cache-control'] || '') && /no-store/.test(firstAnswer?.headers['cache-control'] || ''),
            `limit ${limit}, one window ${burst.oneWindow}: ${statuses.join(',')}`);
        check('rate limiter: the review list 429 carries Retry-After 10, private no-store, noindex and the plain text body',
            plain429(limited) && /private/.test(limited.headers['cache-control'] || '') && /no-store/.test(limited.headers['cache-control'] || '')
            && /noindex/.test(limited.headers['x-robots-tag'] || ''),
            limited ? JSON.stringify({ retry: limited.headers['retry-after'], cc: limited.headers['cache-control'], robots: limited.headers['x-robots-tag'], type: limited.headers['content-type'] }) : 'no 429');
        await sleep(10000 - (Date.now() % 10000) + 150);
        const reviewAfter = await get(`/hyperion/review_product/listajax?product_id=${reviewProductId}&p=2`);
        check('rate limiter: the review list answers again in the next window', reviewAfter.status === 200, String(reviewAfter.status));
    }
    await sleep(10000 - (Date.now() % 10000) + 150);
    const filterStatuses = [];
    for (let i = 0; i < 9; i++) {
        filterStatuses.push((await get(`/hyperion/category/filter?id=${categoryId}&color=${color}&p=${i + 2}&product_list_limit=${12 + i}`)).status);
    }
    check('rate limiter: the layered navigation fragment has its own budget', filterStatuses.filter((s) => s === 429).length >= 3 && filterStatuses.slice(0, 5).every((s) => s === 200), filterStatuses.join(','));
    // The search popularity request: a budget of three per window; a repeat the dedupe answers counts as well.
    if (!popLog.ctx || !popLog.formKey) {
        check('rate limiter: the search popularity request answers 429 with Retry-After 10 above its budget', false, 'the popularity checks did not prepare a context and a form key');
    } else {
        configSet('hyperion/security/search_log_limit', '3'); flush();
        await sleep(10000 - (Date.now() % 10000) + 150);
        const logStatuses = [];
        let logLimited = null;
        for (let i = 0; i < 6; i++) {
            const r = await popLog.ctx.request.post(popLog.url || `${base}/hyperion/search/log/`, { multipart: { q: POP_WORD, form_key: popLog.formKey }, headers: { 'X-Magento-Debug': '1' }, maxRedirects: 0 });
            logStatuses.push(r.status());
            if (r.status() === 429 && !logLimited) logLimited = { headers: r.headers(), text: await r.text() };
        }
        check('rate limiter: the search popularity request answers 429 with Retry-After 10 above its budget',
            logStatuses.slice(0, 3).every((st) => st === 204) && logStatuses.slice(3).filter((st) => st === 429).length >= 2 && logLimited?.headers['retry-after'] === '10',
            `${logStatuses.join(',')}${logLimited ? `; ${logLimited.headers['content-type']}, "${logLimited.text.trim().slice(0, 40)}"` : ''}`);
    }
    await sleep(100);
    check('no page errors / HTTP 5xx', problems.length === 0, problems.slice(0, 4).join(' | '));
} finally {
    undoAll();
    await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed: failed.map((f) => f.name) }, null, 2));
process.exit(failed.length ? 1 : 0);
