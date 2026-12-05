// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const applyCoupon = vi.fn();
const removeCoupon = vi.fn();

vi.mock('../../store/flow-actions.js', () => ({
    flowActions: () => ({ applyCoupon, removeCoupon }),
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

async function settle(el: CouponForm): Promise<void> {
    for (let i = 0; i < 3; i += 1) {
        await el.updateComplete;
        await Promise.all(
            Array.from(el.querySelectorAll('hc-text-input, hc-button')).map(
                (child) => (child as unknown as { updateComplete: Promise<unknown> }).updateComplete
            )
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
}

async function mount(): Promise<CouponForm> {
    const el = document.createElement('coupon-form');
    document.body.appendChild(el);
    await settle(el);
    return el;
}

function button(el: CouponForm, label: string): HTMLButtonElement {
    const found = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label);
    if (!found) throw new Error(`no "${label}" button`);
    return found;
}

describe('<coupon-form> focus when its content is replaced', () => {
    beforeEach(() => {
        applyCoupon.mockReset();
        removeCoupon.mockReset();
        couponDraft.set('');
        setActiveCatalogForTests(enUS as Record<string, string>, 'en_US');
        setCheckoutConfig(guestFixture as unknown as CheckoutConfig);
        setStoreForTests(createStore());
    });

    afterEach(() => {
        document.body.replaceChildren();
        couponDraft.set('');
    });

    it('an accepted code moves the focus from the form to the Remove button of the applied code', async () => {
        applyCoupon.mockImplementation((code: string) => {
            getStore().appliedCoupon.set(code);
            return Promise.resolve(true);
        });
        couponDraft.set('SAVE10');
        const el = await mount();
        const input = el.querySelector<HTMLInputElement>('input[name="coupon_code"]')!;
        input.focus();
        input.form!.requestSubmit();
        await settle(el);

        const remove = button(el, t('Hyperion_Checkout::coupon_remove'));
        expect(el.querySelector('form')).toBeNull();
        expect(document.activeElement).toBe(remove);
        // The focus lands on Remove: its description says the code was applied.
        const described = remove.getAttribute('aria-describedby');
        expect(described).toBeTruthy();
        const block = document.getElementById(described!);
        expect(block?.textContent).toContain(t('Hyperion_Checkout::coupon_applied'));
        expect(block?.textContent).toContain('SAVE10');
        expect(block?.contains(remove)).toBe(false);
    });

    it('a removed code moves the focus from the Remove button to the toggle that opens the form', async () => {
        removeCoupon.mockImplementation(() => {
            getStore().appliedCoupon.set(null);
            return Promise.resolve();
        });
        getStore().appliedCoupon.set('SAVE10');
        const el = await mount();
        const remove = button(el, t('Hyperion_Checkout::coupon_remove'));
        remove.focus();
        remove.click();
        await settle(el);

        expect(document.activeElement).toBe(button(el, t('Hyperion_Checkout::coupon_have_code')));
    });

    it('a code refused on removal leaves the focus on the Remove button', async () => {
        removeCoupon.mockResolvedValue(undefined);
        getStore().appliedCoupon.set('SAVE10');
        const el = await mount();
        const remove = button(el, t('Hyperion_Checkout::coupon_remove'));
        remove.focus();
        remove.click();
        await settle(el);

        expect(document.activeElement).toBe(remove);
    });
});
