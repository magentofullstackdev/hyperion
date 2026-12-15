// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// <sample-psp-vault>: the form that adds a stored card from the account's
// Stored Payment Methods page, written against the public vault contract
// only (no framework, no Hyperion import). The host loads this module when
// the customer presses its button, sets `context` and `options`, then
// connects the element inside its form box.
//
// The sample stores nothing: Approve reports the card as added (the page
// reloads), Decline reports an error. A real provider sends its nonce to a
// controller of its module with `context.storefront()` between the two.

class SamplePspVault extends HTMLElement {
    /** The major of the extension contract this element was written for. */
    static hyperionApi = '1';

    connectedCallback() {
        if (this.childElementCount === 0) this.#render();
        queueMicrotask(() => this.#emit('hyperion-vault:ready', {}));
    }

    #render() {
        const note = document.createElement('p');
        note.textContent = this.context.t('This is the sample bank. No card is stored.');
        const approve = this.#button('Approve', () => this.#emit('hyperion-vault:added', {}));
        const decline = this.#button('Decline', () => this.#emit('hyperion-vault:error', {
            message: this.context.t('The sample card was declined.'),
        }));
        this.append(note, approve, decline);
    }

    #button(label, onPress) {
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('data-sample-psp-vault', label.toLowerCase());
        button.textContent = this.context.t(label);
        button.style.cssText = 'min-height:44px;margin:8px 8px 0 0;padding:0 1rem;border:1px solid currentColor;border-radius:6px;font:inherit;cursor:pointer';
        button.addEventListener('click', onPress);
        return button;
    }

    #emit(name, detail) {
        this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, detail }));
    }
}

if (!customElements.get('sample-psp-vault')) customElements.define('sample-psp-vault', SamplePspVault);
