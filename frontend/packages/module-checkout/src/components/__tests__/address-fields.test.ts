// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AddressFieldConfig as DeclaredField } from '../../../extension-api.js';
import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { hydrateStore } from '../../store/hydrate.js';
import { createStore, setStoreForTests, type Store } from '../../store/index.js';
import { requestValidation, resetValidationRequestsForTests } from '../../store/validation-request.js';
import type { Address } from '../../types/address.js';
import type { CheckoutConfig, GuestQuoteConfig } from '../../types/config.js';
import { isAddressComplete, missingAddressFields } from '../../utils/address-validation.js';
import { setActiveCatalogForTests, t } from '../../utils/i18n.js';
import { fieldProblem } from '../address-fields.js';
import '../address-form.js';
import type { AddressForm } from '../address-form.js';
import '../address-selector.js';
import type { AddressSelector } from '../address-selector.js';

function declared(overrides: Partial<DeclaredField>): DeclaredField {
    return {
        code: 'fiscal_code',
        label: 'Fiscal code',
        type: 'text',
        target: 'custom_attributes',
        forms: ['billing'],
        required: true,
        pattern: '[A-Z0-9]{16}',
        maxLength: 16,
        options: [],
        countries: ['IT'],
        autocomplete: null,
        hint: '16 letters and digits',
        sortOrder: 10,
        ...overrides,
    };
}

const FIELDS: readonly DeclaredField[] = [
    declared({}),
    declared({
        code: 'sdi_code',
        label: 'SDI code',
        target: 'extension_attributes',
        forms: ['shipping', 'billing'],
        required: false,
        pattern: null,
        maxLength: 7,
        countries: [],
        hint: null,
        sortOrder: 20,
    }),
    declared({
        code: 'invoice_requested',
        label: 'I need an invoice',
        type: 'checkbox',
        target: 'extension_attributes',
        forms: ['billing'],
        required: false,
        pattern: null,
        maxLength: null,
        countries: [],
        hint: null,
        sortOrder: 5,
    }),
];

const ITALIAN: Address = {
    firstname: 'Giulia',
    lastname: 'Rossi',
    street: ['Via Roma 1'],
    city: 'Milano',
    postcode: '20121',
    country_id: 'IT',
    telephone: '0212345678',
};

function installConfig(fields: readonly DeclaredField[] = FIELDS, extra: Partial<CheckoutConfig['hyperion']> = {}): void {
    const base = guestFixture as unknown as CheckoutConfig;
    setCheckoutConfig({
        ...base,
        directoryData: {},
        hyperion: { ...base.hyperion, addressFields: fields, ...extra },
    } as unknown as CheckoutConfig);
}

async function settle(el: Element): Promise<void> {
    for (let i = 0; i < 4; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        await Promise.all(Array.from(el.querySelectorAll('*'))
            .map((child) => (child as unknown as { updateComplete?: Promise<unknown> }).updateComplete ?? Promise.resolve()));
    }
}

async function mount(mode: 'shipping' | 'billing', value: Address): Promise<AddressForm> {
    const el = document.createElement('address-form') as AddressForm;
    el.mode = mode;
    el.value = value;
    document.body.appendChild(el);
    await el.updateComplete;
    await settle(el);
    return el;
}

function codesShown(el: Element): string[] {
    return Array.from(el.querySelectorAll('[data-address-field]')).map((node) => node.getAttribute('data-address-field') ?? '');
}

