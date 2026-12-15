<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Product\ConfigurationPool;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Helper\Address as AddressHelper;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Model\Checkout\CaptchaConfigProvider;
use Magentofullstackdev\HyperionCheckout\ViewModel\CheckoutSkeleton;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The skeleton reserves the declared address fields kept with the order
 * that the application draws under the saved address cards, for the saved
 * address it selects at the first frame, read from the configuration the
 * page prints.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\CheckoutSkeleton
 */
class CheckoutSkeletonOrderFieldsTest extends TestCase
{
    public function testAnOrderFieldOfTheSelectedAddressCountryIsReserved(): void
    {
        $fields = $this->skeleton()->getAddressOrderFields($this->config([$this->field()]));

        self::assertSame([[
            'code' => 'fiscal_code',
            'type' => 'text',
            'label' => 'Fiscal code',
            'required' => false,
            'hint' => '',
        ]], $fields);
    }

    public function testNoDeclaredFieldReservesNothing(): void
    {
        self::assertSame([], $this->skeleton()->getAddressOrderFields($this->config([])));
        $config = $this->config([$this->field()]);
        unset($config['hyperion']['addressFields']);
        self::assertSame([], $this->skeleton()->getAddressOrderFields($config));
    }

    public function testAGuestHasNoSavedCardsAndNothingIsReserved(): void
    {
        $config = $this->config([$this->field()]);
        $config['customerData'] = [];

        self::assertSame([], $this->skeleton()->getAddressOrderFields($config));
    }

    public function testAFieldOfAnotherCountryOrStoredInTheAddressIsNotReserved(): void
    {
        $config = $this->config([
            $this->field(['code' => 'sdi_code', 'countries' => ['DE']]),
            $this->field(['code' => 'pec', 'target' => 'custom_attributes']),
            $this->field(['code' => 'only_billing', 'forms' => ['billing']]),
        ]);
        $config['hyperion']['initial']['quoteAddresses'] = [
            'shipping' => ['country_id' => 'IT', 'customer_address_id' => '11'],
            'billing' => ['country_id' => 'IT', 'customer_address_id' => '11'],
            'billingSameAsShipping' => false,
        ];

        self::assertSame([], $this->skeleton()->getAddressOrderFields($config));
    }

    public function testTheShippingStepCarriesTheBillingFieldsWhileTheBillingAddressFollowsIt(): void
    {
        $config = $this->config([$this->field(['code' => 'only_billing', 'forms' => ['billing']])]);

        self::assertSame(['only_billing'], array_column($this->skeleton()->getAddressOrderFields($config), 'code'));
    }

    public function testTheSavedAddressOfTheQuoteWinsOverTheDefault(): void
    {
        $config = $this->config([$this->field(['countries' => ['DE']])]);
        self::assertSame([], $this->skeleton()->getAddressOrderFields($config));

        $config['hyperion']['initial']['quoteAddresses'] = [
            'shipping' => ['country_id' => 'DE', 'customer_address_id' => 12],
            'billing' => null,
            'billingSameAsShipping' => true,
        ];
        self::assertSame(['fiscal_code'], array_column($this->skeleton()->getAddressOrderFields($config), 'code'));
    }

    public function testAnAddressTypedInTheCheckoutOpensTheFormAndNothingIsReserved(): void
    {
        $config = $this->config([$this->field()]);
        $config['hyperion']['initial']['quoteAddresses'] = [
            'shipping' => ['country_id' => 'IT', 'customer_address_id' => null, 'street' => ['Via Roma 1']],
            'billing' => null,
            'billingSameAsShipping' => true,
        ];

        self::assertSame([], $this->skeleton()->getAddressOrderFields($config));
    }

    public function testWithoutADefaultTheFirstAddressInACountryTheStoreSellsToIsSelected(): void
    {
        $config = $this->config([$this->field(['countries' => ['DE']])]);
        unset($config['customerData']['default_shipping']);
        $config['directoryData'] = ['DE' => ['name' => 'Germany']];

        self::assertSame(['fiscal_code'], array_column($this->skeleton()->getAddressOrderFields($config), 'code'));
    }

