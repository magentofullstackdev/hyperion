<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Test\Unit\Observer;

use Magento\Framework\Event\Observer;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Magentofullstackdev\HyperionCustomer\Observer\GtagSignUpFlag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A registration queues `sign_up` with the method only and is remembered for
 * the rest of the request; a failing queue never breaks the registration.
 */
class GtagSignUpFlagTest extends TestCase
{
    public function testARegistrationQueuesSignUpWithTheMethodOnly(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('push')->with('sign_up', ['method' => 'Magento']);
        $observer = new GtagSignUpFlag($pending, $this->createStub(LoggerInterface::class));

        self::assertFalse($observer->hasSignedUp());
        $observer->execute(new Observer());

        self::assertTrue($observer->hasSignedUp());
    }

    public function testTheRegistrationIsForgottenAfterTheRequest(): void
    {
        $observer = new GtagSignUpFlag($this->createStub(PendingEvents::class), $this->createStub(LoggerInterface::class));
        $observer->execute(new Observer());

        $observer->_resetState();

        self::assertFalse($observer->hasSignedUp());
    }

    public function testAThrowingQueueIsLoggedAndTheRegistrationGoesOn(): void
    {
        $pending = $this->createStub(PendingEvents::class);
        $pending->method('push')->willThrowException(new \RuntimeException('session closed'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::logicalAnd(
            self::stringContains(GtagSignUpFlag::class),
            self::stringContains('session closed')
        ));
        $observer = new GtagSignUpFlag($pending, $logger);

        $observer->execute(new Observer());

        self::assertTrue($observer->hasSignedUp(), 'the visit still counts as a registration');
    }
}
