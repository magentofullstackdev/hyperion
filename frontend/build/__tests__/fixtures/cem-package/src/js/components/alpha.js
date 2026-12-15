// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { LitElement, html } from 'lit';

/**
 * A light DOM element of the fixture. It wraps <form> markup the template
 * prints.
 *
 * Light DOM contract, the hooks of its children:
 *
 *   data-alpha-field    the field
 *   data-alpha-status   the status line
 *
 * @summary The alpha element.
 *
 * @attr label - Name of the field.
 * @attr data-mode - `a` or `b`.
 *
 * @fires alpha-change - Bubbles; `detail: { value }`. Sent after a change.
 *
 * @example
 * <hyperion-alpha label="Name">
 *     <input data-alpha-field>
 * </hyperion-alpha>
 */
export class Alpha extends LitElement {
    static properties = {
        label: { type: String },
        context: { attribute: false },
        open: { type: Boolean, reflect: true },
        busy: { state: true },
        _value: { state: true },
    };

    constructor() {
        super();
        this.label = '';
        this.context = null;
        this.open = false;
        this.busy = false;
        this._value = '';
    }

    createRenderRoot() {
        return this;
    }

    connectedCallback() {
        super.connectedCallback();
    }

    /** Clears the field. */
    reset() {
        this._emit('');
    }

    _emit(value) {
        this.dispatchEvent(new CustomEvent('alpha-change', { bubbles: true, detail: { value } }));
    }

    render() {
        return html``;
    }
}
