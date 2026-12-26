// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import enUS from '../../../../i18n/en_US.json' with { type: 'json' };
import type { Store } from '../../../../store/index.js';
import type { Address } from '../../../../types/address.js';
import { setActiveCatalogForTests } from '../../../../utils/i18n.js';
import { SNAPSHOT } from '../../__tests__/mock-context.js';
import { PaymentBraintreeAch, buildMandateText, isAccountNumber, isRoutingNumber } from '../payment-braintree-ach.js';
import {
    DEVICE_DATA,
    installBraintreeDouble,
    installCheckoutConfig,
    installStore,
    mountBraintreeElement,
    setBaseGrandTotal,
    uninstallBraintreeDouble,
    type BraintreeDouble,
} from './helpers.js';

const US_ADDRESS: Address = {
    firstname: 'Veronica',
    lastname: 'Costello',
    street: ['6146 Honey Bluff Parkway', 'Suite 2'],
    city: 'Calder',
    postcode: '49628-7978',
    country_id: 'US',
    telephone: '(555) 229-3326',
    region: { region: 'Michigan', region_code: 'MI', region_id: 33 as never },
};

let store: Store;
let sdk: BraintreeDouble;
let mounted: { element: PaymentBraintreeAch; events: Array<{ type: string; detail: unknown }> } | null = null;

async function mountAch(): Promise<PaymentBraintreeAch> {
    mounted = mountBraintreeElement<PaymentBraintreeAch>('hc-payment-braintree-ach', 'braintree_ach_direct_debit', store);
    await vi.waitFor(() => expect(sdk.usBankAccountCreate).toHaveBeenCalled());
    await vi.waitFor(() => expect(mounted?.element.querySelector('[data-ach-form]')?.classList.contains('hidden')).toBe(false));
    return mounted.element;
}

function type(el: PaymentBraintreeAch, name: string, value: string): void {
    const field = el.querySelector<HTMLElement & { value: string }>(`hc-text-input[name="${name}"], hc-select-input[name="${name}"]`);
    if (!field) throw new Error(`no field ${name}`);
    field.value = value;
    field.dispatchEvent(new CustomEvent('value-change', { detail: { value, name }, bubbles: true, composed: true }));
}

async function fill(el: PaymentBraintreeAch): Promise<void> {
    type(el, 'routing', '011 000 015');
    type(el, 'account', '1000000000');
    type(el, 'firstName', 'Veronica');
    type(el, 'lastName', 'Costello');
    const box = el.querySelector<HTMLInputElement>('input[name="authorization_proof"]');
    if (!box) throw new Error('no authorization box');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    await el.updateComplete;
}

function lastReport(): string | undefined {
    return (mounted?.events ?? []).filter((event) => event.type === 'valid' || event.type === 'invalid').at(-1)?.type;
}

