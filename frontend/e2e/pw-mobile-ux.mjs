// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
//
// Live check of the storefront on a phone (390 x 844 at device pixel ratio 3
// with touch, and a second pass at 320 x 640 where a block measures the
// layout). Each block runs on its own (`--only <block>`), in this order:
//
//   filter-drawer  the Filters button and the sort select of a category in
//                  the first screen and sticky after a long scroll; the
//                  filter drawer (scroll lock, unchanged root width, focus,
//                  inert page, two filters applied with the drawer open, the
//                  "Show N products" count, chips, address, focus back on the
//                  Filters button, Escape); with the dropdown chunk blocked
//                  the filters are hidden on a phone and shown at 1024 px;
//                  at 1440 px the rail is the same box with and without the
//                  upgraded component;
//   sticky-atc     the add bar of the product page: hidden while the main
//                  button shows, shown past it, the body padding of its
//                  height, the selected variant added from the bar, a missing
//                  option posts nothing and focuses the first open group, no
//                  layout shift;
//   quick-add      the quick add fragment (public, tagged with the product,
//                  a cache HIT the second time, 404 for an unknown product);
//                  the dialog itself once the tiles carry the quick add
//                  control (skipped until then, with the reason);
//   back-restore   two Load more appends, a product opened from page 3 and
//                  Back: the tile at its offset, Load previous keeps the
//                  products in view, a reload of page 3 names its range;
//   header         the header hides on a scroll down and comes back on a
//                  scroll up, never while a drawer is open, the page never
//                  gets wider than the screen; the checkout bar of the cart
//                  shows while the summary's checkout link is off screen.
//
// The cart-bound parts (the add bar, the cart bar) run as a guest and as
// roni_cost@example.com (`--who guest|customer|both`, both by default: the
// customer login needs the customer_login reCAPTCHA relaxed on an install
// with keys). `back-restore` switches `hyperion/catalog/infinite_scroll` to
// the button mode for its run and puts it back as it was found. The customer
// pass leaves the products it added in that customer's cart.
// node e2e/pw-mobile-ux.mjs <baseUrl> <slotDir> [--only <block,...>] [--who guest|customer|both] [--shots <dir>]
import { builtChunkPatterns, createHarness, sleep } from './lib/harness.mjs';

const PARTS = ['filter-drawer', 'sticky-atc', 'quick-add', 'back-restore', 'header'];
const h = await createHarness({
    usage: '<baseUrl> <slotDir> [--only filter-drawer,sticky-atc,quick-add,back-restore,header] [--who guest|customer|both] [--shots <dir>]',
    parts: PARTS,
});
const { base, u, check, skip, newJourney, noProblems, shot, compose, withConfig, banVarnish } = h;
const who = h.valueOf('--who') ?? 'both';
if (!['guest', 'customer', 'both'].includes(who)) {
    console.error('--who takes guest, customer or both');
    process.exit(2);
}
const PASSES = who === 'both' ? ['guest', 'customer'] : [who];

const CATEGORY = u('/women/tops-women.html');
const CONFIGURABLE = u('/chaz-kangeroo-hoodie.html');
const SIMPLE = u('/joust-duffle-bag.html');
const CART_PRODUCTS = [u('/joust-duffle-bag.html'), u('/fusion-backpack.html'), u('/push-it-messenger-bag.html')];
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 };
const SMALL_PHONE = { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2 };
const PHONES = [['390', PHONE], ['320', SMALL_PHONE]];
const GRID = '#hyperion-product-grid';
const TILES = `${GRID} [data-hyperion-tiles] > li`;
const DRAWER = '#hyperion-filter-drawer';
const FILTERS = '[data-hyperion-filter-open]';
const SORT = `${GRID} select[name="product_list_order"]`;
const FRAGMENT = /\/hyperion\/(category\/filter|catalog\/search)/;
const ADD = /\/checkout\/cart\/add/;
const BAR = '[data-hyperion-sticky-atc]';
const BAR_BUTTON = `${BAR} [data-hyperion-atc]`;
const MAIN_BUTTON = '#product-addtocart-button';
const SWATCH_GROUP = 'hyperion-swatches [part="attribute-group"]';

// Every page of a journey: the deep active element (through open shadow roots) and the layout shifts.
const INIT = [() => {
    window.__hyperionDeepActive = () => {
        let el = document.activeElement;
        while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
        return el;
    };
    window.__hyperionShifts = [];
    try {
        new PerformanceObserver((list) => {
            for (const e of list.getEntries()) window.__hyperionShifts.push({ value: e.value, input: e.hadRecentInput });
        }).observe({ type: 'layout-shift', buffered: true });
    } catch { /* no layout shift entries in this browser */ }
}];
const phoneJourney = (size = PHONE, extra = {}) => newJourney({ phone: true, ...size, initScripts: INIT, ...extra });
const desktopJourney = (width, height, extra = {}) => newJourney({ viewport: { width, height }, initScripts: INIT, ...extra });
const layoutShift = (page) => page.evaluate(() => window.__hyperionShifts.filter((s) => !s.input).reduce((sum, s) => sum + s.value, 0));
const clearShifts = (page) => page.evaluate(() => { window.__hyperionShifts.length = 0; });
const frames = (page, n = 2) => page.evaluate((count) => new Promise((resolve) => {
    let left = count;
    const step = () => (--left <= 0 ? resolve() : requestAnimationFrame(step));
    requestAnimationFrame(step);
}), n);

