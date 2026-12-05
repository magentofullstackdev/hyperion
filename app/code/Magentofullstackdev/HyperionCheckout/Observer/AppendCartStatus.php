<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Observer;

use Magento\Framework\DataObject;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;

/**
 * Appends the cart page's status line (`Model\Cart\StatusLine`) to the htmx
 * answer of a cart action (`hyperion_htmx_action_response`): a quantity
 * change, a removal, a discount code, a line moved to the wish list. The
 * estimate and the gift message answers are built by this module's own
 * controllers, which append the same line.
 */
class AppendCartStatus implements ObserverInterface
{
    /**
     * Actions of the cart page, with whether their sentence adds the order total.
     */
    private const ACTIONS = [
        ActionResponse::ACTION_CART_UPDATE => false,
        ActionResponse::ACTION_CART_DELETE => false,
        ActionResponse::ACTION_WISHLIST_FROMCART => false,
        ActionResponse::ACTION_COUPON => true,
    ];

    /**
     * @param StatusLine $statusLine
     */
    public function __construct(
        private readonly StatusLine $statusLine
    ) {
    }

    /**
     * @inheritdoc
     */
    public function execute(Observer $observer): void
    {
        $action = (string) $observer->getEvent()->getData('action');
        $transport = $observer->getEvent()->getData('transport');
        if (!array_key_exists($action, self::ACTIONS) || !$transport instanceof DataObject) {
            return;
        }

        $messages = (array) $observer->getEvent()->getData('messages');
        $line = $this->statusLine->render((bool) ($messages['has_error'] ?? false), false, self::ACTIONS[$action]);
        if ($line === '') {
            return;
        }

        $current = $transport->getData('additional_html');
        $transport->setData('additional_html', (is_string($current) ? $current : '') . $line);
    }
}