describe('declared address fields', () => {
    let store: Store;

    beforeEach(() => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        installConfig();
        store = createStore();
        resetValidationRequestsForTests();
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('renders the fields of the form and the country after the built-in fields, in sort order', async () => {
        let el = await mount('billing', ITALIAN);
        expect(codesShown(el)).toEqual(['invoice_requested', 'fiscal_code', 'sdi_code']);
        const names = Array.from(el.querySelectorAll('input, select')).map((node) => node.getAttribute('name'));
        expect(names.indexOf('fiscal_code')).toBeGreaterThan(names.indexOf('telephone'));

        document.body.innerHTML = '';
        el = await mount('billing', { ...ITALIAN, country_id: 'DE' });
        expect(codesShown(el)).toEqual(['invoice_requested', 'sdi_code']);

        document.body.innerHTML = '';
        el = await mount('shipping', ITALIAN);
        expect(codesShown(el)).toEqual(['sdi_code']);
    });

    it('shows the billing fields on the shipping form while the shipping address is also the billing address', async () => {
        setStoreForTests(store);
        store.billingSameAsShipping.set(true);
        const el = await mount('shipping', ITALIAN);
        expect(codesShown(el)).toEqual(['invoice_requested', 'fiscal_code', 'sdi_code']);
    });

    it('uses the form controls: unique ids, required state, hint, error on blur, values in the address', async () => {
        const el = await mount('billing', ITALIAN);
        const addresses: Address[] = [];
        el.addEventListener('address-change', (e) => addresses.push((e as CustomEvent<Address>).detail));
        const input = el.querySelector<HTMLInputElement>('input[name="fiscal_code"]')!;
        expect(input.id).toBe('hc-billing-fiscal_code');
        expect(input.getAttribute('aria-required')).toBe('true');
        expect(el.querySelector(`#${input.getAttribute('aria-describedby') ?? 'none'}`)?.textContent).toBe('16 letters and digits');

        input.dispatchEvent(new Event('blur'));
        await settle(el);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        // The hint says what to enter, so it stays next to the error.
        expect(el.querySelector('#hc-billing-fiscal_code-msg')?.textContent)
            .toBe(`${t('Hyperion_Checkout::validation_required')} 16 letters and digits`);

        input.value = 'RSSGLI80A41F205X';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        const sdi = el.querySelector<HTMLInputElement>('input[name="sdi_code"]')!;
        sdi.value = 'ABC1234';
        sdi.dispatchEvent(new Event('input', { bubbles: true }));
        const box = el.querySelector<HTMLInputElement>('input[name="invoice_requested"]')!;
        box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true }));

        const last = addresses.at(-1)!;
        expect(last.custom_attributes).toEqual([{ attribute_code: 'fiscal_code', value: 'RSSGLI80A41F205X' }]);
        expect(last.extension_attributes).toEqual({ sdi_code: 'ABC1234', invoice_requested: true });
        expect(isAddressComplete(last, undefined, 'billing')).toBe(true);
    });

    it('reveals every declared error once Place Order asked for a validation', async () => {
        const el = await mount('billing', ITALIAN);
        requestValidation();
        el.requestUpdate();
        await settle(el);
        expect(el.querySelector<HTMLInputElement>('input[name="fiscal_code"]')?.getAttribute('aria-invalid')).toBe('true');
    });

    it('joins the one completeness predicate per form and country', () => {
        expect(missingAddressFields(ITALIAN, undefined, 'billing')).toContain('fiscal_code');
        expect(missingAddressFields(ITALIAN, undefined, 'shipping')).not.toContain('fiscal_code');
        expect(missingAddressFields({ ...ITALIAN, country_id: 'DE' }, undefined, 'billing')).toEqual([]);

        const withCode = (value: string): Address => ({ ...ITALIAN, custom_attributes: [{ attribute_code: 'fiscal_code', value }] });
        expect(missingAddressFields(withCode('rss'), undefined, 'billing')).toEqual(['fiscal_code']);
        expect(missingAddressFields(withCode('RSSGLI80A41F205X'), undefined, 'billing')).toEqual([]);
        expect(fieldProblem(FIELDS[0]!, 'RSSGLI80A41F205XX')).toBe('length');
        expect(fieldProblem(FIELDS[0]!, 'rssgli80a41f205x')).toBe('format');
        expect(fieldProblem({ ...FIELDS[0]!, maxLength: null, pattern: '[A-Z]{2}' }, 'XABX')).toBe('format');
        const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        expect(fieldProblem({ ...FIELDS[0]!, pattern: '(?<=A' }, 'RSSGLI80A41F205X')).toBe('format');
        errors.mockRestore();
        expect(fieldProblem(FIELDS[2]!, false)).toBeNull();
        expect(fieldProblem({ ...FIELDS[2]!, required: true }, '0')).toBe('required');
    });

    it('judges an address by the part it plays when the caller names no form', () => {
        setStoreForTests(store);
        store.shippingAddress.set(ITALIAN);
        expect(isAddressComplete(ITALIAN)).toBe(false);
        store.billingSameAsShipping.set(false);
        expect(isAddressComplete(ITALIAN)).toBe(true);
        store.billingAddress.set({ ...ITALIAN });
        expect(isAddressComplete(store.billingAddress.get())).toBe(false);
    });

    it('carries the values of the declared fields of a quote address through the hydration', () => {
        const base = guestFixture as unknown as CheckoutConfig;
        const raw = {
            firstname: 'Giulia',
            lastname: 'Rossi',
            street: ['Via Roma 1'],
            city: 'Milano',
            postcode: '20121',
            country_id: 'IT',
            telephone: '0212345678',
            custom_attributes: [{ attribute_code: 'fiscal_code', value: 'RSSGLI80A41F205X' }],
            extension_attributes: { sdi_code: 'ABC1234' },
        };
        const guestQuote: GuestQuoteConfig = { email: 'giulia@example.com', shippingAddress: raw, billingAddress: { ...raw, extension_attributes: undefined } };
        hydrateStore(store, {
            ...base,
            hyperion: { ...base.hyperion, addressFields: FIELDS, guestQuote },
        } as unknown as CheckoutConfig);
        expect(store.shippingAddress.get()?.custom_attributes).toEqual([{ attribute_code: 'fiscal_code', value: 'RSSGLI80A41F205X' }]);
        expect(store.shippingAddress.get()?.extension_attributes).toEqual({ sdi_code: 'ABC1234' });
        expect(store.billingAddress.get()?.custom_attributes).toEqual([{ attribute_code: 'fiscal_code', value: 'RSSGLI80A41F205X' }]);
        expect(store.billingAddress.get()).not.toHaveProperty('extension_attributes');
    });
});