/** Where an element is against the viewport, and whether it is painted. */
const box = (page, selector) => page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
        top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height,
        shown: cs.visibility === 'visible' && cs.display !== 'none' && r.height > 0,
        inFirstScreen: r.top >= 0 && r.bottom <= innerHeight + 0.5,
        onScreen: r.bottom > 0 && r.top < innerHeight,
        position: cs.position,
    };
}, selector);
const rootWidth = (page) => page.evaluate(() => ({
    rect: document.documentElement.getBoundingClientRect().width,
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
}));
const searchParam = (url, name) => new URL(url, base).searchParams.get(name);
const numberIn = (text) => Number(((text || '').match(/\d+/) || [NaN])[0]);
/** Resolves once htmx has finished the swap the answer started (no element is requesting, swapping or settling) and two frames ran. */
const swapSettled = async (p) => {
    await p.waitForFunction(() => !document.querySelector('.htmx-request, .htmx-swapping, .htmx-settling'), null, { timeout: 15000 }).catch(() => {});
    await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};
/** Waits for a listing fragment answer to an action and for its swap. */
const swapBy = async (page, action, pattern = FRAGMENT) => {
    const [response] = await Promise.all([page.waitForResponse((r) => pattern.test(r.url()), { timeout: 20000 }), action()]);
    await swapSettled(page);
    return response;
};
/**
 * The cache verdict of an answer: the edge rewrites `Cache-Control` for the
 * browser, the origin's value travels in `X-Magento-Cache-Control` on a debug
 * exchange (`X-Magento-Debug: 1`).
 */
const cacheVerdict = (headers) => headers['x-magento-cache-control'] || headers['cache-control'] || '';
const login = async (page) => {
    await page.goto(base + '/customer/account/login/', { waitUntil: 'domcontentloaded' });
    await page.fill('input[name="login[username]"]', 'roni_cost@example.com');
    await page.fill('input[name="login[password]"]', 'roni_cost3@example.com');
    await Promise.all([page.waitForURL(/customer\/account\/?/, { timeout: 20000 }), page.click('form[action*="loginPost"] button[type="submit"]')]);
    return /customer\/account/.test(page.url());
};
/** A journey for a pass: a guest, or the sample customer signed in (false when the login failed). */
const journeyFor = async (pass, size = PHONE) => {
    const j = await phoneJourney(size);
    if (pass === 'customer' && !check(`${pass}: login`, await login(j.page), j.page.url().replace(base, ''))) {
        await j.close();
        return null;
    }
    return j;
};
const definedWithin = (page, tag, timeout = 15000) => page.waitForFunction((name) => !!customElements.get(name), tag, { timeout }).then(() => true, () => false);
/** The form fields a request posted (URL encoded or multipart). */
const postedFields = (request) => {
    const body = request.postData() || '';
    const fields = {};
    if (/^-{2,}/.test(body) || /Content-Disposition/i.test(body)) {
        for (const m of body.matchAll(/name="([^"]+)"\r?\n\r?\n([^\r\n]*)/g)) fields[m[1]] = m[2];
    } else {
        for (const [k, v] of new URLSearchParams(body)) fields[k] = v;
    }
    return fields;
};

// ------------------------------------------------------------ filter drawer
const drawerState = (page) => page.evaluate(([drawerSel, filtersSel, gridSel]) => {
    const drawer = document.querySelector(drawerSel);
    const active = window.__hyperionDeepActive();
    const panel = drawer?.shadowRoot?.querySelector('[part="panel"]');
    const textEntry = !!active && (active.matches('textarea, [contenteditable=""], [contenteditable="true"]')
        || (active.localName === 'input' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes((active.type || 'text').toLowerCase())));
    return {
        open: !!drawer?.hasAttribute('open'),
        locked: document.body.hasAttribute('data-hyperion-scroll-locked'),
        focusInside: !!active && !!drawer && (drawer.contains(active) || !!drawer.shadowRoot?.contains(active)),
        textEntry,
        gridInert: !!document.querySelector(gridSel)?.closest('[inert]'),
        headerInert: !!document.querySelector('.page-header, header[role="banner"]')?.closest('[inert]'),
        role: panel?.getAttribute('role') ?? null,
        modal: panel?.getAttribute('aria-modal') ?? null,
        label: panel?.getAttribute('aria-label') ?? null,
        expanded: document.querySelector(filtersSel)?.getAttribute('aria-expanded') ?? null,
        focusOnFilters: !!active?.matches(filtersSel) && active.isConnected,
        filtersText: (document.querySelector(filtersSel)?.textContent || '').replace(/\s+/g, ' ').trim(),
    };
}, [DRAWER, FILTERS, GRID]);
const listingNumbers = (page) => page.evaluate(([gridSel, tilesSel]) => ({
    toolbarCount: Number(((document.querySelector(`${gridSel} [data-hyperion-toolbar] p`)?.textContent || '').match(/\d+/) || [NaN])[0]),
    tiles: document.querySelectorAll(tilesSel).length,
    limit: Number(document.querySelector(`${gridSel} select[name="product_list_limit"]`)?.value || NaN),
    showN: Number(((document.querySelector('[data-hyperion-filter-close]')?.textContent || '').match(/\d+/) || [NaN])[0]),
    chips: [...document.querySelectorAll(`${gridSel} [data-hyperion-filter-chips] [data-hyperion-filter]`)].map((a) => a.getAttribute('data-hyperion-filter')),
}), [GRID, TILES]);
/** A filter of the drawer to apply: the first visual swatch filter, or the first text filter not named in `except`. */
const drawerOption = (page, kind, except = []) => page.evaluate(([drawerSel, wanted, skipNames]) => {
    const cards = [...document.querySelectorAll(`${drawerSel} details[data-hyperion-filter]`)]
        .filter((d) => !skipNames.includes(d.getAttribute('data-hyperion-filter')));
    const card = wanted === 'visual'
        ? cards.find((d) => d.querySelector('[data-hyperion-swatch-kind="visual"] a[hx-get]'))
        : cards.find((d) => !d.querySelector('[data-hyperion-swatch-kind="visual"]') && d.querySelector('a[hx-get]'));
    if (!card) return null;
    const name = card.getAttribute('data-hyperion-filter');
    const link = card.querySelector('a[hx-get]');
    return { name, value: new URL(link.href).searchParams.get(name) };
}, [DRAWER, kind, except]);
const applyInDrawer = async (page, option) => {
    const card = page.locator(`${DRAWER} details[data-hyperion-filter="${option.name}"]`);
    if (!(await card.evaluate((d) => d.open))) await card.locator('summary').tap();
    await swapBy(page, () => card.locator('a[hx-get]').first().tap());
};

