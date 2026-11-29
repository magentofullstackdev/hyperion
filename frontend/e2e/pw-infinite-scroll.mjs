// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the infinite loading of the listings: the three
// configuration modes on a category and on the search results, the Load more
// button (appended page, status line, focus, the address replaced with the
// public URL of the page added, last page), Load previous on a listing opened
// after page 1 (the link, the prepended page, the range status, the position
// of the visible products, the focus after a keyboard activation), the
// automatic mode and its cap (counted from the page the listing was opened
// at), the category attribute override in both
// directions, the append and prepend fragments and their history headers, a
// filter change after appends, the canonical tag, a logged in customer (the
// caller clears the customer_login reCAPTCHA type for the run, see
// docs/development.md). Configuration and attribute values are restored.
// node e2e/pw-infinite-scroll.mjs <baseUrl> <slotDir> [shotsDir]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeUrl, resolveUrlSuffix } from './lib/url-suffix.mjs';
import { makeConfigSnapshot } from './lib/config-snapshot.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> <slotDir> [shotsDir]');
    process.exit(2);
}
const u = makeUrl(await resolveUrlSuffix(base));
const slotDir = path.resolve(process.argv[3] || '.');
const shots = process.argv[4] ? path.resolve(process.argv[4]) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'infinite-scroll-fixture.php');

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 260) : ''}`);
};
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8' });
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const ban = () => { try { compose('varnish', "varnishadm ban 'req.url ~ .' >/dev/null"); } catch { /* no varnish */ } };
const flush = () => { magento('cache:clean config full_page block_html >/dev/null'); ban(); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { configSnapshot, restoreConfig } = makeConfigSnapshot((query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`));
// The settings the run switches, as stored before it: a setting that only had its config.xml default gets no row at the end.
const CANONICAL = 'catalog/seo/category_canonical_tag';
const SETTING_PATHS = ['hyperion/catalog/infinite_scroll', 'hyperion/catalog/infinite_scroll_auto_pages', CANONICAL];
const original = SETTING_PATHS.map((configPath) => [configPath, configSnapshot(configPath)]);
const restoreMode = () => {
    for (const [configPath, snapshot] of original) restoreConfig(configPath, snapshot);
    flush();
};
const setMode = (mode, cap) => {
    magento(`config:set hyperion/catalog/infinite_scroll ${mode} >/dev/null`);
    if (cap !== undefined) magento(`config:set hyperion/catalog/infinite_scroll_auto_pages ${cap} >/dev/null`);
    flush();
};
const fixture = (action, urlKey, mode = '') => JSON.parse(compose('php-fpm', `php /tmp/infinite-scroll-fixture.php /var/www/html ${action} ${urlKey} ${mode}`, 'www-data').trim().split('\n').pop());
const get = async (ctx, p) => {
    for (let i = 0; i < 4; i++) {
        const r = await ctx.request.get(base + p, { maxRedirects: 0 });
        if (r.status() < 500) return { status: r.status(), headers: r.headers(), text: await r.text() };
        await sleep(2500);
    }
    return { status: 599, headers: {}, text: '' };
};
const WOMEN = u('/women/tops-women.html');
const MEN = u('/men/tops-men.html');
const TILES = '#hyperion-product-grid [data-hyperion-tiles] > li';
const FOOT = '[data-hyperion-load-more]';
const BUTTON = '[data-hyperion-load-more-button]';
const PREVIOUS = '#hyperion-load-previous';
const PREVIOUS_BUTTON = '[data-hyperion-load-previous-button]';
const FRAGMENT = /\/hyperion\/(category\/filter|catalog\/search)/;
const hasPager = (html) => /data-hyperion-limiter|aria-label="Next page"|aria-current="page"/.test(html);
const foot = (html) => (html.match(/<div id="hyperion-load-more"[\s\S]*?<\/div>/) || [''])[0];
// The element, not the attribute name: the inline critical sheet of the listing carries the
// `[data-hyperion-load-more]` rules on every category page.
const hasFoot = (html) => /<div id="hyperion-load-more"/.test(html);
// A tile is `<li class="flex">`, with the deferred-rendering marker from the ninth of a page on.
const tileCount = (html) => (html.match(/<li class="flex"(?: data-hyperion-tile-deferred)?>/g) || []).length;
// The history headers of a listing answer, as htmx reads them.
const historyHeaders = (headers) => ({ push: headers['hx-push-url'] ?? null, replace: headers['hx-replace-url'] ?? null });

execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', FIXTURE, 'php-fpm:/tmp/infinite-scroll-fixture.php']);
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));
page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 80)}`); });
/** Resolves once htmx has finished the swap the answer started (no element is requesting, swapping or settling) and two frames ran. */
const swapSettled = async (p) => {
    await p.waitForFunction(() => !document.querySelector('.htmx-request, .htmx-swapping, .htmx-settling'), null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
const tiles = () => page.locator(TILES).count();
const status = async () => (await page.locator(`${FOOT} [data-hyperion-load-more-status]`).textContent().catch(() => '') || '').replace(/\s+/g, ' ').trim();
const footMode = () => page.getAttribute(FOOT, 'data-hyperion-load-more-mode').catch(() => null);
const waitTiles = (n) => page.waitForFunction(([sel, min]) => document.querySelectorAll(sel).length >= min, [TILES, n], { timeout: 20000 });
const historyLength = () => page.evaluate(() => history.length);
const searchParam = (url, name) => new URL(url, base).searchParams.get(name);
const pathOf = (url) => new URL(url, base).pathname;
/** Clicks a control that issues a listing fragment request; resolves with the answer once its swap has settled. */
const swapBy = async (action, urlPattern = FRAGMENT) => {
    const [response] = await Promise.all([page.waitForResponse((r) => urlPattern.test(r.url()), { timeout: 20000 }), action()]);
    await swapSettled(page);
    return response;
};
/** The Load previous block as the page shows it. */
const previousBlock = () => page.evaluate(([previousSel, buttonSel, tilesSel]) => {
    const block = document.querySelector(previousSel);
    const list = document.querySelector(tilesSel.replace(/ > li$/, ''));
    const link = block?.querySelector(buttonSel);
    return {
        exists: !!block,
        hidden: block ? block.hidden : null,
        noLink: block ? !link : null,
        beforeTiles: !!block && !!list && block.nextElementSibling === list,
        href: link?.getAttribute('href') || '',
        hxGet: link?.getAttribute('hx-get') || '',
        trigger: link?.getAttribute('hx-trigger') || '',
        swap: link?.getAttribute('hx-swap') || '',
    };
}, [PREVIOUS, PREVIOUS_BUTTON, TILES]);
/** The first tile inside the viewport: its product id and its top edge. */
const firstVisibleTile = () => page.evaluate(() => {
    const tile = [...document.querySelectorAll('#hyperion-product-grid [data-hyperion-tile]')]
        .find((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; });
    return tile ? { id: tile.getAttribute('data-product-id'), top: tile.getBoundingClientRect().top } : null;
});
const tileTop = (id) => page.evaluate((productId) => document.querySelector(`#hyperion-product-grid [data-hyperion-tile][data-product-id="${productId}"]`)?.getBoundingClientRect().top ?? null, id);
/** The foot of the grid: the attributes the cap of the automatic mode reads, and the trigger of its link. */
const footFacts = () => page.evaluate(([footSel, buttonSel]) => {
    const foot = document.querySelector(footSel);
    return {
        mode: foot?.getAttribute('data-hyperion-load-more-mode') ?? null,
        autoPages: foot?.getAttribute('data-hyperion-load-more-auto-pages') ?? null,
        first: foot?.getAttribute('data-hyperion-load-more-first') ?? null,
        page: foot?.getAttribute('data-hyperion-load-more-page') ?? null,
        trigger: foot?.querySelector(buttonSel)?.getAttribute('hx-trigger') ?? null,
    };
}, [FOOT, BUTTON]);
/**
 * Scrolls to the end of the listing until `expected` tiles are in or nothing more loads by itself; then waits 1.5 s
 * at the end. Returns the pages the automatic loads asked for, the tiles and the foot.
 */
