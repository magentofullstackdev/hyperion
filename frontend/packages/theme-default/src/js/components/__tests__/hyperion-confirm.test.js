// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// hyperion-confirm: a question may name its confirming button; every other
// question keeps the label of the page.

import { describe, expect, test } from 'vitest';
import '../hyperion-confirm.js';
import { HyperionConfirm } from '../confirm.js';

const okButton = () => document.querySelector('hyperion-confirm [data-hyperion-confirm-ok]');

const mount = async () => {
    document.body.innerHTML = '<hyperion-confirm confirm-label="Yes" cancel-label="No"></hyperion-confirm>';
    const el = document.querySelector('hyperion-confirm');
    await el.updateComplete;
    return el;
};

describe('<hyperion-confirm> button label', () => {
    test('a question with its own confirm label shows it, the next question shows the default again', async () => {
        const el = await mount();
        const first = HyperionConfirm.ask('Remove this item?', { confirmLabel: 'Remove' });
        await el.updateComplete;
        expect(okButton().textContent.trim()).toBe('Remove');
        okButton().click();
        await expect(first).resolves.toBe(true);

        const second = HyperionConfirm.ask('Remove this item?');
        await el.updateComplete;
        expect(okButton().textContent.trim()).toBe('Yes');
        document.querySelector('hyperion-confirm [data-hyperion-confirm-cancel]').click();
        await expect(second).resolves.toBe(false);
    });
});
