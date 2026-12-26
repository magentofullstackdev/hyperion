// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const applyCoupon = vi.fn();

vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => ({ applyCoupon, removeCoupon: vi.fn() }),
}));

import guestFixture from '../../fixtures/checkoutConfig.guest.json' with { type: 'json' };
import enUS from '../../i18n/en_US.json' with { type: 'json' };
import { setCheckoutConfig } from '../../bootstrap-config.js';
import { couponDraft } from '../../store/drafts.js';
import { createStore, getStore, setStoreForTests } from '../../store/index.js';
import type { CheckoutConfig } from '../../types/config.js';
import { setActiveCatalogForTests, t } from '../../utils/i18n.js';
import type { CouponForm } from '../coupon-form.js';
import '../coupon-form.js';
import { CHECKOUT_TEMPLATE } from './kit-skeleton-template.js';

async function mount(): Promise<CouponForm> {
    const el = document.createElement('coupon-form');
    document.body.appendChild(el);
    await settle(el);
    return el;
}

async function settle(el: CouponForm): Promise<void> {
    await el.updateComplete;
    await Promise.all(
        Array.from(el.querySelectorAll('hc-text-input, hc-button')).map(
            (child) => (child as unknown as { updateComplete: Promise<unknown> }).updateComplete
        )
    );
    await el.updateComplete;
}

function type(el: CouponForm, value: string): void {
    const input = el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

function button(el: CouponForm, label: string): HTMLButtonElement {
    const found = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label);
    if (!found) throw new Error(`no "${label}" button`);
    return found;
}

/**
 * Enter in a text field of a form: the browser clicks the form's default
 * button (implicit submission, nothing when that button is disabled or the
 * field is in no form). The DOM library of the tests does not do it itself.
 */
function pressEnterIn(input: HTMLInputElement): void {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const defaultButton = input.form?.querySelector<HTMLButtonElement>('button[type="submit"]') ?? null;
    if (defaultButton !== null && !defaultButton.disabled) defaultButton.click();
}

