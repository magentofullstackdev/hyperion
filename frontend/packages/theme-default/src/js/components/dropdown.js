// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { LitElement, html, css, nothing } from 'lit';
import { deepActiveElement, focusFirst, trapTabKey } from '../lib/focus-trap.js';
import { dismissAllNotifications, lockBodyScroll, setPageInert, unlockBodyScroll } from '../lib/scroll-lock.js';
import { clearEntering, markEntering } from '../lib/entering-panel.js';
import { reducedMotion } from '../lib/motion-styles.js';

/** Viewports narrower than each Tailwind breakpoint of the theme. */
const BELOW = {
    sm: '(max-width: 639.98px)',
    md: '(max-width: 767.98px)',
    lg: '(max-width: 1023.98px)',
    xl: '(max-width: 1279.98px)',
};

/**
 * Disclosure panel with two placement modes.
 *
 * `placement="inline"` (the default) and the popover placements
 * (`bottom-end`, `bottom-start`, ...): an absolute panel below the trigger,
 * for in-page menus such as the account menu. It closes on Escape, on a
 * click outside and when the focus leaves it.
 *
 * `placement="drawer"`: a modal off-canvas drawer sliding in from the right
 * edge over a dark backdrop, with a header holding the title
 * (`menu-label`) and a close button (`close-label`). While it is open the
 * body does not scroll, the page behind it is inert and the toasts are
 * dismissed. It closes on Escape, the backdrop or the close button only, and
 * gives the focus back to its opener.
 *
 * `drawer-below="sm|md|lg|xl"` limits the drawer to viewports narrower than
 * that breakpoint. From the breakpoint up the element is a plain block: its
 * content shows in place, without a panel, a backdrop or a built-in trigger,
 * and `show()` does nothing. A resize across the breakpoint while the drawer
 * is open closes it. Such a drawer is opened from elsewhere on the page
 * through `show()` and gives the focus back to the element that held it.
 *
 * API: `show()`, `close()`.
 *
 * @summary Dropdown panel or modal drawer.
 *
 * @attr label - Text of the built-in trigger button.
 * @attr menu-label - Title of the drawer and accessible name of its dialog.
 * @attr close-label - Name of the close button of the drawer (default "Close").
 * @attr placement - `inline` (default), a popover placement such as `bottom-end`, or `drawer`.
 * @attr drawer-below - `sm`, `md`, `lg` or `xl`: the element is a drawer only below that breakpoint.
 * @attr open - Present while the panel is open; set by the element.
 *
 * @fires hyperion-dropdown-toggle - Bubbles and is composed; `detail: { open }`. Sent on every open and close.
 * @fires hyperion-dropdown-open - Bubbles and is composed; `detail: { open: true }`. Sent when the panel opens, after `hyperion-dropdown-toggle`.
 * @fires hyperion-dropdown-close - Bubbles and is composed; `detail: { open: false }`. Sent when the panel closes, after `hyperion-dropdown-toggle`.
 *
 * @slot - Content of the panel (of the page, above the `drawer-below` breakpoint).
 * @slot trigger - A control of the page that opens the panel; it hides the built-in trigger.
 * @slot trigger-icon - Icon shown before the label of the built-in trigger.
 *
 * @csspart trigger - The built-in trigger button.
 * @csspart backdrop - The backdrop of the drawer.
 * @csspart panel - The panel (`role="dialog"` in drawer mode).
 * @csspart header - Header of the drawer, with the title and the close button.
 * @csspart title - Title of the drawer.
 * @csspart close - Close button of the drawer.
 * @csspart body - Box of the slotted content inside the panel.
 *
 * @cssproperty --dropdown-background - Background of the panel.
 * @cssproperty --dropdown-overshoot-color - Strip that covers the gap the entering curve opens past the edge: a plain color, keep it the panel's color when the background is a gradient or an image.
 * @cssproperty --dropdown-surface-raised - Background of the close button under the pointer.
 * @cssproperty --dropdown-border-radius - Corner radius of the trigger, the inline panel and the close button.
 * @cssproperty --dropdown-border-color - Border color of the panel and the drawer header.
 * @cssproperty --dropdown-text-color - Text color of the trigger and the panel.
 * @cssproperty --dropdown-focus-ring-color - Color of the focus outline.
 * @cssproperty --drawer-width - Width of the drawer (default 20rem).
 * @cssproperty --drawer-shadow - Shadow of the drawer.
 * @cssproperty --backdrop-color - Color of the drawer backdrop.
 * @cssproperty --transition-duration - Duration of the drawer entering.
 * @cssproperty --transition-exit-duration - Duration of the drawer leaving.
 *
 * @example
 * <hyperion-dropdown id="hyperion-filter-drawer" placement="drawer" drawer-below="md"
 *                    menu-label="Filters" close-label="Close" class="block">
 *     <div id="hyperion-layered-nav">...</div>
 * </hyperion-dropdown>
 */
