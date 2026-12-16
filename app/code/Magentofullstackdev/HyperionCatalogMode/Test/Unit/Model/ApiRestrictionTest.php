<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Test\Unit\Model;

use Magento\Authorization\Model\UserContextInterface;
use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Framework\Exception\AuthorizationException;
use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction;
use Magentofullstackdev\HyperionCatalogMode\Model\Config;
use Magentofullstackdev\HyperionCatalogMode\Model\GroupPolicy;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction
 */
class ApiRestrictionTest extends TestCase
{
    /** @var Config&Stub */
    private Config $config;
    /** @var UserContextInterface&Stub */
    private UserContextInterface $userContext;

    protected function setUp(): void
    {
        $this->config = $this->createStub(Config::class);
        $this->userContext = $this->createStub(UserContextInterface::class);
    }

    /**
     * The repository and the logger are stubs unless the test hands in a mock it verifies.
     */
    private function restriction(
        ?CustomerRepositoryInterface $repository = null,
        ?LoggerInterface $logger = null
    ): ApiRestriction {
        return new ApiRestriction(
            $this->config,
            new GroupPolicy($this->config),
            $this->userContext,
            $repository ?? $this->createStub(CustomerRepositoryInterface::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * Catalog mode on, the API setting on, General (1) the only group that may buy.
     */
    private function enforced(): void
    {
        $this->config->method('isEnabled')->willReturn(true);
        $this->config->method('isApiEnforced')->willReturn(true);
        $this->config->method('getAllowedGroupIds')->willReturn([1]);
    }

    private function user(int $type, ?int $id): void
    {
        $this->userContext->method('getUserType')->willReturn($type);
        $this->userContext->method('getUserId')->willReturn($id);
    }

    /**
     * A repository that answers the given group once for customer 7.
     */
    private function repositoryWithGroup(int $groupId): CustomerRepositoryInterface
    {
        $customer = $this->createStub(CustomerInterface::class);
        $customer->method('getGroupId')->willReturn($groupId);
        $repository = $this->createMock(CustomerRepositoryInterface::class);
        $repository->expects(self::once())->method('getById')->with(7)->willReturn($customer);

        return $repository;
    }

    /**
     * @return array<string, array{bool, bool}>
     */
    public static function switchedOffProvider(): array
    {
        return [
            'catalog mode off' => [false, true],
            'API setting off' => [true, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('switchedOffProvider')]
    public function testNothingIsRestrictedWhileASettingIsOff(bool $enabled, bool $enforced): void
    {
        $this->config->method('isEnabled')->willReturn($enabled);
        $this->config->method('isApiEnforced')->willReturn($enforced);
        $this->config->method('getAllowedGroupIds')->willReturn([]);
        $this->user(UserContextInterface::USER_TYPE_GUEST, 0);
        $repository = $this->createMock(CustomerRepositoryInterface::class);
        $repository->expects(self::never())->method('getById');

        self::assertFalse($this->restriction($repository)->isRestricted());
    }

    /**
     * @return array<string, array{int}>
     */
    public static function trustedUserProvider(): array
    {
        return [
            'admin token' => [UserContextInterface::USER_TYPE_ADMIN],
            'integration' => [UserContextInterface::USER_TYPE_INTEGRATION],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('trustedUserProvider')]
    public function testAdminsAndIntegrationsAreNeverRestricted(int $userType): void
    {
        $this->config->method('isEnabled')->willReturn(true);
        $this->config->method('isApiEnforced')->willReturn(true);
        // Even with no group allowed at all.
        $this->config->method('getAllowedGroupIds')->willReturn([]);
        $this->user($userType, 3);

        self::assertFalse($this->restriction()->isRestricted());
    }

    public function testAGuestIsRestrictedWhenNotLoggedInIsNotAllowed(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_GUEST, 0);

        self::assertTrue($this->restriction()->isRestricted());
        self::assertSame('Please log in to purchase items.', (string) $this->restriction()->getMessage());
    }

    public function testAGuestMayBuyWhenNotLoggedInIsAllowed(): void
    {
        $this->config->method('isEnabled')->willReturn(true);
        $this->config->method('isApiEnforced')->willReturn(true);
        $this->config->method('getAllowedGroupIds')->willReturn([0, 1]);
        $this->user(UserContextInterface::USER_TYPE_GUEST, 0);

        self::assertFalse($this->restriction()->isRestricted());
    }

    public function testAnUnknownUserTypeCountsAsAGuest(): void
    {
        $this->enforced();
        $this->user(0, null);

        self::assertTrue($this->restriction()->isRestricted());
    }

    public function testAnAllowedCustomerMayBuyAndTheGroupIsReadOncePerRequest(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_CUSTOMER, 7);
        $restriction = $this->restriction($this->repositoryWithGroup(1));

        self::assertFalse($restriction->isRestricted());
        self::assertFalse($restriction->isRestricted());
    }

    public function testACustomerOfAnotherGroupIsRestrictedWithTheAccountMessage(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_CUSTOMER, 7);
        $restriction = $this->restriction($this->repositoryWithGroup(3));

        self::assertTrue($restriction->isRestricted());
        self::assertSame('Your account is not allowed to purchase items.', (string) $restriction->getMessage());
    }

    public function testTheGroupIsReadAgainAfterTheRequestStateIsReset(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_CUSTOMER, 7);
        $customer = $this->createStub(CustomerInterface::class);
        $customer->method('getGroupId')->willReturn(1);
        $repository = $this->createMock(CustomerRepositoryInterface::class);
        $repository->expects(self::exactly(2))->method('getById')->with(7)->willReturn($customer);
        $restriction = $this->restriction($repository);

        $restriction->isRestricted();
        $restriction->_resetState();
        $restriction->isRestricted();
    }

    public function testAnAccountThatCannotBeReadFailsOpenWithALogLine(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_CUSTOMER, 7);
        $repository = $this->createStub(CustomerRepositoryInterface::class);
        $repository->method('getById')->willThrowException(new \RuntimeException('db gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('db gone'));

        self::assertFalse($this->restriction($repository, $logger)->isRestricted());
    }

    public function testARestrictedUserGetsAnAuthorizationErrorForRestAndGraphQl(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_GUEST, 0);

        try {
            $this->restriction()->assertCanPurchase();
            self::fail('A restricted user must be refused.');
        } catch (GraphQlAuthorizationException $e) {
            self::assertInstanceOf(AuthorizationException::class, $e);
            self::assertSame('Please log in to purchase items.', $e->getMessage());
            self::assertTrue($e->isClientSafe());
        }
    }

    public function testAnAllowedUserPassesTheAssertion(): void
    {
        $this->enforced();
        $this->user(UserContextInterface::USER_TYPE_ADMIN, 1);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');

        $this->restriction(null, $logger)->assertCanPurchase();
    }

    public function testAFailingCheckLetsTheCallThroughWithALogLine(): void
    {
        $this->config->method('isEnabled')->willThrowException(new \RuntimeException('config gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('config gone'));

        $this->restriction(null, $logger)->assertCanPurchase();
    }
}
