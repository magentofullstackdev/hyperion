// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Probes of the keyboard gate (`pw-keyboard.mjs`): what the focused element
// is (followed through open shadow roots), whether its focus indicator is
// visible, whether something of the page covers it, whether it is a large
// enough target; a Tab walk that records every stop and tells a walk that
// comes back to its start from a keyboard trap; a log of the announcement
// regions; the waits of a swap that a keyboard press started. The in-page
// functions are self-contained (Playwright serializes them), the selectors
// of the store stay in the script.

/** The sample customer of the Luma sample data. */
export const CUSTOMER = { email: 'roni_cost@example.com', password: 'roni_cost3@example.com' };

/**
 * The store view codes the run has learned: the last segment of the base URL's path and the codes of the store
 * switcher links of the pages it visited (`learnStoreCodes()`). An install with `web/url/use_store` on prints
 * them as the first segment of every path, whatever their shape (`en_us`, `default`).
 */
export const storeCodes = new Set();

/** Adds the last path segment of the base URL (`https://shop.test/default` carries `default`). */
export function learnBaseStoreCode(base) {
    const last = new URL(base).pathname.split('/').filter(Boolean).pop();
    if (last) storeCodes.add(last);
}

/** In-page: the store codes named by the store switcher links (`___store/<code>`, `___from_store=<code>`). */
export function storeCodesInPage() {
    return [...document.querySelectorAll('a[href*="___store"], a[href*="___from_store"]')]
        .flatMap((a) => [...a.getAttribute('href').matchAll(/___(?:from_)?store(?:=|\/)([A-Za-z0-9_]+)/g)].map((m) => m[1]));
}

/** Learns the store codes of the page that is open (see `storeCodes`). */
export async function learnStoreCodes(page) {
    for (const code of await page.evaluate(storeCodesInPage).catch(() => [])) storeCodes.add(code);
}

/**
 * The path without a leading store code: `/en_us/checkout/`, `/default/checkout/` and `/checkout/` name the
 * same page. A segment shaped like a locale (`xx_yy`) counts before any code was learned.
 */
export function withoutStoreCode(pathname) {
    const first = pathname.split('/')[1] ?? '';
    if (first === '' || !(storeCodes.has(first) || /^[a-z]{2}_[a-z]{2}$/.test(first))) return pathname;
    return pathname.slice(first.length + 1) || '/';
}