export class HyperionDropdown extends LitElement {
    static properties = {
        label: { type: String, reflect: true },
        menuLabel: { type: String, attribute: 'menu-label', reflect: true },
        closeLabel: { type: String, attribute: 'close-label' },
        placement: { type: String, reflect: true },
        drawerBelow: { type: String, attribute: 'drawer-below', reflect: true },
        _open: { state: true },
        _below: { state: true },
    };

    static styles = [css`
        :host {
            --dropdown-background: rgb(var(--color-surface));
            --dropdown-overshoot-color: rgb(var(--color-surface));
            --dropdown-surface-raised: rgb(var(--color-surface-raised));
            --dropdown-border-radius: 0.25rem;
            --dropdown-border-color: rgb(var(--color-subtle));
            --dropdown-text-color: rgb(var(--color-secondary));
            --dropdown-focus-ring-color: rgb(var(--color-primary));
            --drawer-width: 20rem;
            --drawer-shadow: 0 10px 40px rgba(0, 0, 0, 0.25);
            --backdrop-color: rgba(0, 0, 0, 0.5);
            /* The drawer enters at the first duration and leaves at the
               second (motion tokens of the shared package). */
            --transition-duration: var(--hyperion-motion-slow);
            --transition-exit-duration: var(--hyperion-motion-base);
            display: inline-block;
            position: relative;
        }

        /* A drawer limited to small viewports is a block of the page above
           its breakpoint, and its panel is fixed below it. */
        :host([drawer-below]) {
            display: block;
        }

        [part="trigger"] {
            display: inline-flex;
            align-items: center;
            gap: 0.375rem;
            background: transparent;
            border: none;
            color: var(--dropdown-text-color);
            cursor: pointer;
            padding: 0.5rem 0.75rem;
            border-radius: var(--dropdown-border-radius);
        }

        [part="trigger"]:focus-visible,
        [part="close"]:focus-visible {
            outline: 2px solid var(--dropdown-focus-ring-color);
            outline-offset: 2px;
        }

        /* A slotted trigger replaces the built-in button: the hidden
           attribute must win over the inline-flex above, or the empty
           button keeps its padding (24px) next to the slotted one. */
        [part="trigger"][hidden] {
            display: none;
        }

        /* Inline and popover placements: a panel below the trigger that
           fades in with a slight scale (exit on the next shorter token). */
        [part="panel"] {
            position: absolute;
            top: calc(100% + 4px);
            inset-inline-start: 0;
            min-width: 100%;
            background: var(--dropdown-background);
            border: 1px solid var(--dropdown-border-color);
            border-radius: var(--dropdown-border-radius);
            z-index: 100;
            padding: 0.25rem 0;
        }

        [part="panel"][hidden] {
            display: none;
        }

        :host(:not([placement="drawer"])) [part="panel"] {
            transform-origin: top;
            transition: opacity var(--hyperion-motion-fast) var(--hyperion-ease-in), scale var(--hyperion-motion-fast) var(--hyperion-ease-in), display var(--hyperion-motion-fast) allow-discrete;
        }

        :host(:not([placement="drawer"])) [part="panel"][hidden] {
            opacity: 0;
            scale: 0.98;
        }

        :host([open]:not([placement="drawer"])) [part="panel"] {
            opacity: 1;
            scale: 1;
            transition: opacity var(--hyperion-motion-base) var(--hyperion-ease-out), scale var(--hyperion-motion-base) var(--hyperion-ease-out), display var(--hyperion-motion-base) allow-discrete;
        }

        @starting-style {
            :host([open]:not([placement="drawer"])) [part="panel"] {
                opacity: 0;
                scale: 0.98;
            }
        }

        [part="backdrop"] {
            display: none;
        }

        [part="header"] {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.5rem;
            flex: none;
            padding-block: 0.25rem;
            padding-inline: 1rem 0.25rem;
            border-bottom: 1px solid var(--dropdown-border-color);
            background: var(--dropdown-background);
        }

        [part="title"] {
            margin: 0;
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-size: 1rem;
            font-weight: 600;
            line-height: 1.5rem;
            color: var(--dropdown-text-color);
        }

        /* 44 px target, the size the theme keeps for primary controls on phones. */
        [part="close"] {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex: none;
            width: 2.75rem;
            height: 2.75rem;
            padding: 0;
            border: none;
            border-radius: var(--dropdown-border-radius);
            background: transparent;
            color: var(--dropdown-text-color);
            cursor: pointer;
        }

        [part="close"]:hover {
            background: var(--dropdown-surface-raised);
        }

        [part="close"] svg {
            width: 1.25rem;
            height: 1.25rem;
        }

        /* Drawer placement -- fixed off-canvas sidebar from the right edge.
           Other placements (bottom-end, bottom-start, ...) keep the default
           popover styling above (absolute below the trigger). */
        :host([placement="drawer"]) {
            position: static;
        }

        :host([placement="drawer"]) [part="backdrop"] {
            display: block;
            position: fixed;
            inset: 0;
            background: var(--backdrop-color);
            opacity: 0;
            visibility: hidden;
            transition: opacity var(--transition-exit-duration) var(--hyperion-ease-in), visibility var(--transition-exit-duration);
            z-index: 9998;
        }

        :host([placement="drawer"][open]) [part="backdrop"] {
            opacity: 1;
            visibility: visible;
            transition: opacity var(--transition-duration) var(--hyperion-ease-out), visibility 0s;
        }

        :host([placement="drawer"]) [part="panel"] {
            position: fixed;
            top: 0;
            right: 0;
            bottom: 0;
            left: auto;
            /* The header stays at the top, the content below it scrolls. */
            display: flex;
            flex-direction: column;
            /* 100% of the viewport minus the scrollbar: a viewport unit
               includes the scrollbar and, with the root's stable gutter,
               overflows the page by its width. */
            width: 100%;
            max-width: var(--drawer-width);
            min-width: auto;
            background: var(--dropdown-background);
            border: none;
            border-radius: 0;
            /* The first shadow is a strip of the panel's color past
               its right edge: the entering curve overshoots its end by up to
               2% of the width (6px at 20rem) and the strip covers the gap
               that would show the page behind. At rest it lies outside the
               viewport. */
            box-shadow: 1rem 0 0 var(--dropdown-overshoot-color), var(--drawer-shadow);
            padding: 0;
            transform: translateX(100%);
            transition: transform var(--transition-exit-duration) var(--hyperion-ease-in), display var(--transition-exit-duration) allow-discrete;
            z-index: 9999;
            overflow: hidden;
        }

        /* Closed, the panel takes no box at all. Parked past the right edge
           it would still be layout: when an ancestor becomes its containing
           block (the header translated away on scroll), it widens the page,
           and a phone zooms the whole layout viewport out to show it.
           display switches at the end of the closing slide and at once
           when opening (allow-discrete), so the first control can take the
           focus in the frame the drawer opens; @starting-style gives the
           entering panel its off-screen first frame, and only while it
           enters (lib/entering-panel.js). A browser without them shows and
           hides the drawer at once. */
        :host([placement="drawer"]) [part="panel"][hidden] {
            display: none;
        }

        :host([placement="drawer"][open]) [part="panel"] {
            transform: translateX(0);
            transition: transform var(--transition-duration) var(--hyperion-ease-drawer), display var(--transition-duration) allow-discrete;
        }

        @starting-style {
            :host([placement="drawer"][open]) [part="panel"][data-entering] {
                transform: translateX(100%);
            }
        }

        :host([placement="drawer"]) [part="body"] {
            flex: 1 1 auto;
            min-height: 0;
            overflow-y: auto;
            overscroll-behavior: contain;
        }

        /* A phone narrower than 360px: the drawer takes the whole width. */
        @media (max-width: 359.98px) {
            :host([placement="drawer"]) [part="panel"] {
                max-width: 100%;
            }
        }

        /* Anchor the panel to the right edge of the trigger for bottom-end. */
        :host([placement="bottom-end"]) [part="panel"] {
            inset-inline-start: auto;
            inset-inline-end: 0;
        }
    `, reducedMotion];

