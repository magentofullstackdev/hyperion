// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The payment details of an order hold values without a space (the email
// address of a PayPal account, a transaction id) in a column a quarter of the
// page wide: a value that cannot break makes the whole page scroll sideways.
// These checks read the templates as text.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const TEMPLATES = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion/Magento_Sales/templates/order`;

describe('payment details of an order', () => {
    test.each(['info.phtml', 'print/details.phtml'])('%s: a long value breaks inside its column', (file) => {
        const values = readFileSync(`${TEMPLATES}/${file}`, 'utf8')
            .split('\n')
            .filter((line) => line.includes("escapeHtml($row['value'])"));
        expect(values).toHaveLength(1);
        expect(values[0]).toMatch(/<dd class="[^"]*\bbreak-words\b/);
    });
});
