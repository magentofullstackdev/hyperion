<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\Test\Unit\Observer;

use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Event\Observer;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Magentofullstackdev\HyperionCustomer\Observer\GtagLoginFlag;
use Magentofullstackdev\HyperionCustomer\Observer\GtagSignUpFlag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A sign in queues `login` with the method only, except in the request that
 * registered the customer (that visit reports `sign_up` only) and in the
 * storefront sign in of an administrator's Login as Customer; a failing queue
 * never breaks the sign in.
 */
class GtagLoginFlagTest extends TestCase
{
    public function testASignInQueuesLoginWithTheMethodOnly(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('push')->with('login', ['method' => 'Magento']);
        $signUp = new GtagSignUpFlag($this->createStub(PendingEvents::class), $this->createStub(LoggerInterface::class));

        (new GtagLoginFlag($pending, $signUp, $this->createStub(LoggerInterface::class), $this->formSignIn()))
            ->execute(new Observer());
    }

    public function testTheSignInOfALoginAsCustomerSessionQueuesNothing(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::never())->method('push');
        $signUp = new GtagSignUpFlag($this->createStub(PendingEvents::class), $this->createStub(LoggerInterface::class));

        (new GtagLoginFlag($pending, $signUp, $this->createStub(LoggerInterface::class), $this->impersonation()))
            ->execute(new Observer());
    }

    public function testARequestKnownOnlyByItsModuleNameIsRecognizedAsLoginAsCustomer(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::never())->method('push');
        $request = $this->createStub(RequestInterface::class);
        $request->method('getModuleName')->willReturn('loginascustomer');
        $signUp = new GtagSignUpFlag($this->createStub(PendingEvents::class), $this->createStub(LoggerInterface::class));

        (new GtagLoginFlag($pending, $signUp, $this->createStub(LoggerInterface::class), $request))
            ->execute(new Observer());
    }

    public function testTheSignInOfARegistrationQueuesSignUpOnly(): void
    {
        $queued = [];
        $pending = $this->createStub(PendingEvents::class);
        $pending->method('push')->willReturnCallback(
            static function (string $name, array $payload) use (&$queued): void {
                $queued[] = [$name, $payload];
            }
        );
        $logger = $this->createStub(LoggerInterface::class);
        $signUp = new GtagSignUpFlag($pending, $logger);
        $login = new GtagLoginFlag($pending, $signUp, $logger, $this->formSignIn());

        $signUp->execute(new Observer());
        $login->execute(new Observer());

        self::assertSame([['sign_up', ['method' => 'Magento']]], $queued);
    }

    public function testASignInAfterTheRegistrationRequestQueuesLoginAgain(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::exactly(2))->method('push');
        $logger = $this->createStub(LoggerInterface::class);
        $signUp = new GtagSignUpFlag($pending, $logger);
        $signUp->execute(new Observer());
        $signUp->_resetState();

        (new GtagLoginFlag($pending, $signUp, $logger, $this->formSignIn()))->execute(new Observer());
    }

    public function testAThrowingQueueIsLoggedAndTheSignInGoesOn(): void
    {
        $pending = $this->createStub(PendingEvents::class);
        $pending->method('push')->willThrowException(new \RuntimeException('session closed'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::logicalAnd(
            self::stringContains(GtagLoginFlag::class),
            self::stringContains('session closed')
        ));
        $signUp = new GtagSignUpFlag($this->createStub(PendingEvents::class), $this->createStub(LoggerInterface::class));

        (new GtagLoginFlag($pending, $signUp, $logger, $this->formSignIn()))->execute(new Observer());
    }

    /**
     * The POST of the storefront sign in form (`customer/account/loginPost`).
     */
    private function formSignIn(): HttpRequest
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getModuleName')->willReturn('customer');
        $request->method('getRouteName')->willReturn('customer');
        $request->method('getFullActionName')->willReturn('customer_account_loginPost');

        return $request;
    }

    /**
     * The storefront action that signs an administrator in as the customer (`loginascustomer/login/index`).
     */
    private function impersonation(): HttpRequest
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getModuleName')->willReturn('loginascustomer');
        $request->method('getRouteName')->willReturn('loginascustomer');
        $request->method('getFullActionName')->willReturn('loginascustomer_login_index');

        return $request;
    }
}