describe('declared address fields and the saved addresses of a customer', () => {
    let store: Store;

    const SAVED_IT: Address = { ...ITALIAN, id: '7', customer_id: '1' };
    const SAVED_IT_2: Address = { ...ITALIAN, id: '8', customer_id: '1', street: ['Corso Como 2'] };
    /** A field of the address book (an EAV attribute) and a field kept with the order, both required in Italy. */
    const BOOK = declared({ pattern: null });
    const ORDER = declared({ code: 'tax_code', label: 'Tax code', target: 'extension_attributes', pattern: '[A-Z0-9]{6,16}', sortOrder: 20 });

    async function mountSelector(mode: 'shipping' | 'billing' = 'shipping'): Promise<{ el: AddressSelector; changes: Address[] }> {
        const el = document.createElement('address-selector') as AddressSelector;
        el.mode = mode;
        const changes: Address[] = [];
        el.addEventListener('address-change', (event) => changes.push((event as CustomEvent<Address>).detail));
        document.body.appendChild(el);
        await settle(el);
        return { el, changes };
    }

    function type(el: Element, name: string, value: string): void {
        const field = el.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
    }

    const notice = (el: Element, id: string): string | null =>
        el.querySelector(`[data-hyperion-address-card="${id}"] [data-hyperion-address-incomplete]`)?.textContent?.trim() ?? null;

    beforeEach(() => {
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        installConfig([ORDER]);
        store = createStore();
        setStoreForTests(store);
        store.isGuest.set(false);
        store.savedAddresses.set([SAVED_IT, SAVED_IT_2]);
        store.selectedShippingAddressId.set('7');
        store.shippingAddress.set(SAVED_IT);
        resetValidationRequestsForTests();
    });

    afterEach(() => {
        document.body.innerHTML = '';
        setStoreForTests(null);
    });

    it('does not report a field kept with the order as missing on a saved address: it asks for it under the cards', async () => {
        const { el } = await mountSelector();
        expect(isAddressComplete(store.shippingAddress.get())).toBe(false);
        expect(notice(el, '7')).toBeNull();
        expect(notice(el, '8')).toBeNull();
        expect(el.querySelector('[data-hyperion-address-edit]')).toBeNull();
        const fields = el.querySelector('[data-hyperion-address-order-fields]')!;
        expect(codesShown(fields)).toEqual(['tax_code']);
        expect(fields.querySelector('label')?.textContent).toContain('Tax code');
        // After the cards, before the button that opens the form.
        const order = [...el.querySelectorAll('[role="radiogroup"], [data-hyperion-address-order-fields], [data-hyperion-address-new]')];
        expect(order.indexOf(fields)).toBe(1);
        expect(el.querySelector('address-form')).toBeNull();
    });

    it('completes the selected saved address in place: the same id, the value beside it, told as a change of the address', async () => {
        const { el, changes } = await mountSelector();
        type(el, 'tax_code', 'ABC123XYZ');
        await settle(el);

        const address = store.shippingAddress.get();
        expect(address?.id).toBe('7');
        expect(store.selectedShippingAddressId.get()).toBe('7');
        expect(address?.extension_attributes).toEqual({ tax_code: 'ABC123XYZ' });
        expect(address).not.toHaveProperty('save_in_address_book');
        expect(isAddressComplete(address)).toBe(true);
        expect(changes[changes.length - 1]).toBe(address);
        // The address book entry is not written to, and the field keeps what was typed.
        expect(store.savedAddresses.get()[0]).not.toHaveProperty('extension_attributes');
        expect(el.querySelector<HTMLInputElement>('input[name="tax_code"]')!.value).toBe('ABC123XYZ');
    });

    it('keeps what was typed for an address while another card is selected', async () => {
        const { el } = await mountSelector();
        type(el, 'tax_code', 'ABC123XYZ');
        await settle(el);
        const radios = el.querySelectorAll<HTMLInputElement>('input[type="radio"]');
        radios[1]!.dispatchEvent(new Event('change', { bubbles: true }));
        await settle(el);
        expect(store.shippingAddress.get()?.id).toBe('8');
        expect(store.shippingAddress.get()).not.toHaveProperty('extension_attributes');
        expect(el.querySelector<HTMLInputElement>('input[name="tax_code"]')!.value).toBe('');

        radios[0]!.dispatchEvent(new Event('change', { bubbles: true }));
        await settle(el);
        expect(store.shippingAddress.get()?.id).toBe('7');
        expect(store.shippingAddress.get()?.extension_attributes).toEqual({ tax_code: 'ABC123XYZ' });
        expect(el.querySelector<HTMLInputElement>('input[name="tax_code"]')!.value).toBe('ABC123XYZ');
    });

    it('keeps a value the quote gave the selected address across a switch of cards, and takes what was typed into "Edit"', async () => {
        installConfig([BOOK, ORDER]);
        store.shippingAddress.set({ ...SAVED_IT, extension_attributes: { tax_code: 'QUOTE123' } });
        const { el } = await mountSelector();
        const radios = el.querySelectorAll<HTMLInputElement>('input[type="radio"]');
        radios[1]!.dispatchEvent(new Event('change', { bubbles: true }));
        await settle(el);
        radios[0]!.dispatchEvent(new Event('change', { bubbles: true }));
        await settle(el);
        expect(store.shippingAddress.get()?.id).toBe('7');
        expect(store.shippingAddress.get()?.extension_attributes).toEqual({ tax_code: 'QUOTE123' });

        // The form on a copy of the address starts from what the shopper already gave for it.
        el.querySelector<HTMLButtonElement>('[data-hyperion-address-card="7"] hc-button[data-hyperion-address-edit] button')!.click();
        await settle(el);
        expect(el.querySelector<HTMLInputElement>('address-form input[name="tax_code"]')!.value).toBe('QUOTE123');
        expect(store.shippingAddress.get()).not.toHaveProperty('id');
    });

    it('shows the error of the field under the cards once Place Order asked for a validation', async () => {
        const { el } = await mountSelector();
        const field = (): HTMLInputElement => el.querySelector<HTMLInputElement>('input[name="tax_code"]')!;
        expect(field().getAttribute('aria-invalid')).not.toBe('true');
        requestValidation();
        await settle(el);
        expect(field().getAttribute('aria-invalid')).toBe('true');
        expect(el.querySelector('[data-hyperion-address-order-fields]')?.textContent).toContain(t('Hyperion_Checkout::validation_required'));
    });

    it('asks nothing under the cards once the shipping address is no longer the billing address, and asks it in the billing step', async () => {
        store.billingSameAsShipping.set(false);
        store.selectedBillingAddressId.set('8');
        store.billingAddress.set(SAVED_IT_2);
        const shipping = await mountSelector('shipping');
        expect(shipping.el.querySelector('[data-hyperion-address-order-fields]')).toBeNull();
        const billing = await mountSelector('billing');
        expect(codesShown(billing.el.querySelector('[data-hyperion-address-order-fields]')!)).toEqual(['tax_code']);
        type(billing.el, 'tax_code', 'ZZZ999');
        await settle(billing.el);
        expect(store.billingAddress.get()?.id).toBe('8');
        expect(store.billingAddress.get()?.extension_attributes).toEqual({ tax_code: 'ZZZ999' });
        expect(store.shippingAddress.get()).not.toHaveProperty('extension_attributes');
    });

    it('names a missing field of the address book by its label, with "Edit" under its own card, and leaves it out of the fields under the cards', async () => {
        installConfig([BOOK, ORDER]);
        const { el } = await mountSelector();
        expect(notice(el, '7')).toBe('This address is missing: Fiscal code.');
        expect(notice(el, '8')).toBe('This address is missing: Fiscal code.');
        expect(codesShown(el.querySelector('[data-hyperion-address-order-fields]')!)).toEqual(['tax_code']);
        for (const card of el.querySelectorAll<HTMLElement>('[data-hyperion-address-card]')) {
            // The card is a column whose box grows, so "Edit" stays inside the cell of the grid.
            expect([...card.classList]).toEqual(expect.arrayContaining(['flex', 'flex-col']));
            expect(card.querySelector('label')?.classList.contains('flex-1')).toBe(true);
            expect(card.querySelector('label')?.classList.contains('h-full')).toBe(false);
            expect(card.lastElementChild?.querySelector('[data-hyperion-address-edit]')).not.toBeNull();
        }
    });
});