/** The last segment of a path (a product's URL key with its suffix): the same with or without a store code. */
export const lastSegment = (pathname) => pathname.replace(/[?#].*$/, '').split('/').filter(Boolean).pop() ?? '';

/**
 * In-page: the facts of the focused element. `scope` (optional) is a selector, `host >>> selector` for an
 * element of a shadow root: `inside` tells whether the focused element is inside it (through slots and shadow
 * hosts). `ident` names the element without its place on the page, `key` with it. Returns `{ body: true }`
 * when nothing has the focus.
 *
 * `match` (optional, same syntax) sets `matches` when the focused element is one the selector names.
 *
 * @param {{ scope?: string|null, match?: string|null }} [options]
 */
export function focusFacts(options) {
    const scope = options?.scope ?? null;
    const match = options?.match ?? null;
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body || el === document.documentElement) return { body: true };
    const up = (n) => n.assignedSlot || n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
    const containsDeep = (outer, inner) => { for (let n = inner; n; n = up(n)) if (n === outer) return true; return false; };
    const root = el.getRootNode();
    const lookup = (id) => (root.getElementById ? root.getElementById(id) : null) || document.getElementById(id);
    const clean = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
    let name = '';
    if (el.getAttribute('aria-labelledby')) name = el.getAttribute('aria-labelledby').split(/\s+/).map((id) => clean(lookup(id)?.textContent)).join(' ');
    if (!clean(name) && el.getAttribute('aria-label')) name = el.getAttribute('aria-label');
    if (!clean(name) && el.labels && el.labels.length) name = [...el.labels].map((l) => l.textContent).join(' ');
    if (!clean(name) && !['input', 'select', 'textarea'].includes(el.localName)) {
        name = el.textContent || [...el.querySelectorAll('img[alt], [aria-label]')].map((n) => n.getAttribute('alt') || n.getAttribute('aria-label')).join(' ');
    }
    if (!clean(name) && el.getAttribute('title')) name = el.getAttribute('title');
    name = clean(name).slice(0, 90);

    // A control drawn by something else (a visually hidden radio and its label, a peer element).
    const r0 = el.getBoundingClientRect();
    const cs0 = getComputedStyle(el);
    const hiddenControl = Number(cs0.opacity) === 0 || r0.width <= 2 || r0.height <= 2;
    const proxy = hiddenControl ? (el.labels?.[0] || el.closest('label') || el.nextElementSibling || el.parentElement) : el;
    const r = proxy.getBoundingClientRect();

    // A visible indicator: an outline or a shadow (the ring utilities) on the element, on the element that draws
    // it, on a child of that element, or an outline of an ancestor shown through :focus-within.
    const alpha = (color) => {
        const m = String(color).match(/rgba?\(([^)]+)\)/);
        if (!m) return color === 'transparent' ? 0 : 1;
        const parts = m[1].split(/[\s,/]+/).filter(Boolean);
        return parts.length > 3 ? Number(parts[3]) : 1;
    };
    const drawn = (n) => {
        const s = getComputedStyle(n);
        const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1 && alpha(s.outlineColor) > 0;
        const shadow = s.boxShadow !== 'none' && /rgba?\(/.test(s.boxShadow) && s.boxShadow.split(/,(?![^(]*\))/).some((part) => alpha((part.match(/rgba?\([^)]+\)/) || ['rgba(0,0,0,0)'])[0]) > 0.2 && /\s0px\s0px\s0px\s[1-9]/.test(' ' + part.replace(/rgba?\([^)]+\)/, '').trim() + ' '));
        return outline || shadow ? `${outline ? 'outline ' + s.outlineStyle + ' ' + s.outlineWidth : ''}${shadow ? ' ring' : ''}`.trim() : '';
    };
    let indicator = drawn(el);
    if (!indicator && proxy !== el) indicator = drawn(proxy) || [...proxy.children].map(drawn).find(Boolean) || '';
    if (!indicator) {
        for (let n = up(el), i = 0; n && n !== document.body && i < 3; n = up(n), i++) {
            if (n.matches?.(':focus-within')) {
                const s = getComputedStyle(n);
                if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1) { indicator = 'outline of ' + n.localName; break; }
            }
        }
    }

    // Covered: five points of the box; a point counts when the top element is not the control, its drawing,
    // a descendant or an ancestor of it. Entirely hidden = every point inside the viewport is covered, or none is
    // inside the viewport.
    const points = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]];
    let visiblePoints = 0;
    let inViewport = 0;
    const coverers = new Set();
    for (const [x, y] of points) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        inViewport++;
        let top = document.elementFromPoint(x, y);
        while (top && top.shadowRoot) {
            const inner = top.shadowRoot.elementFromPoint(x, y);
            if (!inner || inner === top) break;
            top = inner;
        }
        if (!top || containsDeep(el, top) || containsDeep(top, el) || containsDeep(proxy, top) || containsDeep(top, proxy)) { visiblePoints++; continue; }
        let c = top;
        while (c && c !== document.body) {
            const p = getComputedStyle(c).position;
            if (p === 'fixed' || p === 'sticky') break;
            c = up(c);
        }
        const by = c && c !== document.body ? c : top;
        coverers.add(by.localName + (by.id ? '#' + by.id : ''));
    }

    // Target size: 24 x 24 CSS px, an inline link inside a sentence, or the spacing exception (a 24 px circle on
    // the center of the target meets no other target and no other small target's circle).
    let target = { w: Math.round(r.width), h: Math.round(r.height), ok: r.width >= 23.5 && r.height >= 23.5, why: '' };
    if (!target.ok && el.localName === 'a' && cs0.display === 'inline') {
        const block = el.closest('p, li, dd, td, label, span, div');
        if (block && clean(block.textContent).length > clean(el.textContent).length + 1) target = { ...target, ok: true, why: 'inline link in text' };
    }
    if (!target.ok) {
        const SELECTOR = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"]';
        const roots = [document];
        for (let i = 0; i < roots.length; i++) for (const n of roots[i].querySelectorAll('*')) if (n.shadowRoot) roots.push(n.shadowRoot);
        const others = roots.flatMap((rt) => [...rt.querySelectorAll(SELECTOR)]).filter((n) => n !== el && n !== proxy && !containsDeep(n, el) && !containsDeep(el, n) && n.checkVisibility?.())
            .map((n) => ({ n, b: n.getBoundingClientRect() })).filter(({ b }) => b.width > 0 && b.height > 0);
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dist = (b) => Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top - cy, 0, cy - b.bottom));
        const near = others.filter(({ b }) => dist(b) < 12 || ((b.width < 24 || b.height < 24) && Math.hypot(cx - (b.left + b.width / 2), cy - (b.top + b.height / 2)) < 24));
        target = near.length === 0 ? { ...target, ok: true, why: 'spacing' } : { ...target, why: 'near ' + near.slice(0, 2).map(({ n }) => n.localName + (n.id ? '#' + n.id : '') + ' "' + clean(n.getAttribute('aria-label') || n.textContent).slice(0, 20) + '"').join(', ') };
    }

    const host = root instanceof ShadowRoot ? root.host.localName : '';
    // `host >>> selector` reaches into the open shadow root of the host.
    const scopeEl = !scope ? null : scope.split(' >>> ').reduce((at, sel, i) => (i === 0 ? document.querySelector(sel) : at?.shadowRoot?.querySelector(sel) ?? null), null);
    let matches = null;
    if (match) {
        const [first, inner] = match.split(' >>> ');
        matches = inner ? (root instanceof ShadowRoot && root.host.matches(first) && el.matches(inner)) : el.matches(first);
    }
    return {
        body: false,
        matches,
        href: el.getAttribute('href') || '',
        value: ['radio', 'checkbox'].includes(el.type) ? el.value : '',
        tag: el.localName,
        id: el.id || '',
        nameAttr: el.getAttribute('name') || '',
        type: el.getAttribute('type') || '',
        role: el.getAttribute('role') || '',
        name,
        host,
        part: el.getAttribute('part') || '',
        tabbable: el.tabIndex >= 0,
        frame: el.localName === 'iframe',
        checked: el.checked ?? null,
        invalid: el.getAttribute('aria-invalid') === 'true',
        describedBy: el.getAttribute('aria-describedby') || '',
        inMain: !!el.closest?.('main, #maincontent') || (host !== '' && !!root.host.closest?.('main, #maincontent')),
        inHeader: !!el.closest?.('header, .page-header') || (host !== '' && !!root.host.closest?.('header, .page-header')),
        inside: scopeEl ? containsDeep(scopeEl, el) : null,
        indicator,
        hidden: inViewport === 0 ? 'outside the viewport' : visiblePoints === 0 ? 'covered by ' + [...coverers].join(', ') : '',
        target,
        ident: `${host}|${el.localName}|${el.id}|${el.getAttribute('name') || ''}|${el.getAttribute('part') || ''}|${name}`,
        key: `${host}|${el.localName}|${el.id}|${el.getAttribute('name') || ''}|${name}|${Math.round(r0.left + scrollX)},${Math.round(r0.top + scrollY)}`,
        label: `${host ? host + ' > ' : ''}${el.localName}${el.id ? '#' + el.id.slice(0, 40) : ''}${el.getAttribute('name') ? '[name=' + el.getAttribute('name').slice(0, 40) + ']' : ''} "${name.slice(0, 40)}"`,
    };
}

