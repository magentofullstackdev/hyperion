<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Psr\Log\LoggerInterface;

/**
 * `customer_register_success` (storefront): queues the GA4 `sign_up` event
 * (`{"method":"Magento"}`) for the next header state answer, because the
 * registration is answered with a redirect.
 *
 * It also remembers, for the rest of the request, that a customer registered:
 * core signs the new customer in inside the same request, and that visit
 * reports `sign_up` only (GtagLoginFlag asks `hasSignedUp()`).
 *
 * No customer data enters the payload. The queue refuses events while
 * analytics is off; a failure is logged and never breaks the registration.
 */
class GtagSignUpFlag implements ObserverInterface, ResetAfterRequestInterface
{
    public const EVENT_NAME = 'sign_up';
    public const METHOD = 'Magento';

    /**
     * Whether a customer registered in this request.
     *
     * @var bool
     */
    private bool $signedUp = false;

    /**
     * @param PendingEvents $pendingEvents
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly PendingEvents $pendingEvents,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Queue `sign_up` and remember the registration for this request.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer): void
    {
        $this->signedUp = true;
        try {
            $this->pendingEvents->push(self::EVENT_NAME, ['method' => self::METHOD]);
        } catch (\Throwable $e) {
            $this->logger->warning(self::class . ': the sign_up event was not queued -- ' . $e->getMessage());
        }
    }

    /**
     * Whether a customer registered in this request.
     *
     * @return bool
     */
    public function hasSignedUp(): bool
    {
        return $this->signedUp;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->signedUp = false;
    }
}
