// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { describe, expect, it } from 'vitest';

import { describeFailure, expectedFailure, isClosedWindow, isExpectedFailure } from '../failure.js';

describe('payment failures', () => {
    it('builds a routine failure that says so with plain data', () => {
        const declined = expectedFailure('Your card was declined.', 'declined');
        expect(declined).toBeInstanceOf(Error);
        expect(declined).toMatchObject({ message: 'Your card was declined.', expected: true, reason: 'declined' });
        expect(isExpectedFailure(declined)).toBe(true);
        expect(isExpectedFailure(Object.assign(new Error('x'), { expected: true }))).toBe(true);
        expect(isExpectedFailure(new Error('x'))).toBe(false);
        expect(isExpectedFailure({ expected: 'yes' })).toBe(false);
        expect(isExpectedFailure(null)).toBe(false);
    });

    it('knows the PayPal error of a window closed before it loaded', () => {
        expect(isClosedWindow(new Error('Window is closed, can not determine type\n    at https://www.paypal.com/sdk/js'))).toBe(true);
        expect(isClosedWindow('Window closed')).toBe(true);
        expect(isClosedWindow(new Error('popup closed unexpectedly'))).toBe(false);
        expect(isClosedWindow(null)).toBe(false);
    });

    it('describes a failure by name, code and message, with the cause reduced to its name and code', () => {
        const cause = Object.assign(new Error('Card 4111 1111 1111 1111 refused, nonce tokencc_123'), {
            name: 'BraintreeError',
            code: 'HOSTED_FIELDS_FAILED_TOKENIZATION',
            details: { nonce: 'tokencc_123', cvv: '123' },
        });
        const line = describeFailure(Object.assign(new Error('The card could not be read.', { cause }), { code: 'E_CARD' }));
        expect(line.split('\n')[0]).toBe('Error [E_CARD]: The card could not be read. (cause: BraintreeError HOSTED_FIELDS_FAILED_TOKENIZATION)');
        expect(line).not.toContain('tokencc_123');
        expect(line).not.toContain('4111');
    });

    it('masks a long run of digits in the message itself', () => {
        expect(describeFailure(new Error('declined 4111-1111-1111-1111 now')).split('\n')[0])
            .toBe('Error: declined [digits] now');
        expect(describeFailure(new Error('order 100000123')).split('\n')[0]).toBe('Error: order 100000123');
    });

    it('describes values that are not errors without printing objects', () => {
        expect(describeFailure('plain text')).toBe('a thrown string: plain text');
        expect(describeFailure(undefined)).toBe('a thrown undefined');
        expect(describeFailure({ nonce: 'tokencc_1', number: '4111111111111111' })).toBe('object');
    });
});
