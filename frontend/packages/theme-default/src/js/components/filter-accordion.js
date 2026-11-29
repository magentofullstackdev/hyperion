// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * hyperion-filter-accordion -- exclusive-open wrapper for layered-nav filters.
 *
 * The Hyperion layered-nav template (Magento_LayeredNavigation/templates/
 * layer/view.phtml) renders each filter as a native `<details>` card.
 * Native <details> elements can all be open independently -- but the design
 * calls for only ONE filter to be expanded at a time on the category page.
 *
 * This component is a LIGHT-DOM wrapper: it doesn't render anything of its
 * own (everything stays in the light DOM so server-rendered markup keeps
 * working before the Lit bundle upgrades). Its only job is to listen for
 * the `toggle` event from every descendant `<details>` and, when one opens,
 * close the siblings.
 *
 * Usage in layer/view.phtml (wrapper around the filter cards):
 *   <hyperion-filter-accordion>
 *     <details>...</details>
 *     <details>...</details>
 *   </hyperion-filter-accordion>
 *
 * Dedicated component (per SRP memory rule): exclusive-open is a discrete
 * behavior that doesn't belong in the catch-all `hyperion-accordion`
 * component, which owns its own Shadow-DOM UI for PDP tabs/panels.
 */

const TAG = 'hyperion-filter-accordion';
// From `md` the 1column listings print the cards as a row of inline dropdowns
// (`[data-hyperion-inline-filters]`, _layered-nav.css): an open panel floats
// over the page and closes on Escape or on a click outside its card. Below
// `md` the navigation is in the filter drawer, which owns Escape.
const INLINE = '[data-hyperion-inline-filters]';
const DROPDOWN_MEDIA = '(min-width: 768px)';

class HyperionFilterAccordion extends HTMLElement {
    // Light DOM -- the filter cards stay as server-rendered <details> so the
    // page works immediately without JS. A host moved in the DOM disconnects
    // and connects again: the guard is reset on disconnect so the listeners
    // come back.
    connectedCallback() {
        if (this._bound) return;
        this._bound = true;
        this.addEventListener('toggle', this._onToggle, true);
        this.addEventListener('keydown', this._onKeydown);
        document.addEventListener('click', this._onDocumentClick);
    }

    disconnectedCallback() {
        this._bound = false;
        this.removeEventListener('toggle', this._onToggle, true);
        this.removeEventListener('keydown', this._onKeydown);
        document.removeEventListener('click', this._onDocumentClick);
    }

    _onToggle = (event) => {
        const opened = event.target;
        if (!(opened instanceof HTMLDetailsElement)) return;
        if (!opened.open) return;

        // Close every OTHER direct descendant <details> inside this wrapper.
        // Using querySelectorAll('details') and filtering to those whose
        // nearest .hyperion-filter-accordion ancestor is THIS element keeps
        // nested sub-accordions (if any ever exist) free of side effects.
        for (const d of this._cards()) {
            if (d !== opened && d.open) d.open = false;
        }
    };

    _cards() {
        return Array.from(this.querySelectorAll('details')).filter((d) => d.closest(TAG) === this);
    }

    _isDropdownRow() {
        if (!this.closest(INLINE)) return false;
        return typeof window.matchMedia !== 'function' || window.matchMedia(DROPDOWN_MEDIA).matches === true;
    }

    _onKeydown = (event) => {
        if (event.key !== 'Escape' || !this._isDropdownRow()) return;
        const card = event.target instanceof Element ? event.target.closest('details') : null;
        if (!card || !card.open || card.closest(TAG) !== this) return;
        event.preventDefault();
        card.open = false;
        card.querySelector(':scope > summary')?.focus({ preventScroll: true });
    };

    _onDocumentClick = (event) => {
        if (!this._isDropdownRow()) return;
        const target = event.target instanceof Node ? event.target : null;
        for (const card of this._cards()) {
            if (card.open && !(target && card.contains(target))) card.open = false;
        }
    };
}

export { HyperionFilterAccordion };
