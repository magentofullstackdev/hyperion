// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The quick add dialog as a shopper opens it: from the "Choose options" link
// of a product tile (`tile.phtml` prints `data-hyperion-quick-add="<id>"` on
// it for the products the dialog serves). Shared by the layout and the
// accessibility scripts.

/** The tile links that open the dialog. */
export const QUICK_ADD_LINK = '[data-hyperion-tile] a[data-hyperion-quick-add]';
/** The dialog the page prints once (`notifications.phtml`). */
export const QUICK_ADD_DIALOG = 'dialog#hyperion-quick-add';
/** The attribute the helpers put on the link that opened the dialog (the focus must come back to it). */
export const OPENER_MARK = 'data-e2e-quick-add-opener';

/**
 * The products of the page's quick add links, ranked by the size of their dialog: most option groups first,
 * then most options. The fragment of each product is fetched once (it is public and cached) and its
 * swatch skeleton counted: one row per option group, one chip per option.
 *
 * @param {import('@playwright/test').Page} page
 * @returns {Promise<Array<{id: string, name: string, groups: number, options: number, status: number}>>}
 */
export function rankQuickAddProducts(page) {
    return page.evaluate(async ([linkSelector]) => {
        const host = document.querySelector('hyperion-quick-add');
        const fragmentUrl = host?.getAttribute('fragment-url') ?? '';
        if (!fragmentUrl) return [];
        const ids = [...new Set([...document.querySelectorAll(linkSelector)].map((a) => a.getAttribute('data-hyperion-quick-add')))].filter(Boolean);
        const ranked = await Promise.all(ids.map(async (id) => {
            const url = `${fragmentUrl}${fragmentUrl.includes('?') ? '&' : '?'}id=${encodeURIComponent(id)}`;
            try {
                const response = await fetch(url, { headers: { 'HX-Request': 'true' }, credentials: 'same-origin' });
                const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
                const rows = [...doc.querySelectorAll('[data-hyperion-quick-add-content] [data-hyperion-swatch-skeleton] > div')];
                return {
                    id,
                    name: (doc.querySelector('[data-hyperion-quick-add-name]')?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                    groups: rows.length,
                    options: rows.reduce((sum, row) => sum + row.querySelectorAll('.flex-wrap > span').length, 0),
                    status: response.status,
                };
            } catch {
                return { id, name: '', groups: 0, options: 0, status: 0 };
            }
        }));
        return ranked.filter((p) => p.status === 200).sort((a, b) => b.groups - a.groups || b.options - a.options);
    }, [QUICK_ADD_LINK]);
}

/**
 * Opens the dialog from the tile link of a product, the way a shopper does: the link is brought into view,
 * then (with `warm`) the pointer rests on it until the dialog's chunk defined the element, then a click
 * (or a tap). Without `warm` the click is the first intent of the page. The link gets `OPENER_MARK`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} productId
 * @param {{tap?: boolean, warm?: boolean, timeout?: number}} [options]
 * @returns {Promise<{found: boolean, defined: boolean, opened: boolean, navigated: boolean, url: string}>}
 */
export async function openQuickAddFromTile(page, productId, { tap = false, warm = true, timeout = 15000 } = {}) {
    const selector = `${QUICK_ADD_LINK}[data-hyperion-quick-add="${productId}"]`;
    const link = page.locator(selector).first();
    if (!(await link.count())) return { found: false, defined: false, opened: false, navigated: false, url: page.url() };
    await page.evaluate(([sel, mark]) => {
        document.querySelectorAll(`[${mark}]`).forEach((el) => el.removeAttribute(mark));
        const el = document.querySelector(sel);
        el.setAttribute(mark, '');
        el.scrollIntoView({ block: 'center' });
    }, [selector, OPENER_MARK]);
    await page.waitForTimeout(400);
    let defined = await page.evaluate(() => !!customElements.get('hyperion-quick-add'));
    if (warm && !defined) {
        await link.hover();
        defined = await page.waitForFunction(() => !!customElements.get('hyperion-quick-add'), null, { timeout: 30000 }).then(() => true).catch(() => false);
    }
    const before = page.url();
    if (tap) await link.tap();
    else await link.click();
    const opened = await page.waitForSelector(`${QUICK_ADD_DIALOG}[open]`, { timeout }).then(() => true).catch(() => false);
    const url = page.url();
    return { found: true, defined, opened, navigated: url !== before, url };
}

/**
 * Resolves once the finite animations of the dialog and its subtree (the open transition: the desktop card
 * slides into place, the phone sheet slides up) have finished, so a box read afterwards is the settled one.
 * Two frames pass first, so a transition the open state starts is already listed; an endless animation
 * (the skeleton's pulse) is ignored; `timeout` bounds the wait.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string} [selector] the dialog
 * @param {number} [timeout] milliseconds
 * @returns {Promise<{animations: number, finished: boolean}>}
 */
export function settled(page, selector = QUICK_ADD_DIALOG, timeout = 3000) {
    return page.evaluate(async ([sel, limit]) => {
        const dialog = document.querySelector(sel);
        if (!dialog) return { animations: 0, finished: false };
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const finite = dialog.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
        const done = Promise.all(finite.map((a) => a.finished.catch(() => null))).then(() => true);
        const late = new Promise((resolve) => setTimeout(() => resolve(false), limit));
        return { animations: finite.length, finished: await Promise.race([done, late]) };
    }, [selector, timeout]);
}

/** Resolves true once the dialog shows the content of a product (the skeleton replaced). */
export function quickAddLoaded(page, timeout = 30000) {
    return page.waitForFunction((dialog) => {
        const content = document.querySelector(`${dialog} [data-hyperion-quick-add-content]`);
        return !!content && content.checkVisibility();
    }, QUICK_ADD_DIALOG, { timeout }).then(() => true).catch(() => false);
}

/**
 * The state of the dialog: its box, which body it shows, whether the focus is inside, whether the focus
 * sits on the link that opened it, and whether the body scrolls.
 *
 * @param {import('@playwright/test').Page} page
 */
export function quickAddFacts(page) {
    return page.evaluate(([dialogSelector, mark]) => {
        const dialog = document.querySelector(dialogSelector);
        if (!dialog) return null;
        const r = dialog.getBoundingClientRect();
        const body = dialog.querySelector('[data-hyperion-quick-add-body]');
        const visible = (el) => !!el && el.checkVisibility();
        let active = document.activeElement;
        while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
        return {
            open: dialog.open,
            top: Math.round(r.top * 10) / 10,
            height: Math.round(r.height * 10) / 10,
            innerHeight: window.innerHeight,
            skeleton: visible(dialog.querySelector('[data-hyperion-quick-add-skeleton]')),
            content: visible(dialog.querySelector('[data-hyperion-quick-add-content]')),
            focusInside: !!active && dialog.contains(active),
            focusOnOpener: !!active && active.hasAttribute(mark),
            focused: active ? active.localName + (active.id ? '#' + active.id : '') : '',
            bodyScrolls: !!body && body.scrollHeight > body.clientHeight + 1,
        };
    }, [QUICK_ADD_DIALOG, OPENER_MARK]);
}

/**
 * With the dialog body scrolled to its top: whether the Add to Cart bar sits at the bottom edge of the body
 * (sticky), its button is the element under its own center, and where the bar's painted box starts against
 * the quantity row above it (a bar that starts above the row's bottom edge covers the stepper).
 *
 * @param {import('@playwright/test').Page} page
 */
export function quickAddBar(page) {
    return page.evaluate((dialogSelector) => {
        const dialog = document.querySelector(dialogSelector);
        const body = dialog?.querySelector('[data-hyperion-quick-add-body]');
        // The dialog keeps every product it showed: the bar of the one on screen.
        const bar = [...(dialog?.querySelectorAll('[data-hyperion-quick-add-bar]') ?? [])].find((el) => el.checkVisibility());
        const button = bar?.querySelector('[data-hyperion-atc]');
        if (!body || !bar || !button) return { present: false };
        body.scrollTop = 0;
        const b = body.getBoundingClientRect();
        const r = bar.getBoundingClientRect();
        const c = button.getBoundingClientRect();
        const hit = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
        const stepper = bar.closest('form')?.querySelector('input[name="qty"]')?.parentElement;
        return {
            present: true,
            barTop: Math.round(r.top * 10) / 10,
            qtyBottom: stepper ? Math.round(stepper.getBoundingClientRect().bottom * 10) / 10 : null,
            barBottom: Math.round(r.bottom * 10) / 10,
            bodyBottom: Math.round(b.bottom * 10) / 10,
            hitTestable: !!hit && (hit === button || button.contains(hit)),
        };
    }, QUICK_ADD_DIALOG);
}
