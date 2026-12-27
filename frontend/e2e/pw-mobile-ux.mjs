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
//                  Filters button, Escape); with the chunk that holds the
//                  dropdown blocked (the header group, shared with the
//                  notification and the messages) the filters are hidden
//                  on a phone and shown at 1024 px;
//                  at 1440 px the rail is the same box with and without the
//                  upgraded component;
//   sticky-atc     the add bar of the product page: hidden while the main
//                  button shows, shown past it, the body padding of its
//                  height, the selected variant added from the bar, a missing
//                  option posts nothing and focuses the first open group, no
//                  layout shift;
//   quick-add      the quick add fragment (public, tagged with the product,
//                  a cache HIT the second time, 404 for an unknown product);
//                  the dialog opened from the "Choose options" link of a
//                  configurable tile: a bottom sheet with the skeleton, one
//                  fragment request, the product, the options as toggle
//                  buttons, the quantity stepper and Add to Cart; a missing
//                  option posts nothing, an add the server refuses keeps
//                  the dialog open with its message, an add closes it with
//                  the toast (or the mini-cart when the store opens it),
//                  Escape and the close button give the focus back to the
//                  tile link, a second open makes no request; the filtered
//                  color preselected, every option with a low "Swatches per
//                  Product", the plain link without JavaScript;
//   tile-height    the listing tiles at 390 px with the rating row hidden
//                  on phones (the default) and shown: the tallest tile, the
//                  row's display, and tiles with and without reviews of the
//                  same height;
//   back-restore   two Load more appends, a product opened from page 3 and
//                  Back: the tile at its offset, Load previous keeps the
//                  products in view, a reload of page 3 names its range;
//   header         the header hides on a scroll down and comes back on a
//                  scroll up, never while a drawer is open, the page never
//                  gets wider than the screen; the same on a desktop page
//                  (1366 x 800, a mouse), where an open menu of the header
//                  holds it, and each of the two store settings switches
//                  its own width off; the checkout bar of the cart shows
//                  while the summary's checkout link is off screen.
//   sign-out       a signed in customer on a phone: the navigation drawer shows
//                  who is signed in above a line and, below its quick links
//                  and a second line, the Sign Out button of the account menu
//                  in the full width, also with a very long name; the link ends the
//                  session, the drawer of the next page and the drawer of a
//                  page that was open meanwhile have none; a guest's drawer
//                  has none, and the HTML of a cached page never has one; the
//                  menu of the account pages is a closed disclosure that offers
//                  Sign Out, and the link ends the session.
//
// The cart-bound parts (the add bar, the cart bar) run as a guest and as
// roni_cost@example.com (`--who guest|customer|both`, both by default: the
// customer login needs the customer_login reCAPTCHA relaxed on an install
// with keys); the quick add dialog runs for both too. Settings switched for
// a block and put back as they were found (also on an interruption):
// `hyperion/catalog/infinite_scroll` (button mode, `back-restore`),
// `catalog/frontend/swatches_per_product` (2, `quick-add`),
// `hyperion/catalog/tile_hide_rating_mobile` (1, then 0, `tile-height`) and
// the two header settings `hyperion/design/header_autohide` and
// `hyperion/design/header_autohide_desktop` (each one off in turn, then
// both, `header`). The customer pass leaves the products it added in that
// customer's cart.
// node e2e/pw-mobile-ux.mjs <baseUrl> <slotDir> [--only <block,...>] [--who guest|customer|both] [--shots <dir>]
import { builtChunkPatterns, createHarness, sleep } from './lib/harness.mjs';
import { settled } from './lib/quick-add.mjs';
import { ORIGIN } from './lib/edge-mode.mjs';

const PARTS = ['filter-drawer', 'sticky-atc', 'quick-add', 'tile-height', 'back-restore', 'header', 'sign-out'];
const h = await createHarness({
    usage: '<baseUrl> <slotDir> [--only filter-drawer,sticky-atc,quick-add,tile-height,back-restore,header,sign-out] [--who guest|customer|both] [--shots <dir>]',
    parts: PARTS,
});
const { base, u, check, skip, newJourney, noProblems, shot, compose, withConfig, banVarnish, scopedOverrides } = h;
const who = h.valueOf('--who') ?? 'both';
if (!['guest', 'customer', 'both'].includes(who)) {
    console.error('--who takes guest, customer or both');
    process.exit(2);
}
const PASSES = who === 'both' ? ['guest', 'customer'] : [who];

const CATEGORY = u('/women/tops-women.html');
const MEN_TOPS = u('/men/tops-men.html');
const BAGS = u('/gear/bags.html');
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
/** One part of a block: a throw is its own failure and the next part still runs. */
const part = async (name, run) => {
    try {
        await run();
    } catch (e) {
        check(`${name}: ran to its end`, false, String(e?.message ?? e).split('\n')[0]);
    }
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
    const openCards = await page.evaluate((sel) => [...document.querySelectorAll(`${sel} details[data-hyperion-filter][open]`)].map((d) => d.getAttribute('data-hyperion-filter')), DRAWER);
    check(`${label}: no other filter group opens by itself after a filter is applied`, openCards.every((name) => name === visual.name), openCards.join());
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
    // The manifest key of the dropdown names the file that holds it: a chunk group (`header`) that also holds the
    // notification, the messages and the header libraries, and that the listing, sidebar and mini-cart chunks import.
    // Blocking it keeps every one of them from loading, so the checks below only judge markup and CSS that stand on
    // their own, and the defined state of the dropdown says the block worked.
    const pattern = builtChunkPatterns({ dropdown: ['theme', 'src/js/components/hyperion-dropdown.js'] }).dropdown;
    if (!check('no chunk: the theme manifest names the chunk that holds the dropdown', !!pattern, String(pattern))) return;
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
        picked.push(await option.evaluate((b) => ({ attribute: b.getAttribute('data-attribute-id'), option: b.getAttribute('data-option-id'), label: b.textContent.replace(/\s+/g, ' ').trim(), checked: b.getAttribute('aria-checked') })));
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
    check(`${label}: the bar names the chosen variant`, picked.length >= 2 && picked.every((p) => p.checked === 'true' && variantLine.includes(p.label)), `"${variantLine}" for ${picked.map((p) => p.label).join(', ')}`);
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
        tags = compose('php-fpm', `curl -s -D - -o /dev/null -H "Host: ${new URL(base).host}" -H "X-Forwarded-Proto: https" -H "HX-Request: true" "${ORIGIN}${fragmentPath}" | grep -i "^X-Magento-Tags" || true`);
    } catch (e) {
        tags = `origin not reachable: ${String(e?.message ?? e).split('\n')[0]}`;
    }
    check('fragment: the answer is tagged with the product', new RegExp(`(^|[ ,:])cat_p_${productId}(,|\\s|$)`).test(tags), tags.trim().slice(0, 200));
    const unknown = await debugGet('/hyperion/product/quickadd/?id=999999999');
    check('fragment: an unknown product id answers 404, not stored', unknown.status === 404 && !/public/.test(cacheVerdict(unknown.headers)), `${unknown.status} ${cacheVerdict(unknown.headers)}`);
    skip('fragment: 404 for a disabled product', 'needs a fixture that disables one product and enables it again; not part of this script yet');

    noProblems(j, 'quick add fragment');
    await j.close();
}

