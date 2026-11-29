<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Customer;

use Magento\Customer\Model\Session as CustomerSession;
use Magentofullstackdev\HyperionCore\Model\Session\StateMarker;

/**
 * The session marker cookie follows the customer's sign in and sign out.
 *
 * Every sign in path of core ends in one of the two session methods: the
 * account and ajax login forms, the registration, the account confirmation
 * link, Login as Customer (`loginById()`), and the extensions that follow the
 * same API. The sign out removes the marker.
 *
 * @internal
 */
class StateMarkerPlugin
{
    public function __construct(
        private readonly StateMarker $stateMarker
    ) {
    }

    /**
     * @param CustomerSession $subject
     * @param mixed $result
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterSetCustomerDataAsLoggedIn(CustomerSession $subject, $result)
    {
        $this->stateMarker->mark();
        return $result;
    }

    /**
     * @param CustomerSession $subject
     * @param mixed $result
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterSetCustomerAsLoggedIn(CustomerSession $subject, $result)
    {
        $this->stateMarker->mark();
        return $result;
    }

    /**
     * @param CustomerSession $subject
     * @param mixed $result
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterLogout(CustomerSession $subject, $result)
    {
        $this->stateMarker->clear();
        return $result;
    }
}