const autoAppends = async (expected) => {
    const pages = [];
    const onAppend = (r) => { if (/[?&]append=1(&|$)/.test(r.url())) pages.push(new URL(r.url()).searchParams.get('p')); };
    page.on('request', onAppend);
    try {
        for (let round = 0; round < 6 && (await tiles()) < expected; round++) {
            const count = await tiles();
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            await page.waitForFunction(([sel, n]) => document.querySelectorAll(sel).length > n, [TILES, count], { timeout: 8000 }).catch(() => {});
            await swapSettled(page);
        }
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await sleep(1500);
    } finally {
        page.off('request', onAppend);
    }
    return { pages, tiles: await tiles(), foot: await footFacts() };
};
const firstTileId = () => page.getAttribute('#hyperion-product-grid [data-hyperion-tile]', 'data-product-id').catch(() => null);
const canonical = () => page.getAttribute('link[rel="canonical"]', 'href').catch(() => null);
const login = async () => {
    await page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
    await page.fill('input[name="login[username]"]', 'roni_cost@example.com');
    await page.fill('input[name="login[password]"]', 'roni_cost3@example.com');
    await Promise.all([page.waitForURL(/customer\/account\/?/, { timeout: 20000 }), page.click('form[action*="loginPost"] button[type="submit"]')]);
    return /customer\/account/.test(page.url());
};
/**
 * Landing on page 3, Load previous twice (shared by the guest and the customer passes): returns what a check needs.
 */
const loadPreviousTwice = async () => {
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    const landed = { tiles: await tiles(), status: await status(), url: page.url() };
    const visible = await firstVisibleTile();
    const lengthBefore = await historyLength();
    const response = await swapBy(() => page.click(PREVIOUS_BUTTON), /append=prev/);
    const first = {
        headers: historyHeaders(response.headers()), statusCode: response.status(), request: response.url(),
        tiles: await tiles(), status: await status(), url: page.url(), length: await historyLength(),
        moved: visible ? Math.abs(((await tileTop(visible.id)) ?? Infinity) - visible.top) : Infinity,
        block: await previousBlock(), firstTile: await firstTileId(),
    };
    await swapBy(() => page.click(PREVIOUS_BUTTON), /append=prev/);
    const second = { tiles: await tiles(), status: await status(), block: await previousBlock(), url: page.url() };
    return { landed, first, second, lengthBefore };
};