const QUICK = '#hyperion-quick-add';
const QUICK_TRIGGER = `${GRID} a[data-hyperion-quick-add]`;
const QUICK_FRAGMENT = /\/hyperion\/product\/quickadd/;
// A tap to the open dialog, the download of the dialog's chunk on a first intent included (no throttling here).
const OPEN_LIMIT_MS = 2000;
const QUICK_SWATCHES = `${QUICK} hyperion-swatches`;
/** The trigger of one product on the listing (the first tile that carries it). */
const triggerOf = (page, id) => page.locator(`${GRID} a[data-hyperion-quick-add="${id}"]`).first();
/** Every quick add link of the listing next to what its tile says about the product. */
const triggerFacts = (page) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((a) => {
    const tile = a.closest('[data-hyperion-tile]');
    return {
        id: a.getAttribute('data-hyperion-quick-add'), tileId: tile?.getAttribute('data-product-id') ?? null,
        popup: a.getAttribute('aria-haspopup'), controls: a.getAttribute('aria-controls'),
        href: a.href, titleHref: tile?.querySelector('h2 a')?.href ?? null,
        name: (tile?.querySelector('h2 a')?.textContent || '').replace(/\s+/g, ' ').trim(),
    };
}), QUICK_TRIGGER);
/** The dialog as the shopper meets it: open state, geometry against the viewport, what the body shows, focus, name. */
const dialogState = (page) => page.evaluate((sel) => {
    const dialog = document.querySelector(sel);
    if (!dialog) return null;
    const r = dialog.getBoundingClientRect();
    const body = dialog.querySelector('[data-hyperion-quick-add-body]');
    const shown = (el) => !!el && el.checkVisibility();
    const container = [...(body?.querySelectorAll('[data-hyperion-quick-add-product]') ?? [])].find((el) => !el.hidden);
    const content = container?.querySelector('[data-hyperion-quick-add-content]');
    const active = window.__hyperionDeepActive();
    let modal = false;
    try { modal = dialog.matches(':modal'); } catch { /* no :modal in this browser */ }
    const toast = document.getElementById('hyperion-notification');
    return {
        open: dialog.open, modal,
        rect: { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height },
        viewport: { width: document.documentElement.getBoundingClientRect().width, height: innerHeight },
        skeleton: shown(body?.querySelector('[data-hyperion-quick-add-skeleton]')),
        content: shown(content), productId: content?.getAttribute('data-hyperion-quick-add-content') ?? null,
        name: (dialog.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
            .map((id) => (document.getElementById(id)?.textContent || '').replace(/\s+/g, ' ').trim()).join(' '),
        focusClose: !!active?.matches?.('[data-hyperion-quick-add-close]'),
        alert: (dialog.querySelector('[data-hyperion-quick-add-alert]')?.textContent || '').replace(/\s+/g, ' ').trim(),
        toast: toast && !toast.hidden ? { tone: toast.getAttribute('data-tone') || '', inside: dialog.contains(toast), text: toast.innerText.replace(/\s+/g, ' ').trim() } : null,
    };
}, QUICK);
/** The phone sheet: on the bottom edge, edge to edge, min(85% of the viewport, 34rem) high. */
const isSheet = (s) => !!s && Math.abs(s.rect.bottom - s.viewport.height) <= 1 && s.rect.left <= 0.5 && Math.abs(s.rect.width - s.viewport.width) <= 1
    && Math.abs(s.rect.height - Math.min(0.85 * s.viewport.height, 544)) <= 1;
/** The loaded content of one product: its options, the stepper and the button. */
const contentFacts = (page, id) => page.evaluate(([sel, productId]) => {
    const content = document.querySelector(`${sel} [data-hyperion-quick-add-content="${productId}"]`);
    if (!content) return null;
    const root = content.querySelector('hyperion-swatches')?.shadowRoot;
    const groups = [...(root?.querySelectorAll('[part="attribute-group"]') ?? [])];
    const options = [...(root?.querySelectorAll('[part="swatch-item"]') ?? [])];
    return {
        defined: !!customElements.get('hyperion-swatches') && !!root,
        groups: groups.length, labeled: groups.every((g) => g.getAttribute('role') === 'radiogroup' && !!g.getAttribute('aria-labelledby')),
        options: options.length, buttons: options.every((b) => b.localName === 'button' && b.getAttribute('role') === 'radio' && ['true', 'false'].includes(b.getAttribute('aria-checked')) && !b.hasAttribute('aria-pressed')),
        stepper: !!content.querySelector('[data-hyperion-qty-step="-1"]') && !!content.querySelector('[data-hyperion-qty-step="1"]') && !!content.querySelector('input[name="qty"]'),
        qty: content.querySelector('input[name="qty"]')?.value ?? '',
        button: !!content.querySelector('form button[type="submit"][data-hyperion-atc]'),
        image: !!content.querySelector(`#hyperion-quick-add-image-${productId}`),
        name: (content.querySelector('[data-hyperion-quick-add-name]')?.textContent || '').replace(/\s+/g, ' ').trim(),
        invalid: groups.filter((g) => g.getAttribute('aria-invalid') === 'true').map((g) => g.getAttribute('data-attribute-id')),
    };
}, [QUICK, id]);
const contentShown = (page, id) => page.waitForFunction(([sel, productId]) => !!document.querySelector(`${sel} [data-hyperion-quick-add-content="${productId}"]`)?.checkVisibility()
    && !!document.querySelector(`${sel} [data-hyperion-quick-add-content="${productId}"] hyperion-swatches`)?.shadowRoot?.querySelector('[part="swatch-item"]'), [QUICK, id], { timeout: 20000 }).then(() => true, () => false);
/** Presses the first available option of every group of the dialog; returns attribute and option ids. */
const pickInDialog = async (page) => {
    const picked = [];
    const groups = page.locator(`${QUICK_SWATCHES} [part="attribute-group"]`);
    for (let i = 0; i < await groups.count(); i++) {
        const option = groups.nth(i).locator('[part="swatch-item"][data-available="true"]').first();
        await option.tap();
        await sleep(200);
        picked.push(await option.evaluate((b) => ({ attribute: b.getAttribute('data-attribute-id'), option: b.getAttribute('data-option-id'), checked: b.getAttribute('aria-checked') })));
    }
    return picked;
};
/**
 * Sends the add with a quantity no store sells (the real answer of the server is a refusal); the dialog's own
 * stepper may clamp what it shows, so the quantity is rewritten on the way out.
 */
const refusedAdd = async (route) => {
    const request = route.request();
    const body = request.postData() || '';
    const type = (await request.allHeaders())['content-type'] || '';
    let postData;
    if (/multipart/i.test(type)) {
        postData = body.replace(/(name="qty"\r?\n\r?\n)[^\r\n]*/, '$1100000');
    } else {
        const fields = new URLSearchParams(body);
        fields.set('qty', '100000');
        postData = fields.toString();
    }
    await route.continue({ postData });
};
const deepActiveIs = (page, selector) => page.evaluate((sel) => {
    const el = window.__hyperionDeepActive();
    return !!el && el === document.querySelector(sel);
}, selector);

async function quickAddDialog(pass) {
    const j = await journeyFor(pass);
    if (!j) return;
    const { page } = j;
    const label = `dialog (${pass})`;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const facts = await triggerFacts(page);
    const host = await page.evaluate((sel) => ({
        hosts: document.querySelectorAll('hyperion-quick-add').length, open: !!document.querySelector(sel)?.open,
        defined: !!customElements.get('hyperion-quick-add'),
    }), QUICK);
    if (!check(`${label}: the "Choose options" links of the configurable tiles open the quick add (data-hyperion-quick-add is the tile's product, aria-haspopup dialog, aria-controls the dialog, href the product page)`,
        facts.length > 0 && facts.every((f) => f.id === f.tileId && f.popup === 'dialog' && f.controls === 'hyperion-quick-add' && f.href === f.titleHref),
        `${facts.length} links; ${JSON.stringify(facts.find((f) => !(f.id === f.tileId && f.popup === 'dialog' && f.controls === 'hyperion-quick-add' && f.href === f.titleHref)) ?? facts[0] ?? null)}`)) {
        await j.close();
        return;
    }
    check(`${label}: the page prints one closed dialog host and its component loads on intent only`, host.hosts === 1 && !host.open && !host.defined, JSON.stringify(host));

    const { id, name } = facts[0];
    const trigger = `${GRID} a[data-hyperion-quick-add="${id}"]`;
    const quickRequests = () => j.requests.filter((r) => QUICK_FRAGMENT.test(r.url)).length;
    // A slow answer, so the loading state is seen whatever the edge answers.
    const slowFragment = async (route) => { await sleep(800); await route.continue(); };
    await page.route(QUICK_FRAGMENT, slowFragment);
    const before = quickRequests();
    const tappedAt = Date.now();
    await triggerOf(page, id).tap();
    // The tap may arrive while the component chunk still loads (it loads on that intent): the click is performed
    // once it is there. The fragment answer is held 800 ms, so the loading state is still on screen then.
    await page.waitForFunction((sel) => !!document.querySelector(sel)?.open, QUICK, { timeout: 10000 }).catch(() => {});
    // "At once" has a number: the time from the tap to the open dialog, the chunk download of a first intent
    // included (the tap call itself returns after the touch events, well inside the limit).
    const openedAfter = Date.now() - tappedAt;
    // "At once": the dialog is open and modal right after the tap. The sheet slides up from the bottom edge,
    // so its box is read once that transition has finished; its height does not change on the way.
    const tapped = await dialogState(page);
    const openMotion = tapped?.open ? await settled(page, QUICK) : null;
    const loading = await dialogState(page);
    check(`${label}: a tap opens the modal dialog at once as a bottom sheet with the skeleton, the focus on its close button`,
        tapped?.open && tapped.modal && tapped.skeleton && loading?.open && loading.skeleton && !loading.content && loading.focusClose && isSheet(loading)
        && Math.abs(tapped.rect.height - loading.rect.height) <= 0.5 && openedAfter <= OPEN_LIMIT_MS,
        JSON.stringify({ openedAfterMs: openedAfter, limitMs: OPEN_LIMIT_MS, tapped: tapped && { open: tapped.open, modal: tapped.modal, skeleton: tapped.skeleton, rect: tapped.rect }, openMotion, loading }));
    const loaded = await contentShown(page, id);
    await page.unroute(QUICK_FRAGMENT, slowFragment);
    await sleep(300);
    await settled(page, QUICK);
    const ready = await dialogState(page);
    const content = await contentFacts(page, id);
    check(`${label}: one fragment request, then the product replaces the skeleton in the same sheet`,
        loaded && quickRequests() - before === 1 && ready.content && !ready.skeleton && ready.productId === id && isSheet(ready)
        && Math.abs(ready.rect.height - loading.rect.height) <= 0.5 && Math.abs(ready.rect.top - loading.rect.top) <= 0.5,
        `${quickRequests() - before} request(s), ${JSON.stringify({ loading: loading?.rect, ready: ready?.rect, content: ready?.content })}`);
    check(`${label}: the dialog shows the product (image, name, named after it), its options as radio buttons in labeled radio groups, the quantity stepper and Add to Cart`,
        !!content && content.image && content.name === name && ready.name.includes(name) && content.defined && content.groups >= 2 && content.labeled && content.options > 0 && content.buttons
        && content.stepper && content.qty === '1' && content.button, JSON.stringify({ name: ready.name, ...content }));

    // A missing option: nothing is posted and the first group is marked.
    const posts = [];
    const onRequest = (r) => { if (r.method() === 'POST' && ADD.test(r.url())) posts.push(r.url()); };
    page.on('request', onRequest);
    await page.locator(`${QUICK} [data-hyperion-atc]`).tap();
    await sleep(1000);
    page.off('request', onRequest);
    const missing = await contentFacts(page, id);
    check(`${label}: Add to Cart with no option chosen posts nothing, marks the groups and keeps the dialog open`,
        posts.length === 0 && (missing?.invalid.length ?? 0) > 0 && (await dialogState(page)).open, JSON.stringify({ posts: posts.length, invalid: missing?.invalid }));

    const picked = await pickInDialog(page);
    await page.locator(`${QUICK} [data-hyperion-qty-step="1"]`).tap();
    await sleep(300);
    const stepped = await contentFacts(page, id);
    check(`${label}: the options are checked and the plus button raises the quantity to 2`, picked.length >= 2 && picked.every((p) => p.checked === 'true') && stepped?.qty === '2',
        JSON.stringify({ picked, qty: stepped?.qty }));

    // An add the server refuses: the dialog stays open with the message.
    await page.route(ADD, refusedAdd);
    try {
        const [refusedRequest] = await Promise.all([
            page.waitForRequest((r) => r.method() === 'POST' && ADD.test(r.url()), { timeout: 15000 }),
            page.locator(`${QUICK} [data-hyperion-atc]`).tap(),
        ]);
        const refusedResponse = await refusedRequest.response();
        await sleep(1200);
        const refused = await dialogState(page);
        // The alert line is the only message of the refusal: no page toast shows, inside the dialog or outside it.
        check(`${label}: an add the server refuses keeps the dialog open, its alert line says why and no page toast shows`,
            refused.open && refused.alert !== '' && refused.toast === null, JSON.stringify({ status: refusedResponse?.status(), open: refused.open, alert: refused.alert, toast: refused.toast }));
    } finally {
        await page.unroute(ADD, refusedAdd);
    }

    // The add: one POST with the variant and the quantity, the dialog closes.
    const badge = async () => numberIn(await page.locator('#hyperion-mini-cart-count').textContent().catch(() => '')) || 0;
    const badgeBefore = await badge();
    const openAfterAdd = await page.evaluate(() => !!document.querySelector('hyperion-mini-cart')?.hasAttribute('data-open-after-add'));
    const [addRequest] = await Promise.all([
        page.waitForRequest((r) => r.method() === 'POST' && ADD.test(r.url()), { timeout: 15000 }),
        page.locator(`${QUICK} [data-hyperion-atc]`).tap(),
    ]);
    const addResponse = await addRequest.response();
    const fields = postedFields(addRequest);
    check(`${label}: Add to Cart posts the product, the chosen options, the quantity 2 and a form key`,
        addResponse?.status() === 200 && fields.product === id && fields.qty === '2' && !!fields.form_key && picked.every((p) => fields[`super_attribute[${p.attribute}]`] === p.option),
        `${addResponse?.status()}, ${JSON.stringify(Object.fromEntries(Object.entries(fields).filter(([k]) => k !== 'form_key')))}`);
    await page.waitForFunction((n) => (Number(((document.querySelector('#hyperion-mini-cart-count')?.textContent || '').match(/\d+/) || [0])[0]) || 0) > n, badgeBefore, { timeout: 10000 }).catch(() => {});
    await sleep(500);
    const added = await dialogState(page);
    const miniCartOpen = await page.evaluate(() => !!document.querySelector('hyperion-mini-cart')?.hasAttribute('open'));
    if (openAfterAdd) {
        check(`${label}: the add closes the dialog and opens the mini-cart (the store opens it after an add), the badge counts the product`,
            !added.open && miniCartOpen && (await badge()) > badgeBefore, JSON.stringify({ open: added.open, miniCartOpen, badge: [badgeBefore, await badge()] }));
        await page.keyboard.press('Escape');
        await sleep(600);
    } else {
        check(`${label}: the add closes the dialog, shows the success toast, leaves the mini-cart closed, puts the focus back on the tile link and the badge counts the product`,
            !added.open && added.toast?.tone === 'success' && !added.toast.inside && !miniCartOpen && (await deepActiveIs(page, trigger)) && (await badge()) > badgeBefore,
            JSON.stringify({ open: added.open, toast: added.toast, miniCartOpen, focus: await deepActiveIs(page, trigger), badge: [badgeBefore, await badge()] }));
    }

    // A second open of the same product reuses its content; Escape and the close button give the focus back.
    const again = quickRequests();
    await triggerOf(page, id).tap();
    await sleep(800);
    const reopened = await dialogState(page);
    check(`${label}: opening the same product again shows it without a request`, quickRequests() === again && reopened.open && reopened.content && reopened.productId === id, `${quickRequests() - again} request(s), ${JSON.stringify({ open: reopened.open, content: reopened.content })}`);
    const scrollBefore = await page.evaluate(() => scrollY);
    await page.keyboard.press('Escape');
    await sleep(500);
    const escaped = await dialogState(page);
    check(`${label}: Escape closes the dialog, the focus is back on the tile link and the page did not scroll`,
        !escaped.open && (await deepActiveIs(page, trigger)) && (await page.evaluate(() => scrollY)) === scrollBefore && !(await page.evaluate(() => document.body.hasAttribute('data-hyperion-scroll-locked'))),
        JSON.stringify({ open: escaped.open, focus: await deepActiveIs(page, trigger), scroll: [scrollBefore, await page.evaluate(() => scrollY)] }));
    await triggerOf(page, id).tap();
    await sleep(600);
    await page.locator(`${QUICK} [data-hyperion-quick-add-close]`).tap();
    await sleep(500);
    check(`${label}: the close button closes the dialog and the focus is back on the tile link`, !(await dialogState(page)).open && (await deepActiveIs(page, trigger)),
        JSON.stringify({ open: (await dialogState(page)).open, focus: await deepActiveIs(page, trigger) }));
    await shot(page, `mobile-ux-quick-add-${pass}`);
    noProblems(j, label);
    await j.close();
}

/** The value of a filter option the layered navigation of the page offers (`name`), or null. */
const filterValue = (page, name) => page.evaluate((filter) => {
    const link = document.querySelector(`#hyperion-layered-nav details[data-hyperion-filter="${filter}"] a[hx-get]`);
    return link ? new URL(link.href).searchParams.get(filter) : null;
}, name);
/** The options of one attribute in the dialog of a product: their ids and checked states. */
const dialogOptions = (page, id, attribute = null) => page.evaluate(([sel, productId, attr]) => {
    const root = document.querySelector(`${sel} [data-hyperion-quick-add-content="${productId}"] hyperion-swatches`)?.shadowRoot;
    return [...(root?.querySelectorAll('[part="swatch-item"]') ?? [])]
        .filter((b) => attr === null || b.getAttribute('data-attribute-id') === attr)
        .map((b) => ({ attribute: b.getAttribute('data-attribute-id'), option: b.getAttribute('data-option-id'), checked: b.getAttribute('aria-checked') }));
}, [QUICK, id, attribute]);

async function quickAddPreselect() {
    const j = await phoneJourney();
    const { page } = j;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const color = await filterValue(page, 'color');
    if (!check('filtered listing: the category offers a color filter', !!color)) { await j.close(); return; }
    await page.goto(`${base}${CATEGORY}?color=${encodeURIComponent(color)}`, { waitUntil: 'networkidle' });
    const facts = await triggerFacts(page);
    if (!check('filtered listing: the filtered tiles carry the quick add link', facts.length > 0, `${facts.length} links`)) { await j.close(); return; }
    await triggerOf(page, facts[0].id).tap();
    const loaded = await contentShown(page, facts[0].id);
    await sleep(400);
    const options = await dialogOptions(page, facts[0].id);
    const filtered = options.filter((o) => o.option === color);
    check(`filtered listing (?color=${color}): the dialog opens with the filtered color checked before any tap`,
        loaded && filtered.length === 1 && filtered[0].checked === 'true', JSON.stringify({ loaded, filtered, checked: options.filter((o) => o.checked === 'true') }));
    await page.keyboard.press('Escape');
    noProblems(j, 'filtered listing');
    await j.close();
}

async function quickAddAllOptions() {
    const PER_PRODUCT = 'catalog/frontend/swatches_per_product';
    const overridden = scopedOverrides([PER_PRODUCT]);
    if (overridden.length) {
        skip('every option: the dialog lists more options than "Swatches per Product"', `${PER_PRODUCT} is set for a website or store view (${overridden.join(', ')})`);
        return;
    }
    const restore = withConfig('two swatches per product', { [PER_PRODUCT]: '2' });
    try {
        const j = await phoneJourney();
        const { page } = j;
        await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
        // A tile that shows two dots and a "+N" link: its product has more colors than the setting lets the tile show.
        const tile = await page.evaluate((grid) => {
            for (const article of document.querySelectorAll(`${grid} [data-hyperion-tile]`)) {
                const trigger = article.querySelector('a[data-hyperion-quick-add]');
                const dots = [...article.querySelectorAll('[data-hyperion-tile-color]')];
                const more = [...article.querySelectorAll('ul a:not([data-hyperion-tile-color])')].find((a) => /^\+\d+$/.test(a.textContent.trim()));
                if (!trigger || !dots.length || !more) continue;
                return { id: trigger.getAttribute('data-hyperion-quick-add'), dots: dots.length, hidden: Number(more.textContent.trim().slice(1)), attribute: (new URL(dots[0].href).hash.slice(1).split('=')[0]) || null };
            }
            return null;
        }, GRID);
        if (!check('every option: with two swatches per product a tile shows two color dots and a "+N" link', !!tile && tile.dots <= 2, JSON.stringify(tile))) { await j.close(); return; }
        await triggerOf(page, tile.id).tap();
        const loaded = await contentShown(page, tile.id);
        await sleep(400);
        const colors = await dialogOptions(page, tile.id, tile.attribute);
        check('every option: the dialog of that product offers every color, the tile\'s dots and the ones behind "+N"',
            loaded && colors.length === tile.dots + tile.hidden, JSON.stringify({ loaded, tile, dialog: colors.length }));
        await page.keyboard.press('Escape');
        noProblems(j, 'every option');
        await j.close();
    } finally {
        restore();
    }
}

async function quickAddWithoutScript() {
    const j = await phoneJourney(PHONE, { javaScriptEnabled: false });
    const { page } = j;
    await page.goto(base + CATEGORY, { waitUntil: 'domcontentloaded' });
    const href = await page.locator(QUICK_TRIGGER).first().getAttribute('href').catch(() => null);
    if (!check('without JavaScript: the listing prints the "Choose options" link', !!href)) { await j.close(); return; }
    await Promise.all([page.waitForURL((url) => url.href !== base + CATEGORY, { timeout: 20000 }).catch(() => {}), page.locator(QUICK_TRIGGER).first().click()]);
    await page.waitForLoadState('domcontentloaded');
    check('without JavaScript: the "Choose options" link opens the product page', new URL(page.url()).pathname === new URL(href, base).pathname && (await page.locator('#product_addtocart_form').count()) === 1,
        `${page.url().replace(base, '')} for ${href.replace(base, '')}`);
    await j.close();
}

// ------------------------------------------------------------ tile height
const TILE_RATING = 'hyperion/catalog/tile_hide_rating_mobile';
/** Every grid tile of the listing, each scrolled into view once so `content-visibility` renders it before it is measured. */
const tileFacts = (page) => page.evaluate(async (tilesSel) => {
    const items = [...document.querySelectorAll(tilesSel)];
    for (const li of items) {
        li.scrollIntoView({ block: 'center', behavior: 'instant' });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    return items.map((li) => {
        const article = li.querySelector('[data-hyperion-tile]');
        const row = article?.querySelector('[data-hyperion-tile-rating]');
        const img = article?.querySelector('img[data-tile-image]');
        return {
            id: article?.getAttribute('data-product-id') ?? '',
            height: article ? Math.round(article.getBoundingClientRect().height * 4) / 4 : 0,
            marker: !!article?.hasAttribute('data-hyperion-tile-rating-md'),
            rowShown: !!row && getComputedStyle(row).display !== 'none',
            rowHeight: row ? row.getBoundingClientRect().height : -1,
            // How far the content of the row reaches past its box: the boxes of its
            // elements, not scrollHeight (an invisible touch area of a link counts there).
            rowOverflow: row ? Math.max(0, ...[...row.querySelectorAll('*')].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0)
                .map((r) => Math.max(row.getBoundingClientRect().top - r.top, r.bottom - row.getBoundingClientRect().bottom))) : -1,
            reviewed: !!row?.querySelector('.hyperion-stars'),
            firstReview: !!row?.querySelector('[data-hyperion-review-link]'),
            ratio: img ? Number(img.getAttribute('width')) / Number(img.getAttribute('height')) : 0,
        };
    });
}, TILES);
const span = (list) => (list.length ? [Math.min(...list.map((t) => t.height)), Math.max(...list.map((t) => t.height))] : null);
/** Tiles with stars and tiles with the first review link of the first listing that has both. */
const reviewKinds = async (page, first) => {
    for (const [path, tiles] of [[CATEGORY, first], [MEN_TOPS, null], [BAGS, null]]) {
        let list = tiles;
        if (!list) {
            await page.goto(base + path, { waitUntil: 'networkidle' });
            list = await tileFacts(page);
        }
        const withReviews = list.filter((t) => t.reviewed);
        const without = list.filter((t) => t.firstReview);
        if (withReviews.length && without.length) return { path, withReviews, without };
    }
    return null;
};

async function tileHeight() {
    const overridden = scopedOverrides([TILE_RATING]);
    if (overridden.length) {
        skip('tile height: the rating row on phones', `${TILE_RATING} is set for a website or store view (${overridden.join(', ')})`);
        return;
    }
    for (const [value, hidden] of [['1', true], ['0', false]]) {
        const state = hidden ? 'rating row hidden on phones' : 'rating row shown on phones';
        const restore = withConfig(state, { [TILE_RATING]: value });
        try {
            const j = await phoneJourney();
            const { page } = j;
            await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
            const tiles = await tileFacts(page);
            if (!check(`tile height (${state}): the category lists grid tiles`, tiles.length > 0)) { await j.close(); continue; }
            if (hidden) {
                check(`tile height (${state}): at 390 px no tile shows its rating row and every tile carries the phone marker`,
                    tiles.every((t) => !t.rowShown && t.marker), JSON.stringify(tiles.filter((t) => t.rowShown || !t.marker).slice(0, 3)));
                if (tiles.every((t) => Math.abs(t.ratio - 0.8) < 0.01)) {
                    const tallest = Math.max(...tiles.map((t) => t.height));
                    check(`tile height (${state}): with 4:5 images the tallest tile at 390 px is at most 390 px`, tallest <= 390, `${tallest} px, ${tiles.length} tiles`);
                } else {
                    skip(`tile height (${state}): the tallest tile at 390 px`, `the grid images are not 4:5 (${[...new Set(tiles.map((t) => t.ratio.toFixed(3)))].join(', ')}): the bound is set for 4:5`);
                }
            } else {
                check(`tile height (${state}): at 390 px every tile shows its rating row on one 16 px line and no tile carries the phone marker`,
                    tiles.every((t) => t.rowShown && !t.marker && Math.abs(t.rowHeight - 16) <= 0.5 && t.rowOverflow <= 0.5), JSON.stringify(tiles.filter((t) => !t.rowShown || t.marker || Math.abs(t.rowHeight - 16) > 0.5 || t.rowOverflow > 0.5).slice(0, 3)));
            }
            const kinds = await reviewKinds(page, tiles);
            if (!kinds) {
                skip(`tile height (${state}): tiles with and without reviews`, 'no listing of the run shows both a rated product and one without reviews');
            } else {
                check(`tile height (${state}): a tile without reviews (first review link) is as high as a tile with stars`,
                    JSON.stringify(span(kinds.withReviews)) === JSON.stringify(span(kinds.without)),
                    `${kinds.path}: with ${JSON.stringify(span(kinds.withReviews))} (${kinds.withReviews.length}), without ${JSON.stringify(span(kinds.without))} (${kinds.without.length})`);
            }
            await shot(page, `mobile-ux-tiles-${hidden ? 'hidden' : 'shown'}`);
            noProblems(j, `tile height (${state})`);
            await j.close();
            if (hidden) {
                const wide = await desktopJourney(1024, 900);
                await wide.page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
                const wideTiles = await tileFacts(wide.page);
                check(`tile height (${state}): at 1024 px every tile shows its rating row`, wideTiles.length > 0 && wideTiles.every((t) => t.rowShown && Math.abs(t.rowHeight - 16) <= 0.5),
                    JSON.stringify(wideTiles.filter((t) => !t.rowShown).slice(0, 3)));
                await wide.close();
            }
        } finally {
            restore();
        }
    }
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
    // The header hides before the listing bar reaches the top: the bar goes on with the page, then docks at the top.
    const barTop = () => page.evaluate(() => document.querySelector('[data-hyperion-listing-bar]').getBoundingClientRect().top);
    const restingTop = await barTop();
    let hiddenAt = null;
    for (let i = 0; i < 20 && hiddenAt === null; i++) {
        await scrollInSteps(page, 10, 10);
        const now = await headerState(page);
        if (now.hidden) hiddenAt = now.scrollY;
    }
    const barThen = await barTop();
    check(`${label}: the header that hides leaves the Filters and Sort bar in its place while the bar is still in the page`,
        hiddenAt !== null && restingTop - hiddenAt > 1 && Math.abs(barThen - (restingTop - hiddenAt)) <= 1, JSON.stringify({ restingTop, hiddenAt, barThen }));
    await scrollInSteps(page, 400);
    check(`${label}: further down the bar docks at the top of the screen`, Math.abs(await barTop()) <= 1, String(await barTop()));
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

// The desktop page has its own store setting. A mouse wheel scrolls it.
const AUTOHIDE = { mobile: 'hyperion/design/header_autohide', desktop: 'hyperion/design/header_autohide_desktop' };
const wheelInSteps = async (page, distance, step = 60) => {
    const sign = Math.sign(distance);
    for (let moved = 0; moved < Math.abs(distance); moved += step) {
        await page.mouse.wheel(0, sign * step);
        await frames(page, 2);
    }
    await sleep(400);
};
const hidesOnScroll = async (journey, wheel) => {
    const { page } = journey;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    await definedWithin(page, 'hyperion-dropdown');
    if (wheel) {
        await page.mouse.move(683, 500);
        await wheelInSteps(page, 420);
    } else {
        await scrollInSteps(page, 400);
    }
    return { ...(await headerState(page)), modes: await page.evaluate(() => document.querySelector('[data-hyperion-header-autohide]')?.getAttribute('data-hyperion-header-autohide') ?? null) };
};

async function headerDesktop() {
    const label = 'desktop 1366';
    const j = await desktopJourney(1366, 800);
    const { page } = j;
    let s = await hidesOnScroll(j, true);
    check(`${label}: a scroll down hides the header and the page stays as wide as the window`, s.hidden && s.bottom <= 0.5 && !s.wide, JSON.stringify(s));
    await wheelInSteps(page, -30, 10);
    s = await headerState(page);
    check(`${label}: a scroll up shows it again`, !s.hidden && s.bottom > 0 && !s.wide, JSON.stringify(s));

    const openMenus = {
        'account menu': '.page-header hyperion-dropdown[placement="bottom-end"][open]',
        'panel of the menu': '.page-header [data-hyperion-topmenu] > li.is-open',
        'search panel': '.page-header [data-hyperion-search-panel]:not([hidden])',
    };
    for (const [name, opener, away] of [
        ['account menu', (p) => p.locator('.page-header hyperion-dropdown[placement="bottom-end"] [slot="trigger"]').first().click(), true],
        // The pointer stays on the root item: its panel stays open while the wheel turns.
        ['panel of the menu', (p) => p.locator('.page-header [data-hyperion-topmenu] > li:has([data-hyperion-submenu])').first().hover(), false],
        ['search panel', (p) => p.locator('.page-header [data-hyperion-search-toggle]').first().click(), true],
    ]) {
        await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
        await definedWithin(page, 'hyperion-dropdown');
        await opener(page);
        const opened = await page.waitForSelector(openMenus[name], { state: 'attached', timeout: 10000 }).then(() => true, () => false);
        if (away) await page.mouse.move(683, 500);
        await wheelInSteps(page, 420);
        s = await headerState(page);
        const stillOpen = (await page.locator(openMenus[name]).count()) > 0;
        check(`${label}: the header never hides while the ${name} is open`, opened && stillOpen && s.scrollY > 200 && !s.hidden, JSON.stringify({ opened, stillOpen, ...s }));
    }
    check(`${label}: no layout shift while the header hides and shows`, (await layoutShift(page)) === 0, String(await layoutShift(page)));
    noProblems(j, label);
    await j.close();
}

// Each setting switches its own width and leaves the other one alone.
async function headerSettings() {
    const overridden = scopedOverrides(Object.values(AUTOHIDE));
    if (overridden.length) {
        skip('header settings: each one switches its own width', `a header setting is set for a website or store view (${overridden.join(', ')})`);
        return;
    }
    for (const [off, on] of [['desktop', 'mobile'], ['mobile', 'desktop']]) {
        const restore = withConfig(`header autohide: ${off} off`, { [AUTOHIDE[off]]: '0', [AUTOHIDE[on]]: '1' });
        try {
            const phone = await phoneJourney();
            const desktop = await desktopJourney(1366, 800);
            const onPhone = await hidesOnScroll(phone, false);
            const onDesktop = await hidesOnScroll(desktop, true);
            const hides = { mobile: onPhone.hidden, desktop: onDesktop.hidden };
            check(`header settings: with the ${off} one off the header carries "${on}" alone, stays on the ${off} page and hides on the ${on} page`,
                onPhone.modes === on && onDesktop.modes === on && hides[on] && !hides[off] && onPhone.scrollY > 200 && onDesktop.scrollY > 200,
                JSON.stringify({ phone: onPhone, desktop: onDesktop }));
            await phone.close();
            await desktop.close();
        } finally {
            restore();
        }
    }
    const restore = withConfig('header autohide: both off', { [AUTOHIDE.mobile]: '0', [AUTOHIDE.desktop]: '0' });
    try {
        const phone = await phoneJourney();
        const desktop = await desktopJourney(1366, 800);
        const onPhone = await hidesOnScroll(phone, false);
        const onDesktop = await hidesOnScroll(desktop, true);
        check('header settings: with both off the header carries no autohide attribute and stays on both pages',
            onPhone.modes === null && onDesktop.modes === null && !onPhone.hidden && !onDesktop.hidden, JSON.stringify({ phone: onPhone, desktop: onDesktop }));
        await phone.close();
        await desktop.close();
    } finally {
        restore();
    }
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

const NAV_DRAWER = '.page-header hyperion-dropdown[placement="drawer"]';
const DRAWER_ACCOUNT = '#hyperion-remembered-mobile';
const DRAWER_SIGN_OUT_BOX = '#hyperion-sign-out-mobile';
const DRAWER_SIGN_OUT = `${DRAWER_SIGN_OUT_BOX} a[href*="customer/account/logout"]`;
const openNavDrawer = async (page) => {
    await definedWithin(page, 'hyperion-dropdown');
    await page.locator(`${NAV_DRAWER} [slot="trigger"]`).first().tap();
    const opened = await page.waitForSelector(`${NAV_DRAWER}[open]`, { state: 'attached', timeout: 10000 }).then(() => true, () => false);
    await sleep(500);
    return opened;
};
/** The two account boxes of the navigation drawer: their markup, their room and lines, and Sign Out under the quick links. */
const drawerAccount = (page) => page.evaluate(([boxSel, outSel, linkSel, drawerSel]) => {
    const el = document.querySelector(boxSel);
    const out = document.querySelector(outSel);
    if (!el || !out) return null;
    const link = document.querySelector(linkSel);
    link?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const rect = (node) => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
    const row = link && rect(link);
    const quick = [...document.querySelectorAll(`${drawerSel} nav a[href*="catalog/product_compare"]`)].map(rect)[0] ?? null;
    const hit = row && document.elementFromPoint((row.left + row.right) / 2, (row.top + row.bottom) / 2);
    const line = (node, side) => (node ? `${getComputedStyle(node)[`border${side}Width`]} ${getComputedStyle(node)[`border${side}Color`]}` : '');
    const menuRow = [...document.querySelectorAll(`${drawerSel} nav li`)].find((li) => li.getBoundingClientRect().height > 0) ?? null;
    return {
        empty: el.childNodes.length === 0 && out.childNodes.length === 0, height: rect(el).height + rect(out).height, text: el.textContent.replace(/\s+/g, ' ').trim(),
        name: rect(el), menuLine: line(menuRow, 'Bottom'), nameLine: line(el.firstElementChild, 'Bottom'), outLine: line(out.firstElementChild, 'Top'), icon: !!link?.querySelector('svg'),
        link: row, quick, reachable: !!hit && !!link && (hit === link || link.contains(hit)), wide: el.scrollWidth > el.clientWidth || (!!row && row.right > innerWidth),
    };
}, [DRAWER_ACCOUNT, DRAWER_SIGN_OUT_BOX, DRAWER_SIGN_OUT, NAV_DRAWER]);
const drawerFilled = (page) => page.waitForSelector(DRAWER_SIGN_OUT, { state: 'attached', timeout: 15000 }).then(() => true, () => false);

/** The HTML of a category page as the edge stores it has the account boxes of the drawer empty. */
async function cachedDrawer(j, label) {
    const answers = [];
    for (let i = 0; i < 2; i++) answers.push(await j.ctx.request.get(base + CATEGORY, { headers: { 'X-Magento-Debug': '1' } }));
    const verdict = answers[1].headers()['x-magento-cache-debug'] ?? 'no verdict';
    const html = await answers[1].text();
    check(`${label}: a cached category page has the account boxes of the drawer empty and no Sign Out link`,
        verdict === 'HIT' && /<div id="hyperion-remembered-mobile"[^>]*><\/div>/.test(html) && /<div id="hyperion-sign-out-mobile"[^>]*><\/div>/.test(html) && !/href="[^"]*customer\/account\/logout/.test(html), verdict);
}

/** The navigation drawer of a signed in customer names the customer and ends the session. */
async function signOutDrawerCustomer(size, name) {
    const label = `sign out in the drawer (phone ${name})`;
    const j = await journeyFor('customer', size);
    if (!j) return;
    const { page } = j;
    await cachedDrawer(j, label);
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const filled = await drawerFilled(page);
    let s = await drawerAccount(page);
    check(`${label}: the account boxes arrive with the header state and take no room while the drawer is closed`, filled && s?.height === 0, JSON.stringify(s));
    if (!filled || !check(`${label}: the drawer opens`, await openNavDrawer(page))) { await j.close(); return; }
    const customer = ((await page.locator('#hyperion-account-menu [data-hyperion-welcome] p').nth(1).textContent()) || '').trim();
    s = await drawerAccount(page);
    check(`${label}: the drawer names the customer`, customer !== '' && s.text.includes(customer), `"${s.text}" for "${customer}"`);
    check(`${label}: the name sits above the quick links, closed by the line of the menu rows`,
        !!s.quick && s.name.bottom <= s.quick.top && /^1px /.test(s.menuLine) && s.nameLine === s.menuLine, JSON.stringify(s));
    check(`${label}: Sign Out is a button with its icon under the quick links and a line, in their width, at least 44 px high`,
        s.reachable && s.icon && s.outLine === s.menuLine && s.link.height >= 44 && !!s.quick && s.link.top >= s.quick.bottom
        && Math.abs(s.link.left - s.quick.left) <= 1 && Math.abs(s.link.width - s.quick.width) <= 1, JSON.stringify(s));
    await shot(page, `sign-out-drawer-${name}`);
    await page.evaluate((sel) => { document.querySelector(`${sel} [data-hyperion-signed-in] > :last-child`).textContent = 'Maximiliana-Alexandrina '.repeat(8); }, DRAWER_ACCOUNT);
    s = await drawerAccount(page);
    check(`${label}: a very long name leaves Sign Out reachable and the drawer as wide as it was`, s.reachable && !s.wide && s.link.height >= 44, JSON.stringify(s));
    await Promise.all([page.waitForURL(/customer\/account\/logoutSuccess/, { timeout: 20000 }), page.locator(DRAWER_SIGN_OUT).tap()]).catch(() => {});
    check(`${label}: Sign Out leads to the signed out page`, /customer\/account\/logoutSuccess/.test(page.url()), page.url().replace(base, ''));
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const opened = await openNavDrawer(page);
    s = await drawerAccount(page);
    check(`${label}: the drawer of the next page has no Sign Out`, opened && s.empty && s.height === 0, JSON.stringify(s));
    await page.goto(base + '/customer/account/', { waitUntil: 'domcontentloaded' });
    check(`${label}: the session is over, the account page asks to sign in`, /customer\/account\/login/.test(page.url()), page.url().replace(base, ''));
    noProblems(j, label);
    await j.close();
}

/** A page that stays open while the customer signs out elsewhere loses the row with its next header state answer. */
async function signOutDrawerElsewhere() {
    const label = 'sign out in another tab (phone)';
    const j = await journeyFor('customer');
    if (!j) return;
    const { page } = j;
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const filled = await drawerFilled(page);
    await j.ctx.request.get(base + '/customer/account/logout/');
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('hyperion:header-state-refresh')));
    const emptied = await page.waitForFunction((sels) => sels.every((sel) => document.querySelector(sel)?.childNodes.length === 0), [DRAWER_ACCOUNT, DRAWER_SIGN_OUT_BOX], { timeout: 15000 }).then(() => true, () => false);
    const opened = await openNavDrawer(page);
    const s = await drawerAccount(page);
    check(`${label}: the next header state answer empties the account boxes of the open page`, filled && emptied && opened && s.height === 0, JSON.stringify({ filled, emptied, opened, ...s }));
    noProblems(j, label);
    await j.close();
}