async function filterDrawerPhone(label, size) {
    const j = await phoneJourney(size);
    const { page } = j;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    await definedWithin(page, 'hyperion-dropdown');
    const filters = await box(page, FILTERS);
    const sort = await box(page, SORT);
    check(`${label}: the Filters button and the sort select are in the first screen`, filters?.shown && filters.inFirstScreen && sort?.shown && sort.inFirstScreen, JSON.stringify({ filters, sort }));
    await page.evaluate(() => window.scrollTo(0, 2000));
    await sleep(500);
    const filtersLater = await box(page, FILTERS);
    const sortLater = await box(page, SORT);
    const bar = await box(page, '[data-hyperion-listing-bar]');
    check(`${label}: after scrolling 2000 px both are still on screen in the sticky bar`, filtersLater?.shown && filtersLater.inFirstScreen && sortLater?.shown && sortLater.inFirstScreen && bar?.position === 'sticky',
        JSON.stringify({ filters: filtersLater?.top, sort: sortLater?.top, position: bar?.position, scrollY: await page.evaluate(() => scrollY) }));

    const widthBefore = await rootWidth(page);
    await page.locator(FILTERS).tap();
    await page.waitForSelector(`${DRAWER}[open]`, { state: 'attached', timeout: 10000 });
    await sleep(500);
    const opened = await drawerState(page);
    const widthOpen = await rootWidth(page);
    check(`${label}: the drawer opens as a modal dialog named Filters, the Filters button says it is expanded`, opened.open && opened.role === 'dialog' && opened.modal === 'true' && opened.label === 'Filters' && opened.expanded === 'true', JSON.stringify(opened));
    check(`${label}: the open drawer locks the scroll and leaves the root width as it was`, opened.locked && widthOpen.rect === widthBefore.rect && widthOpen.scroll === widthOpen.client, JSON.stringify({ widthBefore, widthOpen }));
    check(`${label}: the focus is inside the drawer, not on a text field, and the page behind is inert`, opened.focusInside && !opened.textEntry && opened.gridInert && opened.headerInert, JSON.stringify(opened));

    const visual = await drawerOption(page, 'visual');
    if (!visual) {
        check(`${label}: the drawer offers a color filter`, false);
        await j.close();
        return;
    }
    await applyInDrawer(page, visual);
    let numbers = await listingNumbers(page);
    let state = await drawerState(page);
    check(`${label}: a color filter applied in the drawer keeps it open; "Show N products" is the listing count and the grid shows that many (up to a page)`,
        state.open && numbers.showN === numbers.toolbarCount && numbers.tiles === Math.min(numbers.showN, numbers.limit) && numbers.tiles > 0, JSON.stringify(numbers));
    check(`${label}: the chips row shows the filter, the address carries it and the button counts one filter`,
        numbers.chips.join() === visual.name && searchParam(page.url(), visual.name) === visual.value && /\(1\)/.test(state.filtersText), `${numbers.chips.join()}, ${page.url().replace(base, '')}, "${state.filtersText}"`);
    const second = await drawerOption(page, 'text', [visual.name]);
    if (!second) {
        check(`${label}: the drawer offers a second filter`, false);
    } else {
        await applyInDrawer(page, second);
        numbers = await listingNumbers(page);
        state = await drawerState(page);
        check(`${label}: a second filter keeps the drawer open, updates "Show N products", the chips, the address and the button`,
            state.open && numbers.showN === numbers.toolbarCount && numbers.tiles === Math.min(numbers.showN, numbers.limit) && numbers.chips.length === 2
            && searchParam(page.url(), visual.name) === visual.value && searchParam(page.url(), second.name) === second.value && /\(2\)/.test(state.filtersText),
            `${JSON.stringify(numbers)}, ${page.url().replace(base, '')}`);
    }
    await shot(page, `mobile-ux-${label}-drawer-filtered`);
    await page.locator(`${DRAWER} [data-hyperion-filter-close]`).tap();
    await sleep(900);
    state = await drawerState(page);
    const firstTile = await box(page, `${GRID} [data-hyperion-tile]`);
    check(`${label}: "Show N products" closes the drawer, releases the lock, focuses the Filters button and brings the first tile into view`,
        !state.open && !state.locked && state.focusOnFilters && firstTile?.onScreen === true && state.expanded === 'false', JSON.stringify({ state, firstTile: firstTile?.top }));
    await page.locator(FILTERS).tap();
    await page.waitForSelector(`${DRAWER}[open]`, { state: 'attached', timeout: 10000 });
    await sleep(500);
    await page.keyboard.press('Escape');
    await sleep(700);
    state = await drawerState(page);
    check(`${label}: Escape closes the drawer and the focus goes back to the Filters button`, !state.open && !state.locked && state.focusOnFilters, JSON.stringify(state));
    noProblems(j, label);
    await j.close();
}

