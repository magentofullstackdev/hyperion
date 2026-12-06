// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Small probes shared by the layout, polish and journey scripts: a request
// counter, the session marker the header state request waits for, the
// horizontal overflow facts of a phone layout and the closed state of the
// drawer panels; the shell of a Magento install for the scripts that switch a
// setting; the cookie notice (its region, its two buttons and their boxes)
// and the text labels of the icon actions of the account order lists.
// Selectors of the storefront that several scripts read are kept here once;
// everything else stays in the scripts.
import { execFileSync } from 'node:child_process';

/**
 * The custom elements whose chunk loads on the first interaction with their trigger (the `ON_INTENT` map of
 * `src/js/entry.js`), tag -> trigger selector. They are undefined after the load by design and defined once
 * their trigger was used. The other intent entries of the map are libraries, not elements.
 */
export const ON_INTENT_ELEMENTS = { 'hyperion-quick-add': '[data-hyperion-quick-add]' };

/**
 * The `hyperion-*` elements of the page: `undefined` lists the tags that should be defined and are not (the
 * intent elements left out), `intentDefined` the intent elements that are already defined.
 *
 * @param {import('@playwright/test').Page} page
 */
export function componentState(page) {
    return page.evaluate((intent) => {
        const tags = [...new Set([...document.querySelectorAll('*')].map((el) => el.localName).filter((n) => n.startsWith('hyperion-')))];
        return {
            undefined: tags.filter((n) => !intent.includes(n) && !customElements.get(n)),
            intentDefined: tags.filter((n) => intent.includes(n) && !!customElements.get(n)),
        };
    }, Object.keys(ON_INTENT_ELEMENTS));
}

/**
 * Resolves true once every `hyperion-*` element of the page that does not load on intent is defined.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} timeout
 */
export function waitForEagerComponents(page, timeout = 20000) {
    return page.waitForFunction((intent) => [...document.querySelectorAll('*')]
        .filter((el) => el.localName.startsWith('hyperion-') && !intent.includes(el.localName))
        .every((el) => customElements.get(el.localName)), Object.keys(ON_INTENT_ELEMENTS), { timeout }).then(() => true).catch(() => false);
}

/**
 * The value of the `X-Magento-Vary` cookie a response sets, `null` when it sets none ('deleted' for a deletion).
 * Await it: the header list of a response is read asynchronously.
 *
 * @param {import('@playwright/test').Response} response
 * @returns {Promise<string|null>}
 */
export async function varyCookieSet(response) {
    const headers = await response.headersArray();
    for (const h of headers) {
        if (h.name.toLowerCase() !== 'set-cookie') continue;
        for (const line of h.value.split('\n')) {
            const m = line.match(/^\s*X-Magento-Vary=([^;]*)/i);
            if (m) return m[1];
        }
    }
    return null;
}

/**
 * The value of the `X-Magento-Vary` cookie the request of a response carried, '' when none.
 *
 * @param {import('@playwright/test').Response} response
 * @returns {Promise<string>}
 */
export async function varyCookieSent(response) {
    const cookie = (await response.request().allHeaders()).cookie ?? '';
    return cookie.match(/(?:^|;\s*)X-Magento-Vary=([^;]*)/)?.[1] ?? '';
}

/** The header state request of the storefront. */
export const HEADER_STATE = /\/hyperion\/header\/state(\/|\?|$)/;

/** The cookies that tell the storefront a visitor has session state (an empty value does not count). */
export const SESSION_MARKERS = ['private_content_version', 'persistent_shopping_cart', 'mage-messages', 'hyperion_state'];

/**
 * Counts the requests of a page whose URL (and request) pass `test`. `count` and `urls` grow as they arrive; `reset()`
 * starts over, `stop()` removes the listener.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(url: string, request: import('@playwright/test').Request) => boolean} test
 */
