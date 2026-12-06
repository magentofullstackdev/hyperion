<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Observer;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Psr\Log\LoggerInterface;

/**
 * `customer_login` (storefront): queues the GA4 `login` event
 * (`{"method":"Magento"}`) for the next header state answer, because the
 * sign in is answered with a redirect.
 *
 * Nothing is queued in a request that registered the customer: core signs a
 * new customer in right after `customer_register_success`, and that visit
 * reports `sign_up` only (GtagSignUpFlag, the same shared observer instance).
 *
 * Nothing is queued for an administrator's Login as Customer either: its
 * storefront action (route `loginascustomer`) signs the customer in through
 * `Session::loginById()`, which dispatches the same event, and the marker of
 * the impersonation is stored in the session only after the event. The request
 * is recognized by its route, so no class of the optional
 * Magento_LoginAsCustomer modules is needed.
 *
 * No customer data enters the payload. The queue refuses events while
 * analytics is off; a failure is logged and never breaks the sign in.
 */
class GtagLoginFlag implements ObserverInterface
{
    public const EVENT_NAME = 'login';

    /**
     * Route id and front name of the Login as Customer storefront action.
     */
    public const LOGIN_AS_CUSTOMER_ROUTE = 'loginascustomer';

    /**
     * @param PendingEvents $pendingEvents
     * @param GtagSignUpFlag $signUpFlag
     * @param LoggerInterface $logger
     * @param RequestInterface $request
     */
    public function __construct(
        private readonly PendingEvents $pendingEvents,
        private readonly GtagSignUpFlag $signUpFlag,
        private readonly LoggerInterface $logger,
        private readonly RequestInterface $request
    ) {
    }

    /**
     * Queue `login` unless the customer registered in this request or an administrator signs in as the customer.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer): void
    {
        try {
            if ($this->signUpFlag->hasSignedUp() || $this->isLoginAsCustomer()) {
                return;
            }
            $this->pendingEvents->push(self::EVENT_NAME, ['method' => GtagSignUpFlag::METHOD]);
        } catch (\Throwable $e) {
            $this->logger->warning(self::class . ': the login event was not queued -- ' . $e->getMessage());
        }
    }

    /**
     * Whether the current request is the storefront sign in of an administrator's Login as Customer.
     *
     * @return bool
     */
    private function isLoginAsCustomer(): bool
    {
        return $this->request->getModuleName() === self::LOGIN_AS_CUSTOMER_ROUTE
            || ($this->request instanceof HttpRequest
                && $this->request->getRouteName() === self::LOGIN_AS_CUSTOMER_ROUTE);
    }
}