/** A guest's drawer has no Sign Out, also after a header state answer. */
async function signOutDrawerGuest() {
    const label = 'drawer of a guest (phone)';
    const j = await journeyFor('guest');
    if (!j) return;
    const { page } = j;
    await cachedDrawer(j, label);
    await page.goto(base + CATEGORY, { waitUntil: 'networkidle' });
    const [answer] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/hyperion/header/state'), { timeout: 15000 }).catch(() => null),
        page.evaluate(() => document.querySelector('[hx-trigger="hyperion:header-state"]')?.dispatchEvent(new Event('hyperion:header-state'))),
    ]);
    await sleep(500);
    const opened = await openNavDrawer(page);
    const s = await drawerAccount(page);
    check(`${label}: no Sign Out, and the empty account boxes take no room`, answer?.status() === 200 && opened && s.empty && s.height === 0 && !s.link, JSON.stringify({ status: answer?.status(), opened, ...s }));
    noProblems(j, label);
    await j.close();
}

/**
 * The menu of the account pages offers Sign Out on a phone too, where the
 * account menu of the header is not shown.
 */
async function signOutPhone() {
    const label = 'sign out (phone)';
    if (!PASSES.includes('customer')) {
        skip(`${label}: the account pages offer Sign Out`, 'the customer pass is off (--who guest)');
        return;
    }
    const j = await journeyFor('customer');
    if (!j) return;
    const { page } = j;
    await page.goto(base + '/customer/account/', { waitUntil: 'networkidle' });
    const headerMenu = await page.locator('#hyperion-account-menu').isVisible().catch(() => false);
    const summary = page.locator('hyperion-account-nav details > summary');
    if (!check(`${label}: the account page has its menu as a closed disclosure`, !headerMenu && await summary.isVisible().catch(() => false), `header menu shown: ${headerMenu}`)) {
        await j.close();
        return;
    }
    await summary.tap();
    const link = page.locator('hyperion-account-nav details a[href*="customer/account/logout"]');
    const size = await link.boundingBox().catch(() => null);
    const offered = check(`${label}: the open menu offers Sign Out, at least 24 px high`,
        !!size && size.height >= 24 && await link.isVisible(), JSON.stringify(size));
    if (offered) {
        await Promise.all([page.waitForURL(/customer\/account\/logoutSuccess/, { timeout: 20000 }), link.tap()]).catch(() => {});
        check(`${label}: Sign Out leads to the signed out page`, /customer\/account\/logoutSuccess/.test(page.url()), page.url().replace(base, ''));
        await page.goto(base + '/customer/account/', { waitUntil: 'domcontentloaded' });
        check(`${label}: the session is over, the account page asks to sign in`, /customer\/account\/login/.test(page.url()), page.url().replace(base, ''));
    }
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
    'quick-add': async () => {
        await part('fragment', quickAdd);
        for (const pass of PASSES) await part(`dialog (${pass})`, () => quickAddDialog(pass));
        await part('filtered listing', quickAddPreselect);
        await part('every option', quickAddAllOptions);
        await part('without JavaScript', quickAddWithoutScript);
    },
    'tile-height': tileHeight,
    'back-restore': backRestore,
    header: async () => {
        for (const [name, size] of PHONES) await headerScroll(`phone ${name}`, size);
        await headerDesktop();
        await headerSettings();
        for (const pass of PASSES) await cartBar(pass);
    },
    'sign-out': async () => {
        if (PASSES.includes('guest')) await part('drawer of a guest', signOutDrawerGuest);
        if (PASSES.includes('customer')) {
            for (const [name, size] of PHONES) await part(`drawer (phone ${name})`, () => signOutDrawerCustomer(size, name));
            await part('sign out in another tab', signOutDrawerElsewhere);
        }
        await part('account pages', signOutPhone);
    },
});
