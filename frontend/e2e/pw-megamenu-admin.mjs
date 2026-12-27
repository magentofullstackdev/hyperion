// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the Hyperion Mega Menu (admin side): creates a
// temporary admin user on the install (`bin/magento admin:user:create`, removed
// at the end), signs in with it, creates a group through the form, opens the builder,
// imports the categories, selects a node (the inspector form arrives by
// fetch), saves a badge, drags a root item above another (the move endpoint
// reorders), adds a root item, switches to a store view and overrides a
// title (store value). In a store view (a second one of the website when
// the install has it) it then adds an item that belongs to that store view
// alone and overrides the target of a shared item behind the single
// "Use Default Value" box; in Default Config it restricts an item to a
// customer group and clears the restriction again. The storefront fragments
// confirm the badge, the order, the overrides and the store view item, and
// the group is deleted. The import is timed against a budget and leaves items
// with an empty title (the builder shows the live category name in italics,
// a second import creates nothing); the builder pages raise no Content
// Security Policy violation and carry no inline handler. Screenshots of the
// builder when a shots directory is given (one per admin theme).
// node e2e/pw-megamenu-admin.mjs <baseUrl> <slotDir> [shotsDir]
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, request: apiRequest } = require('@playwright/test');
const base = (process.argv[2] || '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) {
    console.error('usage: node ' + process.argv[1].split('/').pop() + ' <baseUrl> ...');
    process.exit(2);
}
const slotDir = path.resolve(process.argv[3] || '.');
const shots = process.argv[4] ? path.resolve(process.argv[4]) : '';
if (shots) fs.mkdirSync(shots, { recursive: true });

const adminUser = 'hyperion_e2e_admin';
const adminPassword = 'E2e' + Math.random().toString(36).slice(2, 10) + 'Aa1';
const identifier = 'e2e_admin_menu';