export function countRequests(page, test) {
    const urls = [];
    const listener = (request) => { if (test(request.url(), request)) urls.push(request.url()); };
    page.on('request', listener);
    return {
        get count() { return urls.length; },
        urls,
        reset() { urls.length = 0; },
        stop() { page.off('request', listener); },
    };
}

/**
 * Gives the context the session marker the server writes at sign in and at the first quote, so the page asks
 * for the header state as it does for a visitor with a session.
 *
 * @param {import('@playwright/test').BrowserContext} ctx
 * @param {string} base the store's base URL
 */
export async function addSessionMarker(ctx, base) {
    await ctx.addCookies([{ name: 'hyperion_state', value: '1', url: base + '/' }]);
}

/**
 * Whether the page's cookies carry a session marker (evaluated in the page).
 *
 * @param {import('@playwright/test').Page} page
 */
export function pageHasSessionMarker(page) {
    return page.evaluate((names) => document.cookie.split(';').map((piece) => piece.trim()).some((piece) => {
        const at = piece.indexOf('=');
        return at > 0 && names.includes(piece.slice(0, at)) && !['', '[]', '%5B%5D'].includes(piece.slice(at + 1));
    }), SESSION_MARKERS);
}

/**
 * The widths that tell whether a page scrolls sideways: the root's scroll and client widths, the layout
 * viewport (`innerWidth`, which a mobile browser widens to fit an overflowing page), the page wrapper's scroll
 * width, and whether the header is hidden by the scroll behavior.
 *
 * @param {import('@playwright/test').Page} page
 */
export function horizontalOverflow(page) {
    return page.evaluate(() => {
        const root = document.documentElement;
        const wrapper = document.querySelector('.page-wrapper');
        return {
            scrollWidth: root.scrollWidth,
            clientWidth: root.clientWidth,
            innerWidth: window.innerWidth,
            wrapper: wrapper ? wrapper.scrollWidth : null,
            headerHidden: root.hasAttribute('data-hyperion-header-hidden'),
            scrollY: Math.round(window.scrollY),
        };
    });
}

/**
 * True when the facts of `horizontalOverflow()` show no sideways scrolling at the given viewport width.
 *
 * @param {{ scrollWidth: number, clientWidth: number, innerWidth: number, wrapper: number|null }} facts
 * @param {number} width
 */
export function noSidewaysScroll(facts, width) {
    return facts.scrollWidth === facts.clientWidth && facts.innerWidth === width && (facts.wrapper === null || facts.wrapper <= width);
}

/**
 * The shadow panels of the drawers (the navigation drawer of the header, the filter drawer of a listing and
 * the mini-cart): their computed `display` and their rectangle in viewport coordinates, null for a drawer the
 * page does not have or that has not rendered its shadow root yet.
 *
 * @param {import('@playwright/test').Page} page
 */
export function drawerPanels(page) {
    return page.evaluate(() => {
        const panel = (host) => {
            const el = host?.shadowRoot?.querySelector('[part="panel"]');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return {
                display: getComputedStyle(el).display,
                rect: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) },
            };
        };
        return {
            menu: panel(document.querySelector('.page-header hyperion-dropdown[placement="drawer"], header hyperion-dropdown[placement="drawer"]')),
            filters: panel(document.querySelector('#hyperion-filter-drawer')),
            minicart: panel(document.querySelector('hyperion-mini-cart')),
        };
    });
}

/**
 * The shell of a Magento install directory (a Docker Compose project with the services php-fpm, db and, when the
 * install has one, varnish): `sql(query)` runs one statement through the mysql client's `-N` output and returns
 * what it printed, `flushCaches()` cleans the configuration and page caches and bans every object of Varnish.
 *
 * @param {string} slotDir
 */
