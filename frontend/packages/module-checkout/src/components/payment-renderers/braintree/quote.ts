// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Quote values the Braintree renderers send to the gateway, read from the
 * quote of the first-party context (`context.firstParty.quote()`), the
 * same values the order request reads.
 */
import { formatAmount } from '@magentofullstackdev/hyperion-shared/payments/braintree/format';
import type { FirstPartyQuote } from '../first-party.js';

/** The gateway charges the base currency amount, like the core renderers. */
export function getBaseGrandTotal(quote: FirstPartyQuote): string {
    return formatAmount(quote.totals?.base_grand_total);
}

export function getBaseCurrencyCode(quote: FirstPartyQuote): string {
    return quote.totals?.base_currency_code ?? '';
}