/** In-page: the focused element's center is inside the viewport and not covered by another element. */
export function focusInView() {
    let el = document.activeElement;
    while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body) return false;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
    let top = document.elementFromPoint(x, y);
    while (top && top.shadowRoot) {
        const inner = top.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === top) break;
        top = inner;
    }
    return !!top && (top === el || el.contains(top) || top.contains(el));
}

/** A short line for a stop or `BODY`. */
export const describeStop = (f) => (!f || f.body ? 'BODY' : f.label);

/**
 * Presses Tab until `predicate(facts)` holds; null when it never does within `max` presses.
 *
 * @param {import('@playwright/test').Page} page
 * @param {(facts: object) => boolean} predicate
 */
export async function tabTo(page, predicate, { max = 120, shift = false, scope = null, match = null } = {}) {
    for (let i = 0; i < max; i++) {
        await page.keyboard.press(shift ? 'Shift+Tab' : 'Tab');
        const facts = await page.evaluate(focusFacts, { scope, match });
        if (!facts.body && predicate(facts)) return facts;
    }
    return null;
}

/**
 * A Tab walk from the top of the page: every stop until the focus comes back to the first one (or leaves the
 * document, which is the browser's own stop), at most `max` presses. `trap` is set when the last presses cycle
 * through a handful of stops without coming back to the start, `complete` when the walk came back.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function tabWalk(page, { max = 400 } = {}) {
    await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
    const stops = [];
    let complete = false;
    for (let i = 0; i < max; i++) {
        await page.keyboard.press('Tab');
        let facts = await page.evaluate(focusFacts, {});
        if (facts.body) {
            if (stops.length) { complete = true; break; }
            continue;
        }
        // A focus that scrolls a container smoothly (a carousel track) reaches the viewport a moment later.
        if (facts.hidden !== '' && await page.waitForFunction(focusInView, null, { timeout: 1500 }).then(() => true).catch(() => false)) {
            facts = await page.evaluate(focusFacts, {});
        }
        if (stops.length && facts.key === stops[0].key) { complete = true; break; }
        stops.push(facts);
    }
    let trap = null;
    if (!complete && stops.length >= 30) {
        const tail = stops.slice(-30).map((s) => s.key);
        const distinct = new Set(tail);
        if (distinct.size <= 6) trap = [...distinct].map((k) => stops.find((s) => s.key === k).label);
    }
    return { stops, complete, trap };
}

/**
 * Init script: records the text written into the announcement regions (the page's two announcer regions, any
 * other element with `role="status"`, `role="alert"` or `aria-live`, also inside the open shadow roots of the
 * header's components). `window.__kbdLive` holds `{ t, region, text, node }` rows (`node` numbers each region
 * element, so a replaced region shows as a new number); `window.__kbdLiveMark(label)` adds a mark.
 */