const results = [];
const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + String(detail).slice(0, 260) : ''}`);
};
const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8' });
const sql = (q) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(q)} 2>/dev/null`).trim();
const magento = (cmd) => compose('php-fpm', `cd /var/www/html && bin/magento ${cmd}`, 'www-data');
const cleanup = () => {
    sql(`DELETE FROM hyperion_megamenu_group WHERE identifier = '${identifier}'`);
    sql(`DELETE FROM admin_user WHERE username = '${adminUser}'`);
    magento('cache:clean block_html full_page >/dev/null');
    try { compose('varnish', "varnishadm ban 'req.url ~ .' >/dev/null"); } catch { /* none */ }
};
// Generous enough for a slow machine: the import writes one batch per level in one transaction.
const IMPORT_BUDGET_MS = 15000;
const BUILDER_PATH = /hyperion_megamenu\/item\/builder/;
// The groups grid, where a save of the group form lands (the form itself and its save action live under the same path).
const isGridPath = (pathname) => /hyperion_megamenu\/group(\/|$)/.test(pathname) && !/\/group\/(edit|new|save)(\/|$)/.test(pathname);
const createAdmin = () => magento(`admin:user:create --admin-user=${adminUser} --admin-password=${adminPassword} --admin-email=${adminUser}@example.com --admin-firstname=Hyperion --admin-lastname=E2E >/dev/null`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const problems = [];
// An admin theme may turn on cross-document view transitions (`@view-transition`,
// the default admin theme of Mage-OS 4.0): a navigation started while one runs
// rejects its promises, which nobody on the admin page awaits. That rejection
// is the admin's, not the builder's; every other page error counts.
const adminTransitionRejection = (message) => /^Transition was (aborted|skipped)/.test(message) && /\/admin\//.test(page.url());
page.on('pageerror', (e) => {
    if (adminTransitionRejection(String(e.message))) {
        console.log(`NOTE  admin view transition rejection ignored -- ${new URL(page.url()).pathname.replace(/\/key\/[0-9a-f]+/, '/key/...').slice(0, 100)}: ${String(e.message).slice(0, 80)}`);
        return;
    }
    problems.push(`pageerror ${page.url().replace(base, '')}: ${e.message.slice(0, 120)}`);
});
page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url().replace(base, '').slice(0, 80)}`); });
const rowByTitle = (title) => page.locator('[data-hmm-tree] .hmm-row').filter({ has: page.locator('.hmm-title', { hasText: new RegExp('^' + title + '$') }) });
// Submits the inspector form and answers with the JSON of the save endpoint (the builder then fetches the form again).
const saveForm = async () => {
    const [response] = await Promise.all([
        page.waitForResponse((r) => /hyperion_megamenu\/item\/save/.test(r.url()) && r.request().method() === 'POST', { timeout: 30000 }),
        page.click('[data-hmm-form] button[type="submit"]'),
    ]);
    const json = await response.json().catch(() => ({}));
    await page.waitForLoadState('networkidle');
    return json;
};
const openBuilder = async (url) => {
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-hmm-tree] .hmm-row', { timeout: 30000 });
};
const menuUrl = async (uiId) => page.evaluate((id) => document.querySelector(`[data-ui-id="${id}"] a`)?.getAttribute('href') || '', uiId);
try {
    cleanup();
    createAdmin();
    // ---- sign in
    await page.goto(base + '/admin/', { waitUntil: 'domcontentloaded' });
    await page.fill('input[name="login[username]"]', adminUser);
    await page.fill('input[name="login[password]"]', adminPassword);
    await Promise.all([page.waitForURL(/\/admin\/(admin\/)?(dashboard|index)/, { timeout: 30000 }), page.click('button.action-login')]);
    check('admin: signed in', /dashboard|index/.test(page.url()), page.url().replace(base, ''));
    const gridUrl = await menuUrl('menu-magentofullstackdev-hyperionmegamenu-group');
    check('admin: Content > Menu > Menu Management is in the menu', /hyperion_megamenu\/group/.test(gridUrl), gridUrl.replace(base, ''));

    // ---- groups grid and form
    await page.goto(gridUrl, { waitUntil: 'networkidle' });
    check('admin: the groups grid renders (UI component)', await page.locator('.admin__data-grid-wrap, .data-grid').count() > 0 && await page.locator('button#add, [data-ui-id="add-button"], button.action-primary').count() > 0);
    await page.click('button#add, [data-ui-id="add-button"]');
    await page.waitForSelector('input[name="title"]', { timeout: 30000 });
    await page.fill('input[name="title"]', 'E2E admin menu');
    await page.fill('input[name="identifier"]', identifier);
    await page.fill('input[name="priority"]', '5');
    await page.click('button#save, [data-ui-id="save-button"]');
    await page.waitForSelector('.message-success', { timeout: 30000 });
    const groupId = Number(sql(`SELECT group_id FROM hyperion_megamenu_group WHERE identifier = '${identifier}'`));
    check('admin: the group form saves the group', groupId > 0 && /saved/i.test(await page.locator('.message-success').first().textContent()), `group ${groupId}`);

    // ---- the website selection must round-trip: the UI multiselect compares option values (strings) strictly
    await page.goto(gridUrl, { waitUntil: 'networkidle' });
    const editHref = await page.evaluate((id) => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') || '').find((h) => new RegExp(`group/edit/group_id/${id}(/|$)`).test(h)) || '', groupId);
    await page.goto(editHref, { waitUntil: 'networkidle' });
    await page.waitForSelector('select[name="website_ids"]', { timeout: 30000 });
    const websiteValue = await page.evaluate(() => [...document.querySelector('select[name="website_ids"]').options].map((o) => o.value).find((v) => v !== '0') || '');
    await page.selectOption('select[name="website_ids"]', [websiteValue]);
    // The save answers with a redirect to the grid. The load state still describes the form page while the browser
    // follows it, and a navigation started then is interrupted by the grid: wait until the grid itself has loaded.
    await Promise.all([page.waitForURL((url) => isGridPath(url.pathname), { timeout: 30000 }).catch(() => {}), page.click('button#save, [data-ui-id="save-button"]')]);
    const storedWebsites = sql(`SELECT website_ids FROM hyperion_megamenu_group WHERE group_id = ${groupId}`);
    await page.goto(editHref, { waitUntil: 'networkidle' });
    await page.waitForSelector('select[name="website_ids"]', { timeout: 30000 });
    await sleep(800);
    const shownWebsites = await page.evaluate(() => [...document.querySelector('select[name="website_ids"]').selectedOptions].map((o) => o.value));
    check('admin: the website selection is stored and shown again by the form', storedWebsites === websiteValue && shownWebsites.length === 1 && shownWebsites[0] === websiteValue, `stored ${storedWebsites}, shown ${shownWebsites.join(',')}`);

    // ---- builder
    await page.goto(gridUrl, { waitUntil: 'networkidle' });
    const builderHref = await page.evaluate((id) => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') || '').find((h) => new RegExp(`hyperion_megamenu/item/builder/group_id/${id}(/|$)`).test(h)) || '', groupId);
    check('admin: the grid offers Manage Items', /item\/builder/.test(builderHref));
    // Every Content Security Policy violation of the following documents (enforced or report only) reaches the script.
    const cspViolations = [];
    await page.exposeFunction('__hyperionCspViolation', (v) => cspViolations.push(v));
    await ctx.addInitScript(() => {
        if (window.top !== window) return;
        document.addEventListener('securitypolicyviolation', (e) => {
            window.__hyperionCspViolation?.({ page: location.pathname, directive: e.violatedDirective, blocked: e.blockedURI, source: e.sourceFile, line: e.lineNumber, disposition: e.disposition });
        });
    });
    await page.goto(builderHref, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-hmm-tree] .hmm-placeholder, [data-hmm-tree] .hmm-row', { timeout: 30000 });
    const builderMarkup = await page.evaluate(() => {
        const root = document.querySelector('[data-hyperion-megamenu-builder]');
        // Core's store switcher prints its own help link with an inline handler: only the builder's markup is judged.
        const inline = root ? [...root.querySelectorAll('[onclick]')].filter((el) => !el.closest('.store-switcher')).map((el) => el.outerHTML.slice(0, 160)) : [];
        return {
            root: !!root, inlineHandlers: root ? inline.length : -1, inline,
            configScript: !!document.getElementById('hyperion-megamenu-config'), configAttribute: !!root?.hasAttribute('data-hmm-config'),
        };
    });
    check('builder: the configuration travels in data-hmm-config, no inline onclick of its own and no configuration script in the page',
        builderMarkup.root && builderMarkup.inlineHandlers === 0 && !builderMarkup.configScript && builderMarkup.configAttribute, JSON.stringify(builderMarkup));
    check('builder: the page renders with the store switcher and the toolbar', await page.locator('[data-hyperion-megamenu-builder] .store-switcher, [data-hyperion-megamenu-builder] #store-change-button, [data-hyperion-megamenu-builder] select#store_switcher').count() > 0 && await page.locator('[data-hmm-action="import"]').count() === 1 && await page.locator('[data-hmm-tree] .hmm-placeholder').count() === 1);
    page.once('dialog', (d) => d.accept());
    // The import is timed from the click to its answer (the time of the confirmation dialog included, a few ms).
    const isImport = (r) => /hyperion_megamenu\/item\/import/.test(r.url()) && r.request().method() === 'POST';
    let importAnsweredAt = 0;
    const importAnswer = page.waitForResponse((r) => {
        if (!isImport(r)) return false;
        importAnsweredAt = Date.now();
        return true;
    }, { timeout: 120000 }).catch(() => null);
    const importStartedAt = Date.now();
    await page.click('[data-hmm-action="import"]');
    await page.waitForSelector('[data-hmm-tree] .hmm-row', { timeout: 30000 });
    const rows = await page.locator('[data-hmm-tree] .hmm-row').count();
    const roots = await page.locator('[data-hmm-tree] > .hmm-list > .hmm-node').count();
    check('builder: Import from Categories fills the tree without a page reload', rows >= 10 && roots >= 4 && /imported/i.test(await page.locator('[data-hmm-messages]').textContent()), `${rows} rows, ${roots} roots`);
    const firstTitle = (await page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(1) > .hmm-row .hmm-title').textContent()).trim();
    const secondTitle = (await page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(2) > .hmm-row .hmm-title').textContent()).trim();

    // ---- the import: timing, empty titles, positions, live names in italics, nothing created twice
    const importResponse = await importAnswer;
    const importJson = importResponse ? await importResponse.json().catch(() => ({})) : {};
    const importMs = importAnsweredAt ? importAnsweredAt - importStartedAt : -1;
    check(`builder: the import answers within ${IMPORT_BUDGET_MS} ms`, importResponse !== null && importResponse.status() === 200 && importMs >= 0 && importMs <= IMPORT_BUDGET_MS,
        `${importMs} ms for ${importJson.count ?? '?'} items, HTTP ${importResponse ? importResponse.status() : 'none'}`);
    const itemCount = sql(`SELECT COUNT(*) FROM hyperion_megamenu_item WHERE group_id = ${groupId}`);
    const emptyTitles = sql(`SELECT COUNT(*) FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND title = ''`);
    check('builder: every imported item has an empty title (the live category name is shown)',
        importJson.ok === true && Number(importJson.count) === rows && itemCount === String(rows) && emptyTitles === String(rows), `answer ${importJson.count}, tree ${rows}, database ${itemCount}, empty titles ${emptyTitles}`);
    const positionLists = sql(`SELECT GROUP_CONCAT(position ORDER BY position SEPARATOR ',') FROM hyperion_megamenu_item WHERE group_id = ${groupId} GROUP BY parent_id`).split('\n').filter(Boolean);
    const badLists = positionLists.filter((list) => list !== list.split(',').map((_, i) => String(i)).join(','));
    check('builder: the imported siblings are numbered 0 to n-1 under each parent', positionLists.length > 1 && badLists.length === 0, `${positionLists.length} parents, unexpected ${badLists.slice(0, 2).join(' | ')}`);
    const nameAttribute = "(SELECT attribute_id FROM eav_attribute WHERE attribute_code = 'name' AND entity_type_id = (SELECT entity_type_id FROM eav_entity_type WHERE entity_type_code = 'catalog_category'))";
    const firstTarget = sql(`SELECT item_target_value FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND parent_id = 0 ORDER BY position, item_id LIMIT 1`);
    const firstName = /^\d+$/.test(firstTarget) ? sql(`SELECT value FROM catalog_category_entity_varchar WHERE attribute_id = ${nameAttribute} AND store_id = 0 AND entity_id = ${firstTarget}`) : '';
    const liveTitles = await page.evaluate(() => {
        const titles = [...document.querySelectorAll('[data-hmm-tree] .hmm-title')];
        const first = document.querySelector('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(1) > .hmm-row .hmm-title');
        return { all: titles.length, live: titles.filter((t) => t.classList.contains('is-live')).length, firstText: first?.textContent.trim() ?? '', firstLive: !!first?.classList.contains('is-live'), firstStyle: first ? getComputedStyle(first).fontStyle : '', firstTooltip: first?.getAttribute('title') ?? '' };
    });
    check('builder: an item without a title shows the category name in italics, with a tooltip',
        liveTitles.live === rows && liveTitles.firstLive && liveTitles.firstStyle === 'italic' && liveTitles.firstText !== '' && liveTitles.firstText === firstName && liveTitles.firstTooltip !== '',
        `${liveTitles.live} of ${liveTitles.all} live, first "${liveTitles.firstText}" (category ${firstTarget} "${firstName}") ${liveTitles.firstStyle}`);
    page.once('dialog', (d) => d.accept());
    const [againResponse] = await Promise.all([
        page.waitForResponse(isImport, { timeout: 120000 }).catch(() => null),
        page.click('[data-hmm-action="import"]'),
    ]);
    const againJson = againResponse ? await againResponse.json().catch(() => ({})) : {};
    await page.waitForLoadState('networkidle');
    const rowsAgain = await page.locator('[data-hmm-tree] .hmm-row').count();
    check('builder: a second import creates nothing ("0 category item(s) imported.")',
        againJson.ok === true && Number(againJson.count) === 0 && /^0 /.test(String(againJson.message || '')) && rowsAgain === rows && sql(`SELECT COUNT(*) FROM hyperion_megamenu_item WHERE group_id = ${groupId}`) === String(rows),
        `${againJson.message || 'no answer'}, ${rowsAgain} rows`);
    // A root with children: its caret is named and reports its state; it is left expanded.
    const caretSelector = '[data-hmm-tree] > .hmm-list > .hmm-node:has(> .hmm-list) > .hmm-row .hmm-caret';
    const caretState = () => page.evaluate((sel) => {
        const caret = document.querySelector(sel);
        return caret ? { label: caret.getAttribute('aria-label') || '', expanded: caret.getAttribute('aria-expanded') } : null;
    }, caretSelector);
    const caretOpen = await caretState();
    if (caretOpen) await page.click(caretSelector);
    const caretClosed = await caretState();
    if (caretClosed) await page.click(caretSelector);
    const caretBack = await caretState();
    check('builder: the caret of a branch is named and its aria-expanded follows the toggle',
        !!caretOpen && caretOpen.label !== '' && caretOpen.expanded === 'true' && caretClosed?.expanded === 'false' && caretClosed.label !== '' && caretClosed.label !== caretOpen.label && caretBack?.expanded === 'true',
        JSON.stringify({ caretOpen, caretClosed, caretBack }));

    // ---- inspector: select the second root, give it a badge
    const t0 = Date.now();
    await page.click('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(2) > .hmm-row');
    await page.waitForSelector('[data-hmm-inspector] [data-hmm-form]', { timeout: 15000 });
    const formMs = Date.now() - t0;
    // An imported item keeps an empty title: the form shows the live category name as the placeholder, the title is optional.
    const titleField = '[data-hmm-form] input[name="title"]';
    const formTitle = { value: await page.inputValue(titleField), placeholder: await page.getAttribute(titleField, 'placeholder'), required: await page.locator(titleField).evaluate((el) => el.required) };
    check('builder: clicking a node loads its form by fetch (no reload)', formTitle.value === '' && formTitle.placeholder === secondTitle && formTitle.required === false && (await page.locator('[data-hmm-form] [data-hmm-target="category"]:not([hidden])').count()) >= 1, `${formMs} ms, title "${secondTitle}", form ${JSON.stringify(formTitle)}`);
    await page.fill('[data-hmm-form] input[name="badge_text"]', 'SALE');
    await page.selectOption('[data-hmm-form] select[name="badge_color"]', 'danger');
    await page.click('[data-hmm-form] button[type="submit"]');
    await page.waitForSelector('[data-hmm-tree] .hmm-badge-danger', { timeout: 15000 });
    check('builder: saving the form updates the tree in place', (await page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(2) .hmm-badge').textContent()).trim() === 'SALE');

    // ---- drag and drop: the second root before the first
    // Imported titles are empty: the database order is read by the target category of the first two roots.
    const rootTargets = sql(`SELECT item_target_value FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND parent_id = 0 ORDER BY position, item_id LIMIT 2`).split('\n');
    const secondTarget = String(rootTargets[1] || '').replace(/'/g, "''");
    const source = page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(2) > .hmm-row');
    const target = page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(1) > .hmm-row');
    const box = await target.boundingBox();
    await source.dragTo(target, { targetPosition: { x: 40, y: Math.max(2, Math.round(box.height * 0.15)) } });
    await sleep(1500);
    const newFirst = (await page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(1) > .hmm-row .hmm-title').textContent()).trim();
    const dbOrder = sql(`SELECT item_target_value FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND parent_id = 0 ORDER BY position, item_id LIMIT 2`).split('\n');
    check('builder: drag and drop reorders the roots (tree and database)', newFirst === secondTitle && rootTargets.length === 2 && dbOrder[0] === rootTargets[1] && dbOrder[1] === rootTargets[0], `${newFirst} before ${firstTitle} | db categories ${dbOrder.join(',')} (before ${rootTargets.join(',')})`);

    // ---- add a root custom link
    await page.click('[data-hmm-action="add-root"]');
    await page.waitForSelector('[data-hmm-inspector] [data-hmm-form] input[name="item_id"][value="0"]', { state: 'attached', timeout: 15000 });
    await page.fill('[data-hmm-form] input[name="title"]', 'E2E link');
    await page.selectOption('[data-hmm-form] select[name="item_type"]', 'custom');
    await page.fill('[data-hmm-form] input[name="target_custom"]', '{storeurl}e2e-link');
    await page.click('[data-hmm-form] button[type="submit"]');
    await page.waitForFunction(() => [...document.querySelectorAll('[data-hmm-tree] .hmm-title')].some((t) => t.textContent === 'E2E link'), null, { timeout: 15000 });
    check('builder: Add Root Item creates the item and shows it last', (await page.locator('[data-hmm-tree] > .hmm-list > .hmm-node:last-child .hmm-title').textContent()).trim() === 'E2E link');

    if (shots) await page.screenshot({ path: path.join(shots, 'megamenu_admin_builder.png') });

    // ---- store view scope: override the title of the (now) first root
    const storeId = Number(sql('SELECT MIN(store_id) FROM store WHERE store_id > 0'));
    await page.goto(builderHref.replace(/\/$/, '') + '/store/' + storeId + '/', { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-hmm-tree] .hmm-row', { timeout: 30000 });
    await page.click('[data-hmm-tree] > .hmm-list > .hmm-node:nth-child(1) > .hmm-row');
    await page.waitForSelector('[data-hmm-form] [data-hmm-use-default="title"]', { timeout: 15000 });
    check('builder: a store view shows "Use Default Value" and locks the structure fields', (await page.locator('[data-hmm-form] input[name="title"]').isDisabled()) && (await page.locator('[data-hmm-form] select[name="item_type"]').isDisabled()));
    await page.uncheck('[data-hmm-form] [data-hmm-use-default="title"]');
    await page.fill('[data-hmm-form] input[name="title"]', secondTitle + ' (store)');
    await page.click('[data-hmm-form] button[type="submit"]');
    await page.waitForSelector('[data-hmm-tree] .hmm-tag-override', { timeout: 15000 });
    const storeRow = sql(`SELECT title FROM hyperion_megamenu_item_store WHERE store_id = ${storeId} AND item_id IN (SELECT item_id FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND item_type = 'category' AND item_target_value = '${secondTarget}')`);
    check('builder: the store view saves a store value, the default title stays', storeRow === secondTitle + ' (store)' && sql(`SELECT COUNT(*) FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND item_type = 'category' AND item_target_value = '${secondTarget}' AND title = ''`) === '1', storeRow);

    // ---- store view scope: an item of the store view alone and a target override of a shared item.
    // A second store view of the same website, when there is one, so the default store view can prove it is untouched.
    const [otherId, otherCode] = sql(`SELECT store_id, code FROM store WHERE store_id > 0 AND is_active = 1 AND store_id <> ${storeId} AND website_id = (SELECT website_id FROM store WHERE store_id = ${storeId}) ORDER BY store_id LIMIT 1`).split('\t');
    const scopeStore = Number(otherId) || storeId;
    const scopeBuilder = builderHref.replace(/\/$/, '') + '/store/' + scopeStore + '/';
    const linkId = Number(sql(`SELECT item_id FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND title = 'E2E link'`));
    await openBuilder(scopeBuilder);
    await page.click('[data-hmm-action="add-root"]');
    await page.waitForSelector('[data-hmm-inspector] [data-hmm-form] input[name="item_id"][value="0"]', { state: 'attached', timeout: 15000 });
    await page.fill('[data-hmm-form] input[name="title"]', 'E2E store item');
    await page.selectOption('[data-hmm-form] select[name="item_type"]', 'custom');
    await page.fill('[data-hmm-form] input[name="target_custom"]', '{storeurl}e2e-only-here');
    const added = await saveForm();
    const storeItem = sql(`SELECT CONCAT(item_id, ':', IFNULL(store_ids, '')) FROM hyperion_megamenu_item WHERE group_id = ${groupId} AND title = 'E2E store item'`);
    const storeItemRows = sql(`SELECT COUNT(*) FROM hyperion_megamenu_item_store WHERE item_id = ${Number(storeItem.split(':')[0]) || 0}`);
    check('builder: an item added in a store view is saved once, as an item of that store view', added.ok === true && storeItem.split(':')[1] === String(scopeStore) && storeItemRows === '0' && await rowByTitle('E2E store item').locator('.hmm-tag-store').count() === 1, `${added.message || ''} | item:stores ${storeItem} | store rows ${storeItemRows}`);

    const useDefaultTarget = '[data-hmm-form] [data-hmm-use-default="item_target_value"]';
    await rowByTitle('E2E link').click();
    await page.waitForSelector(useDefaultTarget, { state: 'attached', timeout: 15000 });
    const targetBoxes = await page.locator(useDefaultTarget).count();
    const targetLocked = await page.locator('[data-hmm-form] input[name="target_custom"]').isDisabled();
    // The label must drive the one box of the form.
    await page.click('[data-hmm-form] label[for="hmm-use-default-item_target_value"]');
    const unticked = !(await page.isChecked(useDefaultTarget));
    check('builder: the target has one "Use Default Value" box, its label unlocks the target field', targetBoxes === 1 && targetLocked && unticked && !(await page.locator('[data-hmm-form] input[name="target_custom"]').isDisabled()), `${targetBoxes} box(es), locked before ${targetLocked}, unticked ${unticked}`);
    await page.fill('[data-hmm-form] input[name="target_custom"]', '{storeurl}e2e-override');
    const overridden = await saveForm();
    await openBuilder(scopeBuilder);
    await rowByTitle('E2E link').click();
    await page.waitForSelector(useDefaultTarget, { state: 'attached', timeout: 15000 });
    const storeTarget = sql(`SELECT IFNULL(item_target_value, '') FROM hyperion_megamenu_item_store WHERE store_id = ${scopeStore} AND item_id = ${linkId}`);
    const defaultTarget = sql(`SELECT item_target_value FROM hyperion_megamenu_item WHERE item_id = ${linkId}`);
    check('builder: a store view overrides the target of a shared item and shows the override after a reload', overridden.ok === true && storeTarget === '{storeurl}e2e-override' && defaultTarget === '{storeurl}e2e-link' && !(await page.isChecked(useDefaultTarget)) && (await page.inputValue('[data-hmm-form] input[name="target_custom"]')) === '{storeurl}e2e-override', `${overridden.message || ''} | store "${storeTarget}" | default "${defaultTarget}"`);

    // ---- Default Config: a customer group restriction can be set and cleared again
    const groupsSelect = '[data-hmm-form] select[name="customer_group_ids[]"]';
    await openBuilder(builderHref);
    await rowByTitle('E2E link').click();
    await page.waitForSelector(groupsSelect, { timeout: 15000 });
    const groupValue = await page.evaluate((selector) => document.querySelector(selector).options[0]?.value ?? '', groupsSelect);
    await page.selectOption(groupsSelect, [groupValue]);
    await saveForm();
    const restricted = sql(`SELECT IFNULL(customer_group_ids, 'NULL') FROM hyperion_megamenu_item WHERE item_id = ${linkId}`);
    // The builder fetches the form again after a save: a selection made on the form that is about to be
    // replaced is lost, and the next save sends the restriction once more. Clear it on a freshly loaded form.
    await openBuilder(builderHref);
    await rowByTitle('E2E link').click();
    await page.waitForSelector(groupsSelect, { timeout: 15000 });
    await page.waitForFunction((selector) => document.querySelector(selector)?.selectedOptions.length === 1, groupsSelect, { timeout: 15000 });
    await page.selectOption(groupsSelect, []);
    const cleared = await saveForm();
    await openBuilder(builderHref);
    await rowByTitle('E2E link').click();
    await page.waitForSelector(groupsSelect, { timeout: 15000 });
    const stillSelected = await page.evaluate((selector) => document.querySelector(selector).selectedOptions.length, groupsSelect);
    const clearedValue = sql(`SELECT IFNULL(customer_group_ids, 'NULL') FROM hyperion_megamenu_item WHERE item_id = ${linkId}`);
    check('builder: deselecting every customer group removes the restriction', restricted === groupValue && cleared.ok === true && clearedValue === 'NULL' && stillSelected === 0, `restricted "${restricted}", after clearing "${clearedValue}", ${stillSelected} selected`);

    // ---- the navigation buttons get their listener from the secure renderer (no inline handler)
    await openBuilder(builderHref);
    await Promise.all([
        page.waitForURL((url) => /hyperion_megamenu\/group(\/index)?(\/|$)/.test(url.pathname) && !BUILDER_PATH.test(url.pathname), { timeout: 30000 }).catch(() => {}),
        page.click('#hmm-back'),
    ]);
    const backUrl = new URL(page.url()).pathname;
    await openBuilder(builderHref);
    await Promise.all([
        page.waitForURL((url) => /hyperion_megamenu\/group\/edit\//.test(url.pathname), { timeout: 30000 }).catch(() => {}),
        page.click('#hmm-edit-group'),
    ]);
    const editUrl = new URL(page.url()).pathname;
    check('builder: Back opens the groups grid and Edit Group the form of the group', /hyperion_megamenu\/group(\/index)?(\/|$)/.test(backUrl) && !BUILDER_PATH.test(backUrl) && new RegExp(`group/edit/group_id/${groupId}(/|$)`).test(editUrl), `${backUrl} | ${editUrl}`);
    // Every builder page of the run: the boot, the import, a selection, the saves, the drag, the store views.
    await sleep(300);
    const builderViolations = cspViolations.filter((v) => BUILDER_PATH.test(v.page || ''));
    check('builder: no Content Security Policy violation on the builder pages', builderViolations.length === 0,
        builderViolations.slice(0, 3).map((v) => `${v.disposition} ${v.directive} ${v.blocked} ${String(v.source || '').replace(base, '')}:${v.line}`).join(' | ') || `${cspViolations.length} on other admin pages`);

    // ---- storefront
    const fragment = await (await ctx.request.get(base + '/hyperion/navigation/menu')).text();
    const firstLink = (fragment.match(/<li class="[^"]*"[^>]*><div[^>]*><a [^>]*>([^<]+)/) || ['', ''])[1];
    const defaultLinkTarget = scopeStore === storeId ? 'e2e-override' : 'e2e-link"';
    check('storefront: the fragment shows the group with the new order, the badge and the store title', /data-hyperion-megamenu="e2e_admin_menu"/.test(fragment) && firstLink === secondTitle + ' (store)' && /data-hyperion-badge>SALE</.test(fragment) && fragment.includes(defaultLinkTarget), `first: "${firstLink}"`);
    if (scopeStore === storeId) {
        check('storefront: the store view links to its target override and shows its own item', fragment.includes('e2e-override') && fragment.includes('e2e-only-here') && !fragment.includes('e2e-link"'));
    } else {
        // A cookie-less client, so the store view of the request comes from the URL alone.
        const storeInUrl = sql("SELECT value FROM core_config_data WHERE path = 'web/url/use_store' AND scope = 'default'") === '1';
        const otherUrl = storeInUrl ? `${base}/${otherCode}/hyperion/navigation/menu` : `${base}/hyperion/navigation/menu?___store=${encodeURIComponent(otherCode)}`;
        const api = await apiRequest.newContext({ ignoreHTTPSErrors: true });
        const otherFragment = await (await api.get(otherUrl)).text();
        await api.dispose();
        check('storefront: the store view links to its target override and shows its own item', otherFragment.includes('e2e-override') && otherFragment.includes('e2e-only-here') && !otherFragment.includes('e2e-link"'), `store view ${otherCode}`);
        check('storefront: the default store view keeps the default target and does not show the other store view\'s item', fragment.includes('e2e-link"') && !fragment.includes('e2e-override') && !fragment.includes('e2e-only-here'));
    }
    check('no page errors / HTTP 5xx', problems.length === 0, problems.slice(0, 3).join(' | '));
} finally {
    cleanup();
    await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(JSON.stringify({ base, total: results.length, passed: results.length - failed.length, failed: failed.map((f) => f.name) }, null, 2));
process.exit(failed.length ? 1 : 0);
