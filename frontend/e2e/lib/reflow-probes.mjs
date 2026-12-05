// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// Probes of the reflow gate (`pw-reflow.mjs`): whether the page scrolls
// sideways and which boxes push it, which text and which controls a box with
// hidden overflow cuts off, the WCAG text spacing applied to the document and
// to every open shadow root, and whether the links of a list can still be
// reached by the pointer. The in-page functions are self-contained
// (Playwright serializes them).

/** The WCAG text spacing values (line height 1.5, paragraph spacing 2, letter spacing 0.12, word spacing 0.16). */
export const TEXT_SPACING_CSS = '*, *::before, *::after { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';

/**
 * In-page: adopts the text spacing sheet into the document and into every open shadow root (a rule of the
 * document cannot match shadow content, and a component that sets its own line height or letter spacing would
 * keep it), then reads, in each root, the first element that holds text: its letter spacing must be 0.12 of its
 * font size. `missed` lists the roots where the sheet did not apply.
 *
 * @param {string} css
 */
export function adoptTextSpacing(css) {
    const roots = [document];
    for (let i = 0; i < roots.length; i++) for (const n of roots[i].querySelectorAll('*')) if (n.shadowRoot) roots.push(n.shadowRoot);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    sheet.__hyperionTextSpacing = true;
    for (const root of roots) {
        if (!root.adoptedStyleSheets.some((s) => s.__hyperionTextSpacing)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    }
    const missed = [];
    const skipped = ['script', 'style', 'noscript', 'template', 'title', 'option'];
    for (const root of roots) {
        const scope = root === document ? document.body : root;
        const el = [...scope.querySelectorAll('*')].find((e) => !skipped.includes(e.localName)
            && [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim() !== ''));
        if (!el) continue;
        const s = getComputedStyle(el);
        const size = parseFloat(s.fontSize);
        if (!(size > 0)) continue;
        // A letter spacing of 0 computes to `normal`.
        const spacing = s.letterSpacing === 'normal' ? 0 : parseFloat(s.letterSpacing);
        if (!(Math.abs(spacing - 0.12 * size) <= 0.5)) {
            missed.push(`${root === document ? 'document' : root.host.localName} > ${el.localName} letter-spacing ${s.letterSpacing} at ${s.fontSize}`);
        }
    }
    return { roots: roots.length, missed };
}

/**
 * In-page: the layout facts of the document. `sideways` when the document is wider than the viewport (measured
 * on the root element's box, which keeps a stable scrollbar gutter), `pushers` the visible boxes that reach
 * past the right edge with no ancestor that clips or scrolls them, `scrollers` the boxes that scroll sideways
 * on their own (allowed for a data table or a carousel, listed for the report).
 *
 * `clipped` lists what a box with hidden overflow cuts by more than 2 px: every visible text, and every field,
 * button, link and image of `main` judged with its own border box (a control has no text node, and an outer
 * box may cut a box that still holds its text). The walk goes up the flat tree to the body and tests every
 * ancestor that cuts (overflow hidden or clip, paint containment), following the containing block: an
 * absolutely positioned box is cut only by its positioned ancestors and the ones above them, a fixed box only
 * by an ancestor that holds fixed boxes (transform, filter, containment). Not counted:
 * - a deliberate truncation: past a box with a line clamp or an ellipsis, only what that box shows is judged
 *   against the boxes above it;
 * - a box that scrolls on that axis: its content can be scrolled into view, so only the part inside the
 *   scrolling box is judged above it;
 * - a cutting box of no width or height (a collapsed panel), a display: contents or inline box (overflow does
 *   not apply), and what is visually hidden on purpose (sr-only, aria-hidden, inert).
 * `clippedCount` is the number of distinct hits, `clipped` the first twelve with the boxes (left-right
 * top-bottom in CSS px).
 */
export function reflowFacts() {
    const width = document.documentElement.getBoundingClientRect().width;
    const sideways = document.documentElement.scrollWidth > Math.ceil(width) + 1;
    const up = (n) => n.assignedSlot || n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
    const describe = (el) => {
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
        return `${el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host.localName + ' > ' : ''}${el.localName}${el.id ? '#' + el.id : ''}${cls ? '.' + cls : ''}`;
    };
    const roots = [document];
    for (let i = 0; i < roots.length; i++) for (const n of roots[i].querySelectorAll('*')) if (n.shadowRoot) roots.push(n.shadowRoot);
    const all = roots.flatMap((r) => [...r.querySelectorAll('*')]);
    const overflowOf = (el) => { const s = getComputedStyle(el); return { x: s.overflowX, y: s.overflowY }; };
    const scrolls = (v) => v === 'auto' || v === 'scroll';
    const cuts = (v) => v === 'hidden' || v === 'clip';
    // Visually hidden on purpose: a 1 px box with clip or clip-path (sr-only), or a parked skip link.
    const visuallyHidden = (el) => {
        for (let n = el; n && n !== document.body; n = up(n)) {
            if (n.nodeType !== 1) continue;
            const s = getComputedStyle(n);
            const r = n.getBoundingClientRect();
            if ((s.clip !== 'auto' && s.clip !== '') || (s.clipPath && s.clipPath !== 'none') || (r.width <= 1 && r.height <= 1)) return true;
            if (n.inert || n.getAttribute('aria-hidden') === 'true') return true;
        }
        return false;
    };

    const pushers = [];
    if (sideways) {
        for (const el of all) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0 || r.right <= width + 1 || !el.checkVisibility?.()) continue;
            let held = false;
            for (let n = up(el); n && n !== document.documentElement; n = up(n)) {
                if (n.nodeType !== 1 || n === document.body) continue;
                const o = overflowOf(n);
                if (scrolls(o.x) || cuts(o.x) || getComputedStyle(n).position === 'fixed') { held = true; break; }
            }
            if (!held && !visuallyHidden(el)) pushers.push(`${describe(el)} right=${Math.round(r.right)}`);
            if (pushers.length >= 8) break;
        }
    }

    // The facts of one ancestor, read once per call.
    const memo = new Map();
    const facts = (el) => {
        let f = memo.get(el);
        if (f) return f;
        const s = getComputedStyle(el);
        const contain = s.contain || '';
        const paint = /paint|strict|content/.test(contain);
        const holdsFixed = s.transform !== 'none' || s.perspective !== 'none' || s.filter !== 'none'
            || (!!s.backdropFilter && s.backdropFilter !== 'none') || /transform|perspective|filter/.test(s.willChange)
            || paint || /layout/.test(contain) || (!!s.containerType && s.containerType !== 'normal');
        f = {
            transparent: s.display === 'contents' || s.display === 'inline',
            cutX: cuts(s.overflowX) || paint,
            cutY: cuts(s.overflowY) || paint,
            scrollX: scrolls(s.overflowX),
            scrollY: scrolls(s.overflowY),
            truncates: (!!s.webkitLineClamp && s.webkitLineClamp !== 'none') || s.textOverflow === 'ellipsis',
            position: s.position,
            holdsFixed,
            holdsAbsolute: s.position !== 'static' || holdsFixed,
            box: el.getBoundingClientRect(),
        };
        memo.set(el, f);
        return f;
    };
    const flowOf = (position) => (position === 'fixed' ? 'fixed' : position === 'absolute' ? 'absolute' : 'normal');
    // The part of [a1, a2] inside [b1, b2]; the whole of [b1, b2] when they do not meet.
    const within = (a1, a2, b1, b2) => (Math.max(a1, b1) < Math.min(a2, b2) ? [Math.max(a1, b1), Math.min(a2, b2)] : [b1, b2]);
    const px = (r) => `${Math.round(r.left)}-${Math.round(r.right)} ${Math.round(r.top)}-${Math.round(r.bottom)}`;
    /**
     * The first ancestor from `first` up to the body that cuts `rect` by more than 2 px, with the rectangle as it
     * stood there, or null; `flow` is how the box under `first` is placed (normal, absolute or fixed).
     */
    const cutterOf = (first, rect, flow) => {
        let r = { ...rect };
        for (let n = first; n && n !== document.body && n !== document.documentElement; n = up(n)) {
            if (n.nodeType !== 1) continue;
            const f = facts(n);
            const clips = flow === 'normal' || (flow === 'absolute' && f.holdsAbsolute) || (flow === 'fixed' && f.holdsFixed);
            if (!clips) continue;
            flow = flowOf(f.position);
            if (f.transparent) continue;
            const b = f.box;
            if ((f.cutX || f.cutY || f.truncates) && (b.width === 0 || b.height === 0)) return null;
            const outX = f.cutX && (r.right > b.right + 2 || r.left < b.left - 2);
            const outY = f.cutY && (r.bottom > b.bottom + 2 || r.top < b.top - 2);
            if ((outX || outY) && !f.truncates) return { cutter: n, rect: r, box: b };
            if (f.cutX || f.scrollX || f.truncates) [r.left, r.right] = within(r.left, r.right, b.left, b.right);
            if (f.cutY || f.scrollY || f.truncates) [r.top, r.bottom] = within(r.top, r.bottom, b.top, b.bottom);
        }
        return null;
    };

    const clipped = [];
    const seen = new Set();
    const record = (what, target, hit) => {
        const key = describe(hit.cutter) + '|' + what;
        if (seen.has(key) || visuallyHidden(target)) return;
        seen.add(key);
        if (clipped.length < 12) clipped.push(`${what} ${px(hit.rect)} cut by ${describe(hit.cutter)} ${px(hit.box)}`);
    };
    for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent.replace(/\s+/g, ' ').trim();
            const parent = node.parentElement;
            if (!text || !parent || !parent.checkVisibility?.({ visibilityProperty: true, opacityProperty: true })) continue;
            if (['script', 'style', 'noscript', 'template', 'option', 'title'].includes(parent.localName)) continue;
            const range = document.createRange();
            range.selectNodeContents(node);
            const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
            if (!rects.length) continue;
            const rect = {
                left: Math.min(...rects.map((r) => r.left)), right: Math.max(...rects.map((r) => r.right)),
                top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)),
            };
            const hit = cutterOf(parent, rect, 'normal');
            if (hit) record(`"${text.slice(0, 40)}"`, parent, hit);
        }
    }
    const main = document.querySelector('main');
    const inMain = (el) => { for (let n = el; n; n = up(n)) if (n === main) return true; return false; };
    for (const root of roots) {
        for (const el of root.querySelectorAll('input, select, textarea, button, a[href], img')) {
            if (!main || !inMain(el) || !el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true })) continue;
            const box = el.getBoundingClientRect();
            if (box.width === 0 || box.height === 0) continue;
            const hit = cutterOf(up(el), { left: box.left, right: box.right, top: box.top, bottom: box.bottom }, flowOf(getComputedStyle(el).position));
            if (!hit) continue;
            const name = (el.getAttribute('aria-label') || el.getAttribute('alt') || el.getAttribute('name') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30);
            record(`${describe(el)}${name ? ` "${name}"` : ''}`, el, hit);
        }
    }

    const scrollers = all.filter((el) => scrolls(overflowOf(el).x) && el.scrollWidth > el.clientWidth + 1 && el.checkVisibility?.() && el !== document.documentElement && el !== document.body)
        .slice(0, 8).map((el) => `${describe(el)} ${el.scrollWidth}/${el.clientWidth}${el.querySelector('table') || el.localName === 'table' ? ' (table)' : ''}`);
    return { width: Math.round(width), scrollWidth: document.documentElement.scrollWidth, sideways, pushers, clipped, clippedCount: seen.size, scrollers };
}