describe('<coupon-form> draft', () => {
    beforeEach(() => {
        applyCoupon.mockReset();
        couponDraft.set('');
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        setCheckoutConfig(guestFixture as unknown as CheckoutConfig);
        setStoreForTests(createStore());
    });

    afterEach(() => {
        document.body.replaceChildren();
        couponDraft.set('');
    });

    it('starts closed without a draft', async () => {
        const el = await mount();
        expect(el.querySelector('input[name="coupon_code"]')).toBeNull();
    });

    it('the closed form is one control of 24px, the line the server skeleton draws for it', async () => {
        const toggle = (await mount()).querySelector<HTMLElement>('[data-coupon-toggle]')!;
        for (const name of ['flex', 'min-h-6', 'items-center']) expect(toggle.classList.contains(name), name).toBe(true);
        expect(readFileSync(CHECKOUT_TEMPLATE, 'utf8')).toContain('<div class="flex h-6 items-center" data-hyperion-skeleton-part="coupon">');
    });

    it('opens with a code typed before the page was left', async () => {
        couponDraft.set('SAVE10');
        const el = await mount();
        expect(el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!.value).toBe('SAVE10');
    });

    it('keeps what is typed in the coupon draft, and a second instance shows it', async () => {
        const el = await mount();
        button(el, t('Hyperion_Checkout::coupon_have_code')).click();
        await settle(el);
        type(el, 'FREESHIP');
        await settle(el);
        expect(couponDraft.get()).toBe('FREESHIP');

        el.remove();
        const again = await mount();
        expect(again.querySelector<HTMLInputElement>('input[name="coupon_code"]')!.value).toBe('FREESHIP');
    });

    it('clears the draft once the code is applied, and keeps it when the code is refused', async () => {
        couponDraft.set(' SAVE10 ');
        const el = await mount();
        applyCoupon.mockResolvedValueOnce(false);
        button(el, t('Hyperion_Checkout::coupon_apply')).click();
        await vi.waitFor(() => expect(applyCoupon).toHaveBeenCalledWith('SAVE10'));
        await settle(el);
        expect(couponDraft.get()).toBe(' SAVE10 ');

        applyCoupon.mockResolvedValueOnce(true);
        button(el, t('Hyperion_Checkout::coupon_apply')).click();
        await vi.waitFor(() => expect(couponDraft.get()).toBe(''));
    });

    it('a refused code lands in an alert tied to the field and the focus is still on the Apply button', async () => {
        couponDraft.set('NOSUCHCODE');
        const el = await mount();
        const input = el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!;
        const message = el.querySelector(`#${input.id}-msg`)!;
        // The alert is there before anything goes wrong, empty.
        expect(message.getAttribute('role')).toBe('alert');
        expect(message.textContent).toBe('');

        let answer: (ok: boolean) => void = () => undefined;
        applyCoupon.mockImplementationOnce(() => new Promise<boolean>((resolve) => { answer = resolve; }));
        const apply = button(el, t('Hyperion_Checkout::coupon_apply'));
        apply.focus();
        apply.click();
        await settle(el);
        expect(applyCoupon).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(apply);
        expect(apply.disabled).toBe(false);
        expect(apply.hasAttribute('aria-disabled')).toBe(false);
        expect(apply.getAttribute('aria-busy')).toBe('true');

        getStore().couponError.set('The coupon code isn\'t valid. Verify the code and try again.');
        answer(false);
        await vi.waitFor(() => expect(apply.hasAttribute('aria-busy')).toBe(false));
        await settle(el);

        expect(el.querySelector(`#${input.id}-msg`)).toBe(message);
        expect(message.getAttribute('role')).toBe('alert');
        expect(message.textContent).toBe('The coupon code isn\'t valid. Verify the code and try again.');
        expect(input.getAttribute('aria-describedby')).toBe(message.id);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        expect(document.activeElement).toBe(apply);
    });

    it('a second press while the code is checked sends nothing', async () => {
        couponDraft.set('SAVE10');
        const el = await mount();
        let answer: (ok: boolean) => void = () => undefined;
        applyCoupon.mockImplementationOnce(() => new Promise<boolean>((resolve) => { answer = resolve; }));
        const apply = button(el, t('Hyperion_Checkout::coupon_apply'));
        apply.click();
        await settle(el);
        apply.click();
        pressEnterIn(el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!);
        await settle(el);
        expect(applyCoupon).toHaveBeenCalledTimes(1);
        answer(false);
        await vi.waitFor(() => expect(apply.hasAttribute('aria-disabled')).toBe(false));
    });

    it('Enter in the code field applies the code', async () => {
        couponDraft.set(' SAVE10 ');
        const el = await mount();
        applyCoupon.mockResolvedValueOnce(true);
        pressEnterIn(el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!);
        await vi.waitFor(() => expect(applyCoupon).toHaveBeenCalledWith('SAVE10'));
        expect(applyCoupon).toHaveBeenCalledTimes(1);
    });

    it('Enter in an empty code field sends nothing', async () => {
        const el = await mount();
        button(el, t('Hyperion_Checkout::coupon_have_code')).click();
        await settle(el);
        pressEnterIn(el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!);
        await settle(el);
        expect(applyCoupon).not.toHaveBeenCalled();
    });

    it('typing another code after a refusal empties the message and the field is valid again', async () => {
        couponDraft.set('NOSUCHCODE');
        getStore().couponError.set('The coupon code isn\'t valid. Verify the code and try again.');
        const el = await mount();
        const input = el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!;
        const message = el.querySelector(`#${input.id}-msg`)!;
        expect(input.getAttribute('aria-invalid')).toBe('true');

        type(el, 'SAVE10');
        await settle(el);

        expect(getStore().couponError.get()).toBeNull();
        expect(input.getAttribute('aria-invalid')).toBe('false');
        expect(el.querySelector(`#${input.id}-msg`)).toBe(message);
        expect(message.textContent).toBe('');
    });

    it('the form opened again after Cancel shows no earlier refusal and its alert line is empty', async () => {
        couponDraft.set('NOSUCHCODE');
        getStore().couponError.set('The coupon code isn\'t valid. Verify the code and try again.');
        const el = await mount();
        button(el, t('Hyperion_Checkout::cancel')).click();
        await settle(el);
        expect(getStore().couponError.get()).toBeNull();

        button(el, t('Hyperion_Checkout::coupon_have_code')).click();
        await settle(el);
        const input = el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!;
        const message = el.querySelector(`#${input.id}-msg`)!;
        expect(message.getAttribute('role')).toBe('alert');
        expect(message.textContent).toBe('');
        expect(input.getAttribute('aria-invalid')).toBe('false');
    });

    it('the applied code is printed in the secondary color, never the muted one, on its tinted box', async () => {
        getStore().appliedCoupon.set('SAVE10');
        const el = await mount();
        const code = el.querySelector('code')!;
        expect(code.textContent).toBe('SAVE10');
        expect(code.closest('.text-muted')).toBeNull();
        expect(code.closest('.text-brand')).not.toBeNull();
    });

    it('drops the draft on Cancel', async () => {
        couponDraft.set('SAVE10');
        const el = await mount();
        button(el, t('Hyperion_Checkout::cancel')).click();
        await settle(el);
        expect(couponDraft.get()).toBe('');
        expect(el.querySelector('input[name="coupon_code"]')).toBeNull();
    });
});
