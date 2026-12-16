<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magentofullstackdev\HyperionCheckout\ViewModel\PaypalBillingAgreements;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The account navigation keeps the "Billing Agreements" link only while the
 * legacy method is active for the store view or the signed-in customer has an
 * agreement; a store without Magento_Paypal and every failure answer "hide".
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\PaypalBillingAgreements
 */
class PaypalBillingAgreementsTest extends TestCase
{
    public function testTheLinkIsHiddenWhenTheMethodIsOffAndTheCustomerHasNoAgreement(): void
    {
        self::assertFalse($this->viewModel(methodActive: false, agreements: 0)->isLinkVisible());
    }

    public function testTheLinkShowsWhileTheMethodIsActive(): void
    {
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('create');

        self::assertTrue($this->viewModel(methodActive: true, agreements: 0, objectManager: $objectManager)->isLinkVisible());
    }

    public function testTheLinkShowsWhenTheCustomerHasAnAgreementWithTheMethodOff(): void
    {
        self::assertTrue($this->viewModel(methodActive: false, agreements: 1)->isLinkVisible());
    }

    public function testTheAgreementsAreCountedForTheSignedInCustomerOnly(): void
    {
        $collection = new class {
            /** @var array<int, array{0: string, 1: mixed}> */
            public array $filters = [];

            public function addFieldToFilter(string $field, mixed $condition): self
            {
                $this->filters[] = [$field, $condition];
                return $this;
            }

            public function setPageSize(int $size): self
            {
                return $this;
            }

            public function getSize(): int
            {
                return 1;
            }
        };
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('create')->willReturn($collection);

        self::assertTrue($this->viewModel(methodActive: false, objectManager: $objectManager, customerId: 42)->isLinkVisible());
        self::assertSame([['customer_id', 42]], $collection->filters);
    }

    public function testAGuestNeverQueriesTheAgreements(): void
    {
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('create');

        self::assertFalse(
            $this->viewModel(methodActive: false, objectManager: $objectManager, customerId: 0, loggedIn: false)
                ->isLinkVisible()
        );
    }

    public function testTheLinkIsHiddenWithoutMagentoPaypal(): void
    {
        $scopeConfig = $this->createMock(ScopeConfigInterface::class);
        $scopeConfig->expects(self::never())->method('isSetFlag');

        self::assertFalse($this->viewModel(moduleEnabled: false, scopeConfig: $scopeConfig)->isLinkVisible());
    }

    public function testAFailureIsLoggedAndHidesTheLink(): void
    {
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('create')->willThrowException(new \RuntimeException('no table'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        self::assertFalse(
            $this->viewModel(methodActive: false, objectManager: $objectManager, logger: $logger)->isLinkVisible()
        );
    }

    public function testTheAnswerIsComputedOncePerRequest(): void
    {
        $scopeConfig = $this->createMock(ScopeConfigInterface::class);
        $scopeConfig->expects(self::exactly(2))->method('isSetFlag')->willReturn(true);
        $viewModel = $this->viewModel(scopeConfig: $scopeConfig);

        self::assertTrue($viewModel->isLinkVisible());
        self::assertTrue($viewModel->isLinkVisible());
        $viewModel->_resetState();
        self::assertTrue($viewModel->isLinkVisible());
    }

    public function testTheBillingAgreementsLinkIsRecognizedByItsPath(): void
    {
        $viewModel = $this->viewModel();

        self::assertTrue($viewModel->isBillingAgreementsLink(new DataObject(['path' => 'paypal/billing_agreement'])));
        self::assertTrue($viewModel->isBillingAgreementsLink(new DataObject(['path' => '/paypal/billing_agreement/'])));
        self::assertFalse($viewModel->isBillingAgreementsLink(new DataObject(['path' => 'vault/cards/listaction'])));
        self::assertFalse($viewModel->isBillingAgreementsLink(null));
    }

    private function viewModel(
        bool $moduleEnabled = true,
        bool $methodActive = false,
        int $agreements = 0,
        ?ObjectManagerInterface $objectManager = null,
        ?ScopeConfigInterface $scopeConfig = null,
        ?LoggerInterface $logger = null,
        int $customerId = 7,
        bool $loggedIn = true
    ): PaypalBillingAgreements {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn($moduleEnabled);

        if ($scopeConfig === null) {
            $scopeConfig = $this->createStub(ScopeConfigInterface::class);
            $scopeConfig->method('isSetFlag')->willReturn($methodActive);
        }

        $session = $this->createStub(CustomerSession::class);
        $session->method('getCustomerId')->willReturn($customerId);
        $session->method('isLoggedIn')->willReturn($loggedIn);

        if ($objectManager === null) {
            $collection = new class ($agreements) {
                public function __construct(private readonly int $size)
                {
                }

                public function addFieldToFilter(string $field, mixed $condition): self
                {
                    return $this;
                }

                public function setPageSize(int $size): self
                {
                    return $this;
                }

                public function getSize(): int
                {
                    return $this->size;
                }
            };
            $objectManager = $this->createStub(ObjectManagerInterface::class);
            $objectManager->method('create')->willReturn($collection);
        }

        return new PaypalBillingAgreements(
            $moduleManager,
            $scopeConfig,
            $session,
            $objectManager,
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }
}