// Puts the install back once: from the `finally` below, on a signal and on an error nobody caught.
let restored = false;
const restoreInstall = () => {
    if (restored) return;
    restored = true;
    try { fixture('remove', 'tops-women'); fixture('remove', 'tops-men'); } catch (e) { console.error(`RESTORE FAILED: category attribute: ${String(e?.message ?? e).split('\n')[0]}`); }
    try { restoreMode(); } catch (e) { console.error(`RESTORE FAILED: settings: ${String(e?.message ?? e).split('\n')[0]}`); }
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => { console.error(`\n${signal}: restoring the install`); restoreInstall(); process.exit(130); });
}
for (const event of ['uncaughtException', 'unhandledRejection']) {
    process.on(event, (error) => { console.error(`\n${event}: ${String(error?.stack ?? error).slice(0, 800)}\nrestoring the install`); restoreInstall(); process.exit(1); });
}
try {
    fixture('remove', 'tops-women'); fixture('remove', 'tops-men');

    // ---- disabled: the pager
    setMode('disabled', 3);
    let html = (await get(ctx, WOMEN)).text;
    check('disabled: the category keeps the pager and has no Load more', hasPager(html) && !hasFoot(html));
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    check('disabled: landing on page 3 of the pager shows no Load previous link', (await page.locator(PREVIOUS).count()) === 0 && (await page.locator('nav[aria-label="Pagination"] [aria-current="page"]').count()) >= 1,
        `${await page.locator(PREVIOUS).count()} previous block(s)`);

    // ---- button mode
    setMode('button');
    html = (await get(ctx, WOMEN)).text;
    const f = foot(html);
    check('button: the grid ends with the status and a Load more link to page 2 (no pager)', /Showing 12 of 50 products/.test(f) && /href="[^"]*\?p=2"/.test(f) && /data-hyperion-load-more-mode="button"/.test(f) && /hx-trigger="click"/.test(f) && /append=1/.test(f) && !hasPager(html), f.replace(/\s+/g, ' ').slice(0, 200));
    check('button: page 1 has no Load previous block', !/id="hyperion-load-previous"/.test(html));
    const categoryId = (html.match(/hyperion\/category\/filter\/?\?id=(\d+)/) || [])[1];
    const append = await get(ctx, '/hyperion/category/filter?id=' + categoryId + '&p=2&append=1&bogus=1');
    const appendHistory = historyHeaders(append.headers);
    check('button: the append fragment answers the tiles of the page and the foot out of band, no grid wrapper', append.status === 200 && /^\s*<li/.test(append.text) && /hx-swap-oob="true"/.test(append.text) && !/data-hyperion-product-grid/.test(append.text) && /Showing 24 of 50 products/.test(append.text) && tileCount(append.text) === 12, `${append.status}, ${tileCount(append.text)} tiles`);
    check('button: the append fragment replaces the history entry with the public URL of page 2 and pushes none',
        appendHistory.push === null && !!appendHistory.replace && pathOf(appendHistory.replace) === WOMEN && searchParam(appendHistory.replace, 'p') === '2' && searchParam(appendHistory.replace, 'append') === null,
        JSON.stringify(appendHistory));
    const prepend = await get(ctx, '/hyperion/category/filter?id=' + categoryId + '&p=2&append=prev');
    const prependHistory = historyHeaders(prepend.headers);
    check('button: the prepend fragment answers the tiles of the page and the Load previous block out of band, without the foot or a grid wrapper',
        prepend.status === 200 && /^\s*<li/.test(prepend.text) && /<div id="hyperion-load-previous"[^>]*hx-swap-oob="true"/.test(prepend.text.replace(/\s+/g, ' '))
        && !/id="hyperion-load-more"/.test(prepend.text) && !/data-hyperion-product-grid/.test(prepend.text) && tileCount(prepend.text) === 12,
        `${prepend.status}, ${tileCount(prepend.text)} tiles`);
    check('button: the prepend fragment carries no history header', prependHistory.push === null && prependHistory.replace === null, JSON.stringify(prependHistory));

    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    const before = await tiles();
    const lengthBeforeAppend = await historyLength();
    await page.focus(BUTTON);
    const appendResponse = await swapBy(() => page.keyboard.press('Enter'), /append=1/);
    await waitTiles(24);
    const focused = await page.evaluate(() => document.activeElement?.matches('[data-hyperion-load-more-button]') || false);
    const answered = historyHeaders(appendResponse.headers());
    check('button: Load more appends page 2 under the tiles, updates the status and keeps the focus on the new link',
        before === 12 && (await tiles()) === 24 && /Showing 24 of 50 products/.test(await status()) && focused, `${before} -> ${await tiles()}, focus ${focused}`);
    check('button: after Load more the address is replaced with the public URL of page 2 (no new history entry)',
        pathOf(page.url()) === WOMEN && searchParam(page.url(), 'p') === '2' && searchParam(page.url(), 'append') === null && (await historyLength()) === lengthBeforeAppend
        && answered.push === null && !!answered.replace && new URL(answered.replace, base).href === page.url(),
        `${page.url().replace(base, '')}, history ${lengthBeforeAppend} -> ${await historyLength()}, ${JSON.stringify(answered)}`);
    if (shots) await page.screenshot({ path: path.join(shots, 'infinite_button.png'), fullPage: false });
    await page.reload({ waitUntil: 'networkidle' });
    check('button: a reload after Load more opens page 2 with Load previous and the range status',
        (await tiles()) === 12 && (await previousBlock()).exists && /Showing 13 to 24 of 50 products/.test(await status()), `${await tiles()} tiles, "${await status()}"`);

    await page.goto(`${base}${WOMEN}?p=5`, { waitUntil: 'networkidle' });
    check('button: the last page names its range and has no Load more link', /Showing 49 to 50 of 50 products/.test(await status()) && (await page.locator(BUTTON).count()) === 0, await status());

    // ---- button mode: Load previous from page 3
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    const landedBlock = await previousBlock();
    check('previous: page 3 has the Load previous link right above the tiles, to the public page 2, prepending page 2 on a click only',
        landedBlock.exists && landedBlock.beforeTiles && pathOf(landedBlock.href) === WOMEN && searchParam(landedBlock.href, 'p') === '2'
        && /[?&]append=prev(&|$)/.test(landedBlock.hxGet) && /[?&]p=2(&|$)/.test(landedBlock.hxGet) && landedBlock.trigger === 'click' && landedBlock.swap === 'afterbegin',
        JSON.stringify(landedBlock));
    check('previous: landing on page 3 shows its twelve products and the range status', (await tiles()) === 12 && /Showing 25 to 36 of 50 products/.test(await status()), `${await tiles()} tiles, "${await status()}"`);
    const guestPrevious = await loadPreviousTwice();
    check('previous: Load previous prepends page 2, answers no history header and leaves the address on page 3',
        guestPrevious.first.statusCode === 200 && guestPrevious.first.tiles === 24 && guestPrevious.first.headers.push === null && guestPrevious.first.headers.replace === null
        && guestPrevious.first.url === guestPrevious.landed.url && guestPrevious.first.length === guestPrevious.lengthBefore,
        `${guestPrevious.first.tiles} tiles, ${JSON.stringify(guestPrevious.first.headers)}, ${guestPrevious.first.url.replace(base, '')}`);
    check('previous: the products in view keep their position (2 px) while page 2 is inserted above them', guestPrevious.first.moved <= 2, `moved ${guestPrevious.first.moved} px`);
    check('previous: after the first Load previous the status names products 13 to 36 and the link goes to page 1 (no page parameter)',
        /Showing 13 to 36 of 50 products/.test(guestPrevious.first.status) && guestPrevious.first.block.exists && pathOf(guestPrevious.first.block.href) === WOMEN
        && searchParam(guestPrevious.first.block.href, 'p') === null && /[?&]append=prev(&|$)/.test(guestPrevious.first.block.hxGet),
        `"${guestPrevious.first.status}", ${guestPrevious.first.block.href.replace(base, '')}`);
    check('previous: once page 1 is in, the block is hidden without a link and the status counts from the start',
        guestPrevious.second.tiles === 36 && guestPrevious.second.block.exists && guestPrevious.second.block.hidden === true && guestPrevious.second.block.noLink === true
        && /Showing 36 of 50 products/.test(guestPrevious.second.status) && guestPrevious.second.url === guestPrevious.landed.url,
        `${guestPrevious.second.tiles} tiles, ${JSON.stringify(guestPrevious.second.block)}, "${guestPrevious.second.status}"`);

    // Keyboard: the focus follows the link that took the activated one's place.
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    await page.focus(PREVIOUS_BUTTON);
    await swapBy(() => page.keyboard.press('Enter'), /append=prev/);
    const keyboardFocus = await page.evaluate((sel) => {
        const el = document.activeElement;
        const r = el?.getBoundingClientRect();
        return { onLink: !!el?.matches(sel), inView: !!r && r.top >= 0 && r.bottom <= innerHeight };
    }, PREVIOUS_BUTTON);
    check('previous: after a keyboard activation the focus is on the new Load previous link, in view', keyboardFocus.onLink && keyboardFocus.inView, JSON.stringify(keyboardFocus));

    // Load more from page 3: the next page goes in, the status names the range from the first byte.
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
        window.__hyperionStatusTexts = [];
        new MutationObserver(() => {
            const text = (document.querySelector('[data-hyperion-load-more-status]')?.textContent || '').replace(/\s+/g, ' ').trim();
            window.__hyperionStatusTexts.push(text);
        }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    const lengthAtThree = await historyLength();
    const blockAtThree = await previousBlock();
    await swapBy(() => page.click(BUTTON), /append=1/);
    const seen = await page.evaluate(() => window.__hyperionStatusTexts);
    check('previous: Load more from page 3 replaces the address with page 4 (no new history entry) and leaves the Load previous block alone',
        searchParam(page.url(), 'p') === '4' && (await historyLength()) === lengthAtThree && (await tiles()) === 24
        && JSON.stringify(await previousBlock()) === JSON.stringify(blockAtThree), `${page.url().replace(base, '')}, ${await tiles()} tiles`);
    check('previous: the status after that Load more names products 25 to 48 and never showed the count from the start',
        /Showing 25 to 48 of 50 products/.test(await status()) && !seen.some((t) => /Showing 48 of 50 products/.test(t)), `"${await status()}", seen ${JSON.stringify([...new Set(seen)]).slice(0, 160)}`);

    // A filter after appends starts the listing again at page 1.
    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    await swapBy(() => page.click(BUTTON), /append=1/);
    const option = await page.evaluate(() => {
        const details = document.querySelector('#hyperion-layered-nav details[data-hyperion-filter]');
        const link = details?.querySelector('a[hx-get]');
        if (!details || !link) return null;
        details.open = true;
        return { name: details.getAttribute('data-hyperion-filter'), value: new URL(link.href).searchParams.get(details.getAttribute('data-hyperion-filter')) };
    });
    if (!option) {
        check('filter after appends: the category offers a layered filter', false);
    } else {
        await swapBy(() => page.click(`#hyperion-layered-nav details[data-hyperion-filter="${option.name}"] a[hx-get]`));
        const filtered = { url: page.url(), tiles: await tiles(), previous: await previousBlock(), status: await status() };
        check('filter after appends: the filtered listing starts at page 1, without Load previous and with the status counted from the start',
            searchParam(filtered.url, option.name) === option.value && searchParam(filtered.url, 'p') === null && filtered.tiles > 0 && filtered.tiles <= 12
            && !filtered.previous.exists && !/ to /.test(filtered.status), `${filtered.url.replace(base, '')}, ${filtered.tiles} tiles, previous ${filtered.previous.exists}, "${filtered.status}"`);
    }

    // The canonical tag is the category's own URL and does not follow the pages appended or prepended
    // (the tag is switched on for the check, it is off by default). Page 1 may be named with or without
    // `p=1`: the comparison is on the URL without that parameter.
    magento(`config:set ${CANONICAL} 1 >/dev/null`);
    flush();
    const ownUrl = (href) => {
        if (!href) return null;
        const url = new URL(href, base);
        if (url.searchParams.get('p') === '1') url.searchParams.delete('p');
        return url.href;
    };
    const isCategoryUrl = (href) => {
        if (!href) return false;
        const url = new URL(href, base);
        return url.pathname === WOMEN && [...url.searchParams.keys()].every((k) => k === 'p' && url.searchParams.get(k) === '1');
    };
    await page.goto(`${base}${WOMEN}?p=1`, { waitUntil: 'networkidle' });
    const canonicalPageOne = await canonical();
    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    const canonicalLanding = await canonical();
    await swapBy(() => page.click(BUTTON), /append=1/);
    await swapBy(() => page.click(BUTTON), /append=1/);
    const canonicalAfter = await canonical();
    check('canonical: the tag is the category URL without toolbar or page parameters, the same at ?p=1, and two appends leave it as it was',
        isCategoryUrl(canonicalLanding) && ownUrl(canonicalPageOne) === ownUrl(canonicalLanding) && canonicalAfter === canonicalLanding && searchParam(page.url(), 'p') === '3',
        `?p=1 ${canonicalPageOne} / landing ${canonicalLanding} / after ${canonicalAfter}, ${page.url().replace(base, '')}`);
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    const canonicalPageThree = await canonical();
    await swapBy(() => page.click(PREVIOUS_BUTTON), /append=prev/);
    check('canonical: Load previous leaves the tag of the page as it was', !!canonicalPageThree && (await canonical()) === canonicalPageThree, `${canonicalPageThree} / ${await canonical()}`);

    // ---- automatic mode with a cap of 1
    setMode('scroll', 1);
    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    const trigger = await page.getAttribute(BUTTON, 'hx-trigger');
    check('scroll: the link triggers on intersect while the cap allows it', (await footMode()) === 'scroll' && /intersect/.test(trigger || ''), trigger);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitTiles(24);
    await sleep(600);
    check('scroll: reaching the end loads page 2 automatically; past the cap the button takes over', (await tiles()) === 24 && (await footMode()) === 'button' && !/intersect/.test((await page.getAttribute(BUTTON, 'hx-trigger')) || ''), `${await tiles()} tiles, foot ${await footMode()}`);
    // The cap counts from the page the listing was opened at: landing on page 3 with a cap of 1, page 4 loads by
    // itself and page 5 waits for the button.
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    const landedFoot = await footFacts();
    check('scroll: landing on page 3 the foot names page 3 as the first page of the grid and the link still triggers on intersect',
        landedFoot.first === '3' && landedFoot.page === '3' && landedFoot.autoPages === '1' && landedFoot.mode === 'scroll' && /intersect/.test(landedFoot.trigger), JSON.stringify(landedFoot));
    const fromThree = await autoAppends(24);
    check('scroll: from page 3 with a cap of 1 page 4 loads by itself, then the button takes over and page 5 is not requested',
        fromThree.tiles === 24 && fromThree.pages.join() === '4' && fromThree.foot.first === '3' && fromThree.foot.page === '4' && fromThree.foot.mode === 'button' && fromThree.foot.trigger === 'click',
        JSON.stringify(fromThree));
    setMode('scroll', 2);
    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    const fromOne = await autoAppends(36);
    check('scroll: from page 1 with a cap of 2 pages 2 and 3 load by themselves, then the button takes over',
        fromOne.tiles === 36 && fromOne.pages.join() === '2,3' && fromOne.foot.first === '1' && fromOne.foot.page === '3' && fromOne.foot.mode === 'button' && fromOne.foot.trigger === 'click',
        JSON.stringify(fromOne));
    setMode('scroll', 1);
    const prependRequests = [];
    const onPrepend = (r) => { if (/append=prev/.test(r.url())) prependRequests.push(r.url()); };
    page.on('request', onPrepend);
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    await page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), PREVIOUS_BUTTON);
    await sleep(1500);
    page.off('request', onPrepend);
    const scrollBlock = await previousBlock();
    check('scroll: the Load previous link reacts to a click only, also in view in the automatic mode', scrollBlock.exists && scrollBlock.trigger === 'click' && prependRequests.length === 0, `${scrollBlock.trigger}, ${prependRequests.length} prepend request(s)`);
    setMode('scroll', 0);
    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitTiles(24);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await waitTiles(36);
    check('scroll: without a cap every page loads automatically', (await tiles()) >= 36 && (await footMode()) === 'scroll', `${await tiles()} tiles`);

    // ---- category override, both directions
    fixture('apply', 'tops-women', 'disabled'); flush();
    const womenHtml = (await get(ctx, WOMEN)).text; const menHtml = (await get(ctx, MEN)).text;
    check('override: a category set to Disabled keeps the pager while the configuration is Automatic (other categories load automatically)', hasPager(womenHtml) && !hasFoot(womenHtml) && /data-hyperion-load-more-mode="scroll"/.test(menHtml));
    setMode('disabled'); fixture('apply', 'tops-women', 'button'); flush();
    const womenHtml2 = (await get(ctx, WOMEN)).text; const menHtml2 = (await get(ctx, MEN)).text;
    check('override: a category set to Load more button gets the button while the configuration is Disabled (other categories keep the pager)', /data-hyperion-load-more-mode="button"/.test(womenHtml2) && !hasPager(womenHtml2) && hasPager(menHtml2) && !hasFoot(menHtml2));
    fixture('remove', 'tops-women'); flush();

    // ---- search results follow the configuration
    setMode('button');
    const searchHtml = (await get(ctx, '/catalogsearch/result/?q=jacket')).text;
    const total = Number((searchHtml.match(/Showing 12 of (\d+) products/) || [])[1] || 0);
    check('search: the results page ends with Load more against the search fragment, and the sort select swaps the grid through it', total > 12 && /data-hyperion-load-more-mode="button"/.test(searchHtml) && /hx-get="[^"]*hyperion\/catalog\/search[^"]*append=1"/.test(searchHtml) && /select[^>]*name="product_list_order"[^>]*hx-get="[^"]*hyperion\/catalog\/search/.test(searchHtml.replace(/\n/g, ' ')), `${total} products`);
    await page.goto(base + '/catalogsearch/result/?q=jacket', { waitUntil: 'networkidle' });
    await page.click(BUTTON);
    await waitTiles(Math.min(24, total));
    await sleep(600);
    check('search: Load more appends page 2 of the results and the address names page 2 of the search', (await tiles()) === Math.min(24, total)
        && (total <= 24 ? new RegExp(`You have seen all ${total} products`).test(await status()) : /Showing 24 of/.test(await status()))
        && searchParam(page.url(), 'q') === 'jacket' && searchParam(page.url(), 'p') === '2' && pathOf(page.url()) === '/catalogsearch/result/', `${await tiles()} tiles, ${await status()}, ${page.url().replace(base, '')}`);
    await page.goto(base + '/catalogsearch/result/?q=jacket&p=2', { waitUntil: 'networkidle' });
    const searchBlock = await previousBlock();
    const pageTwoTiles = await tiles();
    if (searchBlock.exists) await swapBy(() => page.click(PREVIOUS_BUTTON), /append=prev/);
    const afterSearchPrevious = { tiles: await tiles(), block: await previousBlock(), url: page.url() };
    check('search: page 2 of the results has Load previous against the search fragment; it prepends page 1 and the block is hidden',
        searchBlock.exists && /hyperion\/catalog\/search/.test(searchBlock.hxGet) && /[?&]append=prev(&|$)/.test(searchBlock.hxGet)
        && afterSearchPrevious.tiles === pageTwoTiles + 12 && afterSearchPrevious.block.hidden === true && searchParam(afterSearchPrevious.url, 'p') === '2',
        `${JSON.stringify(searchBlock).slice(0, 120)}, ${pageTwoTiles} -> ${afterSearchPrevious.tiles} tiles`);

    // ---- a logged in customer
    check('customer: login', await login(), page.url().replace(base, ''));
    await page.goto(base + WOMEN, { waitUntil: 'networkidle' });
    const customerLength = await historyLength();
    await page.click(BUTTON);
    await waitTiles(24);
    await sleep(400);
    check('customer: Load more works for a logged in customer and replaces the address with page 2', (await tiles()) === 24 && /Showing 24 of 50 products/.test(await status())
        && (await page.locator('#hyperion-account-menu a, #hyperion-account-menu button').count()) > 0 && searchParam(page.url(), 'p') === '2' && (await historyLength()) === customerLength,
        `${await tiles()} tiles, ${page.url().replace(base, '')}`);
    const customerPrevious = await loadPreviousTwice();
    check('customer: Load previous from page 3 prepends page 2 and 1, the address stays on page 3',
        customerPrevious.first.tiles === 24 && customerPrevious.first.headers.push === null && customerPrevious.first.headers.replace === null
        && customerPrevious.second.tiles === 36 && customerPrevious.second.url === customerPrevious.landed.url && customerPrevious.first.moved <= 2,
        `${customerPrevious.first.tiles} -> ${customerPrevious.second.tiles} tiles, moved ${customerPrevious.first.moved} px, ${customerPrevious.second.url.replace(base, '')}`);
    setMode('scroll', 1);
    await page.goto(`${base}${WOMEN}?p=3`, { waitUntil: 'networkidle' });
    const customerCap = await autoAppends(24);
    check('customer: from page 3 with a cap of 1 page 4 loads by itself, then the button takes over and page 5 is not requested',
        customerCap.tiles === 24 && customerCap.pages.join() === '4' && customerCap.foot.first === '3' && customerCap.foot.page === '4' && customerCap.foot.mode === 'button' && customerCap.foot.trigger === 'click',
        JSON.stringify(customerCap));

    check('no page errors / HTTP 5xx', problems.length === 0, problems.slice(0, 3).join(' | '));
} catch (e) {
    check('script completed', false, e.message);
} finally {
    restoreInstall();
    await browser.close();
}
const failed = results.filter((r) => !r.ok).map((r) => r.name);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed }, null, 2));
process.exit(failed.length ? 1 : 0);