export function installShell(slotDir) {
    const compose = (service, cmd, user) => execFileSync('docker', ['compose', '--project-directory', slotDir, 'exec', '-T', ...(user ? ['-u', user] : []), service, 'bash', '-c', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const sql = (query) => compose('db', `C=$(command -v mariadb || command -v mysql); $C -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e ${JSON.stringify(query)} 2>/dev/null`).trim();
    const flushCaches = () => {
        compose('php-fpm', 'cd /var/www/html && bin/magento cache:flush > /dev/null', 'www-data');
        try {
            compose('varnish', "varnishadm ban 'req.url ~ .' > /dev/null");
        } catch {
            console.log('NOTE  no Varnish answered the ban: the install serves its pages without it');
        }
    };
    return { compose, sql, flushCaches };
}

/** The stored rows of a setting at every scope, as `scope:id=value` lines ('' when there is none). */
export function settingRows(sql, configPath) {
    return sql(`select concat(scope, ':', scope_id, '=', ifnull(value, 'NULL')) from core_config_data where path = '${configPath}' order by scope, scope_id`)
        .split('\n').map((line) => line.trim()).filter(Boolean);
}

// ------------------------------------------------------------------ the cookie notice

/** The cookie notice of the theme: its selectors, the two cookies it writes and the setting that prints it. */
export const COOKIE_NOTICE = {
    notice: '[data-hyperion-cookie-notice]',
    allow: '[data-hyperion-cookie-allow]',
    decline: '[data-hyperion-cookie-decline]',
    consentCookie: 'user_allowed_save_cookie',
    declinedCookie: 'hyperion_cookie_declined',
    setting: 'web/cookie/cookie_restriction',
};

/** The pages the cookie notice checks open in a fresh session, before the store's URL suffix applies (`makeUrl()`). */
export const COOKIE_NOTICE_PAGES = [['home', '/'], ['category', '/women/tops-women.html'], ['product', '/radiant-tee.html']];

/**
 * Turns the cookie restriction mode on at the default scope for `body`, then puts the setting back as it was found
 * and cleans the caches, also when `body` throws (an interrupted run is restored by `runConfig`). A row of the
 * setting at a website or store view scope wins over the default one: it is printed, and the caller's "the notice
 * shows" check reports what the page did.
 *
 * @param {{ set: Function, restore: Function }} runConfig from `makeRunConfig()`
 * @param {{ sql: (query: string) => string, flushCaches: () => void }} shell
 * @param {() => Promise<void>} body
 */
export async function withCookieRestriction(runConfig, shell, body) {
    const others = settingRows(shell.sql, COOKIE_NOTICE.setting).filter((row) => !row.startsWith('default:'));
    if (others.length) console.log(`NOTE  ${COOKIE_NOTICE.setting} is also stored at ${others.join(', ')}: those rows decide for their scope`);
    try {
        runConfig.set(COOKIE_NOTICE.setting, '1');
        shell.flushCaches();
        await body();
    } finally {
        runConfig.restore(COOKIE_NOTICE.setting);
        shell.flushCaches();
    }
}

/**
 * In-page: the facts of the cookie notice. `shown` when it is not hidden and has a box; `regions` counts the
 * rendered regions of the document that carry the notice's name (the `<noscript>` copy renders nothing with
 * scripting on); each button with its box and the computed style that makes its visual weight; `declineFirst`
 * when Decline comes before Allow Cookies in the markup; `textOut` the texts of the notice that are not
 * entirely inside the viewport, inside the notice or inside a box of the notice that hides its overflow.
 *
 * @param {typeof COOKIE_NOTICE} sel
 */
export function cookieNoticeFacts(sel) {
    const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
    const box = (r) => ({ left: Math.round(r.left * 10) / 10, right: Math.round(r.right * 10) / 10, top: Math.round(r.top * 10) / 10, bottom: Math.round(r.bottom * 10) / 10, width: Math.round(r.width * 10) / 10, height: Math.round(r.height * 10) / 10 });
    const width = document.documentElement.getBoundingClientRect().width;
    const notice = document.querySelector(sel.notice);
    if (!notice) return { present: false, shown: false, viewport: { width, height: innerHeight } };
    const nameOf = (el) => {
        const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
        const labelled = clean(ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' '));
        return labelled || clean(el.getAttribute('aria-label'));
    };
    const r = notice.getBoundingClientRect();
    const cs = getComputedStyle(notice);
    const shown = !notice.hidden && notice.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.width > 0 && r.height > 0;
    const name = nameOf(notice);
    const regions = [...document.querySelectorAll('[role="region"], section[aria-label], section[aria-labelledby]')]
        .filter((el) => el.checkVisibility() && name !== '' && nameOf(el) === name).length;
    const button = (selector) => {
        const el = notice.querySelector(selector);
        if (!el) return null;
        const s = getComputedStyle(el);
        const b = el.getBoundingClientRect();
        const side = (p) => `${s[`border${p}Width`]} ${s[`border${p}Style`]} ${s[`border${p}Color`]}`;
        return {
            tag: el.localName,
            type: el.getAttribute('type') ?? '',
            text: clean(el.textContent),
            box: box(b),
            style: {
                height: `${Math.round(b.height * 10) / 10}px`,
                padding: `${s.paddingTop} ${s.paddingRight} ${s.paddingBottom} ${s.paddingLeft}`,
                fontSize: s.fontSize,
                fontWeight: s.fontWeight,
                backgroundColor: s.backgroundColor,
                color: s.color,
                border: ['Top', 'Right', 'Bottom', 'Left'].map(side).join(' | '),
                borderRadius: s.borderRadius,
            },
            outline: `${s.outlineStyle} ${s.outlineWidth}`,
        };
    };
    const allowEl = notice.querySelector(sel.allow);
    const declineEl = notice.querySelector(sel.decline);
    const textOut = [];
    if (shown) {
        const walker = document.createTreeWalker(notice, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = clean(node.textContent);
            const parent = node.parentElement;
            if (!text || !parent || !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            const rects = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
            if (!rects.length) continue;
            const t = { left: Math.min(...rects.map((q) => q.left)), right: Math.max(...rects.map((q) => q.right)), top: Math.min(...rects.map((q) => q.top)), bottom: Math.max(...rects.map((q) => q.bottom)) };
            const outside = (b) => t.left < b.left - 1 || t.right > b.right + 1 || t.top < b.top - 1 || t.bottom > b.bottom + 1;
            let why = '';
            if (outside({ left: 0, right: width, top: 0, bottom: innerHeight })) why = 'outside the viewport';
            for (let n = parent; !why && n && n !== notice.parentElement; n = n.parentElement) {
                const o = getComputedStyle(n);
                const cuts = ['hidden', 'clip', 'auto', 'scroll'].includes(o.overflowX) || ['hidden', 'clip', 'auto', 'scroll'].includes(o.overflowY) || n === notice;
                if (cuts && outside(n.getBoundingClientRect())) why = `outside ${n === notice ? 'the notice' : n.localName}`;
            }
            if (why) textOut.push(`"${text.slice(0, 40)}" ${why}`);
        }
    }
    return {
        present: true,
        shown,
        hidden: notice.hidden,
        role: notice.getAttribute('role') ?? '',
        name,
        regions,
        position: cs.position,
        box: box(r),
        viewport: { width: Math.round(width * 10) / 10, height: innerHeight },
        allow: button(sel.allow),
        decline: button(sel.decline),
        declineFirst: !!allowEl && !!declineEl && !!(allowEl.compareDocumentPosition(declineEl) & Node.DOCUMENT_POSITION_PRECEDING),
        sideways: document.documentElement.scrollWidth > Math.ceil(width) + 1,
        textOut,
    };
}

/**
 * Polls until the cookie notice is shown (or, with `shown` false, not shown), at most `timeout` ms; resolves
 * whether that state came and the facts of the notice at the end.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function noticeWait(page, shown = true, timeout = 10000) {
    const expression = `(() => { const f = (${cookieNoticeFacts.toString()})(${JSON.stringify(COOKIE_NOTICE)}); return ${shown ? 'f.shown' : '!f.shown'}; })()`;
    const ok = await page.waitForFunction(expression, null, { timeout, polling: 100 }).then(() => true).catch(() => false);
    return { ok, facts: await page.evaluate(cookieNoticeFacts, COOKIE_NOTICE) };
}

/** One line about the notice and its buttons for the detail of a check. */
export function describeNotice(f) {
    if (!f?.present) return 'the page prints no cookie notice';
    const named = (b, label) => (b ? `${label} <${b.tag} type=${b.type || 'none'}> "${b.text}"` : `${label} missing`);
    return `notice ${f.shown ? 'shown' : 'not shown'} (${f.position}, role ${f.role || 'none'}, name "${f.name}"); ${named(f.decline, 'Decline')}; ${named(f.allow, 'Allow Cookies')}`;
}

/**
 * The geometry of the two buttons of the notice (node side, from `cookieNoticeFacts()`): whether either is cut by
 * the notice or the viewport, whether they overlap, and the gap between their boxes (the larger of the
 * horizontal and the vertical distance, 0 when they touch or overlap).
 */
export function noticeButtonGeometry(f) {
    const a = f.decline?.box;
    const b = f.allow?.box;
    if (!a || !b) return { both: false };
    const inside = (x, o) => x.left >= o.left - 1 && x.right <= o.right + 1 && x.top >= o.top - 1 && x.bottom <= o.bottom + 1;
    const view = { left: 0, top: 0, right: f.viewport.width, bottom: f.viewport.height };
    const dx = Math.max(0, b.left - a.right, a.left - b.right);
    const dy = Math.max(0, b.top - a.bottom, a.top - b.bottom);
    return {
        both: true,
        clipped: [['Decline', a], ['Allow Cookies', b]].filter(([, x]) => !inside(x, f.box) || !inside(x, view)).map(([label]) => label),
        overlap: dx === 0 && dy === 0,
        gap: Math.round(Math.max(dx, dy) * 10) / 10,
        heights: [a.height, b.height],
    };
}

// ------------------------------------------------------------------ the labels of the order list actions

/**
 * The account order lists (Recent Orders on the dashboard, My Orders) and the visible text labels of their icon
 * actions: a `[data-hyperion-tooltip]` element inside the control (`aria-hidden`), shown on hover and on keyboard
 * focus, dismissed with Escape (`data-hyperion-tooltip-dismissed`).
 */
export const ORDER_TOOLTIPS = {
    pages: [['dashboard', '/customer/account/'], ['order list', '/sales/order/history/']],
    table: 'main [role="table"]',
    label: '[data-hyperion-tooltip]',
    kinds: ['view', 'reorder', 'cancel'],
    names: { view: 'View', reorder: 'Reorder', cancel: 'Cancel' },
    expected: { view: 'View Order', reorder: 'Reorder', cancel: 'Cancel Order' },
};

/**
 * In-page: the action controls of the first order list of `main`, each as a selector that names it alone, with
 * the order number of its row. `preferred` takes the first row that prints Cancel (the row the three labels are
 * checked on), a missing control from the first row that prints it; `first` and `last` are the end rows of the
 * list. `lang` is the language of the document.
 *
 * @param {string} tableSelector
 */
export function orderActionControls(tableSelector) {
    const lang = document.documentElement.lang || '';
    const table = document.querySelector(tableSelector);
    if (!table) return { table: false, rows: 0, lang };
    const rows = [...table.querySelectorAll(':scope > [role="row"]')].filter((r) => !r.querySelector('[role="columnheader"]'));
    const q = (v) => JSON.stringify(String(v));
    const controlsOf = (row) => {
        const view = row.querySelector('a[href*="/sales/order/view/"]');
        const reorder = row.querySelector('button[data-post]');
        const cancelHost = row.querySelector('hyperion-order-cancel');
        const cancel = cancelHost?.querySelector('button[data-hyperion-order-cancel-trigger]');
        const order = cancelHost?.getAttribute('order-number') || ((view?.getAttribute('aria-label') ?? '').match(/(\S+)\s*$/) ?? [])[1] || '';
        return {
            order,
            view: view ? { selector: `${tableSelector} a[href=${q(view.getAttribute('href'))}]`, order } : null,
            reorder: reorder ? { selector: `${tableSelector} button[data-post][aria-label=${q(reorder.getAttribute('aria-label'))}]`, order } : null,
            cancel: cancel ? { selector: `${tableSelector} hyperion-order-cancel[order-id=${q(cancelHost.getAttribute('order-id'))}] button[data-hyperion-order-cancel-trigger]`, order } : null,
        };
    };
    const all = rows.map(controlsOf);
    const withCancel = all.find((c) => c.cancel) ?? null;
    const pick = (kind) => (withCancel?.[kind] ?? all.find((c) => c[kind])?.[kind] ?? null);
    return {
        table: true,
        rows: rows.length,
        lang,
        cancelHosts: table.querySelectorAll('hyperion-order-cancel').length,
        preferred: { view: pick('view'), reorder: pick('reorder'), cancel: withCancel?.cancel ?? null },
        first: all[0] ?? null,
        last: all.length > 1 ? all[all.length - 1] : null,
    };
}

/**
 * In-page: the facts of the label of one control (`control` a selector, `label` the label selector). `shown` when
 * the label is visible, fully opaque and has a box; `hidden` when it is hidden, transparent, not displayed or has
 * no box (a control without a label is `hidden` with `label: false`). The boxes are in viewport coordinates;
 * `insideTable` against the list container that clips its rows, `underHeader` when the label meets the box of a
 * sticky header that is on screen, `onTop` when the label is the element the pointer hits at its center, `rgba`
 * the colors resolved through a canvas (any CSS color syntax) for the contrast checks: the text, the label's
 * background, its border and the backgrounds behind the control from the nearest up to the root.
 *
 * @param {{ control: string, label: string }} args
 */
export function tooltipFacts({ control, label: labelSelector }) {
    const host = document.querySelector(control);
    const round = (v) => Math.round(v * 10) / 10;
    const box = (b) => (b ? { left: round(b.left), right: round(b.right), top: round(b.top), bottom: round(b.bottom), width: round(b.width), height: round(b.height) } : null);
    const width = document.documentElement.getBoundingClientRect().width;
    const sideways = document.documentElement.scrollWidth > Math.ceil(width) + 1;
    if (!host) return { host: false, label: false, shown: false, hidden: true, sideways };
    let active = document.activeElement;
    while (active && active.shadowRoot && active.shadowRoot.activeElement) active = active.shadowRoot.activeElement;
    const base = {
        host: true,
        focused: active === host,
        focusVisible: host.matches(':focus-visible'),
        hovered: host.matches(':hover'),
        ariaLabel: host.getAttribute('aria-label') ?? '',
        title: host.getAttribute('title'),
        hostBox: box(host.getBoundingClientRect()),
        sideways,
        viewport: { width: round(width), height: innerHeight },
    };
    const label = host.querySelector(labelSelector);
    if (!label) return { ...base, label: false, shown: false, hidden: true };
    const cs = getComputedStyle(label);
    const b = label.getBoundingClientRect();
    const area = b.width > 0 && b.height > 0;
    const opacity = Number(cs.opacity);
    const shown = cs.visibility === 'visible' && cs.display !== 'none' && opacity >= 0.99 && area;
    const hidden = cs.visibility === 'hidden' || cs.display === 'none' || opacity === 0 || !area;
    const id = label.id;
    const referenced = id !== '' && [...document.querySelectorAll('[aria-describedby], [aria-labelledby]')]
        .some((n) => `${n.getAttribute('aria-describedby') ?? ''} ${n.getAttribute('aria-labelledby') ?? ''}`.split(/\s+/).includes(id));
    const table = host.closest('[role="table"]');
    const tb = table ? table.getBoundingClientRect() : null;
    const inside = (o) => !!o && b.left >= o.left - 0.5 && b.right <= o.right + 0.5 && b.top >= o.top - 0.5 && b.bottom <= o.bottom + 0.5;
    const header = document.querySelector('.page-header');
    const hb = header ? header.getBoundingClientRect() : null;
    const hcs = header ? getComputedStyle(header) : null;
    const headerOnScreen = !!header && ['sticky', 'fixed'].includes(hcs.position) && hcs.visibility !== 'hidden' && hb.bottom > 0 && hb.height > 0;
    const underHeader = headerOnScreen && area && b.top < hb.bottom - 0.5 && b.bottom > hb.top + 0.5 && b.right > hb.left && b.left < hb.right;
    let onTop = false;
    if (area) {
        let top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
        while (top && top.shadowRoot) {
            const inner = top.shadowRoot.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            if (!inner || inner === top) break;
            top = inner;
        }
        onTop = !!top && (top === label || label.contains(top));
    }
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rgba = (color) => {
        if (!ctx) return null;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0)';
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, bl, a] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, bl, Math.round((a / 255) * 1000) / 1000];
    };
    const behind = [];
    for (let n = host.parentElement; n; n = n.parentElement) {
        const c = rgba(getComputedStyle(n).backgroundColor);
        if (c && c[3] > 0) behind.push(c);
        if (c && c[3] >= 1) break;
    }
    return {
        ...base,
        label: true,
        text: String(label.textContent ?? '').replace(/\s+/g, ' ').trim(),
        ariaHidden: label.getAttribute('aria-hidden'),
        dismissed: label.hasAttribute('data-hyperion-tooltip-dismissed'),
        referenced,
        visibility: cs.visibility,
        opacity,
        shown,
        hidden,
        box: box(b),
        insideViewport: area && b.left >= -0.5 && b.top >= -0.5 && b.right <= width + 0.5 && b.bottom <= innerHeight + 0.5,
        table: box(tb),
        insideTable: area && inside(tb),
        header: headerOnScreen ? box(hb) : null,
        underHeader,
        onTop,
        border: `${cs.borderTopWidth} ${cs.borderTopStyle}`,
        rgba: { text: rgba(cs.color), background: rgba(cs.backgroundColor), border: rgba(cs.borderTopColor), behind },
    };
}