async function filterDrawerWithoutChunk() {
    const pattern = builtChunkPatterns({ dropdown: ['theme', 'src/js/components/hyperion-dropdown.js'] }).dropdown;
    if (!check('no chunk: the dropdown chunk is in the theme manifest', !!pattern)) return;
    // The blocked chunk rejects its import: these journeys do not judge page errors.
    const blocked = async (j) => { await j.ctx.route(pattern, (route) => route.abort()); return j; };
    const phone = await blocked(await phoneJourney());
    await phone.page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const phoneNav = await phone.page.evaluate(() => {
        const nav = document.querySelector('#hyperion-layered-nav');
        return { defined: !!customElements.get('hyperion-dropdown'), visible: !!nav && nav.checkVisibility() };
    });
    check('no chunk: on a phone the filters stay hidden while the dropdown is not defined', !phoneNav.defined && !phoneNav.visible, JSON.stringify(phoneNav));
    await phone.close();
    const tablet = await blocked(await desktopJourney(1024, 900));
    await tablet.page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const tabletNav = await tablet.page.evaluate(() => {
        const nav = document.querySelector('#hyperion-layered-nav');
        const r = nav?.getBoundingClientRect();
        return { defined: !!customElements.get('hyperion-dropdown'), visible: !!nav && nav.checkVisibility() && r.height > 0 };
    });
    check('no chunk: at 1024 px the filters are shown while the dropdown is not defined', !tabletNav.defined && tabletNav.visible, JSON.stringify(tabletNav));
    await tablet.close();

    // 1440: the rail and the grid are the same boxes before and after the upgrade.
    const rails = async (j) => {
        await j.page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
        await sleep(500);
        return j.page.evaluate(() => {
            const rect = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 2) / 2) : null; };
            const host = document.querySelector('#hyperion-filter-drawer');
            return {
                defined: !!customElements.get('hyperion-dropdown'),
                rail: rect('#hyperion-layered-nav'), grid: rect('#hyperion-product-grid'),
                open: !!host?.hasAttribute('open'), inert: !!document.querySelector('#hyperion-layered-nav')?.closest('[inert]'),
                locked: document.body.hasAttribute('data-hyperion-scroll-locked'),
            };
        });
    };
    const reference = await desktopJourney(1440, 900);
    const upgraded = await rails(reference);
    noProblems(reference, 'desktop 1440');
    await reference.close();
    const plain = await blocked(await desktopJourney(1440, 900));
    const before = await rails(plain);
    await plain.close();
    check('desktop 1440: the rail and the grid are the same boxes with and without the upgraded dropdown, and no drawer state reaches the rail',
        upgraded.defined && !before.defined && JSON.stringify(upgraded.rail) === JSON.stringify(before.rail) && JSON.stringify(upgraded.grid) === JSON.stringify(before.grid)
        && !upgraded.open && !upgraded.inert && !upgraded.locked && !!upgraded.rail && upgraded.rail[3] > 0, JSON.stringify({ upgraded, before }));
}

// ------------------------------------------------------------ sticky add to cart
const barState = (page) => page.evaluate(([barSel, mainSel]) => {
    const bar = document.querySelector(barSel);
    const main = document.querySelector(mainSel);
    if (!bar || !main) return null;
    const r = main.getBoundingClientRect();
    const b = bar.getBoundingClientRect();
    return {
        barVisible: getComputedStyle(bar).visibility === 'visible',
        barHeight: b.height,
        mainOnScreen: r.bottom > 0 && r.top < innerHeight,
        bodyPadding: parseFloat(getComputedStyle(document.body).paddingBlockEnd || getComputedStyle(document.body).paddingBottom),
        mainTop: r.top + scrollY, mainBottom: r.bottom + scrollY,
    };
}, [BAR, MAIN_BUTTON]);
const scrollToMain = (page) => page.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center', behavior: 'instant' }), MAIN_BUTTON);
const scrollPastMain = async (page) => {
    const s = await barState(page);
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), Math.ceil(s.mainBottom + 40));
};
/** Presses the first available option of every swatch group; returns attribute id, option id and label of each. */
const pickVariant = async (page) => {
    const picked = [];
    const groups = page.locator(SWATCH_GROUP);
    for (let i = 0; i < await groups.count(); i++) {
        const option = groups.nth(i).locator('[part="swatch-item"][data-available="true"]').first();
        await option.tap();
        await sleep(250);
        picked.push(await option.evaluate((b) => ({ attribute: b.getAttribute('data-attribute-id'), option: b.getAttribute('data-option-id'), label: b.textContent.replace(/\s+/g, ' ').trim(), pressed: b.getAttribute('aria-pressed') })));
    }
    return picked;
};

