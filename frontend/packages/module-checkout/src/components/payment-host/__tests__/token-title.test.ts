// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { beforeEach, describe, expect, it } from 'vitest';

import enUS from '../../../i18n/en_US.json' with { type: 'json' };
import { setActiveCatalogForTests } from '../../../utils/i18n.js';
import type { PaymentRow } from '../payment-rows.js';
import { tokenTitle } from '../row-view.js';

function row(paymentMethodCode: string, details: Record<string, unknown>): PaymentRow {
    return {
        method: { code: paymentMethodCode, title: 'Stored method' },
        token: { publicHash: 'hash', paymentMethodCode, details },
        entry: { id: 'braintree_vault' },
    } as unknown as PaymentRow;
}

describe('stored payment titles', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS);
    });

    it('names a stored Venmo account by its user name', () => {
        expect(tokenTitle(row('braintree_venmo_vault', { username: '@roni-cost' }))).toBe('Venmo account @roni-cost');
    });

    it('names a stored bank account by its last digits and routing number', () => {
        expect(tokenTitle(row('braintree_ach_direct_debit_vault', { last4: '0000', routingNumber: '011000015' })))
            .toBe('Bank account ending 0000 (routing number 011000015)');
    });

    it('leaves the same details of another vault method to the method title', () => {
        expect(tokenTitle(row('acme_vault', { username: 'someone', last4: '4242' }))).toBe('Stored method');
    });
});
