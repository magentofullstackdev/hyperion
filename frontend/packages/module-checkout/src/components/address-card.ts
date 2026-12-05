// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * <address-card>: read-only display of a saved address. Used by
 * <address-selector> to render each saved-address row. The country is
 * printed by its name from the directory data; a country the directory
 * does not list (one the store does not sell to) is named by the browser
 * in the store's language, by its code when the browser does not know it.
 * Every line is in the secondary color: the selected card is tinted, where
 * the muted gray falls under 4.5:1.
 */
import { LitElement, html } from 'lit';
import { property } from 'lit/decorators.js';

import type { Address } from '../types/address.js';
import { peekCheckoutConfig } from '../bootstrap-config.js';
import { formatFullName } from '../utils/name-fields.js';

function countryName(countryId: string): string {
    const config = peekCheckoutConfig();
    const entry = (config?.['directoryData'] as Record<string, unknown> | undefined)?.[countryId];
    const name = entry && typeof entry === 'object' ? (entry as { name?: unknown }).name : null;
    if (typeof name === 'string' && name !== '') return name;
    try {
        const locale = (config?.hyperion?.locale ?? 'en').replace('_', '-');
        return new Intl.DisplayNames([locale], { type: 'region' }).of(countryId) ?? countryId;
    } catch {
        // Not a region code the browser knows: the code itself is the name.
        return countryId;
    }
}

export class AddressCard extends LitElement {
    @property({ type: Object }) public address!: Address;

    public override createRenderRoot(): HTMLElement { return this; }

    public override render(): unknown {
        const a = this.address;
        const street = a.street.filter((s) => s.trim().length > 0).join(', ');
        const region = typeof a.region === 'object' && a.region?.region ? a.region.region : '';
        return html`
            <div class="text-sm text-brand space-y-0.5">
                <p class="font-semibold">${formatFullName(a)}</p>
                ${a.company ? html`<p>${a.company}</p>` : null}
                <p>${street}</p>
                <p>
                    ${[a.city, region, a.postcode].filter(Boolean).join(', ')}
                </p>
                <p>${countryName(a.country_id)}</p>
                ${a.telephone ? html`<p>${a.telephone}</p>` : null}
            </div>
        `;
    }
}

if (!customElements.get('address-card')) {
    customElements.define('address-card', AddressCard);
}

declare global {
    interface HTMLElementTagNameMap { 'address-card': AddressCard; }
}