async function stickyVisibility(label, size) {
    const j = await phoneJourney(size);
    const { page } = j;
    await page.goto(base + CONFIGURABLE, { waitUntil: 'networkidle' });
    await definedWithin(page, 'hyperion-swatches');
    await clearShifts(page);
    let s = await barState(page);
    if (!check(`${label}: the product page has the add bar and the main Add to Cart button`, !!s)) { await j.close(); return; }
    check(`${label}: at load the bar shows exactly when the main button is off screen`, s.barVisible === !s.mainOnScreen, JSON.stringify(s));
    await scrollToMain(page);
    await sleep(600);
    s = await barState(page);
    check(`${label}: the bar is hidden while the main button is on screen`, s.mainOnScreen && !s.barVisible, JSON.stringify(s));
    await scrollPastMain(page);
    await sleep(600);
    s = await barState(page);
    check(`${label}: the bar shows once the main button is scrolled past`, !s.mainOnScreen && s.barVisible, JSON.stringify(s));
    check(`${label}: the body bottom padding equals the bar height`, Math.abs(s.bodyPadding - s.barHeight) <= 1 && s.barHeight > 0, `${s.bodyPadding} / ${s.barHeight}`);

    // A missing option: nothing is posted, the first open group comes into view with the focus.
    const posts = [];
    const onRequest = (r) => { if (r.method() === 'POST' && ADD.test(r.url())) posts.push(r.url()); };
    page.on('request', onRequest);
    await page.locator(BAR_BUTTON).tap();
    await sleep(1500);
    page.off('request', onRequest);
    const invalid = await page.evaluate(() => {
        const host = document.querySelector('hyperion-swatches');
        const group = host?.shadowRoot?.querySelector('[part="attribute-group"][aria-invalid="true"]');
        const active = window.__hyperionDeepActive();
        const r = active?.getBoundingClientRect();
        return {
            group: group?.getAttribute('data-attribute-id') ?? null,
            focusedGroup: active?.matches?.('[part="swatch-item"]') ? active.getAttribute('data-attribute-id') : null,
            focusOnScreen: !!r && r.top >= 0 && r.bottom <= innerHeight,
            firstGroup: host?.shadowRoot?.querySelector('[part="attribute-group"]')?.getAttribute('data-attribute-id') ?? null,
        };
    });
    check(`${label}: with no option chosen the bar posts nothing and the first group is invalid, on screen and focused`,
        posts.length === 0 && !!invalid.group && invalid.group === invalid.firstGroup && invalid.focusedGroup === invalid.group && invalid.focusOnScreen, JSON.stringify({ posts: posts.length, ...invalid }));
    check(`${label}: no layout shift through the whole sequence`, (await layoutShift(page)) === 0, String(await layoutShift(page)));
    noProblems(j, label);
    await j.close();
}

async function stickyAdd(pass) {
    const j = await journeyFor(pass);
    if (!j) return;
    const { page } = j;
    const label = `add bar (${pass})`;
    await page.goto(base + CONFIGURABLE, { waitUntil: 'networkidle' });
    await definedWithin(page, 'hyperion-swatches');
    await clearShifts(page);
    const picked = await pickVariant(page);
    const variantLine = ((await page.locator('[data-hyperion-sticky-variant]').textContent()) || '').trim();
    check(`${label}: the bar names the chosen variant`, picked.length >= 2 && picked.every((p) => p.pressed === 'true' && variantLine.includes(p.label)), `"${variantLine}" for ${picked.map((p) => p.label).join(', ')}`);
    await scrollPastMain(page);
    await sleep(600);
    const [request] = await Promise.all([
        page.waitForRequest((r) => r.method() === 'POST' && ADD.test(r.url()), { timeout: 15000 }),
        page.locator(BAR_BUTTON).tap(),
    ]);
    const response = await request.response();
    const fields = postedFields(request);
    const added = await page.waitForFunction((sel) => document.querySelector(sel)?.hasAttribute('data-hyperion-added'), BAR_BUTTON, { timeout: 5000 }).then(() => true, () => false);
    check(`${label}: the bar's button posts the product form with the chosen variant and shows the added state`,
        response?.status() === 200 && !!fields.product && !!fields.form_key && picked.every((p) => fields[`super_attribute[${p.attribute}]`] === p.option) && added,
        `${response?.status()}, ${JSON.stringify(Object.fromEntries(Object.entries(fields).filter(([k]) => k !== 'form_key')))}, added ${added}`);
    check(`${label}: adding from the bar shifts nothing`, (await layoutShift(page)) === 0, String(await layoutShift(page)));
    if (pass === 'guest') {
        await page.goto(base + SIMPLE, { waitUntil: 'networkidle' });
        await scrollPastMain(page);
        await sleep(600);
        const [simple] = await Promise.all([
            page.waitForRequest((r) => r.method() === 'POST' && ADD.test(r.url()), { timeout: 15000 }),
            page.locator(BAR_BUTTON).tap(),
        ]);
        const simpleFields = postedFields(simple);
        check(`${label}: on a simple product the bar posts the same form as the main button (product, quantity, form key)`,
            (await simple.response())?.status() === 200 && !!simpleFields.product && !!simpleFields.qty && !!simpleFields.form_key, JSON.stringify(Object.keys(simpleFields)));
    }
    noProblems(j, label);
    await j.close();
}