/**
 * Polls until the label of `control` is shown (or hidden, with `want` 'hidden'), at most `timeout` ms; resolves
 * whether that state came and the facts at the end. A fade on showing is allowed for the length of the wait.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} control
 */
export async function tooltipWait(page, control, want = 'shown', timeout = 2000) {
    const args = { control, label: ORDER_TOOLTIPS.label };
    const expression = `(() => { const f = (${tooltipFacts.toString()})(${JSON.stringify(args)}); return f.host && f.label && f.${want === 'shown' ? 'shown' : 'hidden'}; })()`;
    const ok = await page.waitForFunction(expression, null, { timeout, polling: 50 }).then(() => true).catch(() => false);
    return { ok, facts: await page.evaluate(tooltipFacts, args) };
}

/** One line about a label for the detail of a check. */
export function describeTooltip(f) {
    if (!f?.host) return 'the control is missing';
    if (!f.label) return `no [data-hyperion-tooltip] label inside the control (aria-label "${f.ariaLabel}"${f.title !== null ? `, title "${f.title}"` : ''})`;
    const b = f.box;
    return `"${f.text}" ${f.visibility} opacity ${f.opacity}${f.dismissed ? ' dismissed' : ''}, box ${b.left}-${b.right} x ${b.top}-${b.bottom}, focus ${f.focused ? (f.focusVisible ? 'visible' : 'on it') : 'elsewhere'}${f.hovered ? ', hovered' : ''}`;
}