export function liveLogInit() {
    if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
    const rows = (window.__kbdLive = []);
    const ids = new WeakMap();
    let next = 1;
    const last = new WeakMap();
    const t0 = performance.now();
    const isRegion = (n) => n && n.nodeType === 1 && (n.hasAttribute('aria-live') || ['status', 'alert', 'log'].includes(n.getAttribute('role')));
    const regionOf = (n) => {
        for (let c = n && n.nodeType === 3 ? n.parentElement : n; c; c = c.parentElement || (c.getRootNode() instanceof ShadowRoot ? c.getRootNode().host : null)) if (isRegion(c)) return c;
        return null;
    };
    const describe = (r) => {
        const host = r.getRootNode() instanceof ShadowRoot ? r.getRootNode().host.localName + ' > ' : '';
        return `${host}${r.localName}${r.id ? '#' + r.id : ''}[${r.getAttribute('role') || r.getAttribute('aria-live')}]`;
    };
    const record = (r) => {
        if (!ids.has(r)) ids.set(r, next++);
        const text = String(r.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
        if (last.get(r) === text) return;
        last.set(r, text);
        rows.push({ t: Math.round(performance.now() - t0), region: describe(r), id: r.id || '', text, node: ids.get(r) });
    };
    const observed = new WeakSet();
    const observe = (root) => {
        if (observed.has(root)) return;
        observed.add(root);
        new MutationObserver((list) => {
            for (const m of list) {
                if (m.type === 'childList') {
                    for (const n of m.addedNodes) {
                        if (n.nodeType !== 1) continue;
                        if (isRegion(n)) record(n);
                        n.querySelectorAll?.('[aria-live], [role="status"], [role="alert"]').forEach(record);
                        if (n.shadowRoot) observe(n.shadowRoot);
                        n.querySelectorAll?.('*').forEach((c) => { if (c.shadowRoot) observe(c.shadowRoot); });
                    }
                }
                const r = regionOf(m.target);
                if (r) record(r);
            }
        }).observe(root, { subtree: true, childList: true, characterData: true });
    };
    window.__kbdLiveMark = (label) => rows.push({ mark: label, t: Math.round(performance.now() - t0) });
    window.__kbdLiveScan = () => {
        observe(document.documentElement);
        for (const n of document.querySelectorAll('*')) if (n.shadowRoot) observe(n.shadowRoot);
        document.querySelectorAll('[aria-live], [role="status"], [role="alert"]').forEach((r) => { if (!ids.has(r)) { ids.set(r, next++); last.set(r, String(r.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)); } });
    };
    const start = () => window.__kbdLiveScan();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // Components upgrade after the load: their shadow roots join the log when they render.
    window.addEventListener('load', () => setTimeout(start, 0));
}

/**
 * Init script: counts the htmx settles of the page (`window.__kbdSettles`) and the trusted pointer events of
 * the tab, across its navigations (`sessionStorage` `kbdPointer`; the caller sets it to 0 where a keyboard-only
 * flow starts).
 */
export function counterInit() {
    if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
    window.__kbdSettles = 0;
    document.addEventListener('htmx:afterSettle', () => { window.__kbdSettles++; }, true);
    for (const type of ['pointerdown', 'mousedown', 'touchstart']) {
        window.addEventListener(type, (e) => {
            if (!e.isTrusted) return;
            try { sessionStorage.setItem('kbdPointer', String(Number(sessionStorage.getItem('kbdPointer') || 0) + 1)); } catch { /* storage refused */ }
        }, true);
    }
}

/** The rows of the live log written after the last mark of that label. */
export async function liveSince(page, label) {
    const rows = await page.evaluate(() => window.__kbdLive || []).catch(() => []);
    let i = -1;
    rows.forEach((row, n) => { if (row.mark === label) i = n; });
    return rows.slice(i + 1).filter((row) => !row.mark);
}
export const liveMark = (page, label) => page.evaluate((l) => { window.__kbdLiveScan?.(); window.__kbdLiveMark?.(l); }, label).catch(() => {});

/**
 * Presses `key` (or runs `act`) and waits for the htmx answer it starts: a response whose URL matches `url` (a
 * RegExp, or a predicate on the response),
 * then one more settle of the page than before, then the focus to leave the body (up to `grace` ms, the time
 * a restore after the settle may take). Returns the focus facts and whether the answer came.
 *
 * @param {import('@playwright/test').Page} page
 */
export async function pressAndSettle(page, act, { url, timeout = 30000, grace = 1500, scope = null, match = null } = {}) {
    const settles = await page.evaluate(() => window.__kbdSettles ?? 0);
    const matches = (r) => (url instanceof RegExp ? url.test(r.url()) : url(r));
    const answer = page.waitForResponse(matches, { timeout }).catch(() => null);
    if (typeof act === 'string') await page.keyboard.press(act); else await act();
    const response = await answer;
    const answered = response !== null;
    const settled = answered && await page.waitForFunction((n) => (window.__kbdSettles ?? 0) > n, settles, { timeout: 10000 }).then(() => true).catch(() => false);
    await page.waitForFunction(() => {
        let el = document.activeElement;
        while (el && el.shadowRoot && el.shadowRoot.activeElement) el = el.shadowRoot.activeElement;
        return !!el && el !== document.body;
    }, null, { timeout: grace }).catch(() => {});
    return { answered, status: response?.status() ?? 0, settled, focus: await page.evaluate(focusFacts, { scope, match }) };
}

/** Resolves when every `hyperion-*` element of the page is defined, or after `timeout` (intent elements stay undefined). */
export function componentsReady(page, intent = [], timeout = 8000) {
    return page.evaluate(([skip, ms]) => Promise.race([
        Promise.all([...new Set([...document.querySelectorAll('*')].map((n) => n.localName).filter((n) => n.startsWith('hyperion-') && !skip.includes(n)))].map((n) => customElements.whenDefined(n))),
        new Promise((resolve) => setTimeout(resolve, ms)),
    ]), [intent, timeout]);
}

/**
 * Gives `selector` the keyboard focus without a long Tab walk: the element is focused by script, then Shift+Tab
 * and Tab bring the focus back to it with real key presses, so it matches `:focus-visible` and the browser
 * scrolls it into view as it does for a keyboard user. Resolves whether the element has the focus and matches
 * `:focus-visible` afterwards.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} selector
 */
export async function keyboardFocus(page, selector) {
    const took = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return 'missing';
        el.focus({ preventScroll: true });
        return document.activeElement === el ? '' : 'takes no focus';
    }, selector);
    if (took) return { focused: false, focusVisible: false, why: `the control ${took}` };
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    return page.evaluate((sel) => {
        const el = document.querySelector(sel);
        let active = document.activeElement;
        while (active && active.shadowRoot && active.shadowRoot.activeElement) active = active.shadowRoot.activeElement;
        return { focused: !!el && active === el, focusVisible: !!el && el.matches(':focus-visible'), why: !el ? 'the control is gone' : active === el ? '' : `the focus is on ${active?.localName ?? 'nothing'}` };
    }, selector);
}