// ------------------------------------------------------------ quick add
async function quickAdd() {
    const j = await phoneJourney();
    const { page } = j;
    await page.goto(base + CONFIGURABLE, { waitUntil: 'networkidle' });
    const productId = await page.locator('#product_addtocart_form input[name="product"]').inputValue().catch(() => '');
    if (!check('fragment: the configurable product page names its product id', /^\d+$/.test(productId), productId)) { await j.close(); return; }
    const fragmentPath = `/hyperion/product/quickadd/?id=${productId}`;
    const debugGet = async (p) => {
        const r = await j.ctx.request.get(base + p, { headers: { 'X-Magento-Debug': '1', 'HX-Request': 'true' }, maxRedirects: 0 });
        return { status: r.status(), headers: r.headers(), text: await r.text() };
    };
    banVarnish();
    const first = await debugGet(fragmentPath);
    const second = await debugGet(fragmentPath);
    check('fragment: the quick add fragment is public and a cache HIT the second time',
        first.status === 200 && /public/.test(cacheVerdict(first.headers)) && second.headers['x-magento-cache-debug'] === 'HIT' && /data-hyperion-quick-add/.test(first.text),
        `${first.status} ${cacheVerdict(first.headers)}, ${first.headers['x-magento-cache-debug']} then ${second.headers['x-magento-cache-debug']}`);
    // The tags are only readable at the origin: the edge strips them.
    let tags;
    try {
        tags = compose('php-fpm', `curl -s -D - -o /dev/null -H "Host: ${new URL(base).host}" -H "X-Forwarded-Proto: https" -H "HX-Request: true" "http://web:8080${fragmentPath}" | grep -i "^X-Magento-Tags" || true`);
    } catch (e) {
        tags = `origin not reachable: ${String(e?.message ?? e).split('\n')[0]}`;
    }
    check('fragment: the answer is tagged with the product', new RegExp(`(^|[ ,:])cat_p_${productId}(,|\\s|$)`).test(tags), tags.trim().slice(0, 200));
    const unknown = await debugGet('/hyperion/product/quickadd/?id=999999999');
    check('fragment: an unknown product id answers 404, not stored', unknown.status === 404 && !/public/.test(cacheVerdict(unknown.headers)), `${unknown.status} ${cacheVerdict(unknown.headers)}`);
    skip('fragment: 404 for a disabled product', 'needs a fixture that disables one product and enables it again; not part of this script yet');

    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const triggers = await page.locator(`${GRID} [data-hyperion-quick-add]`).count();
    if (triggers === 0) {
        skip('dialog: open, skeleton, one request, options, add, focus back, badge, second open without a request',
            'the product tiles carry no quick add control: the dialog is not wired to the tiles yet');
        noProblems(j, 'quick add');
        await j.close();
        return;
    }
    await definedWithin(page, 'hyperion-quick-add');
    const trigger = page.locator(`${GRID} [data-hyperion-quick-add]`).first();
    const badge = async () => numberIn(await page.locator('#hyperion-mini-cart-count').textContent().catch(() => '')) || 0;
    const badgeBefore = await badge();
    const quickRequests = () => j.requests.filter((r) => /\/hyperion\/product\/quickadd/.test(r.url)).length;
    const requestsBefore = quickRequests();
    await trigger.tap();
    const opened = await page.evaluate(() => {
        const dialog = document.getElementById('hyperion-quick-add');
        return { open: !!dialog?.open, skeleton: !!dialog?.querySelector('[data-hyperion-quick-add-skeleton]'), focus: !!document.activeElement?.matches('[data-hyperion-quick-add-close]') };
    });
    check('dialog: it opens at once with the skeleton and the focus on its close button', opened.open && opened.skeleton && opened.focus, JSON.stringify(opened));
    await page.waitForSelector('#hyperion-quick-add [data-hyperion-quick-add-content]', { timeout: 15000 });
    await sleep(500);
    check('dialog: one fragment request', quickRequests() - requestsBefore === 1, String(quickRequests() - requestsBefore));
    const groups = page.locator(`#hyperion-quick-add ${SWATCH_GROUP}`);
    for (let i = 0; i < await groups.count(); i++) await groups.nth(i).locator('[part="swatch-item"][data-available="true"]').first().tap();
    const [addRequest] = await Promise.all([
        page.waitForRequest((r) => r.method() === 'POST' && ADD.test(r.url()), { timeout: 15000 }),
        page.locator('#hyperion-quick-add [data-hyperion-atc]').first().tap(),
    ]);
    await addRequest.response();
    await sleep(1200);
    const closed = await page.evaluate(() => ({ open: !!document.getElementById('hyperion-quick-add')?.open, focusOnTrigger: !!document.activeElement?.matches('[data-hyperion-quick-add]') }));
    check('dialog: the add closes it, the focus goes back to the opener and the cart badge counts one more', !closed.open && closed.focusOnTrigger && (await badge()) === badgeBefore + 1, `${JSON.stringify(closed)}, badge ${badgeBefore} -> ${await badge()}`);
    const again = quickRequests();
    await trigger.tap();
    await sleep(800);
    check('dialog: opening the same product again makes no request', quickRequests() === again && (await page.evaluate(() => !!document.getElementById('hyperion-quick-add')?.open)), String(quickRequests() - again));
    await page.keyboard.press('Escape');
    noProblems(j, 'quick add');
    await j.close();
}

