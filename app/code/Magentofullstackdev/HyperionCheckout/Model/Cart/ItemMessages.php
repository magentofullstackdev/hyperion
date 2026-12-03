<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;

/**
 * The messages core attached to a cart line, as Luma's item renderer prints
 * them under it: the stock validator sets them on every load and on a
 * quantity update ("The requested qty is not available", the backorder
 * notice), and core's UpdatePost saves a refused quantity without any page
 * message. Read by the cart, the mini-cart and the checkout summary.
 */
class ItemMessages
{
    /**
     * The messages of one line: type `error` while the item carries the
     * error flag, `notice` otherwise.
     *
     * @param QuoteItem $item
     * @return array<int, array{text: string, type: string}>
     */
    public function forItem(QuoteItem $item): array
    {
        $type = $item->getData('has_error') ? 'error' : 'notice';
        $messages = [];
        foreach ((array) $item->getMessage(false) as $message) {
            $text = trim((string) $message);
            if ($text !== '') {
                $messages[] = ['text' => $text, 'type' => $type];
            }
        }

        return $messages;
    }

    /**
     * The message texts of every visible line that has some, by item id.
     *
     * @param Quote $quote
     * @return array<string, string[]>
     */
    public function forQuote(Quote $quote): array
    {
        $messages = [];
        foreach ($quote->getAllVisibleItems() as $item) {
            $texts = array_column($this->forItem($item), 'text');
            if ($texts !== [] && $item->getId()) {
                $messages[(string) $item->getId()] = $texts;
            }
        }

        return $messages;
    }
}
