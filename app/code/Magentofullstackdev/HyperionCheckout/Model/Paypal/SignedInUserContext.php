<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Paypal;

use Magento\Authorization\Model\UserContextInterface;
use Magento\Customer\Model\Session as CustomerSession;

/**
 * The user of a PayPal Express token request: the customer while the session
 * is signed in, a guest otherwise.
 *
 * With Persistent Shopping Cart on, core writes the id of the remembered
 * customer into the session of a visitor who is not signed in, and the user
 * context of the storefront answers that id.
 * `Magento\Paypal\Controller\Express\GetTokenData` then treats the visitor
 * as the customer: it looks the masked cart id up as a numeric one and
 * assigns the customer, with the saved addresses, to the payment.
 *
 * Given to that controller only (`etc/frontend/di.xml`). The storefront's own
 * user context is left alone: core reads the customer group of the
 * remembered visitor through it, and prices would change.
 */
class SignedInUserContext implements UserContextInterface
{
    /**
     * @param CustomerSession $customerSession
     */
    public function __construct(private readonly CustomerSession $customerSession)
    {
    }

    /**
     * @inheritDoc
     */
    public function getUserId()
    {
        return $this->customerSession->isLoggedIn() ? (int) $this->customerSession->getCustomerId() : null;
    }

    /**
     * @inheritDoc
     */
    public function getUserType()
    {
        return $this->customerSession->isLoggedIn() ? self::USER_TYPE_CUSTOMER : self::USER_TYPE_GUEST;
    }
}
