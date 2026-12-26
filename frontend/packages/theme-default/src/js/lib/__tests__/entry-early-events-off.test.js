// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
import { expect, it, vi } from 'vitest';

it('entry: a page without <hyperion-gtag> keeps no analytics event', async () => {
    const listen = vi.spyOn(document, 'addEventListener');
    await import('../../entry.js');
    expect(listen.mock.calls.filter(([type]) => type === 'hyperion:gtag')).toHaveLength(0);
    listen.mockRestore();
});
