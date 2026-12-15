// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { HyperionConfirm } from './confirm.js';

// Set on the form once the dialog answered yes, so the re-submission passes.
const CONFIRMED_ATTRIBUTE = 'data-hyperion-confirmed';

/**
 * A customer address tile whose whole markup (name, address, phone, edit
 * and delete actions) comes from the server. The element only intercepts the
 * submit of the delete form and asks through `<hyperion-confirm>` first; the
 * form is submitted again once the shopper confirms. Listening on the
 * element (not on the document) keeps it working when the address list is
 * swapped by htmx.
 *
 * Light DOM contract: the delete form inside the element carries
 * `data-hyperion-address-delete`; any other form submits as usual. The form
 * gets `data-hyperion-confirmed` once confirmed.
 *
 * @summary Customer address card that confirms a delete.
 *
 * @attr data-delete-confirm - Question of the confirmation dialog (default "Are you sure you want to delete this address?").
 *
 * @example
 * <hyperion-address-card data-delete-confirm="Are you sure you want to delete this address?">
 *     <address>Jane Doe, 1 Main Street, Springfield</address>
 *     <form data-hyperion-address-delete method="post" action="/customer/address/delete/id/12/">
 *         <input type="hidden" name="form_key" value="...">
 *         <button type="submit">Delete</button>
 *     </form>
 * </hyperion-address-card>
 */
class HyperionAddressCard extends HTMLElement {
    connectedCallback() {
        if (this._wired) return;
        this._wired = true;
        this.addEventListener('submit', this._onSubmit);
    }

    disconnectedCallback() {
        this.removeEventListener('submit', this._onSubmit);
    }

    _onSubmit = (event) => {
        const form = event.target.closest('[data-hyperion-address-delete]');
        if (!form || !this.contains(form) || form.hasAttribute(CONFIRMED_ATTRIBUTE)) return;
        event.preventDefault();
        const message = this.getAttribute('data-delete-confirm')
            || 'Are you sure you want to delete this address?';
        HyperionConfirm.ask(message).then((ok) => {
            if (!ok) return;
            form.setAttribute(CONFIRMED_ATTRIBUTE, '');
            if (typeof form.requestSubmit === 'function') form.requestSubmit();
            else form.submit();
        });
    };
}

export { HyperionAddressCard };