    public function testAVirtualQuoteReservesTheBillingFieldsOfTheDefaultBillingAddress(): void
    {
        $config = $this->config([
            $this->field(['code' => 'shipping_only', 'forms' => ['shipping']]),
            $this->field(['code' => 'billing_de', 'forms' => ['billing'], 'countries' => ['DE']]),
        ]);

        $fields = $this->skeleton(true)->getAddressOrderFields($config);

        self::assertSame(['billing_de'], array_column($fields, 'code'));
    }

    public function testFieldsKeepTheirSortOrderAndMalformedOnesAreLeftOut(): void
    {
        $config = $this->config([
            $this->field(['code' => 'late', 'sortOrder' => 30]),
            $this->field(['code' => 'Bad Code']),
            $this->field(['code' => 'no_forms', 'forms' => 'shipping']),
            $this->field(['code' => 'radio', 'type' => 'radio']),
            $this->field(['code' => 'early', 'sortOrder' => '10', 'label' => '', 'required' => true]),
            $this->field(['code' => 'consent', 'type' => 'checkbox', 'sortOrder' => 20, 'hint' => 'We keep it']),
            $this->field(['code' => 'kind', 'type' => 'select', 'sortOrder' => 25, 'hint' => 'Not shown']),
        ]);

        $fields = $this->skeleton()->getAddressOrderFields($config);

        self::assertSame(['early', 'consent', 'kind', 'late'], array_column($fields, 'code'));
        self::assertSame('early', $fields[0]['label']);
        self::assertTrue($fields[0]['required']);
        self::assertSame('We keep it', $fields[1]['hint']);
        self::assertSame('', $fields[2]['hint']);
    }

    /**
     * @param array<string, mixed> $override
     * @return array<string, mixed>
     */
    private function field(array $override = []): array
    {
        return array_replace([
            'code' => 'fiscal_code',
            'label' => 'Fiscal code',
            'type' => 'text',
            'target' => 'extension_attributes',
            'forms' => ['shipping'],
            'countries' => ['IT'],
            'required' => false,
            'sortOrder' => 10,
        ], $override);
    }

    /**
     * A customer with an Italian default shipping address (11) and a German
     * default billing address (12), no address in the quote.
     *
     * @param array<int, array<string, mixed>> $fields
     * @return array<string, mixed>
     */
    private function config(array $fields): array
    {
        return [
            'customerData' => [
                'id' => '5',
                'default_shipping' => '11',
                'default_billing' => '12',
                'addresses' => [
                    '0' => ['id' => 11, 'country_id' => 'IT'],
                    '1' => ['id' => 12, 'country_id' => 'DE'],
                ],
            ],
            'directoryData' => ['IT' => ['name' => 'Italy'], 'DE' => ['name' => 'Germany']],
            'hyperion' => [
                'addressFields' => $fields,
                'initial' => ['quoteAddresses' => null],
            ],
        ];
    }

    private function skeleton(bool $virtual = false): CheckoutSkeleton
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('isVirtual')->willReturn($virtual);
        $checkoutSession = $this->createStub(CheckoutSession::class);
        $checkoutSession->method('getQuote')->willReturn($quote);
        $customerSession = $this->createStub(CustomerSession::class);
        $customerSession->method('isLoggedIn')->willReturn(true);

        return new CheckoutSkeleton(
            $checkoutSession,
            $customerSession,
            $this->createStub(CustomerRepositoryInterface::class),
            $this->createStub(ScopeConfigInterface::class),
            $this->createStub(AddressHelper::class),
            $this->createStub(ConfigurationPool::class),
            $this->createStub(ModuleManager::class),
            $this->createStub(LoggerInterface::class),
            $this->createStub(CaptchaConfigProvider::class)
        );
    }
}