/**
 * In-page: the links and buttons inside the rows of a list (`selector` names the rows' links, for instance the
 * order view links) that are hidden, that a box with hidden overflow cuts, or that the pointer cannot hit at
 * their center. `found` counts the links in the document, shown or not: the list prints one per row, so a
 * hidden one is a link the shopper cannot reach at that width.
 *
 * @param {string} selector
 */
export function reachableActions(selector) {
    const width = document.documentElement.getBoundingClientRect().width;
    const out = [];
    const found = [...document.querySelectorAll(selector)];
    const label = (a) => (a.getAttribute('aria-label') || a.textContent).replace(/\s+/g, ' ').trim().slice(0, 30);
    for (const a of found.filter((l) => !l.checkVisibility()).slice(0, 3)) out.push(`"${label(a)}" hidden at this width`);
    const links = found.filter((a) => a.checkVisibility());
    for (const a of links.slice(0, 5)) {
        // Brought into view by the window only: scrollIntoView() would also scroll a box with hidden overflow
        // sideways, which neither the pointer nor a wheel can do.
        window.scrollTo(0, Math.max(0, a.getBoundingClientRect().top + window.scrollY - innerHeight / 2));
        const r = a.getBoundingClientRect();
        let cut = '';
        for (let n = a.parentElement; n && n !== document.body; n = n.parentElement) {
            const s = getComputedStyle(n);
            if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
            const b = n.getBoundingClientRect();
            if (r.right > b.right + 1 || r.left < b.left - 1) { cut = `cut by ${n.localName}.${String(n.className).split(/\s+/).slice(0, 2).join('.')} (${Math.round(b.left)}-${Math.round(b.right)})`; break; }
        }
        const x = Math.min(Math.max(r.left + r.width / 2, 0), width - 1);
        const y = r.top + r.height / 2;
        const hit = document.elementFromPoint(x, y);
        const hits = !!hit && (hit === a || a.contains(hit));
        if (cut || !hits || r.right > width + 1) out.push(`"${label(a)}" ${Math.round(r.left)}-${Math.round(r.right)} of ${Math.round(width)}${cut ? ', ' + cut : ''}${hits ? '' : ', the pointer misses it'}`);
    }
    return { found: found.length, links: links.length, unreachable: out };
}