    constructor() {
        super();
        this.label       = '';
        this.menuLabel   = '';
        this.closeLabel  = 'Close';
        this.placement   = 'inline';
        this.drawerBelow = '';
        this._open       = false;
        this._below      = true;
        this._locked     = false;
        this._returnTo   = null;
        this._media      = null;
        this._watchedQuery = undefined;
        this._onOutsideClick = this._onOutsideClick.bind(this);
        this._onFocusOut     = this._onFocusOut.bind(this);
        this._onMediaChange  = this._onMediaChange.bind(this);
    }

    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('click', this._onOutsideClick);
        this.addEventListener('focusout', this._onFocusOut);
        this._watchBreakpoint();
    }

    // A host moved in the DOM (a swap, a child theme re-parenting it)
    // disconnects and connects again: it comes back closed, with its scroll
    // lock and inert page released and its listeners attached again.
    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('click', this._onOutsideClick);
        this.removeEventListener('focusout', this._onFocusOut);
        this._unwatchBreakpoint();
        this._release();
        if (this._open) {
            this._open = false;
            this.removeAttribute('open');
        }
    }

    willUpdate(changed) {
        if (changed.has('drawerBelow') && this.isConnected && this._watchedQuery !== (BELOW[this.drawerBelow] ?? null)) {
            this._watchBreakpoint();
        }
    }

    updated(changed) {
        if (changed.has('_open')) {
            // The slotted light-DOM trigger is the real opener: keep its
            // expanded state in sync (the internal button has its own).
            this.querySelector('[slot="trigger"]')?.setAttribute('aria-expanded', String(this._open));
            if (this._open) {
                this.setAttribute('open', '');
                if (this._isDrawer()) {
                    markEntering(this.shadowRoot?.querySelector('[part="panel"]'));
                    this._hold();
                    dismissAllNotifications();
                    // A modal drawer takes the focus with it; the opener
                    // gets it back on close. Never on a text field: the
                    // mobile menu starts with the search box and a phone
                    // would raise its keyboard over the menu on every open
                    // (a tap on the box is what starts a search). The close
                    // button takes it when the content has no control.
                    requestAnimationFrame(() => {
                        if (!this._open) return;
                        const body = this.shadowRoot?.querySelector('[part="body"]');
                        if (body && focusFirst(body, { avoidTextEntry: true })) return;
                        this.shadowRoot?.querySelector('[part="close"]')?.focus({ preventScroll: true });
                    });
                }
            } else {
                this.removeAttribute('open');
                clearEntering(this.shadowRoot?.querySelector('[part="panel"]'));
                this._release();
            }
        }
    }

    /** Open the dropdown; a no-op for a `drawer-below` element above its breakpoint. */
    show() {
        if (this._open || this._isStatic()) return;
        const active = deepActiveElement();
        this._returnTo = active && active !== document.body && !this.contains(active) ? active : null;
        this._setOpen(true);
    }

    /** Close the dropdown and give the focus back to its opener. */
    close() {
        this._close();
    }

    _hold() {
        if (this._locked) return;
        this._locked = true;
        lockBodyScroll();
        setPageInert(true, this);
    }

    _release() {
        if (!this._locked) return;
        this._locked = false;
        unlockBodyScroll();
        setPageInert(false, this);
    }

    _watchBreakpoint() {
        this._unwatchBreakpoint();
        const query = BELOW[this.drawerBelow] ?? null;
        this._watchedQuery = query;
        if (!query || typeof window.matchMedia !== 'function') {
            this._below = true;
            return;
        }
        this._media = window.matchMedia(query);
        this._below = this._media.matches === true;
        this._media.addEventListener?.('change', this._onMediaChange);
    }

    _unwatchBreakpoint() {
        this._media?.removeEventListener?.('change', this._onMediaChange);
        this._media = null;
        this._watchedQuery = undefined;
    }

    // Across the breakpoint the open drawer closes (its lock and the inert
    // page are released in updated()); the focus stays where it is, the
    // content it may be in is now part of the page.
    _onMediaChange(event) {
        this._below = event.matches === true;
        if (!this._below && this._open) this._setOpen(false);
    }

    // The element that opened the panel: the slotted trigger when the
    // template provides one, otherwise the internal button.
    _opener() {
        return this.querySelector('[slot="trigger"]') ?? this.shadowRoot?.querySelector('[part="trigger"]');
    }

    // A built-in or slotted trigger, against a drawer opened from elsewhere.
    _hasTrigger() {
        return this.querySelector('[slot="trigger"]') !== null || !this.drawerBelow;
    }

    // `drawer` is the only placement that renders as a full-viewport
    // right-edge side panel, and only below its breakpoint when it has one.
    // `bottom-end` / `bottom-start` / etc. are popover placements anchored
    // under the trigger.
    _isDrawer() {
        return this.placement === 'drawer' && !this._isStatic();
    }

    _isStatic() {
        return Boolean(this.drawerBelow) && !this._below;
    }

    _setOpen(open) {
        if (this._open === open) return;
        this._open = open;
        // Released at once, not at the next render: the focus return that
        // follows a close needs an opener that is no longer inert.
        if (!open) this._release();
        this._emitToggle();
    }

    _toggle() {
        if (this._isStatic()) return;
        this._returnTo = null;
        this._setOpen(!this._open);
    }

    // The opener is a header control inside the sticky wrapper: a plain
    // focus() makes Chrome scroll the page towards its in-flow position when the
    // drawer closes after a scroll. The header is on screen, the focus return
    // never needs to scroll.
    _close() {
        if (!this._open) return;
        const target = this._hasTrigger() ? this._opener() : this._returnTo;
        this._returnTo = null;
        this._setOpen(false);
        if (target?.isConnected) target.focus({ preventScroll: true });
    }

    _emitToggle() {
        const detail = { open: this._open };
        this.dispatchEvent(new CustomEvent('hyperion-dropdown-toggle', { bubbles: true, composed: true, detail }));
        this.dispatchEvent(new CustomEvent(this._open ? 'hyperion-dropdown-open' : 'hyperion-dropdown-close', {
            bubbles: true,
            composed: true,
            detail,
        }));
    }

    // A drawer is modal: only its backdrop is outside it, and the click that
    // opened a drawer from elsewhere on the page must not close it again.
    _onOutsideClick(e) {
        if (!this._open || this._isDrawer()) return;
        if (!e.composedPath().includes(this)) this._setOpen(false);
    }

    // An inline panel closes when the focus moves to a control outside it.
    _onFocusOut(e) {
        if (!this._open || this._isDrawer()) return;
        const next = e.relatedTarget;
        if (next instanceof Node && !this.contains(next) && !this.shadowRoot?.contains(next)) this._setOpen(false);
    }

    _onBackdropClick() {
        this._close();
    }

    _onTriggerKey(e) {
        switch (e.key) {
            case 'Enter':
            case ' ':
                e.preventDefault();
                this._toggle();
                // A keyboard open lands on the first item (menu button
                // pattern); the drawer focuses its first control itself in
                // updated(), the pointer path (click) leaves the focus alone.
                if (this._open && !this._isDrawer()) {
                    this.updateComplete.then(() => this._focusFirstItem());
                }
                break;
            case 'ArrowDown':
                e.preventDefault();
                this._setOpen(true);
                this.updateComplete.then(() => this._focusFirstItem());
                break;
            case 'Escape':
                this._close();
                break;
        }
    }

    _onPanelKey(e) {
        if (e.key === 'Tab' && this._isDrawer() && this._open) {
            trapTabKey(e, e.currentTarget);
            return;
        }
        switch (e.key) {
            case 'Escape':
                this._close();
                break;
            case 'ArrowDown':
                e.preventDefault();
                this._focusNextItem(1);
                break;
            case 'ArrowUp':
                e.preventDefault();
                this._focusNextItem(-1);
                break;
        }
    }

    _getMenuItems() {
        const slot = this.shadowRoot.querySelector('slot:not([name])');
        if (!slot) return [];
        return slot.assignedElements({ flatten: true }).flatMap(el => {
            if (el.matches('[role="menuitem"], a, button')) return [el];
            return [...el.querySelectorAll('[role="menuitem"], a, button')];
        });
    }

    _focusFirstItem() {
        const items = this._getMenuItems();
        items[0]?.focus({ preventScroll: true });
    }

    _focusNextItem(direction) {
        const items = this._getMenuItems();
        if (!items.length) return;
        const current = document.activeElement;
        const idx     = items.indexOf(current);
        const next    = (idx + direction + items.length) % items.length;
        items[next]?.focus({ preventScroll: true });
    }

    _renderHeader() {
        return html`
            <div part="header">
                <h2 part="title">${this.menuLabel}</h2>
                <button part="close" type="button" aria-label="${this.closeLabel || 'Close'}" @click=${this._close}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
                         stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                </button>
            </div>
        `;
    }

    render() {
        // Above its breakpoint a `drawer-below` element is its content.
        if (this._isStatic()) return html`<slot></slot>`;
        const drawer = this._isDrawer();
        return html`
            <slot name="trigger" @click=${this._toggle} @keydown=${this._onTriggerKey}></slot>
            <button
                part="trigger"
                aria-haspopup="${drawer ? 'dialog' : nothing}"
                aria-expanded="${this._open}"
                @click=${this._toggle}
                @keydown=${this._onTriggerKey}
                ?hidden=${this.querySelector('[slot="trigger"]') !== null || Boolean(this.drawerBelow)}
            >
                <slot name="trigger-icon"></slot>
                <span>${this.label}</span>
            </button>
            <div
                part="backdrop"
                aria-hidden="${!this._open}"
                @click=${this._onBackdropClick}
            ></div>
            <div
                part="panel"
                role="${drawer ? 'dialog' : nothing}"
                aria-modal="${drawer ? 'true' : nothing}"
                aria-label="${drawer ? this.menuLabel || nothing : nothing}"
                aria-hidden="${!this._open}"
                ?hidden=${!this._open}
                ?inert=${!this._open}
                @keydown=${this._onPanelKey}
            >
                ${drawer ? this._renderHeader() : nothing}
                <div part="body"><slot></slot></div>
            </div>
        `;
    }
}