// ------------------------------------------------------------ back restore
async function backRestore() {
    withConfig('infinite loading in the button mode', { 'hyperion/catalog/infinite_scroll': 'button' });
    const j = await phoneJourney();
    const { page } = j;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const limit = Number(await page.locator(`${GRID} select[name="product_list_limit"]`).inputValue());
    for (let n = 1; n <= 2; n++) {
        await swapBy(page, () => page.locator('[data-hyperion-load-more-button]').tap(), /append=1/);
    }
    const tiles = await page.locator(TILES).count();
    check('two Load more appends: the address names page 3', searchParam(page.url(), 'p') === '3' && tiles === 3 * limit, `${page.url().replace(base, '')}, ${tiles} tiles`);
    const target = page.locator(`${TILES} [data-hyperion-tile]`).nth(29);
    const productId = await target.getAttribute('data-product-id');
    await target.evaluate((tile) => window.scrollBy({ top: tile.getBoundingClientRect().top - 300, behavior: 'instant' }));
    await sleep(400);
    const offset = await target.evaluate((tile) => tile.getBoundingClientRect().top);
    const listingUrl = page.url();
    await Promise.all([page.waitForURL((url) => url.href !== listingUrl, { timeout: 20000 }), target.locator('h2 a').tap()]);
    await page.waitForLoadState('load');
    await page.goBack({ waitUntil: 'load' });
    await page.waitForLoadState('networkidle');
    // The position is restored when the listing script installs; wait until the scroll position holds still.
    let lastY = -1;
    for (let i = 0; i < 20; i++) {
        const y = await page.evaluate(() => scrollY);
        if (y === lastY && y > 0) break;
        lastY = y;
        await sleep(250);
    }
    const restored = await page.evaluate((id) => {
        const tile = document.querySelector(`#hyperion-product-grid [data-hyperion-tile][data-product-id="${id}"]`);
        return {
            found: !!tile, top: tile ? tile.getBoundingClientRect().top : null, record: sessionStorage.getItem('hyperion_listing_return'),
            restoration: history.scrollRestoration, navigation: performance.getEntriesByType('navigation')[0]?.type || '',
        };
    }, productId);
    check('Back from the product: the tapped tile is on the page again, within 4 px of where it was',
        restored.found && Math.abs(restored.top - offset) <= 4 && searchParam(page.url(), 'p') === '3', `${JSON.stringify(restored)}, was ${offset}`);
    check('Back from the product: the position record is used up and the browser restores scrolling again', restored.record === null && restored.restoration === 'auto', JSON.stringify(restored));
    const previous = page.locator('[data-hyperion-load-previous-button]');
    const previousText = ((await previous.textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    check('Back from the product: "Load previous products" is offered', /Load previous products/.test(previousText), previousText);
    await previous.scrollIntoViewIfNeeded();
    await sleep(300);
    const anchor = await page.evaluate(() => {
        const tile = [...document.querySelectorAll('#hyperion-product-grid [data-hyperion-tile]')].find((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; });
        return tile ? { id: tile.getAttribute('data-product-id'), top: tile.getBoundingClientRect().top } : null;
    });
    const before = await page.locator(TILES).count();
    await clearShifts(page);
    await swapBy(page, () => previous.tap(), /append=prev/);
    const anchored = anchor ? await page.evaluate((id) => document.querySelector(`#hyperion-product-grid [data-hyperion-tile][data-product-id="${id}"]`)?.getBoundingClientRect().top ?? null, anchor.id) : null;
    check('Load previous: page 2 is inserted above and the first tile in view keeps its position within 4 px',
        (await page.locator(TILES).count()) === before + limit && !!anchor && anchored !== null && Math.abs(anchored - anchor.top) <= 4,
        `${before} -> ${await page.locator(TILES).count()} tiles, ${anchor?.top} -> ${anchored}`);
    await page.goto(`${base}${CATEGORY}?p=3`, { waitUntil: 'networkidle' });
    const statusText = ((await page.locator('[data-hyperion-load-more-status]').textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
    const range = statusText.match(/Showing (\d+) to (\d+) of (\d+) products/);
    check('a reload of page 3 names the range it shows', !!range && Number(range[1]) === 2 * limit + 1 && Number(range[2]) === Math.min(3 * limit, Number(range[3])), statusText);
    noProblems(j, 'back restore');
    await j.close();
}

// ------------------------------------------------------------ header
const headerState = (page) => page.evaluate(() => {
    const wrapper = document.querySelector('.page-header');
    return {
        hidden: document.documentElement.hasAttribute('data-hyperion-header-hidden'),
        translate: wrapper ? getComputedStyle(wrapper).translate : null,
        bottom: wrapper ? wrapper.getBoundingClientRect().bottom : null,
        scrollY,
        wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
});
const scrollInSteps = async (page, distance, step = 60) => {
    const sign = Math.sign(distance);
    for (let moved = 0; moved < Math.abs(distance); moved += step) {
        await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: 'instant' }), sign * step);
        await frames(page, 2);
    }
    await sleep(400);
};

async function headerScroll(label, size) {
    const j = await phoneJourney(size);
    const { page } = j;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    await definedWithin(page, 'hyperion-dropdown');
    await scrollInSteps(page, 400);
    let s = await headerState(page);
    check(`${label}: a scroll down hides the header and the page stays as wide as the screen`, s.hidden && s.bottom <= 0.5 && !s.wide, JSON.stringify(s));
    await scrollInSteps(page, -30, 10);
    s = await headerState(page);
    check(`${label}: a scroll up shows it again`, !s.hidden && s.bottom > 0 && !s.wide, JSON.stringify(s));

    for (const [name, opener, openSelector] of [
        ['menu drawer', '.page-header hyperion-dropdown[placement="drawer"] [slot="trigger"]', '.page-header hyperion-dropdown[placement="drawer"][open]'],
        ['filter drawer', FILTERS, `${DRAWER}[open]`],
    ]) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await sleep(400);
        await page.locator(opener).first().tap();
        await page.waitForSelector(openSelector, { state: 'attached', timeout: 10000 });
        await sleep(500);
        await page.evaluate(() => {
            for (let i = 1; i <= 8; i++) setTimeout(() => window.scrollBy({ top: 80, behavior: 'instant' }), i * 40);
        });
        await sleep(900);
        s = await headerState(page);
        check(`${label}: the header never hides while the ${name} is open`, !s.hidden && !s.wide, JSON.stringify(s));
        await page.keyboard.press('Escape');
        await sleep(700);
        const back = await page.evaluate((sel) => !!window.__hyperionDeepActive()?.closest?.(sel), opener);
        check(`${label}: Escape closes the ${name} and the focus goes back to its opener`, back && (await page.locator(openSelector).count()) === 0);
    }
    check(`${label}: no layout shift while the header hides and shows`, (await layoutShift(page)) === 0, String(await layoutShift(page)));
    noProblems(j, label);
    await j.close();
}

async function cartBar(pass) {
    const j = await journeyFor(pass);
    if (!j) return;
    const { page } = j;
    const label = `cart bar (${pass})`;
    for (const product of CART_PRODUCTS) {
        await page.goto(base + product, { waitUntil: 'networkidle' });
        await Promise.all([
            page.waitForResponse((r) => r.request().method() === 'POST' && ADD.test(r.url()), { timeout: 15000 }),
            page.locator(MAIN_BUTTON).tap(),
        ]);
        await sleep(500);
    }
    await page.goto(base + '/checkout/cart/', { waitUntil: 'networkidle' });
    const read = () => page.evaluate(() => {
        const bar = document.querySelector('[data-hyperion-checkout-bar]');
        const target = bar ? document.getElementById(bar.getAttribute('data-hyperion-sticky-for') || '') : null;
        if (!bar || !target) return null;
        const b = bar.getBoundingClientRect();
        const t = target.getBoundingClientRect();
        return {
            barVisible: getComputedStyle(bar).visibility === 'visible', barBottom: b.bottom, barWidth: b.width, innerHeight, innerWidth,
            targetOnScreen: t.bottom > 0 && t.top < innerHeight, targetTop: t.top + scrollY, targetBottom: t.bottom + scrollY,
        };
    });
    let s = await read();
    if (!check(`${label}: the cart has the checkout bar and the summary's checkout link`, !!s)) { await j.close(); return; }
    // The off screen position: the top of the page when the link is further down, past the link otherwise.
    if (s.targetOnScreen) await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), Math.ceil(s.targetBottom + 40));
    await sleep(600);
    s = await read();
    check(`${label}: the bar shows at the bottom of the screen, edge to edge, while the summary's checkout link is off screen`,
        !s.targetOnScreen && s.barVisible && Math.abs(s.barBottom - s.innerHeight) <= 1 && Math.abs(s.barWidth - s.innerWidth) <= 1, JSON.stringify(s));
    await page.evaluate(() => {
        const bar = document.querySelector('[data-hyperion-checkout-bar]');
        document.getElementById(bar.getAttribute('data-hyperion-sticky-for'))?.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    await sleep(600);
    s = await read();
    check(`${label}: the bar is hidden while the summary's checkout link is on screen`, s.targetOnScreen && !s.barVisible, JSON.stringify(s));
    noProblems(j, label);
    await j.close();
}

await h.runScenarios({
    'filter-drawer': async () => {
        for (const [name, size] of PHONES) await filterDrawerPhone(`phone ${name}`, size);
        await filterDrawerWithoutChunk();
    },
    'sticky-atc': async () => {
        for (const [name, size] of PHONES) await stickyVisibility(`phone ${name}`, size);
        for (const pass of PASSES) await stickyAdd(pass);
    },
    'quick-add': quickAdd,
    'back-restore': backRestore,
    header: async () => {
        for (const [name, size] of PHONES) await headerScroll(`phone ${name}`, size);
        for (const pass of PASSES) await cartBar(pass);
    },
});
