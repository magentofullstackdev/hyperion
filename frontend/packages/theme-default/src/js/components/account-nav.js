// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

const TARGET_ID = 'hyperion-account-content';
const TARGET_SELECTOR = `#${TARGET_ID}`;

/**
 * Wraps the server-rendered list of `<a>` links of the account sidebar and
 * turns each same-origin account link into an htmx request: a click swaps
 * only `#hyperion-account-content` (and the page heading
 * `#hyperion-account-heading` out of band), pushes the URL, and marks the
 * clicked link as current at once.
 *
 * The links get explicit `hx-get`, `hx-target`, `hx-select` and
 * `hx-swap="outerHTML show:window:top"` instead of `hx-boost`: the target
 * stays `#hyperion-account-content` (a boosted link swaps the whole body,
 * sidebar included), and the response can be the full account page, from
 * which htmx selects the content, so no controller needs a fragment mode.
 * Sign Out, mail, external and other non-account links keep a normal
 * navigation.
 *
 * Light DOM contract: the links stay plain `<a href>` elements inside the
 * element, usable before the script runs. A link with
 * `data-hyperion-nav-skip` is never enhanced. The current link gets
 * `aria-current="page"` and the class `is-active`; after each swap of the
 * content the current link is computed again from the URL (the longest
 * matching path). The menu may be printed twice (a card on wide screens and
 * a disclosure on phones): every copy of the entry is marked.
 *
 * @summary Customer account navigation that swaps only the content area.
 *
 * @example
 * <hyperion-account-nav>
 *     <ul>
 *         <li><a href="/customer/account/">My Account</a></li>
 *         <li><a href="/sales/order/history/">My Orders</a></li>
 *         <li><a href="/customer/account/logout/" data-hyperion-nav-skip>Sign Out</a></li>
 *     </ul>
 * </hyperion-account-nav>
 */
class HyperionAccountNav extends HTMLElement {
    connectedCallback() {
        if (this._wired) return;
        this._wired = true;

        this._enhanceLinks();
        this.addEventListener('click', this._onClick);

        // Whenever a nav-driven swap lands, recompute the active link.
        document.body.addEventListener('htmx:afterSettle', this._onAfterSettle);
    }

    disconnectedCallback() {
        this.removeEventListener('click', this._onClick);
        document.body.removeEventListener('htmx:afterSettle', this._onAfterSettle);
    }

    _enhanceLinks() {
        const links = this.querySelectorAll('a[href]');
        for (const a of links) {
            if (a.dataset.hyperionNavEnhanced === 'true') continue;
            if (a.hasAttribute('data-hyperion-nav-skip')) continue;
            const href = a.getAttribute('href') || '';
            // Only enhance same-origin account routes -- leave Sign Out, mailto,
            // external, and absolute cross-origin links to do a normal navigation.
            if (!this._isInternalAccountLink(href)) continue;

            a.setAttribute('hx-get', href);
            a.setAttribute('hx-target', TARGET_SELECTOR);
            a.setAttribute('hx-swap', 'outerHTML show:window:top');
            a.setAttribute('hx-select', TARGET_SELECTOR);
            // Also swap the page heading out-of-band so route changes
            // (e.g. "My Account" -> "Account Information") reflect in the
            // shell header without a full-page reload.
            a.setAttribute('hx-select-oob', '#hyperion-account-heading');
            a.setAttribute('hx-push-url', 'true');
            a.dataset.hyperionNavEnhanced = 'true';
        }

        // Ask HTMX to re-process newly attributed elements.
        if (window.htmx && typeof window.htmx.process === 'function') {
            window.htmx.process(this);
        }
    }

    _isInternalAccountLink(href) {
        if (!href) return false;
        if (href.startsWith('#')) return false;
        try {
            // The URL parser decides, not a list of schemes: a mail, telephone,
            // script or data address has no origin, and an object address
            // (blob:) of this origin has another protocol than the page.
            const url = new URL(href, window.location.origin);
            if (url.origin !== window.location.origin || url.protocol !== window.location.protocol) return false;
            // Scope to account-ish paths so non-account links (e.g. "Sign Out"
            // that logs out and redirects to the homepage) fall through.
            return /(?:customer|sales|downloadable|wishlist|review|newsletter|vault|paypal-billing-agreement)/i
                .test(url.pathname);
        } catch (_e) {
            return false;
        }
    }

    _onClick = (event) => {
        const a = event.target.closest('a[href]');
        if (!a || !this.contains(a)) return;
        if (a.dataset.hyperionNavEnhanced !== 'true') return;
        // HTMX handles the network + swap via its delegated click listener.
        // We only update the optimistic active state so the user sees
        // immediate feedback before the swap settles.
        this._markActive(a);
    };

    _onAfterSettle = (event) => {
        const target = event?.detail?.target;
        if (!target || target.id !== TARGET_ID) return;
        this._syncActiveFromUrl();
    };

    // The menu is printed twice (the card of the wide layout and the
    // disclosure of a phone): every copy of the entry is marked, because the
    // look of the current entry follows `aria-current`.
    _markActive(activeLink) {
        const target = activeLink.href;
        for (const a of this.querySelectorAll('a[href]')) {
            const isActive = a.href === target;
            a.classList.toggle('is-active', isActive);
            if (isActive) {
                a.setAttribute('aria-current', 'page');
            } else {
                a.removeAttribute('aria-current');
            }
        }
    }

    _syncActiveFromUrl() {
        const here = window.location.pathname.replace(/\/+$/, '');
        let best = null;
        let bestLen = -1;
        for (const a of this.querySelectorAll('a[href]')) {
            if (a.dataset.hyperionNavEnhanced !== 'true') continue;
            try {
                const there = new URL(a.href, window.location.origin).pathname.replace(/\/+$/, '');
                if (here === there || here.startsWith(there + '/')) {
                    if (there.length > bestLen) {
                        best = a;
                        bestLen = there.length;
                    }
                }
            } catch (_e) { /* ignore */ }
        }
        if (best) this._markActive(best);
    }
}

export { HyperionAccountNav };