describe('<hc-payment-braintree-ach>', () => {
    beforeEach(() => {
        setActiveCatalogForTests(enUS);
        installCheckoutConfig();
        store = installStore();
        store.shippingAddress.set(US_ADDRESS);
        sdk = installBraintreeDouble();
        mounted = null;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        uninstallBraintreeDouble();
        vi.restoreAllMocks();
    });

    it('is offered with a client token and a US dollar base currency only', () => {
        const usd = { ...SNAPSHOT, currency: { display: 'USD', base: 'USD', rate: 1 } };
        expect(PaymentBraintreeAch.canMakePayment({ config: { isActive: true, clientToken: 'token' }, snapshot: usd })).toBe(true);
        expect(PaymentBraintreeAch.canMakePayment({ config: { isActive: true, clientToken: '' }, snapshot: usd })).toBe(false);
        expect(PaymentBraintreeAch.canMakePayment({ config: { isActive: false, clientToken: 'token' }, snapshot: usd })).toBe(false);
        expect(PaymentBraintreeAch.canMakePayment({ config: { isActive: true, clientToken: 'token' }, snapshot: SNAPSHOT })).toBe(false);
        expect(PaymentBraintreeAch.hyperionRecaptchaAction()).toBeNull();
    });

    it('checks bank numbers as core does: 8 or 9 routing digits, 4 to 17 account digits', () => {
        expect(isRoutingNumber('011000015')).toBe(true);
        expect(isRoutingNumber('01100001')).toBe(true);
        expect(isRoutingNumber('0110000')).toBe(false);
        expect(isRoutingNumber('01100001x')).toBe(false);
        expect(isAccountNumber('1234')).toBe(true);
        expect(isAccountNumber('12345678901234567')).toBe(true);
        expect(isAccountNumber('123456789012345678')).toBe(false);
    });

    it('loads the bank account component and the data collector only once it is mounted', async () => {
        expect(sdk.loader).not.toHaveBeenCalled();
        await mountAch();
        const urls = sdk.loader.mock.calls.map(([url]) => url);
        expect(urls.some((url) => url.endsWith('/us-bank-account.min.js'))).toBe(true);
        expect(sdk.dataCollectorCreate).toHaveBeenCalledWith(expect.objectContaining({ paypal: true }));
    });

    it('marks the number fields numeric, without autocomplete, and requires the authorization', async () => {
        const el = await mountAch();
        for (const name of ['routing', 'account']) {
            const input = el.querySelector<HTMLInputElement>(`input[name="${name}"]`);
            expect(input?.getAttribute('inputmode')).toBe('numeric');
            expect(input?.getAttribute('autocomplete')).toBe('off');
        }
        const box = el.querySelector<HTMLInputElement>('input[name="authorization_proof"]');
        expect(box?.getAttribute('aria-required')).toBe('true');
        expect(box?.getAttribute('aria-describedby')).toContain('hc-bt-ach-mandate');
    });

    it('names the account and ownership choices with the word account, never as a bare common word', async () => {
        const el = await mountAch();
        const labels = (name: string): string[] => [...el.querySelectorAll<HTMLOptionElement>(`select[name="${name}"] option`)]
            .map((option) => option.textContent?.trim() ?? '');
        expect(labels('accountType')).toEqual(['Checking account', 'Savings account']);
        expect(labels('ownershipType')).toEqual(['Personal account', 'Business account']);
    });

    it('reveals every error and focuses the first invalid field', async () => {
        const el = await mountAch();
        expect(lastReport()).toBe('invalid');
        expect(await el.validate()).toBe(false);
        const routing = el.querySelector<HTMLInputElement>('input[name="routing"]');
        expect(routing?.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(routing);
        expect(el.querySelector('input[name="authorization_proof"]')?.getAttribute('aria-invalid')).toBe('true');
    });

    it('asks a business name instead of the holder names for a business account', async () => {
        const el = await mountAch();
        type(el, 'ownershipType', 'business');
        await el.updateComplete;
        expect(el.querySelector('hc-text-input[name="firstName"]')).toBeNull();
        expect(el.querySelector('hc-text-input[name="businessName"]')).not.toBeNull();
    });

    it('tokenizes the bank details with the billing address and the mandate it shows, then clears the account number', async () => {
        setBaseGrandTotal(store, '36.8100');
        const el = await mountAch();
        await fill(el);
        expect(lastReport()).toBe('valid');
        const mandate = el.querySelector('[data-ach-mandate]')?.textContent ?? '';
        expect(mandate).toContain('Main Website Store');
        expect(mandate).toContain('Routing Number: 011000015');
        expect(mandate).toContain('$36.81');

        expect(await el.validate()).toBe(true);
        const data = await el.getPaymentData();

        expect(sdk.usBankAccount.tokenize).toHaveBeenCalledWith({
            bankDetails: {
                routingNumber: '011000015',
                accountNumber: '1000000000',
                accountType: 'checking',
                ownershipType: 'personal',
                firstName: 'Veronica',
                lastName: 'Costello',
                billingAddress: {
                    streetAddress: '6146 Honey Bluff Parkway',
                    extendedAddress: 'Suite 2',
                    locality: 'Calder',
                    region: 'MI',
                    postalCode: '49628-7978',
                },
            },
            mandateText: mandate,
        });
        expect(data).toEqual({
            additional_data: {
                payment_method_nonce: 'ach-nonce',
                device_data: DEVICE_DATA,
                is_active_payment_token_enabler: false,
            },
        });
        await el.updateComplete;
        expect(el.querySelector<HTMLInputElement>('input[name="account"]')?.value).toBe('');
        // The order is on its way: the cleared number is not reported as a new error.
        expect(lastReport()).toBe('valid');

        el.orderFailed();
        await el.updateComplete;
        expect(lastReport()).toBe('invalid');
    });

    it('words the mandate for an account stored on file when the shopper saves it', async () => {
        const el = await mountAch();
        await fill(el);
        const save = el.querySelector<HTMLInputElement>('hc-checkbox[name="braintree_ach_save"] input');
        if (!save) throw new Error('no save box');
        save.checked = true;
        save.dispatchEvent(new Event('change'));
        await el.updateComplete;
        expect(el.querySelector('[data-ach-mandate]')?.textContent).toContain('stored on file');
        const data = await el.getPaymentData();
        expect(data.additional_data?.['is_active_payment_token_enabler']).toBe(true);
    });

    it('shows the refusal of the bank details in words of its own, never the SDK text', async () => {
        const el = await mountAch();
        await fill(el);
        sdk.usBankAccount.tokenize.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code: 'US_BANK_ACCOUNT_TOKENIZATION_CLIENT_ERROR' }));
        await expect(el.getPaymentData()).rejects.toThrow('There was an error with the provided bank details. Please check and try again.');
        sdk.usBankAccount.tokenize.mockRejectedValue(Object.assign(new Error('raw sdk text'), { code: 'US_BANK_ACCOUNT_TOKENIZATION_NETWORK_ERROR' }));
        await expect(el.getPaymentData()).rejects.toThrow('connection problem');
    });

    it('stays with a note and blocks the order while the billing address is outside the United States', async () => {
        store.shippingAddress.set({ ...US_ADDRESS, country_id: 'CA', region: null } as unknown as Address);
        mounted = mountBraintreeElement<PaymentBraintreeAch>('hc-payment-braintree-ach', 'braintree_ach_direct_debit', store);
        const el = mounted.element;
        await el.updateComplete;
        expect(el.querySelector('[role="status"]')?.textContent).toContain('ACH Direct Debit needs a billing address in the United States.');
        expect(el.querySelector('[data-ach-form]')?.classList.contains('hidden')).toBe(true);
        expect(await el.validate()).toBe(false);
        await expect(el.getPaymentData()).rejects.toMatchObject({ reason: 'incomplete' });
    });

    it('retires the row when Braintree refuses the component', async () => {
        sdk.usBankAccountCreate.mockRejectedValue(new Error('ACH is not enabled'));
        mounted = mountBraintreeElement<PaymentBraintreeAch>('hc-payment-braintree-ach', 'braintree_ach_direct_debit', store);
        await vi.waitFor(() => expect(mounted?.events.find((event) => event.type === 'error')?.detail).toEqual({ message: '', fatal: true }));
    });

    it('tears the component down on disconnect, also when it arrives after', async () => {
        const el = await mountAch();
        el.remove();
        await vi.waitFor(() => expect(sdk.usBankAccount.teardown).toHaveBeenCalledTimes(1));

        let resolve: (value: unknown) => void = () => undefined;
        sdk.usBankAccountCreate.mockReturnValue(new Promise((r) => { resolve = r; }));
        sdk.usBankAccount.teardown.mockClear();
        const late = mountBraintreeElement<PaymentBraintreeAch>('hc-payment-braintree-ach', 'braintree_ach_direct_debit', store).element;
        await vi.waitFor(() => expect(sdk.usBankAccountCreate).toHaveBeenCalledTimes(2));
        late.remove();
        resolve(sdk.usBankAccount);
        await vi.waitFor(() => expect(sdk.usBankAccount.teardown).toHaveBeenCalledTimes(1));
    });

    it('builds the single debit mandate with the amount and the date', () => {
        expect(buildMandateText({
            button: 'Place Order',
            storeName: 'Store',
            holder: 'Veronica Costello',
            routing: '011000015',
            account: '1000000000',
            amount: '10.00',
            date: '12/1/2026',
            storedOnFile: false,
        })).toContain('in the amount of $10.00 on 12/1/2026.');
    });
});
