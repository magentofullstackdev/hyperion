// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The read-only card of the address step while an extension's address is in
 * place of the typed one (a pickup point). `<checkout-shipping>` draws it for
 * a page that starts on an override until the shipping extension host is
 * there, the host draws it afterwards (`renderAddressStep()`); the server
 * skeleton prints its boxes (`checkout.phtml`, `$replacedAddress`).
 */
import { html, type TemplateResult } from 'lit';

import type { Address } from '../types/address.js';
import './address-card.js';

export function replacedAddressCard(address: Address): TemplateResult<1> {
    return html`<div class="rounded-control border border-subtle bg-surface p-3" data-shipping-address-replaced>
        <address-card .address=${address}></address-card>
    </div>`;
}
