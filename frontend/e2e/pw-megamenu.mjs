// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the Hyperion Mega Menu (storefront side): with no
// group the navigation is the category tree; the fixture
// (e2e/fixtures/megamenu-fixture.php) creates the `main_navigation` group
// (categories imported, a 12 column mega panel with a promo CMS block
// column, badges, a store view title override, a custom and an external
// link, an `empty` label with system links, a disabled item) and the check
// reads the ESI fragment and the pages: panel grid and columns, badges,
// override, links, hidden item, cache tags and Varnish purge on save,
// desktop hover panel, hover intent (a switch between root items waits for
// the delay, Escape closes the panel under the pointer), the current item
// marker, and the mobile drawer accordion with its "Shop all" rows in a
// browser (the category tree drawer too, before the fixture). The menu cache:
// the page prints the desktop menu and the drawer menu as two ESI fragments,
// the drawer fragment and its tags, another device refused, the drawer tree
// assembled at the edge and inline without ESI (read at the origin, with and
// without the Surrogate-Capability header), the tags of a category page
// (none of the menu under ESI, the menu's own inline), the live category
// name of an item without a title per store view, and the purge scope: a
// save of the product linked in the menu and a move in the builder turn the
// two fragments MISS and no cached page (guest, and roni_cost when the sign
// in works), a product outside the menu turns nothing MISS. The fixture is
// removed at the end.
// node e2e/pw-megamenu.mjs <baseUrl> <slotDir> [shotsDir]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { noEdge, ORIGIN, NO_EDGE_REASON } from './lib/edge-mode.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> ...');
    process.exit(2);
}
const slotDir = path.resolve(process.argv[3] || '.');
const shots = process.argv[4] ? path.resolve(process.argv[4]) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });
const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'megamenu-fixture.php');

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 260) : ''}`);
};
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8' });
const fixture = (action) => compose('php-fpm', `cd /var/www/html && php /tmp/megamenu-fixture.php /var/www/html ${action}`, 'www-data').trim();
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const ban = () => { try { compose('varnish', "varnishadm ban 'req.url ~ .' >/dev/null"); } catch { /* no varnish */ } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The backend answers 5xx for a moment after a flush: retry. X-Magento-Debug
// asks the VCL for the debug exchange: the cache verdict (x-magento-cache-debug)
// and x-magento-cache-control are stripped otherwise.
const get = async (ctx, p, headers = {}) => {
    for (let i = 0; i < 4; i++) {
        const r = await ctx.request.get(base + p, { headers: { 'X-Magento-Debug': '1', ...headers }, maxRedirects: 0 });
        if (r.status() < 500) return { status: r.status(), headers: r.headers(), text: await r.text() };
        await sleep(2500);
    }
    return { status: 599, headers: {}, text: '' };
};
const fragmentPath = '/hyperion/navigation/menu';
const sql = (q) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(q)} 2>/dev/null`).trim();
// A PHP statement list run in the admin area of the install (no single quote inside).
const phpAdmin = (code) => compose('php-fpm', `cd /var/www/html && php -d xdebug.mode=off -r 'require "app/bootstrap.php"; $om = \\Magento\\Framework\\App\\Bootstrap::create("/var/www/html", $_SERVER)->getObjectManager(); $om->get(\\Magento\\Framework\\App\\State::class)->setAreaCode("adminhtml"); ${code}'`, 'www-data');
// The answer of the origin (the web container behind Varnish), the only place where X-Magento-Tags is readable.
// With `esi` the request carries the capability header Varnish adds, so the page prints its fragments as
// <esi:include>; without it the origin renders them inline.
const origin = async (p, esi) => {
    for (let i = 0; i < 4; i++) {
        const raw = execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', 'php-fpm', 'curl', '-s', '-i',
            '-H', `Host: ${new URL(base).host}`, '-H', 'X-Forwarded-Proto: https', '-H', 'X-Magento-Debug: 1',
            ...(esi ? ['-H', 'Surrogate-Capability: varnish=ESI/1.0'] : []), `${ORIGIN}${p}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
        const cut = raw.indexOf('\r\n\r\n');
        const lines = (cut < 0 ? raw : raw.slice(0, cut)).split('\r\n');
        const headers = {};
        for (const line of lines.slice(1)) {
            const colon = line.indexOf(':');
            if (colon > 0) headers[line.slice(0, colon).trim().toLowerCase()] = line.slice(colon + 1).trim();
        }
        const status = Number((lines[0] || '').split(' ')[1] || 0);
        if (status < 500 || i === 3) {
            const tagValue = headers['x-magento-tags'] || '';
            return { status, headers, tags: tagValue.split(',').filter(Boolean), tagBytes: Buffer.byteLength(tagValue), body: cut < 0 ? '' : raw.slice(cut + 4) };
        }
        await sleep(2500);
    }
    return { status: 599, headers: {}, tags: [], tagBytes: 0, body: '' };
};
// Undo steps of what the run changes besides the fixture group (the store view name of a category).
const runUndo = [];
const undoRun = () => {
    while (runUndo.length) {
        const [label, undo] = runUndo.pop();
        try { undo(); } catch (e) { console.error(`UNDO FAILED: ${label}: ${String(e?.message ?? e).split('\n')[0]}`); }
    }
};

// The fixture group is removed by the `finally` of the run, and also when a signal, an uncaught exception or an
// unhandled rejection ends the run (the `finally` does not run then).
let cleaned = false;
const cleanUp = () => {
    if (cleaned) return;
    cleaned = true;
    for (const [label, step] of [
        ['entities of the run restored', () => undoRun()],
        ['fixture group removed', () => fixture('remove')],
        ['fixture file removed', () => compose('php-fpm', 'rm -f /tmp/megamenu-fixture.php')],
        ['caches cleaned', () => { magento('cache:clean block_html full_page >/dev/null'); ban(); }],
    ]) {
        try { step(); } catch (e) { console.error(`UNDO FAILED: ${label}: ${String(e?.message ?? e).split('\n')[0]}`); }
    }
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { console.error(`\n${signal}: removing the fixture`); cleanUp(); process.exit(130); });
for (const event of ['uncaughtException', 'unhandledRejection']) {
    process.on(event, (error) => { console.error(`\n${event}: ${String(error?.stack ?? error).slice(0, 600)}\nremoving the fixture`); cleanUp(); process.exit(1); });
}
execFileSync('docker', ['compose', '--project-directory', slotDir, 'cp', FIXTURE, 'php-fpm:/tmp/megamenu-fixture.php']);
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 120)}`));
page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 80)}`); });
let summary;
try {
    // ---- no group: the category tree
    fixture('remove');
    magento('cache:clean block_html full_page >/dev/null'); ban(); await sleep(2000);
    const plain = await get(ctx, fragmentPath);
    // A group of the install's own (not the fixture) may already drive the header: the fallback cannot be observed then.
    const ownGroup = (plain.text.match(/data-hyperion-megamenu="([^"]*)"/) || [])[1];
    check('fallback: without a group the fragment is the category tree', plain.status === 200 && /data-hyperion-topmenu/.test(plain.text) && /women\.html/.test(plain.text) && (!ownGroup || ownGroup !== 'main_navigation'), ownGroup ? `skipped: the install's group "${ownGroup}" is active (${plain.status}, ${plain.text.length} chars)` : `${plain.status}, ${plain.text.length} chars`);

    // ---- no group, phone drawer: a branch row is one disclosure button, its list opens with "Shop all"
    if (!ownGroup) {
        const phoneCtx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
        const phonePage = await phoneCtx.newPage();
        phonePage.on('pageerror', (e) => problems.push(`pageerror (phone): ${e.message.slice(0, 120)}`));
        await phonePage.goto(base + '/', { waitUntil: 'networkidle' });
        await phonePage.click('hyperion-dropdown[placement="drawer"] button[slot="trigger"]');
        await phonePage.waitForTimeout(500);
        const branchSelector = 'hyperion-dropdown[placement="drawer"] [data-hyperion-topmenu] > li button[data-hyperion-branch-toggle]';
        const before = await phonePage.evaluate((sel) => {
            const button = document.querySelector(sel);
            if (!button) return null;
            const item = button.closest('li');
            return { name: button.textContent.trim(), expanded: button.getAttribute('aria-expanded'), height: Math.round(button.getBoundingClientRect().height), rowLink: !!item.querySelector(':scope > a[href], :scope > div > a[href]') };
        }, branchSelector);
        check('drawer (category tree): a root category with children is one disclosure button of at least 44 px, collapsed',
            !!before && before.expanded === 'false' && before.height >= 44 && !before.rowLink, JSON.stringify(before));
        if (before) {
            await phonePage.click(branchSelector);
            await phonePage.waitForTimeout(300);
        }
        const after = await phonePage.evaluate((sel) => {
            const button = document.querySelector(sel);
            const sub = button?.closest('li')?.querySelector(':scope > [data-hyperion-submenu]');
            const first = sub?.querySelector(':scope > li:first-child > a[data-hyperion-shop-all]');
            return button ? { expanded: button.getAttribute('aria-expanded'), visible: !!sub && sub.checkVisibility(), shopAll: first?.textContent.trim() ?? '', href: first?.getAttribute('href') ?? '' } : null;
        }, branchSelector);
        check('drawer (category tree): the button opens the list, whose first row is "Shop all <category>" linking the category',
            !!after && after.expanded === 'true' && after.visible && after.shopAll === `Shop all ${before?.name}` && /\.html$|\/$/.test(after.href), JSON.stringify(after));
        await phoneCtx.close();
    } else {
        console.log(`SKIP  drawer (category tree): the install's group "${ownGroup}" drives the header`);
    }

    // ---- the fixture group
    summary = JSON.parse(fixture('apply'));
    await sleep(1500);
    const menu = await get(ctx, fragmentPath);
    const html = menu.text;
    check('fixture: group created and categories imported', summary.group_id > 0 && summary.imported >= 10, JSON.stringify(summary));
    check('menu: the fragment renders the mega menu group', /data-hyperion-topmenu data-hyperion-megamenu="main_navigation"/.test(html), (html.match(/data-hyperion-megamenu="[^"]*"/) || [''])[0]);
    const womenItem = (html.match(/<li class="[^"]*"[^>]*data-hyperion-mega-item>[\s\S]*?data-hyperion-mega-panel>[\s\S]*?<\/div><\/div><\/li>/) || [''])[0];
    check('menu: Women is a 12 column mega panel inside the site container', /data-hyperion-mega-panel><div class="container mx-auto px-4 py-6 grid grid-cols-12 gap-6">/.test(womenItem) && /women\.html/.test(womenItem));
    const columns = (womenItem.match(/data-hyperion-mega-column/g) || []).length;
    check('menu: the imported children are 3 column headers with their subcategories, the promo block a 6 column cell', columns >= 3 && (womenItem.match(/col-span-3 min-w-0/g) || []).length >= 2 && /col-span-6 min-w-0" data-hyperion-mega-column data-hyperion-mega-block>[\s\S]*data-hyperion-promo/.test(womenItem), `${columns} columns`);
    check('menu: no flyout hooks inside the panel columns', !/data-hyperion-mega-column[\s\S]*?data-hyperion-submenu/.test(womenItem));
    check('menu: Men carries the SALE badge in the danger tone', /men\.html[^>]*>Men<span class="[^"]*bg-error text-on-error" data-hyperion-badge>SALE<\/span>/.test(html));
    check('menu: the store view override renames Gear and adds its own badge', /gear\.html[^>]*>Gear &amp; More<span class="[^"]*bg-success text-on-success" data-hyperion-badge>NEW<\/span>/.test(html));
    check('menu: a custom {storeurl} link, an external nofollow link in a new tab', new RegExp(`href="${base.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}/catalogsearch/result/\\?q=bag"`).test(html) && /href="https:\/\/example\.com\/docs"[^>]*target="_blank" rel="noopener nofollow"/.test(html), (html.match(/href="[^"]*example\.com[^>]*>/) || [''])[0]);
    const label = (html.match(/<li class="[^"]*hyperion-account-label"[\s\S]*?<\/ul><\/li>/) || [''])[0];
    check('menu: the empty label is a span with a flyout of system links and a product', /<span class="[^"]*" data-hyperion-menu-label>Account<\/span>/.test(label) && /customer\/account\/login/.test(label) && /wishlist\//.test(label) && /joust-duffle-bag\.html/.test(label), label.length + ' chars');
    check('menu: the disabled item is not rendered', !/Hidden item/.test(html) && !/\/hidden"/.test(html));
    check('menu: public for an hour at the edge', /s-maxage=3600/.test(menu.headers['x-magento-cache-control'] || menu.headers['cache-control'] || ''), menu.headers['x-magento-cache-control']);
    const tagsLine = compose('php-fpm', 'curl -s -D - -o /dev/null -H "Host: ' + new URL(base).host + '" -H "X-Forwarded-Proto: https" ' + ORIGIN + fragmentPath + ' | grep -i "^X-Magento-Tags"');
    check('menu: X-Magento-Tags carry the group, the categories, the product and the block', /hyperion_megamenu,/.test(tagsLine) && /hyperion_megamenu_g_\d+/.test(tagsLine) && /cat_c_\d+/.test(tagsLine) && /cat_p_\d+/.test(tagsLine) && /cms_b_\d+/.test(tagsLine), tagsLine.trim().slice(0, 160));

    // ---- Varnish purge on save: the badge changes through a model save, the next fetch is a MISS with the new text
    await get(ctx, fragmentPath);
    const hit = await get(ctx, fragmentPath);
    compose('php-fpm', `cd /var/www/html && php -r 'require "app/bootstrap.php"; $b = \\Magento\\Framework\\App\\Bootstrap::create("/var/www/html", $_SERVER); $om = $b->getObjectManager(); $om->get(\\Magento\\Framework\\App\\State::class)->setAreaCode("adminhtml"); $r = $om->get(\\Magentofullstackdev\\HyperionMegaMenu\\Model\\ResourceModel\\Item::class); $i = $om->get(\\Magentofullstackdev\\HyperionMegaMenu\\Model\\ItemFactory::class)->create(); $r->load($i, ${summary.men_item}); $i->setData("badge_text", "HOT"); $r->save($i);'`, 'www-data');
    await sleep(1000);
    const afterSave = await get(ctx, fragmentPath);
    check('cache: an item save purges the fragment at the edge and in the block cache', hit.headers['x-magento-cache-debug'] === 'HIT' && afterSave.headers['x-magento-cache-debug'] === 'MISS' && /data-hyperion-badge>HOT</.test(afterSave.text), `${hit.headers['x-magento-cache-debug']} then ${afterSave.headers['x-magento-cache-debug']}, badge ${(afterSave.text.match(/data-hyperion-badge>[A-Z]*/) || [''])[0]}`);

    // ---- in a browser: the desktop panel opens on hover, the drawer accordion on mobile
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.hover('[data-hyperion-topmenu] > li[data-hyperion-mega-item] > div > a');
    await page.waitForTimeout(400);
    const desktop = await page.evaluate(() => {
        const panel = document.querySelector('header [data-hyperion-topmenu] [data-hyperion-mega-panel]');
        const header = document.querySelector('header');
        if (!panel || !header) return null;
        const p = panel.getBoundingClientRect(); const h = header.getBoundingClientRect();
        return { display: getComputedStyle(panel).display, left: Math.round(p.left), width: Math.round(p.width), headerWidth: Math.round(h.width), top: Math.round(p.top), headerBottom: Math.round(h.bottom), columns: panel.querySelectorAll('[data-hyperion-mega-column]').length, promo: !!panel.querySelector('[data-hyperion-promo]') };
    });
    if (shots) await page.screenshot({ path: path.join(shots, 'megamenu_desktop.png') });
    check('browser: hovering Women opens the full width panel under the header', desktop && desktop.display !== 'none' && desktop.left <= 1 && desktop.width >= desktop.headerWidth - 2 && Math.abs(desktop.top - desktop.headerBottom) <= 2 && desktop.columns >= 3 && desktop.promo, JSON.stringify(desktop));
    // The panel anchors to the header: between the root link and the panel there is a strip of header where
    // :hover is lost (lib/mega-hover.js + the bridge in _topmenu.css keep it open). Cross it slowly, pixel by pixel.
    const strip = await page.evaluate(() => {
        const a = document.querySelector('[data-hyperion-topmenu] > li[data-hyperion-mega-item] > div > a');
        const panel = document.querySelector('header [data-hyperion-topmenu] [data-hyperion-mega-panel]');
        const r = a.getBoundingClientRect(); const p = panel.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), from: Math.round(r.bottom) - 2, to: Math.round(p.top) + 8 };
    });
    const stripStates = [];
    for (let y = strip.from; y <= strip.to; y += 2) {
        await page.mouse.move(strip.x, y);
        await sleep(60);
        stripStates.push(await page.evaluate(() => getComputedStyle(document.querySelector('header [data-hyperion-topmenu] [data-hyperion-mega-panel]')).display));
    }
    check('browser: the panel stays open while the pointer crosses the strip between the link and the panel', stripStates.length > 3 && stripStates.every((d) => d === 'block'), `${strip.to - strip.from} px, ${stripStates.filter((d) => d !== 'block').length} closed samples`);

    // ---- hover intent: with Women open, Men opens only after the switch delay (100 ms)
    await page.mouse.move(5, 890);
    await page.waitForTimeout(600);
    await page.evaluate(() => {
        const items = [...document.querySelectorAll('header [data-hyperion-topmenu] > li')];
        const byHref = (re) => items.find((li) => re.test(li.querySelector(':scope > div > a, :scope > a')?.getAttribute('href') || ''));
        const women = byHref(/women\.html/);
        const men = byHref(/\/men\.html/);
        const log = [];
        window.__hyperionIntent = { log, women, men };
        for (const [name, li] of [['women', women], ['men', men]]) {
            if (!li) continue;
            li.addEventListener('pointerenter', () => log.push({ name, event: 'enter', at: performance.now() }));
            new MutationObserver(() => log.push({ name, event: li.classList.contains('is-open') ? 'open' : 'closed', at: performance.now() })).observe(li, { attributes: true, attributeFilter: ['class'] });
        }
    });
    const linkCenter = (re) => page.evaluate((source) => {
        const re2 = new RegExp(source);
        const a = [...document.querySelectorAll('header [data-hyperion-topmenu] > li > div > a, header [data-hyperion-topmenu] > li > a')].find((el) => re2.test(el.getAttribute('href') || ''));
        const r = a?.getBoundingClientRect();
        return r ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } : null;
    }, re.source);
    const womenAt = await linkCenter(/women\.html/);
    const menAt = await linkCenter(/\/men\.html/);
    if (!womenAt || !menAt) {
        check('hover intent: Women and Men root links found', false, JSON.stringify({ womenAt, menAt }));
    } else {
        await page.mouse.move(womenAt.x, womenAt.y);
        await page.waitForTimeout(300);
        await page.mouse.move(menAt.x, menAt.y, { steps: 2 });
        await page.waitForTimeout(400);
        const intent = await page.evaluate(() => {
            const { log } = window.__hyperionIntent;
            const first = (name, event, after = 0) => log.find((e) => e.name === name && e.event === event && e.at >= after)?.at ?? null;
            const womenEnter = first('women', 'enter');
            const womenOpen = first('women', 'open');
            const menEnter = first('men', 'enter');
            const menOpen = menEnter === null ? null : first('men', 'open', menEnter);
            const womenClosed = menEnter === null ? null : first('women', 'closed', menEnter);
            return {
                womenOpenDelay: womenEnter !== null && womenOpen !== null ? Math.round(womenOpen - womenEnter) : null,
                menOpenDelay: menOpen !== null ? Math.round(menOpen - menEnter) : null,
                womenKeptFor: womenClosed !== null ? Math.round(womenClosed - menEnter) : null,
                menOpenNow: window.__hyperionIntent.men?.classList.contains('is-open') ?? false,
            };
        });
        check('hover intent: the first root item opens at once on hover', intent.womenOpenDelay !== null && intent.womenOpenDelay < 50, JSON.stringify(intent));
        check('hover intent: moving to the next root item switches after the delay, the open one stays meanwhile',
            intent.menOpenNow && intent.menOpenDelay !== null && intent.menOpenDelay >= 95 && intent.womenKeptFor !== null && intent.womenKeptFor >= 95, JSON.stringify(intent));
        // Escape with the pointer still over the open item: it closes and stays closed until the pointer leaves.
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        const escaped = await page.evaluate(() => {
            const men = window.__hyperionIntent.men;
            const panel = men?.querySelector('[data-hyperion-mega-panel], [data-hyperion-submenu]');
            return { open: men?.classList.contains('is-open') ?? null, panel: panel ? getComputedStyle(panel).display : '' };
        });
        await page.mouse.move(5, 890);
        await page.waitForTimeout(400);
        await page.mouse.move(menAt.x, menAt.y);
        await page.waitForTimeout(300);
        const reopened = await page.evaluate(() => window.__hyperionIntent.men?.classList.contains('is-open') ?? false);
        check('hover intent: Escape closes the panel under the pointer, it stays closed until the pointer leaves and comes back',
            escaped.open === false && escaped.panel === 'none' && reopened, JSON.stringify({ ...escaped, reopened }));
        await page.mouse.move(5, 890);
    }

    // ---- the current item: the root link of the page, or of the branch the page is under
    const current = async (target) => {
        await page.goto(base + target, { waitUntil: 'networkidle' });
        return page.evaluate(() => {
            const links = [...document.querySelectorAll('header [data-hyperion-topmenu] > li > div > a, header [data-hyperion-topmenu] > li > a')]
                .filter((a) => !a.closest('hyperion-dropdown'));
            const women = links.find((a) => /women\.html/.test(a.getAttribute('href') || ''));
            return {
                ariaCurrent: women?.getAttribute('aria-current') ?? null, branch: women?.hasAttribute('data-hyperion-current-branch') ?? null,
                others: links.filter((a) => a !== women && (a.getAttribute('aria-current') === 'page' || a.hasAttribute('data-hyperion-current-branch'))).length,
            };
        });
    };
    const onWomen = await current('/women.html');
    check('current item: on its category page the root link carries aria-current="page", no other root link is marked',
        onWomen.ariaCurrent === 'page' && onWomen.branch === false && onWomen.others === 0, JSON.stringify(onWomen));
    const underWomen = await current('/women/tops-women.html');
    check('current item: on a deeper category the root link of the branch is marked as the current branch',
        underWomen.ariaCurrent === null && underWomen.branch === true && underWomen.others === 0, JSON.stringify(underWomen));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + '/', { waitUntil: 'networkidle' });
    await page.click('hyperion-dropdown[placement="drawer"] button[slot="trigger"]');
    await page.waitForTimeout(500);
    const mobile = await page.evaluate(() => {
        const drawer = document.querySelector('hyperion-dropdown[placement="drawer"]');
        const root = drawer?.querySelector('[data-hyperion-topmenu][data-hyperion-megamenu]');
        if (!root) return null;
        const women = [...root.querySelectorAll(':scope > li')].find((li) => /women\.html/.test(li.querySelector('a')?.getAttribute('href') || ''));
        const toggle = women?.querySelector('[data-hyperion-submenu-toggle]');
        const sub = women?.querySelector('[data-hyperion-submenu]');
        return { rootVisible: root.getBoundingClientRect().width > 0, hasToggle: !!toggle, subHidden: sub ? sub.classList.contains('hidden') : null, panel: !!root.querySelector('[data-hyperion-mega-panel]'), promo: !!root.querySelector('[data-hyperion-promo]'), badge: !!root.querySelector('[data-hyperion-badge]') };
    });
    check('browser: the drawer shows the mega menu as an accordion (no panel, no promo block, badges kept)', mobile && mobile.rootVisible && mobile.hasToggle && mobile.subHidden === true && !mobile.panel && !mobile.promo && mobile.badge, JSON.stringify(mobile));
    await page.click('hyperion-dropdown[placement="drawer"] [data-hyperion-topmenu][data-hyperion-megamenu] > li:nth-child(2) [data-hyperion-submenu-toggle]');
    await page.waitForTimeout(300);
    const opened = await page.evaluate(() => {
        const item = document.querySelector('hyperion-dropdown[placement="drawer"] [data-hyperion-megamenu] > li:nth-child(2)');
        const sub = item?.querySelector('[data-hyperion-submenu]');
        const rowLink = item?.querySelector(':scope > div > a[href], :scope > a[href]');
        const first = sub?.querySelector(':scope > li:first-child > a[data-hyperion-shop-all]');
        return sub ? {
            hidden: sub.classList.contains('hidden'), links: sub.querySelectorAll('a').length,
            title: rowLink?.textContent.replace(/\s+/g, ' ').trim() ?? '', rowHref: rowLink?.getAttribute('href') ?? '',
            shopAll: first?.textContent.trim() ?? '', shopAllHref: first?.getAttribute('href') ?? '',
        } : null;
    });
    if (shots) await page.screenshot({ path: path.join(shots, 'megamenu_mobile.png') });
    check('browser: the accordion toggle reveals the subcategories', opened && opened.hidden === false && opened.links >= 2, JSON.stringify(opened));
    check('browser: the opened branch starts with "Shop all <item>" linking the item itself',
        !!opened && opened.shopAllHref !== '' && opened.shopAllHref === opened.rowHref && opened.title.startsWith(opened.shopAll.replace(/^Shop all /, '')) && /^Shop all /.test(opened.shopAll), JSON.stringify(opened));

    // ---- the menu cache. The addresses of the two fragments are the ones the page prints (store code and
    // trailing slash included: another spelling is another object at the edge).
    const groupId = Number(summary.group_id);
    const promoBlock = sql("SELECT block_id FROM cms_block WHERE identifier = 'hyperion-megamenu-promo'");
    const linkedProduct = sql("SELECT entity_id FROM catalog_product_entity WHERE sku = '24-MB01'");
    const verdict = (r) => r.headers['x-magento-cache-debug'] || '';
    magento('cache:clean block_html full_page >/dev/null'); ban(); await sleep(1000);
    const homeEsi = await origin('/', true);
    const includeOf = (html, id) => (html.match(new RegExp(`<span id="${id}"><esi:include src="([^"]+)"`)) || ['', ''])[1];
    // Without an edge nothing prints the includes: the two addresses are built as the page would print them.
    const storePath = sql("SELECT value FROM core_config_data WHERE path = 'web/url/use_store' AND scope = 'default'") === '1'
        ? `/${sql(`SELECT code FROM store WHERE store_id = ${Number(summary.store_id)}`)}/` : '/';
    const desktopSrc = noEdge ? `${storePath}hyperion/navigation/menu/` : includeOf(homeEsi.body, 'hyperion-topmenu');
    const mobileSrc = noEdge ? `${storePath}hyperion/navigation/menu/device/mobile/` : includeOf(homeEsi.body, 'hyperion-topmenu-mobile');
    if (noEdge) {
        console.log(`SKIP  esi: the two menu includes of a page: ${NO_EDGE_REASON}`);
    } else {
        check('esi: under an ESI edge the page includes the desktop menu and the drawer menu as two fragments of their own',
            homeEsi.status === 200 && /\/hyperion\/navigation\/menu\/$/.test(desktopSrc) && /\/hyperion\/navigation\/menu\/device\/mobile\/$/.test(mobileSrc),
            `${homeEsi.status}, desktop "${desktopSrc}", drawer "${mobileSrc}"`);
    }
    // The store path of the default store view as printed: "/" or "/<code>/".
    const prefix = (mobileSrc.match(/^(.*\/)hyperion\/navigation\/menu\//) || ['', '/'])[1];
    if (!mobileSrc || !desktopSrc) {
        check('esi: the menu cache checks need the two fragment addresses', false, 'no <esi:include> of the menus in the origin page');
    } else {
        // ---- the drawer fragment
        const drawerFirst = await get(ctx, mobileSrc);
        const drawerSecond = await get(ctx, mobileSrc);
        check('drawer fragment: public for an hour, the drawer tree of the group (accordion, no panel, no promo block), a Varnish HIT the second time',
            drawerFirst.status === 200 && /s-maxage=3600/.test(drawerFirst.headers['x-magento-cache-control'] || '') && /data-hyperion-topmenu/.test(drawerFirst.text)
            && /data-hyperion-megamenu="main_navigation"/.test(drawerFirst.text) && /data-hyperion-submenu-toggle/.test(drawerFirst.text)
            && !/data-hyperion-mega-panel/.test(drawerFirst.text) && !/data-hyperion-promo/.test(drawerFirst.text) && verdict(drawerSecond) === 'HIT',
            `${drawerFirst.status} ${verdict(drawerFirst)} then ${verdict(drawerSecond)}, ${drawerFirst.headers['x-magento-cache-control']}, ${drawerFirst.text.length} chars`);
        const drawerOrigin = await origin(mobileSrc, false);
        check('drawer fragment: X-Magento-Tags carry the group, the categories and the linked product, not the promo block the drawer never shows',
            drawerOrigin.tags.includes(`hyperion_megamenu_g_${groupId}`) && drawerOrigin.tags.some((t) => /^cat_c_\d+$/.test(t)) && drawerOrigin.tags.includes(`cat_p_${linkedProduct}`)
            && !drawerOrigin.tags.includes(`cms_b_${promoBlock}`) && !drawerOrigin.tags.includes('cms_b_hyperion-megamenu-promo'),
            `${drawerOrigin.tags.length} tags, ${drawerOrigin.tagBytes} B: ${drawerOrigin.tags.join(',').slice(0, 160)}`);
        const otherDevice = mobileSrc.replace(/\/mobile\/$/, '/tablet/');
        const otherFirst = await get(ctx, otherDevice);
        const otherSecond = await get(ctx, otherDevice);
        const otherCase = await get(ctx, mobileSrc.replace(/\/mobile\/$/, '/Mobile/'));
        check('drawer fragment: any other device answers 404, empty, never stored at the edge',
            otherFirst.status === 404 && otherFirst.text.trim() === '' && otherSecond.status === 404 && verdict(otherSecond) !== 'HIT' && otherCase.status === 404,
            `tablet ${otherFirst.status} ${verdict(otherFirst)} then ${otherSecond.status} ${verdict(otherSecond)}, Mobile ${otherCase.status}`);

        // ---- the drawer of a page: assembled at the edge with ESI, inline without
        const drawerOfPage = (html) => {
            const at = html.indexOf('<span id="hyperion-topmenu-mobile">');
            return at < 0 ? '' : html.slice(at, at + 3000);
        };
        const holdsTree = (slice) => /data-hyperion-topmenu/.test(slice) && /data-hyperion-megamenu="main_navigation"/.test(slice) && !/<esi:include/.test(slice);
        const homeEdge = await get(ctx, prefix);
        check('drawer: through Varnish the page holds the drawer tree assembled at the edge, no include left',
            homeEdge.status === 200 && !/<esi:include/.test(homeEdge.text) && holdsTree(drawerOfPage(homeEdge.text)), `${homeEdge.status} ${verdict(homeEdge)}, drawer ${drawerOfPage(homeEdge.text).length} chars`);
        const homeInline = await origin(prefix, false);
        check('drawer: without an ESI edge the origin renders the drawer tree inline, no include',
            homeInline.status === 200 && !/<esi:include/.test(homeInline.body) && holdsTree(drawerOfPage(homeInline.body)), `${homeInline.status}, drawer ${drawerOfPage(homeInline.body).length} chars`);
        const noscript = (homeEdge.text.match(/<noscript[^>]*>[\s\S]*?<\/noscript>/g) || []).find((n) => n.includes('href="#hyperion-footer-shop"')) || '';
        check('drawer: without scripts one link of the header leads to the category links of the footer',
            noscript !== '' && !/<nav\b/.test(noscript) && /id="hyperion-footer-shop"/.test(homeEdge.text), noscript.replace(/\s+/g, ' ').slice(0, 160) || 'no such <noscript> link');

        // ---- the tags of a category page: the menu's tags only where the menu is rendered
        const desktopFragment = await get(ctx, desktopSrc);
        const hrefs = [...desktopFragment.text.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
        const pathOf = (re) => {
            const href = hrefs.find((h) => re.test(h));
            return href ? new URL(href, base).pathname : '';
        };
        const menPath = pathOf(/\/men(\.html)?\/?$/);
        const menuTags = (tags) => tags.filter((t) => t === 'hyperion_megamenu' || /^hyperion_megamenu_g_\d+$/.test(t) || t === `cat_p_${linkedProduct}`
            || t === `cms_b_${promoBlock}` || t === 'cms_b_hyperion-megamenu-promo');
        const menEsi = menPath ? await origin(menPath, true) : { status: 0, tags: [], tagBytes: 0, body: '' };
        const menInline = menPath ? await origin(menPath, false) : { status: 0, tags: [], tagBytes: 0, body: '' };
        if (noEdge) {
            console.log(`SKIP  page tags: a category page under an ESI edge: ${NO_EDGE_REASON}`);
            check('page tags: without an ESI edge the menu renders inline and its tags stay on the page',
                menInline.status === 200 && menInline.tags.includes(`hyperion_megamenu_g_${groupId}`) && menInline.tags.includes(`cat_p_${linkedProduct}`),
                `${menInline.tags.length} tags (${menInline.tagBytes} B) inline; menu tags: ${menuTags(menInline.tags).join(',') || 'none'}`);
        } else {
            check('page tags: a category page under an ESI edge carries no tag of the menu (group, linked product, promo block), only its own',
                menPath !== '' && menEsi.status === 200 && (menEsi.body.match(/<esi:include/g) || []).length >= 2 && menEsi.tags.some((t) => /^cat_c_\d+$/.test(t)) && menuTags(menEsi.tags).length === 0,
                `${menPath || 'no Men link'}: ${menEsi.tags.length} tags, ${menEsi.tagBytes} B; menu tags: ${menuTags(menEsi.tags).join(',') || 'none'}`);
            check('page tags: without an ESI edge the menu renders inline and its tags stay on the page',
                menInline.status === 200 && menInline.tags.includes(`hyperion_megamenu_g_${groupId}`) && menInline.tags.length > menEsi.tags.length,
                `${menInline.tags.length} tags (${menInline.tagBytes} B) inline against ${menEsi.tags.length} (${menEsi.tagBytes} B) under ESI`);
        }

        // ---- the live category name of an item without a title, per store view
        const defaultStore = Number(summary.store_id);
        const [otherStore, otherCode] = sql(`SELECT store_id, code FROM store WHERE store_id > 0 AND is_active = 1 AND store_id <> ${defaultStore} AND group_id = (SELECT group_id FROM store WHERE store_id = ${defaultStore}) ORDER BY store_id LIMIT 1`).split('\t');
        const defaultCode = sql(`SELECT code FROM store WHERE store_id = ${defaultStore}`);
        const nameAttribute = sql("SELECT attribute_id FROM eav_attribute WHERE attribute_code = 'name' AND entity_type_id = (SELECT entity_type_id FROM eav_entity_type WHERE entity_type_code = 'catalog_category')");
        const flatCategories = sql("SELECT value FROM core_config_data WHERE path = 'catalog/frontend/flat_catalog_category' AND scope = 'default'") === '1';
        const rowIdSchema = sql("SHOW COLUMNS FROM catalog_category_entity_varchar LIKE 'row_id'") !== '';
        const exclude = [summary.women_item, summary.men_item, summary.gear_item].map(Number).filter((n) => n > 0);
        const candidates = sql(`SELECT i.item_id, i.item_target_value FROM hyperion_megamenu_item i WHERE i.group_id = ${groupId} AND i.parent_id = 0 AND i.item_type = 'category' AND i.title = '' AND i.is_active = 1`
            + `${exclude.length ? ` AND i.item_id NOT IN (${exclude.join(',')})` : ''} AND NOT EXISTS (SELECT 1 FROM hyperion_megamenu_item_store s WHERE s.item_id = i.item_id AND s.title IS NOT NULL) ORDER BY i.position, i.item_id`)
            .split('\n').filter(Boolean).map((line) => line.split('\t'));
        const nameIn = (categoryId, storeId) => sql(`SELECT value FROM catalog_category_entity_varchar WHERE attribute_id = ${nameAttribute} AND entity_id = ${categoryId} AND store_id IN (0, ${storeId}) ORDER BY store_id DESC LIMIT 1`);
        // An item whose default name needs no HTML escaping, so the printed text compares as it is.
        const live = candidates.map(([itemId, categoryId]) => ({ itemId, categoryId, name: /^\d+$/.test(categoryId) ? nameIn(categoryId, defaultStore) : '' }))
            .find((c) => /^[A-Za-z0-9 ]+$/.test(c.name));
        if (!otherStore || flatCategories || rowIdSchema || !live) {
            console.log(`SKIP  live names: ${!otherStore ? 'no second store view in the store of the default one' : flatCategories ? 'flat catalog categories are on' : rowIdSchema ? 'the category values are keyed by row_id' : 'no imported root item without a title'}`);
        } else {
            const storeName = 'Hyperion e2e live name';
            const existing = sql(`SELECT value_id, IF(value IS NULL, 'N', CONCAT('V', HEX(value))) FROM catalog_category_entity_varchar WHERE attribute_id = ${nameAttribute} AND entity_id = ${live.categoryId} AND store_id = ${otherStore}`).split('\t');
            const recached = () => { magento('cache:clean block_html full_page >/dev/null'); ban(); };
            const undoName = () => {
                if (existing[0]) {
                    const stored = existing[1] === 'N' ? 'NULL' : `UNHEX('${existing[1].slice(1)}')`;
                    sql(`UPDATE catalog_category_entity_varchar SET value = ${stored} WHERE value_id = ${existing[0]}`);
                } else {
                    sql(`DELETE FROM catalog_category_entity_varchar WHERE attribute_id = ${nameAttribute} AND entity_id = ${live.categoryId} AND store_id = ${otherStore} AND value = '${storeName}'`);
                }
                recached();
            };
            runUndo.push(['store view name of the category restored', undoName]);
            try {
                if (existing[0]) {
                    sql(`UPDATE catalog_category_entity_varchar SET value = '${storeName}' WHERE value_id = ${existing[0]}`);
                } else {
                    sql(`INSERT INTO catalog_category_entity_varchar (attribute_id, store_id, entity_id, value) VALUES (${nameAttribute}, ${otherStore}, ${live.categoryId}, '${storeName}')`);
                }
                recached();
                await sleep(1000);
                // A context without cookies: the store view of the request comes from the address alone.
                const storeCtx = await browser.newContext({ ignoreHTTPSErrors: true });
                const storeInPath = prefix === `/${defaultCode}/`;
                const inOtherStore = (src) => (storeInPath ? `/${otherCode}/${src.slice(prefix.length)}` : `${src}?___store=${encodeURIComponent(otherCode)}`);
                const defaultDesktop = await get(storeCtx, desktopSrc);
                const otherDesktop = await get(storeCtx, inOtherStore(desktopSrc));
                const otherDrawer = await get(storeCtx, inOtherStore(mobileSrc));
                await storeCtx.close();
                const title = sql(`SELECT title FROM hyperion_megamenu_item WHERE item_id = ${live.itemId}`);
                check('live names: an item without a title shows the category name of each store view, in the desktop menu and in the drawer',
                    title === '' && defaultDesktop.status === 200 && defaultDesktop.text.includes(`>${live.name}<`) && !defaultDesktop.text.includes(storeName)
                    && otherDesktop.status === 200 && otherDesktop.text.includes(`>${storeName}<`) && otherDrawer.status === 200 && otherDrawer.text.includes(storeName),
                    `item ${live.itemId}, category ${live.categoryId}: "${live.name}" in ${defaultCode} (${defaultDesktop.status}), "${storeName}" in ${otherCode} (desktop ${otherDesktop.status} ${otherDesktop.text.includes(storeName)}, drawer ${otherDrawer.status} ${otherDrawer.text.includes(storeName)})`);
            } finally {
                const at = runUndo.findIndex(([, undo]) => undo === undoName);
                if (at >= 0) runUndo.splice(at, 1);
                undoName();
            }
        }

        // ---- the purge scope: warm the pages and the two fragments, act, count what turned MISS
        const customerCtx = await browser.newContext({ ignoreHTTPSErrors: true });
        const formKey = 'E2e' + Math.random().toString(36).slice(2, 15).padEnd(13, '0');
        await customerCtx.addCookies([{ name: 'form_key', value: formKey, url: base }]);
        let customerReady = false;
        try {
            await customerCtx.request.get(`${base}${prefix}customer/account/login/`);
            await customerCtx.request.post(`${base}${prefix}customer/account/loginPost/`, {
                form: { form_key: formKey, 'login[username]': 'roni_cost@example.com', 'login[password]': 'roni_cost3@example.com' },
                headers: { Referer: `${base}${prefix}customer/account/login/` },
            });
            customerReady = (await customerCtx.request.get(`${base}${prefix}customer/account/`, { maxRedirects: 0 })).status() === 200;
        } catch (e) {
            console.log(`customer sign in failed: ${String(e?.message ?? e).split('\n')[0]}`);
        }
        if (!customerReady) console.log('SKIP  purge scope as roni_cost: the sign in did not succeed (a reCAPTCHA on the customer login?)');
        const pages = [...new Set([prefix, menPath, pathOf(/\/women\/tops-women(\.html)?\/?$/), pathOf(/\/training(\.html)?\/?$/),
            `${prefix}chaz-kangeroo-hoodie.html`, `${prefix}radiant-tee.html`, `${prefix}affirm-water-bottle.html`, `${prefix}about-us`,
            `${prefix}catalogsearch/result/?q=hoodie`, `${prefix}what-is-new.html`])].filter(Boolean);
        const customerPages = [prefix, menPath].filter(Boolean);
        const fragments = [desktopSrc, mobileSrc];
        const purgeScope = async (act) => {
            ban();
            await sleep(1000);
            for (let round = 0; round < 2; round++) {
                for (const p of [...pages, ...fragments]) await get(ctx, p);
                if (customerReady) for (const p of customerPages) await get(customerCtx, p);
            }
            const warmPages = [];
            for (const p of pages) if (verdict(await get(ctx, p)) === 'HIT') warmPages.push(p);
            const warmFragments = [];
            for (const f of fragments) warmFragments.push(verdict(await get(ctx, f)));
            const warmCustomer = [];
            if (customerReady) for (const p of customerPages) warmCustomer.push(verdict(await get(customerCtx, p)));
            act();
            await sleep(1500);
            // The fragment objects first: a page request would fetch them again through its include.
            const fragmentsAfter = [];
            for (const f of fragments) fragmentsAfter.push(verdict(await get(ctx, f)));
            const missed = [];
            for (const p of warmPages) if (verdict(await get(ctx, p)) === 'MISS') missed.push(p);
            const customerMissed = [];
            if (customerReady) for (const p of customerPages) if (verdict(await get(customerCtx, p)) === 'MISS') customerMissed.push(p);
            return { warmPages: warmPages.length, warmFragments, warmCustomer, fragmentsAfter, missed, customerMissed };
        };
        const describeScope = (s) => `${s.warmPages} warm pages, fragments ${s.warmFragments.join('/')} -> ${s.fragmentsAfter.join('/')}, pages MISS ${s.missed.length ? s.missed.join(' ') : 'none'}`
            + (customerReady ? `, customer ${s.warmCustomer.join('/')} -> MISS ${s.customerMissed.length ? s.customerMissed.join(' ') : 'none'}` : '');
        const onlyFragments = (s) => s.warmPages >= 5 && s.warmFragments.every((v) => v === 'HIT') && s.fragmentsAfter.every((v) => v === 'MISS') && s.missed.length === 0
            && (!customerReady || (s.warmCustomer.every((v) => v === 'HIT') && s.customerMissed.length === 0));
        // Without an edge the menu is inline: a change of the menu has to reach every page that prints it.
        const everyPage = (s) => s.warmPages >= 5 && s.warmFragments.every((v) => v === 'HIT') && s.fragmentsAfter.every((v) => v === 'MISS') && s.missed.length === s.warmPages
            && (!customerReady || (s.warmCustomer.every((v) => v === 'HIT') && s.customerMissed.length === s.warmCustomer.length));
        const menuScope = noEdge ? everyPage : onlyFragments;
        const menuScopeTitle = noEdge ? 'turns the two menu fragments and every page MISS (the menu is inline without an edge)' : 'turns the two menu fragments MISS and no cached page';
        const productSave = (sku) => phpAdmin(`$r = $om->get(\\Magento\\Catalog\\Api\\ProductRepositoryInterface::class); $r->save($r->get("${sku}", true, 0, true));`);
        const linkedSave = await purgeScope(() => productSave('24-MB01'));
        check(`purge scope: a save of the product linked in the menu ${menuScopeTitle}`, menuScope(linkedSave), describeScope(linkedSave));
        const roots = sql(`SELECT item_id FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND parent_id = 0 ORDER BY position, item_id`).split('\n').filter(Boolean).map(Number);
        const moved = Number(summary.custom_item) || roots[roots.length - 1];
        const order = [moved, ...roots.filter((id) => id !== moved)];
        const builderMove = await purgeScope(() => phpAdmin(`$s = $om->get(\\Magentofullstackdev\\HyperionMegaMenu\\Model\\Admin\\ItemSaver::class); $s->move($s->load(${moved}), 0, [${order.join(',')}], 0);`));
        const movedFirst = sql(`SELECT item_id FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND parent_id = 0 ORDER BY position, item_id LIMIT 1`);
        check(`purge scope: a move in the builder ${menuScopeTitle}`, menuScope(builderMove) && movedFirst === String(moved), `${describeScope(builderMove)}, first root ${movedFirst} (moved ${moved})`);
        const unrelatedSave = await purgeScope(() => productSave('24-WG03'));
        check('purge scope: a save of a product outside the menu turns nothing MISS',
            unrelatedSave.warmPages >= 5 && unrelatedSave.fragmentsAfter.every((v) => v === 'HIT') && unrelatedSave.missed.length === 0 && unrelatedSave.customerMissed.length === 0, describeScope(unrelatedSave));
        if (customerReady) await customerCtx.request.get(`${base}${prefix}customer/account/logout/`).catch(() => {});
        await customerCtx.close();
    }
    check('no page errors / HTTP 5xx', problems.length === 0, problems.slice(0, 3).join(' | '));
} finally {
    cleanUp();
    await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed: failed.map((f) => f.name) }, null, 2));
process.exit(failed.length ? 1 : 0);
