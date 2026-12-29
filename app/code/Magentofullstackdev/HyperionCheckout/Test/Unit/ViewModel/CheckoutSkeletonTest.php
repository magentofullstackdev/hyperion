<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Catalog\Helper\Product\Configuration\ConfigurationInterface;
use Magento\Catalog\Helper\Product\ConfigurationPool;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Api\Data\AddressInterface;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Customer\Helper\Address as AddressHelper;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address as QuoteAddress;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magentofullstackdev\HyperionCheckout\Model\Checkout\CaptchaConfigProvider;
use Magentofullstackdev\HyperionCheckout\ViewModel\CheckoutSkeleton;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The geometry the checkout skeleton is drawn from: summary rows from the
 * quote items, address rows from the address settings, the saved address
 * cards of a customer, and safe answers when the quote cannot be read.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\CheckoutSkeleton
 */
class CheckoutSkeletonTest extends TestCase
{
    /** The in-store pickup rate as the method of the quote. */
    private const PICKUP = ['carrier_code' => 'instore', 'method_code' => 'pickup'];

    /** A delivery date the quote holds, as the delivery module emits it. */
    private const HELD_DATE = [
        'information' => ['hyperion_delivery_date' => '2027-03-01', 'hyperion_delivery_slot' => 'morning'],
        'summary' => ['label' => 'Delivery date', 'lines' => ['Monday, March 1, Morning']],
    ];

    public function testOneSummaryRowPerVisibleItemWithItsOptionLines(): void
    {
        $skeleton = $this->skeleton(['quote' => $this->quote(['items' => [0, 2, 9]])]);

        self::assertSame(
            [['options' => 0], ['options' => 2], ['options' => CheckoutSkeleton::MAX_OPTION_LINES]],
            $skeleton->getItems()
        );
        self::assertSame(3, $skeleton->getItemCount());
    }

    public function testTheStockAddressSettingsGiveTheDefaultForm(): void
    {
        $skeleton = $this->skeleton([]);

        self::assertSame(
            ['name', 'company', 'country', 'street', 'street', 'postcode_city_region', 'telephone'],
            array_column($skeleton->getAddressRows(), 'field')
        );
        self::assertSame([2, 1, 1, 1, 1, 3, 1], array_column($skeleton->getAddressRows(), 'columns'));
        self::assertSame(2, $skeleton->getStreetLines());
    }

    public function testTheSignInLineOfTheEmailStepFollowsTheGuestLoginOption(): void
    {
        self::assertFalse($this->skeleton([])->isGuestLoginOffered());
        self::assertTrue(
            $this->skeleton(['flags' => ['checkout/options/enable_guest_checkout_login' => true]])
                ->isGuestLoginOffered()
        );
    }

    public function testEveryOptionalFieldAddsItsRow(): void
    {
        $skeleton = $this->skeleton([
            'config' => [
                'customer/address/street_lines' => '3',
                'customer/address/company_show' => 'req',
                'customer/address/telephone_show' => 'opt',
                'customer/address/fax_show' => 'opt',
            ],
            'flags' => ['customer/create_account/vat_frontend_visibility' => true],
            'name' => ['prefix_show' => 'opt', 'middlename_show' => '1', 'suffix_show' => 'req'],
        ]);
        $rows = $skeleton->getAddressRows();

        self::assertSame(
            [
                'prefix', 'name', 'middlename', 'suffix', 'company', 'country', 'street', 'street', 'street',
                'postcode_city_region', 'telephone', 'fax', 'vat_id',
            ],
            array_column($rows, 'field')
        );
        self::assertSame(
            ['prefix', 'suffix'],
            array_column(array_filter($rows, static fn (array $row): bool => $row['narrow']), 'field')
        );
    }

    public function testHiddenFieldsLeaveTheForm(): void
    {
        $skeleton = $this->skeleton([
            'config' => [
                'customer/address/street_lines' => '1',
                'customer/address/company_show' => '',
                'customer/address/telephone_show' => '',
            ],
        ]);

        self::assertSame(
            ['name', 'country', 'street', 'postcode_city_region'],
            array_column($skeleton->getAddressRows(), 'field')
        );
    }

    public function testAGuestHasNoSavedAddress(): void
    {
        $skeleton = $this->skeleton([]);

        self::assertFalse($skeleton->isLoggedIn());
        self::assertSame(0, $skeleton->getSavedAddressCount());
    }

    /**
     * @param int $addresses
     * @param int $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('addressBookProvider')]
    public function testTheSavedAddressCardsAreCapped(int $addresses, int $expected): void
    {
        $skeleton = $this->skeleton(['customerAddresses' => $addresses]);

        self::assertTrue($skeleton->isLoggedIn());
        self::assertSame($expected, $skeleton->getSavedAddressCount());
    }

    /**
     * @return array<string, array{int, int}>
     */
    public static function addressBookProvider(): array
    {
        return [
            'an empty address book shows the form' => [0, 0],
            'two addresses' => [2, 2],
            'a long address book' => [7, CheckoutSkeleton::MAX_SAVED_ADDRESSES],
        ];
    }

    public function testASavedAddressCardHasOneLinePerPrintedAddressLine(): void
    {
        $skeleton = $this->skeleton(['customerAddresses' => [
            ['company' => null, 'telephone' => '555-0100'],
            ['company' => 'Acme', 'telephone' => '555-0100'],
            ['company' => ' ', 'telephone' => null],
        ]]);

        self::assertSame([['lines' => 5], ['lines' => 6], ['lines' => 4]], $skeleton->getSavedAddressCards());
        self::assertFalse($skeleton->hasSaveInAddressBook(), 'the cards replace the form');
    }

    public function testOnlyACustomerWhoTypesAnAddressGetsTheSaveInAddressBookLine(): void
    {
        self::assertTrue($this->skeleton(['customerAddresses' => 0])->hasSaveInAddressBook());
        self::assertFalse($this->skeleton([])->hasSaveInAddressBook());
    }

    /**
     * @return array{title: string, supported: bool, description: string|null, logoUrl: string|null}
     */
    private static function paymentRow(
        string $title,
        bool $supported,
        ?string $description = null,
        ?string $logoUrl = null
    ): array {
        return ['title' => $title, 'supported' => $supported, 'description' => $description, 'logoUrl' => $logoUrl];
    }

    public function testThePaymentRowsAreTheMethodsThePageStartsWith(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $skeleton->readConfig((string) json_encode([
            'totalsData' => ['grand_total' => 59.0],
            'vault' => [
                'braintree_cc_vault' => ['is_enabled' => true],
                'braintree_paypal_vault' => ['is_enabled' => true],
                'other_vault' => ['is_enabled' => true],
            ],
            'payment' => ['vault' => [
                'braintree_cc_vault_0' => ['config' => ['code' => 'braintree_cc_vault', 'publicHash' => 'a']],
                'braintree_cc_vault_1' => ['config' => ['code' => 'braintree_cc_vault', 'publicHash' => 'b']],
                'other_vault_0' => ['config' => ['code' => 'other_vault', 'publicHash' => 'c']],
            ]],
            'paymentMethods' => [['code' => 'banktransfer', 'title' => 'Ignored: the initial state wins']],
            'hyperion' => ['initial' => ['paymentMethods' => [
                ['code' => 'checkmo', 'title' => 'Check / Money order'],
                ['code' => 'braintree_cc_vault', 'title' => 'Stored Cards'],
                ['code' => 'other_vault', 'title' => 'Other Stored Cards'],
                ['code' => 'braintree_paypal_vault', 'title' => 'Stored PayPal'],
                ['code' => 'braintree', 'title' => 'Credit Card'],
                ['code' => 'payment_services_paypal_fastlane', 'title' => 'Fastlane'],
                ['code' => 'free', 'title' => 'No Payment Information Required'],
            ]]],
        ]));

        self::assertSame(
            [
                self::paymentRow('Stored Cards', true),
                self::paymentRow('Stored Cards', true),
                self::paymentRow('Check / Money order', true),
                self::paymentRow('Credit Card', true),
                self::paymentRow('Fastlane', false),
                self::paymentRow('No Payment Information Required', true),
            ],
            $skeleton->getPaymentRows($config),
            'a vault method has one row per stored token when the bundle can pay with it, first in the list;'
            . ' a method without a renderer is marked'
        );
    }

    public function testAtAZeroTotalOnlyTheFreeMethodHasARow(): void
    {
        $skeleton = $this->skeleton([]);
        $methods = [['code' => 'checkmo', 'title' => 'Check'], ['code' => 'free', 'title' => 'Free']];

        self::assertSame(
            [self::paymentRow('Free', true)],
            $skeleton->getPaymentRows(['totalsData' => ['grand_total' => '0.0000'], 'paymentMethods' => $methods])
        );
        self::assertCount(
            1,
            $skeleton->getPaymentRows([
                'totalsData' => ['grand_total' => 0],
                'paymentMethods' => [['code' => 'checkmo', 'title' => 'Check']],
            ]),
            'a zero total without the free method keeps what is offered'
        );
    }

    public function testAMethodItsGatewayMarksAsNotPresentableHasNoRow(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $skeleton->readConfig((string) json_encode([
            'totalsData' => ['grand_total' => 59.0],
            'payment' => [
                'payment_services_paypal_smart_buttons' => ['isVisible' => false],
                'checkmo' => ['isVisible' => true],
                'braintree' => ['isActive' => true, 'clientToken' => null],
            ],
            'paymentMethods' => [
                ['code' => 'checkmo', 'title' => 'Check / Money order'],
                ['code' => 'braintree', 'title' => 'Credit Card'],
                ['code' => 'payment_services_paypal_smart_buttons', 'title' => 'PayPal'],
            ],
        ]));

        self::assertSame([self::paymentRow('Check / Money order', true)], $skeleton->getPaymentRows($config));
    }

    /**
     * @return array<string, array{0: string, 1: mixed, 2: string|null, 3: bool}>
     */
    public static function braintreeSliceProvider(): array
    {
        $lpm = static fn (array $methods): array => ['clientToken' => 'token', 'allowedMethods' => $methods];
        $ideal = ['method' => 'ideal', 'currencies' => []];
        $p24 = ['method' => 'p24', 'currencies' => ['PLN']];
        $invoice = ['method' => 'pay_upon_invoice', 'currencies' => ['EUR']];
        return [
            'ACH without its slice' => ['braintree_ach_direct_debit', null, 'USD', false],
            'ACH in US dollars' => ['braintree_ach_direct_debit', ['isActive' => true, 'clientToken' => 't'], 'USD', true],
            'ACH in euros' => ['braintree_ach_direct_debit', ['isActive' => true, 'clientToken' => 't'], 'EUR', false],
            'ACH for a merchant outside the US' => [
                'braintree_ach_direct_debit', ['isActive' => false, 'clientToken' => 't'], 'USD', false,
            ],
            'ACH without a client token' => ['braintree_ach_direct_debit', ['isActive' => true, 'clientToken' => ''], 'USD', false],
            'ACH without a base currency' => ['braintree_ach_direct_debit', ['isActive' => true, 'clientToken' => 't'], null, false],
            'local payments without their slice' => ['braintree_local_payment', null, 'EUR', false],
            'a local payment method for any currency' => ['braintree_local_payment', $lpm([$ideal]), 'USD', true],
            'a local payment method for the base currency' => ['braintree_local_payment', $lpm([$p24]), 'PLN', true],
            'a local payment method for another currency' => ['braintree_local_payment', $lpm([$p24]), 'EUR', false],
            'only Pay Upon Invoice' => ['braintree_local_payment', $lpm([$invoice]), 'EUR', false],
            'Pay Upon Invoice next to an offered method' => [
                'braintree_local_payment', $lpm([$invoice, $ideal]), 'EUR', true,
            ],
            'no allowed local payment method' => ['braintree_local_payment', $lpm([]), 'EUR', false],
            'allowed methods that are no list' => ['braintree_local_payment', $lpm(['a' => $ideal]), 'EUR', false],
            'local payments without a client token' => [
                'braintree_local_payment', ['clientToken' => null, 'allowedMethods' => [$ideal]], 'EUR', false,
            ],
            'Venmo without its slice' => ['braintree_venmo', null, 'USD', false],
            'Venmo for a US merchant' => ['braintree_venmo', ['isAllowed' => true, 'clientToken' => 't'], 'EUR', true],
            'Venmo for a merchant outside the US' => ['braintree_venmo', ['isAllowed' => false, 'clientToken' => 't'], 'USD', false],
            'Venmo without a client token' => ['braintree_venmo', ['isAllowed' => true], 'USD', false],
            'a card method without its slice keeps its row' => ['braintree', null, 'USD', true],
        ];
    }

    /**
     * The rows follow the slices the browser reads (`offeredPaymentMethods()`), from the configuration only.
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('braintreeSliceProvider')]
    public function testABraintreeMethodHasARowOnlyWhenItsSliceOffersIt(
        string $code,
        mixed $slice,
        ?string $baseCurrency,
        bool $expected
    ): void {
        $skeleton = $this->skeleton([]);
        $payment = $slice === null ? [] : [$code => $slice];
        $config = $skeleton->readConfig((string) json_encode([
            'totalsData' => ['grand_total' => 59.0],
            'quoteData' => ['base_currency_code' => $baseCurrency],
            'payment' => $payment === [] ? new \stdClass() : $payment,
            'paymentMethods' => [
                ['code' => 'checkmo', 'title' => 'Check / Money order'],
                ['code' => $code, 'title' => 'Braintree'],
            ],
            'hyperion' => ['paymentRenderers' => $this->firstPartyRenderers()],
        ]));

        $rows = [self::paymentRow('Check / Money order', true)];
        if ($expected) {
            $rows[] = self::paymentRow('Braintree', true);
        }
        self::assertSame($rows, $skeleton->getPaymentRows($config));
    }

    public function testTheAchAndVenmoTokensHaveOneRowEach(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $skeleton->readConfig((string) json_encode([
            'totalsData' => ['grand_total' => 59.0],
            'vault' => [
                'braintree_ach_direct_debit_vault' => ['is_enabled' => true],
                'braintree_venmo_vault' => ['is_enabled' => true],
            ],
            'payment' => ['vault' => [
                'braintree_ach_direct_debit_vault_0' => [
                    'config' => ['code' => 'braintree_ach_direct_debit_vault', 'publicHash' => 'a'],
                ],
                'braintree_venmo_vault_0' => ['config' => ['code' => 'braintree_venmo_vault', 'publicHash' => 'b']],
            ]],
            'paymentMethods' => [
                ['code' => 'braintree_ach_direct_debit_vault', 'title' => 'Stored Bank Accounts'],
                ['code' => 'braintree_venmo_vault', 'title' => 'Stored Venmo Accounts'],
                ['code' => 'checkmo', 'title' => 'Check / Money order'],
            ],
            'hyperion' => ['paymentRenderers' => $this->firstPartyRenderers()],
        ]));

        self::assertSame(
            [
                self::paymentRow('Stored Bank Accounts', true),
                self::paymentRow('Stored Venmo Accounts', true),
                self::paymentRow('Check / Money order', true),
            ],
            $skeleton->getPaymentRows($config)
        );
    }

    public function testWithoutAListThePaymentBlockShowsNoRow(): void
    {
        $skeleton = $this->skeleton([]);

        self::assertSame([], $skeleton->getPaymentRows([]));
        self::assertSame([], $skeleton->getPaymentRows(['hyperion' => ['initial' => null]]));
        self::assertSame([], $skeleton->getPaymentRows($skeleton->readConfig('{broken')));
    }

    /**
     * @return array<string, array{0: bool, 1: list<array{title: string, supported: bool}>}>
     */
    public static function rendererListProvider(): array
    {
        $served = [
            self::paymentRow('Stored Cards', true),
            self::paymentRow('Stored Cards', true),
            self::paymentRow('Check / Money order', true),
            self::paymentRow('Credit Card', true),
        ];
        $tail = [self::paymentRow('No Payment Information Required', true)];
        return [
            'a method no entry serves has no row' => [false, array_merge($served, $tail)],
            'the diagnostic flag keeps its taller row' => [
                true,
                array_merge($served, [self::paymentRow('Fastlane', false)], $tail),
            ],
        ];
    }

    /**
     * @param list<array{title: string, supported: bool}> $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('rendererListProvider')]
    public function testThePaymentRowsFollowTheRendererEntriesOfThePage(bool $showUnsupported, array $expected): void
    {
        $skeleton = $this->skeleton([]);
        $config = $this->paymentConfig(
            $this->firstPartyRenderers(),
            ['showUnsupportedPayments' => $showUnsupported]
        );

        self::assertSame($expected, $skeleton->getPaymentRows($config));
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1: string, 2: string|null, 3: string|null}>
     */
    public static function rowPresentationProvider(): array
    {
        $entry = ['type' => 'redirect', 'description' => 'Pay at the bank.', 'logoUrl' => 'https://cdn.test/bank.svg'];
        $own = ['title' => 'Bank of Alpha', 'description' => 'Alpha customers.', 'logoUrl' => 'https://cdn.test/alpha.svg'];
        return [
            'nothing of its own: the method title and the entry' => [
                $entry, 'Fastlane', 'Pay at the bank.', 'https://cdn.test/bank.svg',
            ],
            'the method before the entry' => [
                ['methods' => ['payment_services_paypal_fastlane' => $own]] + $entry,
                'Bank of Alpha', 'Alpha customers.', 'https://cdn.test/alpha.svg',
            ],
            'only a title of its own' => [
                ['methods' => ['payment_services_paypal_fastlane' => ['title' => 'Bank of Alpha']]] + $entry,
                'Bank of Alpha', 'Pay at the bank.', 'https://cdn.test/bank.svg',
            ],
            'the presentation of another code' => [
                ['type' => 'form', 'methods' => ['other' => $own]], 'Fastlane', null, null,
            ],
            'an element shows its logo, never a description' => [
                ['type' => 'element'] + $entry, 'Fastlane', null, 'https://cdn.test/bank.svg',
            ],
            'an element shows the title and the logo of the method before its own' => [
                ['type' => 'element', 'methods' => ['payment_services_paypal_fastlane' => $own]] + $entry,
                'Bank of Alpha', null, 'https://cdn.test/alpha.svg',
            ],
        ];
    }

    /**
     * @param array<string, mixed> $entry
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('rowPresentationProvider')]
    public function testAPaymentRowShowsTheTitleDescriptionAndLogoThePageCarries(
        array $entry,
        string $title,
        ?string $description,
        ?string $logoUrl
    ): void {
        $renderers = [$entry + ['id' => 'psp', 'method' => null, 'pattern' => 'payment_services_.*', 'sortOrder' => 0]];

        self::assertSame(
            [self::paymentRow($title, true, $description, $logoUrl)],
            $this->skeleton([])->getPaymentRows($this->paymentConfig($renderers, []))
        );
    }

    public function testAMethodItsEntryWithholdsHasNoRowNotEvenADiagnosticOne(): void
    {
        $renderers = $this->firstPartyRenderers();
        foreach ($renderers as &$renderer) {
            if ($renderer['id'] === 'offline') {
                $renderer['withheld'] = ['checkmo'];
            }
            if ($renderer['id'] === 'braintree_vault') {
                $renderer['withheld'] = ['braintree_cc_vault'];
            }
        }
        unset($renderer);
        $config = $this->paymentConfig($renderers, ['showUnsupportedPayments' => true]);

        self::assertSame(
            ['Credit Card', 'Fastlane', 'No Payment Information Required'],
            array_column($this->skeleton([])->getPaymentRows($config), 'title')
        );
    }

    public function testAThirdPartyEntryServesItsMethod(): void
    {
        $renderers = array_merge($this->firstPartyRenderers(), [[
            'id' => 'fastlane', 'method' => 'payment_services_paypal_fastlane', 'pattern' => null,
            'type' => 'element', 'tag' => 'vendor-fastlane', 'sortOrder' => 0,
        ]]);

        self::assertContains(
            self::paymentRow('Fastlane', true),
            $this->skeleton([])->getPaymentRows($this->paymentConfig($renderers, []))
        );
    }

    public function testAnEmptyRendererListHidesEveryMethodLikeTheApplication(): void
    {
        self::assertSame([], $this->skeleton([])->getPaymentRows($this->paymentConfig([], [])));
    }

    public function testAPageWithoutTheRendererListKeepsTheFirstPartyRowsAndLogs(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('paymentRenderers'));
        $config = $this->paymentConfig([], []);
        unset($config['hyperion']['paymentRenderers']);

        self::assertContains(
            self::paymentRow('Fastlane', false),
            $this->skeleton([], $logger)->getPaymentRows($config),
            'without the list the rows are drawn as before: a method outside the first-party list keeps its note'
        );
    }

    /**
     * The first-party entries as the renderer pool emits them on a store where they are all active.
     *
     * @return list<array<string, mixed>>
     */
    private function firstPartyRenderers(): array
    {
        $json = (string) file_get_contents(dirname(__DIR__) . '/Model/Payment/_files/first-party-payment-renderers.json');
        return json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    }

    /**
     * @param array<mixed> $renderers
     * @param array<string, bool> $debug
     * @return array<string, mixed>
     */
    private function paymentConfig(array $renderers, array $debug): array
    {
        return [
            'totalsData' => ['grand_total' => 59.0],
            'vault' => ['braintree_cc_vault' => ['is_enabled' => true], 'other_vault' => ['is_enabled' => true]],
            'payment' => ['vault' => [
                'braintree_cc_vault_0' => ['config' => ['code' => 'braintree_cc_vault', 'publicHash' => 'a']],
                'braintree_cc_vault_1' => ['config' => ['code' => 'braintree_cc_vault', 'publicHash' => 'b']],
                'other_vault_0' => ['config' => ['code' => 'other_vault', 'publicHash' => 'c']],
            ]],
            'hyperion' => [
                'paymentRenderers' => $renderers,
                'debug' => $debug,
                'initial' => ['paymentMethods' => [
                    ['code' => 'checkmo', 'title' => 'Check / Money order'],
                    ['code' => 'braintree_cc_vault', 'title' => 'Stored Cards'],
                    ['code' => 'other_vault', 'title' => 'Other Stored Cards'],
                    ['code' => 'braintree', 'title' => 'Credit Card'],
                    ['code' => 'payment_services_paypal_fastlane', 'title' => 'Fastlane'],
                    ['code' => 'free', 'title' => 'No Payment Information Required'],
                ]],
            ],
        ];
    }

    public function testPickupModeLeavesOutThePaymentMethodsTheStoreEntryBlocks(): void
    {
        $skeleton = $this->skeleton([]);
        $titles = static fn (array $rows): array => array_column($rows, 'title');
        $ship = $titles($skeleton->getPaymentRows($this->pickupPaymentConfig(['checkmo'], false)));

        self::assertContains('Check / Money order', $ship, 'a quote that ships offers every method');
        self::assertSame(
            array_values(array_diff($ship, ['Check / Money order'])),
            $titles($skeleton->getPaymentRows($this->pickupPaymentConfig(['checkmo', 7, null], true)))
        );
        self::assertSame(
            array_values(array_diff($ship, ['Stored Cards'])),
            $titles($skeleton->getPaymentRows($this->pickupPaymentConfig(['braintree_cc_vault'], true))),
            'a blocked vault method has no token row'
        );
        self::assertSame(
            $ship,
            $titles($skeleton->getPaymentRows($this->pickupPaymentConfig('checkmo', true))),
            'a block list that is not a list blocks nothing'
        );
    }

    public function testABlockedFreeMethodIsNotTheOnlyRowAtAZeroTotal(): void
    {
        $skeleton = $this->skeleton([]);
        $open = $this->pickupPaymentConfig([], true);
        $open['totalsData']['grand_total'] = 0;
        $blocked = $this->pickupPaymentConfig(['free'], true);
        $blocked['totalsData']['grand_total'] = 0;

        self::assertSame(
            [self::paymentRow('No Payment Information Required', true)],
            $skeleton->getPaymentRows($open)
        );
        $rows = array_column($skeleton->getPaymentRows($blocked), 'title');
        self::assertNotContains('No Payment Information Required', $rows);
        self::assertContains('Check / Money order', $rows);
    }

    public function testAPickupStartListsPaymentMethodsOnlyWithABillingAddressOfItsOwn(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $this->pickupPaymentConfig([], true);
        self::assertNotSame([], $skeleton->getPaymentRows($config), 'a guest with a billing address of its own');

        $noBilling = $config;
        unset($noBilling['hyperion']['guestQuote']['billingAddress']);
        self::assertSame([], $skeleton->getPaymentRows($noBilling), 'a guest without one waits');

        $otherMethod = $config;
        $otherMethod['hyperion']['initial']['appliedShippingMethod'] = [
            'carrier_code' => 'flatrate',
            'method_code' => 'flatrate',
        ];
        self::assertSame([], $skeleton->getPaymentRows($otherMethod), 'the quote did not confirm the pickup rate');

        $noInitial = $config;
        unset($noInitial['hyperion']['initial']);
        self::assertSame([], $skeleton->getPaymentRows($noInitial), 'no initial state');

        $customer = $config;
        unset($customer['hyperion']['guestQuote']);
        $customer['customerData'] = ['id' => 5, 'email' => 'roni_cost@example.com'];
        $customer['hyperion']['initial']['quoteAddresses'] = [
            'shipping' => ['street' => ['Corso Buenos Aires 1']],
            'billing' => ['street' => ['6146 Honey Bluff Parkway']],
            'billingSameAsShipping' => false,
        ];
        self::assertNotSame([], $skeleton->getPaymentRows($customer), 'a customer with a billing address of its own');

        $customer['hyperion']['initial']['quoteAddresses']['billing'] = null;
        $customer['hyperion']['initial']['quoteAddresses']['billingSameAsShipping'] = true;
        self::assertSame([], $skeleton->getPaymentRows($customer), 'a billing that follows the shipping waits');
    }

    /**
     * The payment configuration of a guest quote with a billing address of
     * its own, whose shipping step offers in-store pickup with `$blocked`
     * as the blocked payment methods: collected in store, or shipped.
     *
     * @param mixed $blocked
     * @param bool $pickup
     * @return array<string, mixed>
     */
    private function pickupPaymentConfig(mixed $blocked, bool $pickup): array
    {
        $entry = $this->pickupEntry($pickup ? [] : ['value' => null]);
        $entry['options']['blockedPaymentMethods'] = $blocked;
        $method = $pickup ? self::PICKUP : ['carrier_code' => 'flatrate', 'method_code' => 'flatrate'];
        $config = $this->paymentConfig($this->firstPartyRenderers(), []);
        $config['selectedShippingMethod'] = $method;
        $config['customerData'] = [];
        $config['hyperion']['shippingExtensions'] = [$entry];
        $config['hyperion']['initial']['appliedShippingMethod'] = $method;
        $config['hyperion']['guestQuote'] = [
            'email' => 'guest@example.com',
            'billingAddress' => ['firstname' => 'Veronica', 'street' => ['6146 Honey Bluff Parkway']],
        ];
        return $config;
    }

    public function testTheShippingRowsFollowTheStoredRatesAndTheKindOfVisitor(): void
    {
        $rate = static fn (string $carrier, string $method, bool $available = true): array => [
            'carrier_code' => $carrier,
            'method_code' => $method,
            'available' => $available,
        ];
        $initial = static fn (array $rates): array => ['hyperion' => ['initial' => ['shippingMethods' => $rates]]];
        $guest = $this->skeleton([]);

        self::assertSame(['text'], $guest->getShippingRows([]), 'a guest without rates is asked for the address');
        self::assertSame(
            ['loading', 'loading'],
            $this->skeleton(['customerAddresses' => 1])->getShippingRows([]),
            'the rates of a saved address are on their way'
        );
        self::assertSame(['rate'], $guest->getShippingRows($initial([$rate('flatrate', 'flatrate')])));
        self::assertSame(
            ['heading', 'rate', 'rate', 'rate', 'rate'],
            $guest->getShippingRows($initial([
                $rate('ups', 'GND'),
                $rate('ups', '2DA'),
                $rate('flatrate', 'flatrate'),
                $rate('fedex', '', false),
            ])),
            'one subheading for the carrier with several usable methods'
        );
    }

    public function testWithoutShippingExtensionsNoKitIsDrawn(): void
    {
        $skeleton = $this->skeleton([]);

        self::assertSame([], $skeleton->getShippingKitRows([]));
        self::assertSame([], $skeleton->getShippingKitRows($this->kitConfig([])));
        self::assertSame([], $skeleton->getShippingKitRows(['hyperion' => ['shippingExtensions' => 'none']]));
    }

    public function testAnEntryOfAnotherSlotHasNoKitRow(): void
    {
        $config = $this->kitConfig([
            $this->noteEntry(['slot' => 'below-method']),
            $this->noteEntry(['id' => 'note_in_place_of_the_address', 'slot' => 'replaces-address']),
        ]);

        self::assertSame([], $this->skeleton([])->getShippingKitRows($config));
    }

    public function testAThirdPartyEntryUnderTheMethodsHasNoKitRow(): void
    {
        $config = $this->kitConfig([
            $this->noteEntry([
                'id' => 'vendor_gift_note',
                'kit' => null,
                'tag' => 'vendor-gift-note',
                'moduleUrl' => 'https://store.test/static/Vendor_Gift/js/note.js',
            ]),
            $this->noteEntry(['id' => 'lockers', 'kit' => 'pickup-points']),
        ]);

        self::assertSame([], $this->skeleton([])->getShippingKitRows($config));
    }

    public function testTheCourierNoteWithItsDefaultOptions(): void
    {
        self::assertSame(
            [['id' => 'hyperion_delivery_note', 'kit' => 'delivery-note', 'label' => '', 'leaveSafe' => false]],
            $this->skeleton([])->getShippingKitRows($this->kitConfig([$this->noteEntry()]))
        );
    }

    /**
     * @param array<string, mixed> $options
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('noteOptionsProvider')]
    public function testTheCourierNoteCarriesItsLabelAndTheSafePlaceFlag(
        array $options,
        string $label,
        bool $leaveSafe
    ): void {
        $rows = $this->skeleton([])->getShippingKitRows($this->kitConfig([$this->noteEntry(['options' => $options])]));

        self::assertSame(
            [[
                'id' => 'hyperion_delivery_note',
                'kit' => 'delivery-note',
                'label' => $label,
                'leaveSafe' => $leaveSafe,
            ]],
            $rows
        );
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1: string, 2: bool}>
     */
    public static function noteOptionsProvider(): array
    {
        return [
            'a label and the flag on' => [
                ['label' => '  Delivery instructions ', 'leaveSafe' => true],
                'Delivery instructions',
                true,
            ],
            'the flag as a configuration number' => [['leaveSafe' => 1], '', true],
            'the flag as a configuration string' => [['leaveSafe' => '1'], '', true],
            'the flag off' => [['leaveSafe' => '0'], '', false],
            'a blank label keeps the kit label' => [['label' => '   ', 'leaveSafe' => false], '', false],
            'a label that is not text' => [['label' => 12], '', false],
        ];
    }

    public function testWithoutASelectedRateAKitWithAMatchIsNotDrawn(): void
    {
        $skeleton = $this->skeleton([]);
        $rows = fn (?array $applied): array => $skeleton->getShippingKitRows(
            $this->kitConfig([$this->noteEntry(), $this->dateEntry()], $applied)
        );

        self::assertSame([], $rows(null), 'no initial state');
        self::assertSame(
            [],
            $rows(['carrier_code' => 'ups', 'method_code' => 'GND']),
            'a quote method that is not among the stored rates is not selected'
        );
        self::assertSame(
            [],
            $rows(['carrier_code' => 'fedex', 'method_code' => 'ground']),
            'a rate the carrier cannot serve is not selected'
        );
    }

    public function testAnEntryWithoutAMatchIsDrawnForAnyRateAndWithoutOne(): void
    {
        $skeleton = $this->skeleton([]);
        $note = $this->noteEntry(['match' => null]);
        $date = $this->dateEntry(['match' => null, 'options' => ['days' => [
            ['date' => '2027-03-01', 'methods' => null],
            ['date' => '2027-03-02', 'methods' => ['flatrate_flatrate']],
        ]]]);

        $withoutRate = $skeleton->getShippingKitRows($this->kitConfig([$note, $date], null));
        self::assertSame(['delivery-date', 'delivery-note'], array_column($withoutRate, 'kit'));

        $flatOnly = $this->dateEntry(['match' => null, 'options' => ['days' => [
            ['date' => '2027-03-02', 'methods' => ['flatrate_flatrate']],
        ]]]);
        self::assertSame(
            [],
            $skeleton->getShippingKitRows($this->kitConfig([$flatOnly], null)),
            'the kit gets no method: only the days of every method'
        );
        self::assertSame(
            [],
            $skeleton->getShippingKitRows($this->kitConfig([$flatOnly])),
            'nor with a rate: an entry without a match is never given one'
        );
    }

    public function testTheStartingRateIsTheConfirmedMethodElseTheQuoteMethod(): void
    {
        $skeleton = $this->skeleton([]);
        // The time slots of the day the quote holds tell which method the record was built for.
        $date = $this->dateEntry([
            'options' => [
                'days' => [['date' => '2027-03-01', 'methods' => null]],
                'slots' => [
                    ['code' => 'flat', 'label' => 'Flat', 'weekdays' => null, 'methods' => ['flatrate_flatrate']],
                    ['code' => 'table_am', 'label' => 'Table AM', 'weekdays' => null, 'methods' => ['tablerate_bestway']],
                    ['code' => 'table_pm', 'label' => 'Table PM', 'weekdays' => null, 'methods' => ['tablerate_bestway']],
                ],
            ],
            'value' => ['information' => ['hyperion_delivery_date' => '2027-03-01', 'hyperion_delivery_slot' => null]],
        ]);
        $config = $this->kitConfig([$date]);
        $config['selectedShippingMethod'] = ['carrier_code' => 'tablerate', 'method_code' => 'bestway'];

        self::assertSame(['Flat'], $skeleton->getShippingKitRows($config)[0]['slots'], 'the confirmed method wins');
        unset($config['hyperion']['initial']['appliedShippingMethod']);
        self::assertSame(
            ['Table AM', 'Table PM'],
            $skeleton->getShippingKitRows($config)[0]['slots'],
            'the method core emits for the quote'
        );
    }

    public function testARateThePatternOfTheEntryRefusesHasNoKitRow(): void
    {
        $skeleton = $this->skeleton([]);
        $kits = fn (array $entries, string $carrier, string $method): array => array_column(
            $skeleton->getShippingKitRows(
                $this->kitConfig($entries, ['carrier_code' => $carrier, 'method_code' => $method])
            ),
            'kit'
        );
        $delivery = [$this->noteEntry(), $this->dateEntry()];
        $inStore = [$this->noteEntry(['match' => ['carrier' => 'instore', 'method' => null]])];

        self::assertSame([], $kits($delivery, 'instore', 'counter'), 'the pattern refuses the in-store carrier');
        self::assertSame(
            ['delivery-date', 'delivery-note'],
            $kits($delivery, 'instorefront', 'courier'),
            'the pattern matches the whole carrier code'
        );
        self::assertSame(['delivery-note'], $kits($inStore, 'instore', 'counter'), 'an exact carrier code');
        self::assertSame(
            [],
            $kits($inStore, 'instore', 'pickup'),
            'the in-store pickup rate is not part of the rate list the application starts with'
        );
    }

    public function testAVirtualQuoteHasNoKitRow(): void
    {
        $skeleton = $this->skeleton(['quote' => $this->quote(['virtual' => true])]);

        self::assertSame(
            [],
            $skeleton->getShippingKitRows($this->kitConfig([$this->noteEntry(['match' => null]), $this->dateEntry()]))
        );
    }

    public function testARequiredDateWithThreeDaysForTheRate(): void
    {
        self::assertSame(
            [[
                'id' => 'hyperion_delivery_date',
                'kit' => 'delivery-date',
                'slots' => [],
                'slotPicker' => 'radios',
            ]],
            $this->skeleton([])->getShippingKitRows($this->kitConfig([$this->dateEntry()]))
        );
    }

    public function testTheDayFieldIsTheSameRecordWhateverTheNumberOfDaysAndARequiredDate(): void
    {
        $days = [];
        for ($day = 1; $day <= 15; $day++) {
            $days[] = ['date' => sprintf('2027-03-%02d', $day), 'methods' => null];
        }
        $skeleton = $this->skeleton([]);
        $expected = [['id' => 'hyperion_delivery_date', 'kit' => 'delivery-date', 'slots' => [], 'slotPicker' => 'radios']];

        self::assertSame($expected, $skeleton->getShippingKitRows(
            $this->kitConfig([$this->dateEntry(['options' => ['days' => $days]])])
        ));
        self::assertSame($expected, $skeleton->getShippingKitRows(
            $this->kitConfig([$this->dateEntry(['options' => ['days' => array_slice($days, 0, 2), 'required' => false]])])
        ));
    }

    public function testMoreTimeSlotsThanTheRadioListHoldsGiveTheSelect(): void
    {
        $slots = [];
        for ($slot = 1; $slot <= CheckoutSkeleton::DELIVERY_SLOT_RADIO_LIMIT + 1; $slot++) {
            $slots[] = ['code' => 'slot' . $slot, 'label' => 'Slot ' . $slot, 'weekdays' => null, 'methods' => null];
        }
        $entry = static fn (array $offered): array => [
            'options' => ['days' => [['date' => '2027-03-02', 'methods' => null]], 'slots' => $offered],
            'value' => ['information' => ['hyperion_delivery_date' => '2027-03-02', 'hyperion_delivery_slot' => null]],
        ];
        $skeleton = $this->skeleton([]);

        $many = $skeleton->getShippingKitRows($this->kitConfig([$this->dateEntry($entry($slots))]));
        self::assertCount(CheckoutSkeleton::DELIVERY_SLOT_RADIO_LIMIT + 1, $many[0]['slots']);
        self::assertSame('select', $many[0]['slotPicker']);

        $few = $skeleton->getShippingKitRows(
            $this->kitConfig([$this->dateEntry($entry(array_slice($slots, 0, CheckoutSkeleton::DELIVERY_SLOT_RADIO_LIMIT)))])
        );
        self::assertCount(CheckoutSkeleton::DELIVERY_SLOT_RADIO_LIMIT, $few[0]['slots']);
        self::assertSame('radios', $few[0]['slotPicker']);
    }

    public function testDaysOfferedOnlyForAnotherMethodGiveNoDateRow(): void
    {
        $options = ['required' => true, 'days' => [
            ['date' => '2027-03-01', 'methods' => ['tablerate_bestway']],
            ['date' => '2027-03-02', 'methods' => []],
        ]];

        self::assertSame(
            [],
            $this->skeleton([])->getShippingKitRows($this->kitConfig([$this->dateEntry(['options' => $options])]))
        );
    }

    /**
     * @param string|null $date
     * @param string[] $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('restoredDateProvider')]
    public function testTheSlotGroupFollowsTheRestoredDate(?string $date, array $expected): void
    {
        $value = $date === null ? null : ['information' => [
            'hyperion_delivery_date' => $date,
            'hyperion_delivery_slot' => 'morning',
        ]];
        $rows = $this->skeleton([])->getShippingKitRows($this->kitConfig([$this->dateEntry(['value' => $value])]));

        self::assertSame($expected, $rows[0]['slots']);
    }

    /**
     * @return array<string, array{0: string|null, 1: string[]}>
     */
    public static function restoredDateProvider(): array
    {
        return [
            'a Monday' => ['2027-03-01', ['Morning', 'Afternoon', 'express']],
            'a Sunday, named 7 or 0' => ['2027-03-07', ['Afternoon', 'Weekend', 'Sunday brunch', 'express']],
            'no restored date' => [null, []],
            'a day the rate does not offer' => ['2027-03-02', []],
            'a day the options do not list' => ['2027-03-04', []],
            'a date that does not exist' => ['2027-02-30', []],
        ];
    }

    public function testARestoredDateWithoutASlotOfItsWeekdayHasNoSlotGroup(): void
    {
        $options = $this->dateOptions();
        $options['slots'] = [
            ['code' => 'saturday', 'label' => 'Saturday morning', 'weekdays' => [6], 'methods' => null],
            ['code' => 'other', 'label' => 'Other method', 'weekdays' => null, 'methods' => ['tablerate_bestway']],
        ];
        $value = ['information' => ['hyperion_delivery_date' => '2027-03-01']];
        $rows = $this->skeleton([])->getShippingKitRows(
            $this->kitConfig([$this->dateEntry(['options' => $options, 'value' => $value])])
        );

        self::assertSame([], $rows[0]['slots'], 'one slot is for Saturdays, the other for another method');
    }

    public function testKitsFollowTheSortOrderOfTheirEntries(): void
    {
        $skeleton = $this->skeleton([]);
        $rows = $skeleton->getShippingKitRows($this->kitConfig([
            $this->noteEntry(['sortOrder' => 20]),
            $this->dateEntry(['sortOrder' => 10]),
            $this->noteEntry(['id' => 'second_note', 'sortOrder' => '20']),
            $this->noteEntry(['id' => 'first_note', 'sortOrder' => 'soon']),
        ]));

        self::assertSame(
            ['first_note', 'hyperion_delivery_date', 'hyperion_delivery_note', 'second_note'],
            array_column($rows, 'id'),
            'lowest first, list order on a tie, a value that is not a number counts as 0'
        );
    }

    public function testMalformedEntriesAreSkippedWithoutALogLine(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method(self::anything());
        $broken = [
            'not an entry',
            $this->noteEntry(['id' => '']),
            $this->noteEntry(['id' => 7]),
            $this->noteEntry(['match' => 'flatrate']),
            $this->noteEntry(['match' => ['carrier' => ['flatrate']]]),
            $this->noteEntry(['options' => 'leaveSafe']),
            $this->dateEntry(['options' => ['days' => ['date' => '2027-03-01']]]),
            $this->dateEntry(['options' => ['days' => [['date' => '1 March 2027'], ['date' => '0099-03-01'], 'x']]]),
        ];
        $options = ['days' => [['date' => '2027-03-01']], 'slots' => [
            'not a slot',
            ['code' => '', 'label' => 'No code'],
            ['code' => 'any', 'label' => '', 'weekdays' => ['x', 1.5], 'methods' => 'flatrate_flatrate'],
        ]];
        $kept = [
            $this->dateEntry([
                'options' => $options,
                'value' => ['information' => ['hyperion_delivery_date' => '2027-03-01']],
            ]),
            $this->dateEntry(['id' => 'date_with_an_odd_value', 'options' => $options, 'value' => 'not a value']),
        ];
        $rows = $this->skeleton([], $logger)->getShippingKitRows($this->kitConfig(array_merge($broken, $kept)));

        $row = static fn (string $id, array $slots): array => [
            'id' => $id,
            'kit' => 'delivery-date',
            'slots' => $slots,
            'slotPicker' => 'radios',
        ];
        self::assertSame(
            [$row('hyperion_delivery_date', ['any']), $row('date_with_an_odd_value', [])],
            $rows,
            'a slot list without a whole weekday and a methods value that is not a list fit every day and method'
        );
    }

    public function testThePickupRateIsNotARowOfTheMethodList(): void
    {
        $rate = static fn (string $carrier, string $method): array => [
            'carrier_code' => $carrier,
            'method_code' => $method,
            'available' => true,
        ];
        $initial = static fn (array $rates): array => ['hyperion' => ['initial' => ['shippingMethods' => $rates]]];
        $guest = $this->skeleton([]);

        self::assertSame(
            ['rate'],
            $guest->getShippingRows($initial([$rate('flatrate', 'flatrate'), $rate('instore', 'pickup')]))
        );
        self::assertSame(
            ['rate', 'rate'],
            $guest->getShippingRows($initial([
                $rate('instore', 'counter'),
                $rate('instore', 'pickup'),
                $rate('flatrate', 'flatrate'),
            ])),
            'the pickup rate does not make its carrier a carrier of several methods'
        );
        self::assertSame(
            ['text'],
            $guest->getShippingRows($initial([$rate('instore', 'pickup')])),
            'a list that only holds the pickup rate is no list'
        );
        self::assertSame(
            ['loading', 'loading'],
            $this->skeleton(['customerAddresses' => 1])->getShippingRows($initial([$rate('instore', 'pickup')]))
        );
    }

    public function testWithoutAStorePickupEntryThePageHasNoDeliveryModeControl(): void
    {
        $skeleton = $this->skeleton([]);

        self::assertNull($skeleton->getDeliveryMode([]));
        self::assertNull($skeleton->getDeliveryMode($this->kitConfig([$this->noteEntry(), $this->dateEntry()])));
        self::assertNull($skeleton->getDeliveryMode(['hyperion' => ['shippingExtensions' => 'none']]));
        self::assertNull($skeleton->getPickupPanelRow($this->kitConfig([$this->noteEntry()], self::PICKUP)));
    }

    /**
     * @param mixed $available
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('unavailablePickupProvider')]
    public function testAStorePickupEntryThatCannotServeTheCartGivesNoControl(mixed $available): void
    {
        $entry = $this->pickupEntry(['value' => null]);
        $entry['options']['available'] = $available;
        if ($available === 'absent') {
            unset($entry['options']['available']);
        }

        self::assertNull($this->skeleton([])->getDeliveryMode($this->kitConfig([$entry])));
    }

    /**
     * @return array<string, array{mixed}>
     */
    public static function unavailablePickupProvider(): array
    {
        return [
            'not available' => [false],
            'no availability flag' => ['absent'],
            'a flag that is not a boolean' => ['1'],
        ];
    }

    public function testAVirtualQuoteHasNoDeliveryMode(): void
    {
        $skeleton = $this->skeleton(['quote' => $this->quote(['virtual' => true])]);
        $config = $this->kitConfig([$this->pickupEntry()], self::PICKUP);

        self::assertNull($skeleton->getDeliveryMode($config));
        self::assertNull($skeleton->getPickupPanelRow($config));
    }

    public function testAnAvailableStorePickupStartsAQuoteThatShipsInShipMode(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $this->kitConfig([$this->noteEntry(), $this->pickupEntry(['value' => null])]);

        self::assertSame('ship', $skeleton->getDeliveryMode($config));
        self::assertNull($skeleton->getPickupPanelRow($config));
        self::assertSame(
            'ship',
            $skeleton->getDeliveryMode($this->kitConfig([$this->pickupEntry(['value' => null])], null)),
            'a quote without a method'
        );
    }

    public function testAPickupQuoteWithItsStoreStartsInPickupMode(): void
    {
        self::assertSame(
            'pickup',
            $this->skeleton([])->getDeliveryMode($this->kitConfig([$this->pickupEntry()], self::PICKUP))
        );
    }

    public function testAPickupQuoteKeepsItsModeWhenTheStoreCanNoLongerServeTheCart(): void
    {
        $entry = $this->pickupEntry();
        $entry['options']['available'] = false;

        self::assertSame('pickup', $this->skeleton([])->getDeliveryMode($this->kitConfig([$entry], self::PICKUP)));
    }

    public function testThePickupMethodWithoutAStoreStartsInShipMode(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $this->kitConfig([$this->pickupEntry(['value' => null])], self::PICKUP);

        self::assertSame('ship', $skeleton->getDeliveryMode($config));
        self::assertNull($skeleton->getPickupPanelRow($config));
    }

    public function testOnlyTheMethodOfTheQuoteDecidesThePickupStart(): void
    {
        $config = $this->kitConfig([$this->pickupEntry()], self::PICKUP);
        $config['selectedShippingMethod'] = ['carrier_code' => 'flatrate', 'method_code' => 'flatrate'];

        self::assertSame('ship', $this->skeleton([])->getDeliveryMode($config));
    }

    public function testThePickupPanelOfACollectorWithTheStoreCard(): void
    {
        self::assertSame(
            [
                'id' => 'hyperion_store_pickup',
                'kit' => 'store-pickup',
                'contact' => true,
                'card' => ['Milano Centro', 'Corso Buenos Aires 1, 20124 Milano'],
                'phone' => '+39 02 1234567',
                'description' => false,
                'map' => false,
                'directions' => false,
            ],
            $this->skeleton([])->getPickupPanelRow($this->kitConfig([$this->pickupEntry()], self::PICKUP))
        );
    }

    public function testThePickupPanelInStoreNameModeHasNoCollectorFields(): void
    {
        $entry = $this->pickupEntry();
        $entry['options']['nameOnAddress'] = 'store';

        $row = $this->skeleton([])->getPickupPanelRow($this->kitConfig([$entry], self::PICKUP));

        self::assertFalse($row['contact'] ?? null);
    }

    /**
     * @param mixed $description
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('descriptionProvider')]
    public function testTheDetailsOfTheStoreNeedADescription(mixed $description, bool $expected): void
    {
        $config = $this->kitConfig([$this->pickupEntry([], ['description' => $description])], self::PICKUP);

        self::assertSame($expected, $this->skeleton([])->getPickupPanelRow($config)['description'] ?? null);
    }

    /**
     * @return array<string, array{mixed, bool}>
     */
    public static function descriptionProvider(): array
    {
        return [
            'a description' => ['<p>Open every day from 9 to 19.</p>', true],
            'no description' => [null, false],
            'a blank description' => [" \n ", false],
            'a description that is not a text' => [['html' => '<p>x</p>'], false],
        ];
    }

    /**
     * @param mixed $map
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('mapProvider')]
    public function testTheMapButtonNeedsTheModuleOfAMapAdapter(mixed $map, bool $expected): void
    {
        $entry = $this->pickupEntry();
        $entry['options']['map'] = $map;

        $row = $this->skeleton([])->getPickupPanelRow($this->kitConfig([$entry], self::PICKUP));

        self::assertSame($expected, $row['map'] ?? null);
    }

    /**
     * @return array<string, array{mixed, bool}>
     */
    public static function mapProvider(): array
    {
        $adapter = ['adapter' => 'leaflet', 'moduleUrl' => 'https://store.test/static/map.js', 'options' => []];
        return [
            'a map adapter' => [$adapter, true],
            'an adapter without its module' => [['moduleUrl' => null] + $adapter, false],
            'an adapter with a blank module' => [['moduleUrl' => '  '] + $adapter, false],
            'no map' => [null, false],
        ];
    }

    /**
     * @param mixed $template
     * @param array<string, mixed> $location
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('directionsProvider')]
    public function testTheDirectionsLinkNeedsAWebAddressAndTheCoordinates(
        mixed $template,
        array $location,
        bool $expected
    ): void {
        $entry = $this->pickupEntry([], $location);
        $entry['options']['directionsUrl'] = $template;

        $row = $this->skeleton([])->getPickupPanelRow($this->kitConfig([$entry], self::PICKUP));

        self::assertSame($expected, $row['directions'] ?? null);
    }

    /**
     * @return array<string, array{mixed, array<string, mixed>, bool}>
     */
    public static function directionsProvider(): array
    {
        $maps = 'https://maps.example.test/dir/?destination={lat},{lng}';
        return [
            'a web address' => [$maps, [], true],
            'a relative address' => ['/directions?to={lat},{lng}', [], true],
            'coordinates given as text' => [$maps, ['latitude' => '45.46', 'longitude' => '9.19'], true],
            'no address' => [null, [], false],
            'a blank address' => [' ', [], false],
            'an address of another scheme' => ['javascript:go({lat},{lng})', [], false],
            'no latitude' => [$maps, ['latitude' => null], false],
            'a longitude that is not a number' => [$maps, ['longitude' => 'east'], false],
        ];
    }

    /**
     * @param array<string, mixed> $location
     * @param string[] $card
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('cardProvider')]
    public function testTheCardPrintsTheLinesTheStoreHas(
        array $location,
        string $unit,
        array $card,
        string $phone
    ): void {
        $entry = $this->pickupEntry([], $location);
        $entry['options']['distanceUnit'] = $unit;

        $row = $this->skeleton([])->getPickupPanelRow($this->kitConfig([$entry], self::PICKUP));

        self::assertSame($card, $row['card'] ?? null);
        self::assertSame($phone, $row['phone'] ?? null);
    }

    /**
     * @return array<string, array{array<string, mixed>, string, string[], string}>
     */
    public static function cardProvider(): array
    {
        $distance = static fn (mixed $km): array => ['extension_attributes' => ['hyperion_distance_km' => $km]];
        $store = ['Milano Centro', 'Corso Buenos Aires 1, 20124 Milano'];
        $phone = '+39 02 1234567';
        return [
            'no street' => [['street' => '  '], 'km', ['Milano Centro', '20124 Milano'], $phone],
            'no postcode and no city' => [
                ['postcode' => '', 'city' => ''],
                'km',
                ['Milano Centro', 'Corso Buenos Aires 1'],
                $phone,
            ],
            'no address and no phone' => [
                ['street' => '', 'postcode' => '', 'city' => '', 'phone' => ' '],
                'km',
                ['Milano Centro'],
                '',
            ],
            'a name and a phone with spaces around' => [
                ['name' => '  Milano Centro ', 'phone' => ' 02 1 '],
                'km',
                $store,
                '02 1',
            ],
            'meters' => [$distance(0.853), 'km', [...$store, '850 m'], $phone],
            'kilometers with a decimal' => [$distance(1.24), 'km', [...$store, '1.2 km'], $phone],
            'kilometers' => [$distance('12.6'), 'km', [...$store, '13 km'], $phone],
            'thousands of kilometers' => [$distance(1234.4), 'km', [...$store, '1,234 km'], $phone],
            'feet' => [$distance(0.1), 'mi', [...$store, '330 ft'], $phone],
            'miles' => [$distance(4), 'mi', [...$store, '2.5 mi'], $phone],
            'a distance that is not a number' => [$distance('near'), 'km', $store, $phone],
            'a negative distance' => [$distance(-2), 'km', $store, $phone],
        ];
    }

    public function testAPickupValueWithoutAStoreRecordHasNoPanelAndNoLogLine(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method(self::anything());
        $skeleton = $this->skeleton([], $logger);
        $values = [
            'a text' => 'not a value',
            'a list' => [1, 2],
            'no state' => ['address' => ['pickup_location_code' => 'milano_centro']],
            'a state that is not a record' => ['state' => 'milano_centro'],
            'a location without a name' => ['state' => ['location' => ['pickup_location_code' => 'x', 'name' => ' ']]],
            'a location without a code' => ['state' => ['location' => ['name' => 'Milano Centro']]],
        ];
        foreach ($values as $case => $value) {
            $config = $this->kitConfig([$this->pickupEntry(['value' => $value])], self::PICKUP);

            self::assertSame('pickup', $skeleton->getDeliveryMode($config), $case);
            self::assertNull($skeleton->getPickupPanelRow($config), $case);
        }
        $entry = $this->pickupEntry(['id' => '']);
        self::assertNull(
            $skeleton->getPickupPanelRow($this->kitConfig([$entry], self::PICKUP)),
            'an entry without an id'
        );
    }

    public function testTheFirstStorePickupEntryOfTheListIsTheOneDrawn(): void
    {
        $config = $this->kitConfig(
            [$this->pickupEntry(['sortOrder' => 90]), $this->pickupEntry(['id' => 'second_pickup', 'sortOrder' => 1])],
            self::PICKUP
        );

        self::assertSame('hyperion_store_pickup', $this->skeleton([])->getPickupPanelRow($config)['id'] ?? null);
    }

    public function testAQuoteThatShipsToAPointPutInPlaceOfTheTypedAddressStartsOnItsCard(): void
    {
        self::assertSame(
            [
                'id' => 'vendor_locker_kit',
                'lines' => [
                    'Hunt Four',
                    'Lamar Boulevard Pickup Shop',
                    '1000 N Lamar Blvd, Unit 2',
                    'Austin, Texas, 78703',
                    'United States',
                    '5125550100',
                ],
                'separateBilling' => true,
            ],
            $this->skeleton([])->getReplacedAddressCard($this->replacedConfig([$this->lockerEntry()]))
        );
    }

    public function testTheCardWritesTheAddressLikeTheAddressCard(): void
    {
        $config = $this->replacedConfig([$this->lockerEntry(['options' => ['overrideAddress' => true]])], [
            'prefix' => 'Dr.',
            'middlename' => ' J ',
            'company' => '  ',
            'street' => '1000 N Lamar Blvd',
            'region' => 'Texas',
            'region_id' => '0',
            'telephone' => null,
            'country_id' => 'IT',
        ]);
        unset($config['directoryData']);

        self::assertSame(
            ['lines' => ['Dr. Hunt J Four', '1000 N Lamar Blvd', 'Austin, 78703', 'IT'], 'separateBilling' => false],
            array_slice($this->skeleton([])->getReplacedAddressCard($config) ?? [], 1)
        );
    }

    public function testACustomerQuoteAddressOfTheAddressBookStartsOnTheForm(): void
    {
        $skeleton = $this->skeleton(['customerAddresses' => 1]);
        $typed = $this->replacedConfig([$this->lockerEntry()], ['customer_address_id' => null], true);
        $none = $this->replacedConfig([$this->lockerEntry()], ['customer_address_id' => '0'], true);
        $saved = $this->replacedConfig([$this->lockerEntry()], ['customer_address_id' => 4], true);

        self::assertSame('Hunt Four', $skeleton->getReplacedAddressCard($typed)['lines'][0] ?? null);
        self::assertSame('Hunt Four', $skeleton->getReplacedAddressCard($none)['lines'][0] ?? null);
        self::assertNull($skeleton->getReplacedAddressCard($saved));
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1?: array<string, mixed>|null}>
     */
    public static function startsOnTheFormProvider(): array
    {
        $point = ['state' => ['point' => ['id' => 'HK-102', 'address' => ['country_id' => ' ']]]];
        return [
            'the kit does not replace the address' => [['options' => ['overrideAddress' => false]]],
            'an option that is not a boolean' => [['options' => ['overrideAddress' => 'true']]],
            'another kit' => [['kit' => 'delivery-note']],
            'a hosted element of its own' => [['kit' => null, 'tag' => 'vendor-locker', 'moduleUrl' => '/locker.js']],
            'an entry for another rate' => [['match' => ['carrier' => 'tablerate', 'method' => null]]],
            'an entry without a match' => [['match' => null]],
            'a value that restores the point by its id only' => [['value' => ['address' => ['locker' => 'HK-102']]]],
            'a restored point without a country' => [['value' => $point]],
            'a quote without a shipping address' => [[], null],
        ];
    }

    /**
     * @param array<string, mixed> $entry
     * @param array<string, mixed>|null $address
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('startsOnTheFormProvider')]
    public function testAQuoteStartsOnTheFormWhenTheRuleDoesNotHold(array $entry, ?array $address = []): void
    {
        $config = $this->replacedConfig([$this->lockerEntry($entry)], $address ?? []);
        if ($address === null) {
            $config['hyperion']['guestQuote']['shippingAddress'] = null;
        }

        self::assertNull($this->skeleton([])->getReplacedAddressCard($config));
    }

    public function testAVirtualQuoteOrAPickupStartHasNoReplacedAddress(): void
    {
        $virtual = $this->skeleton(['quote' => $this->quote(['virtual' => true])]);
        $pickup = $this->replacedConfig(
            [$this->pickupEntry(), $this->lockerEntry(['match' => ['carrier' => '*', 'method' => null]])]
        );
        $pickup['hyperion']['initial']['appliedShippingMethod'] = self::PICKUP;
        $pickup['selectedShippingMethod'] = self::PICKUP;

        self::assertNull($virtual->getReplacedAddressCard($this->replacedConfig([$this->lockerEntry()])));
        self::assertSame(CheckoutSkeleton::DELIVERY_MODE_PICKUP, $this->skeleton([])->getDeliveryMode($pickup));
        self::assertNull($this->skeleton([])->getReplacedAddressCard($pickup));
    }

    public function testTheFirstPickupPointsEntryInTheOrderOfTheHostIsTheOneUsed(): void
    {
        $config = $this->replacedConfig([
            $this->lockerEntry(['id' => 'vendor_later', 'sortOrder' => 20, 'options' => ['overrideAddress' => true]]),
            $this->lockerEntry(['id' => 'vendor_first', 'sortOrder' => 5]),
        ]);

        self::assertSame('vendor_first', $this->skeleton([])->getReplacedAddressCard($config)['id'] ?? null);
    }

    public function testAPickupStartDrawsNoKitUnderTheMethods(): void
    {
        $skeleton = $this->skeleton([]);
        $config = $this->kitConfig(
            [$this->pickupEntry(), $this->noteEntry(), $this->dateEntry(['options' => ['required' => true, 'days' => [
                ['date' => '2027-03-01', 'methods' => null],
            ]]])],
            self::PICKUP
        );

        self::assertSame([], $skeleton->getShippingKitRows($config), 'the first-party kits skip the pickup rate');
        $config['hyperion']['shippingExtensions'][] = $this->noteEntry(['id' => 'every_rate', 'match' => null]);
        self::assertSame([], $skeleton->getShippingKitRows($config), 'no method list, nothing under it');
    }

    public function testAHeldDeliveryDateOfTheStartingRateHasASummaryLine(): void
    {
        $config = $this->kitConfig([
            $this->dateEntry(['value' => self::HELD_DATE]),
            $this->noteEntry(['value' => ['information' => ['hyperion_courier_note' => 'Ring twice']]]),
        ]);

        self::assertSame(1, $this->skeleton([])->getShippingSummaryLineCount($config));
    }

    public function testAnEntryWithoutASummaryHasNoSummaryLine(): void
    {
        $config = $this->kitConfig([
            $this->noteEntry(['value' => ['information' => ['hyperion_courier_note' => 'Ring twice']]]),
            $this->dateEntry(['value' => null]),
        ]);

        self::assertSame(0, $this->skeleton([])->getShippingSummaryLineCount($config));
    }

    public function testAnEntryTheStartingRateDoesNotFitHasNoSummaryLine(): void
    {
        $skeleton = $this->skeleton([]);
        $held = $this->dateEntry(['value' => self::HELD_DATE, 'match' => ['carrier' => 'tablerate']]);

        self::assertSame(0, $skeleton->getShippingSummaryLineCount($this->kitConfig([$held])));
        self::assertSame(
            0,
            $skeleton->getShippingSummaryLineCount(
                $this->kitConfig([$this->dateEntry(['value' => self::HELD_DATE])], null)
            ),
            'no starting rate'
        );
        self::assertSame(
            1,
            $skeleton->getShippingSummaryLineCount(
                $this->kitConfig([$held], ['carrier_code' => 'tablerate', 'method_code' => 'bestway'])
            )
        );
    }

    public function testAPickupQuoteCountsTheSummaryLineOfTheStoreOnly(): void
    {
        $config = $this->kitConfig(
            [$this->pickupEntry(), $this->dateEntry(['value' => self::HELD_DATE])],
            self::PICKUP
        );

        self::assertSame(1, $this->skeleton([])->getShippingSummaryLineCount($config));
    }

    public function testEveryActiveEntryWithASummaryHasItsLine(): void
    {
        $locker = $this->noteEntry([
            'id' => 'vendor_locker',
            'kit' => null,
            'tag' => 'vendor-locker-picker',
            'slot' => 'below-method',
            'match' => ['carrier' => 'flatrate', 'method' => '/flat\w+/'],
            'value' => ['summary' => ['label' => '', 'lines' => ['Congress Avenue Locker']]],
        ]);
        $config = $this->kitConfig([$this->dateEntry(['value' => self::HELD_DATE]), $locker]);

        self::assertSame(2, $this->skeleton([])->getShippingSummaryLineCount($config));
    }

    public function testAVirtualQuoteHasNoSummaryLine(): void
    {
        $skeleton = $this->skeleton(['quote' => $this->quote(['virtual' => true])]);

        self::assertSame(
            0,
            $skeleton->getShippingSummaryLineCount($this->kitConfig([$this->dateEntry(['value' => self::HELD_DATE])]))
        );
    }

    public function testAMalformedSummaryOrEntryHasNoSummaryLine(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method(self::anything());
        $summaries = [
            'no summary' => ['information' => []],
            'a summary that is a text' => ['summary' => 'Delivery date'],
            'a summary that is a list' => ['summary' => ['Delivery date']],
            'a blank label and no lines' => ['summary' => ['label' => " \t", 'lines' => []]],
            'lines that are not texts' => ['summary' => ['lines' => [1, null, ['x'], "\u{00A0}"]]],
            'lines that are not a list' => ['summary' => ['label' => null, 'lines' => 'Tuesday']],
            'control characters only' => ['summary' => ['label' => "\u{0007}"]],
            'a value that is a text' => 'Delivery date',
        ];
        $entries = [];
        foreach ($summaries as $case => $value) {
            $entries[] = $this->dateEntry(['id' => 'date_' . count($entries), 'value' => $value]);
        }
        $entries[] = $this->dateEntry(['id' => '', 'value' => self::HELD_DATE]);
        $entries[] = $this->dateEntry(['id' => 'odd_match', 'match' => ['carrier' => 5], 'value' => self::HELD_DATE]);
        $entries[] = 'not an entry';

        self::assertSame(0, $this->skeleton([], $logger)->getShippingSummaryLineCount($this->kitConfig($entries)));
        self::assertSame(0, $this->skeleton([], $logger)->getShippingSummaryLineCount([]));
        self::assertSame(
            0,
            $this->skeleton([], $logger)->getShippingSummaryLineCount(['hyperion' => ['shippingExtensions' => 'none']])
        );
    }

    public function testAnEntryWithoutAMatchHasItsSummaryLineForEveryRate(): void
    {
        $everywhere = $this->noteEntry(['id' => 'vendor_gift', 'match' => null, 'value' => self::HELD_DATE]);

        self::assertSame(1, $this->skeleton([])->getShippingSummaryLineCount($this->kitConfig([$everywhere])));
        self::assertSame(1, $this->skeleton([])->getShippingSummaryLineCount($this->kitConfig([$everywhere], null)));
    }

    /**
     * A pickup points kit entry that puts the chosen point in place of the
     * typed address, for the flat rate, with `$override` applied.
     *
     * @param array<string, mixed> $override
     * @return array<string, mixed>
     */
    private function lockerEntry(array $override = []): array
    {
        return array_merge([
            'id' => 'vendor_locker_kit',
            'match' => ['carrier' => 'flatrate', 'method' => 'flatrate'],
            'slot' => 'below-method',
            'tag' => null,
            'moduleUrl' => null,
            'kit' => 'pickup-points',
            'apiVersion' => '1',
            'required' => true,
            'sortOrder' => 10,
            'options' => ['overrideAddress' => true, 'separateBilling' => true],
            'phrases' => [],
            'value' => [
                'address' => ['locker' => 'HK-102'],
                'state' => ['point' => [
                    'id' => 'HK-102',
                    'address' => ['street' => ['1000 N Lamar Blvd'], 'city' => 'Austin', 'country_id' => 'US'],
                ]],
            ],
        ], $override);
    }

    /**
     * The configuration of a quote that ships to a point: the kit entries, the
     * point's address on the quote (a guest's, or a customer's with `$customer`)
     * with `$address` applied, and the country names.
     *
     * @param array<int, array<string, mixed>> $entries
     * @param array<string, mixed> $address
     * @param bool $customer
     * @return array<string, mixed>
     */
    private function replacedConfig(array $entries, array $address = [], bool $customer = false): array
    {
        $shipping = array_merge([
            'firstname' => 'Hunt',
            'lastname' => 'Four',
            'company' => 'Lamar Boulevard Pickup Shop',
            'street' => ['1000 N Lamar Blvd', ' Unit 2 '],
            'city' => 'Austin',
            'region' => 'Texas',
            'region_id' => '57',
            'postcode' => '78703',
            'country_id' => 'US',
            'telephone' => 5125550100,
        ], $address);
        $config = $this->kitConfig($entries);
        $config['directoryData'] = ['US' => ['name' => 'United States']];
        if ($customer) {
            $config['customerData'] = ['id' => '5'];
            $config['hyperion']['initial']['quoteAddresses'] = ['shipping' => $shipping, 'billing' => null];
        } else {
            $config['hyperion']['guestQuote'] = ['email' => 'guest@example.com', 'shippingAddress' => $shipping];
        }
        return $config;
    }

    /**
     * The in-store pickup entry as the pickup module registers it, holding
     * the store `$location` overrides apply to, with `$override` applied.
     *
     * @param array<string, mixed> $override
     * @param array<string, mixed> $location
     * @return array<string, mixed>
     */
    private function pickupEntry(array $override = [], array $location = []): array
    {
        $record = array_merge([
            'pickup_location_code' => 'milano_centro',
            'name' => 'Milano Centro',
            'email' => null,
            'fax' => null,
            'contact_name' => null,
            'description' => null,
            'latitude' => 45.4642,
            'longitude' => 9.19,
            'country_id' => 'IT',
            'region_id' => null,
            'region' => 'Milano',
            'city' => 'Milano',
            'street' => 'Corso Buenos Aires 1',
            'postcode' => '20124',
            'phone' => '+39 02 1234567',
            'extension_attributes' => [],
        ], $location);
        return array_merge([
            'id' => 'hyperion_store_pickup',
            'match' => ['carrier' => 'instore', 'method' => 'pickup'],
            'slot' => 'replaces-address',
            'tag' => null,
            'moduleUrl' => null,
            'kit' => 'store-pickup',
            'apiVersion' => '1',
            'required' => true,
            'sortOrder' => 10,
            'options' => [
                'available' => true,
                'websiteCode' => 'base',
                'nameOnAddress' => 'collector',
                'distanceUnit' => 'km',
                'directionsUrl' => null,
                'map' => null,
                'skus' => [['sku' => '24-MB01', 'qty' => 1]],
            ],
            'phrases' => [],
            'value' => [
                'address' => ['pickup_location_code' => 'milano_centro'],
                'summary' => [
                    'label' => 'Pick up at',
                    'lines' => ['Milano Centro', 'Corso Buenos Aires 1', '20124 Milano'],
                ],
                'state' => [
                    'location' => $record,
                    'contact' => ['firstname' => 'Veronica', 'lastname' => 'Costello', 'telephone' => '555 0100'],
                ],
            ],
        ], $override);
    }

    /**
     * The checkout configuration with the shipping extensions and the stored
     * rates `flatrate_flatrate`, `tablerate_bestway`, `instore_counter`,
     * `instorefront_courier`, `instore_pickup` and an error row of `fedex`.
     *
     * @param array<int, mixed> $entries
     * @param array{carrier_code: string, method_code: string}|null $applied the confirmed method, null: no initial state
     * @return array<string, mixed>
     */
    private function kitConfig(
        array $entries,
        ?array $applied = ['carrier_code' => 'flatrate', 'method_code' => 'flatrate']
    ): array {
        $rate = static fn (string $carrier, string $method, bool $available = true): array => [
            'carrier_code' => $carrier,
            'method_code' => $method,
            'available' => $available,
        ];
        return [
            'hyperion' => [
                'shippingExtensions' => $entries,
                'initial' => $applied === null ? null : [
                    'shippingMethods' => [
                        $rate('flatrate', 'flatrate'),
                        $rate('tablerate', 'bestway'),
                        $rate('instore', 'counter'),
                        $rate('instorefront', 'courier'),
                        $rate('instore', 'pickup'),
                        $rate('fedex', 'ground', false),
                    ],
                    'appliedShippingMethod' => $applied,
                ],
            ],
            'selectedShippingMethod' => $applied,
        ];
    }

    /**
     * The `delivery-note` entry as the delivery module registers it, with `$override` applied.
     *
     * @param array<string, mixed> $override
     * @return array<string, mixed>
     */
    private function noteEntry(array $override = []): array
    {
        return array_merge([
            'id' => 'hyperion_delivery_note',
            'match' => ['carrier' => '/(?!instore$).*/', 'method' => null],
            'slot' => 'after-methods',
            'tag' => null,
            'moduleUrl' => null,
            'kit' => 'delivery-note',
            'apiVersion' => '1',
            'required' => false,
            'sortOrder' => 20,
            'options' => [],
            'phrases' => [],
            'value' => null,
        ], $override);
    }

    /**
     * The `delivery-date` entry as the delivery module registers it, with `$override` applied.
     *
     * @param array<string, mixed> $override
     * @return array<string, mixed>
     */
    private function dateEntry(array $override = []): array
    {
        return array_merge($this->noteEntry([
            'id' => 'hyperion_delivery_date',
            'kit' => 'delivery-date',
            'required' => true,
            'sortOrder' => 10,
            'options' => $this->dateOptions(),
        ]), $override);
    }

    /**
     * A required date: three days for `flatrate_flatrate` (one of every
     * method), one for another method only, and four time slots.
     *
     * @return array<string, mixed>
     */
    private function dateOptions(): array
    {
        return [
            'required' => true,
            'days' => [
                ['date' => '2027-03-07', 'methods' => ['flatrate_flatrate', 'tablerate_bestway']],
                ['date' => '2027-03-01', 'methods' => ['flatrate_flatrate']],
                ['date' => '2027-03-02', 'methods' => ['tablerate_bestway']],
                ['date' => '2027-03-03', 'methods' => null],
                ['date' => '2027-03-01', 'methods' => ['tablerate_bestway']],
            ],
            'slots' => [
                ['code' => 'morning', 'label' => 'Morning', 'weekdays' => [1, 2, 3, 4, 5], 'methods' => null],
                ['code' => 'afternoon', 'label' => 'Afternoon', 'weekdays' => null, 'methods' => ['flatrate_flatrate']],
                ['code' => 'weekend', 'label' => 'Weekend', 'weekdays' => ['6', 7], 'methods' => null],
                ['code' => 'brunch', 'label' => 'Sunday brunch', 'weekdays' => [0], 'methods' => null],
                ['code' => 'evening', 'label' => 'Evening', 'weekdays' => [], 'methods' => ['tablerate_bestway']],
                ['code' => 'express', 'label' => '', 'weekdays' => [], 'methods' => null],
            ],
        ];
    }

    public function testTheShippingPolicyLineNeedsTheSwitchAndAText(): void
    {
        $skeleton = $this->skeleton([]);
        $policy = static fn (bool $enabled, string $content): array => [
            'shippingPolicy' => ['isEnabled' => $enabled, 'shippingPolicyContent' => $content],
        ];

        self::assertTrue($skeleton->hasShippingPolicy($policy(true, '<p>Ships in two days.</p>')));
        self::assertFalse($skeleton->hasShippingPolicy($policy(false, 'Ships in two days.')));
        self::assertFalse($skeleton->hasShippingPolicy($policy(true, '<p> </p>')));
        self::assertFalse($skeleton->hasShippingPolicy([]));
    }

    public function testTheOptionalSectionsFollowTheStoreSwitches(): void
    {
        self::assertSame([], $this->skeleton([])->getOptionalSections());
        self::assertSame(
            ['gift-options', 'agreements'],
            $this->skeleton([
                'giftModule' => true,
                'flags' => ['sales/gift_options/allow_items' => true, 'checkout/options/enable_agreements' => true],
            ])->getOptionalSections()
        );
        $captcha = static fn (string $mode, string $forms): array => [
            'flags' => ['customer/captcha/enable' => true],
            'config' => ['customer/captcha/mode' => $mode, 'customer/captcha/forms' => $forms],
        ];
        self::assertSame(
            ['captcha'],
            $this->skeleton($captcha('always', 'user_create,sales_rule_coupon_request'))->getOptionalSections()
        );
        self::assertSame(
            [],
            $this->skeleton($captcha('after_fail', 'sales_rule_coupon_request'))->getOptionalSections(),
            'a CAPTCHA that only shows after refused attempts is loaded when it shows'
        );
        self::assertSame([], $this->skeleton($captcha('always', 'user_create'))->getOptionalSections());
        $afterFail = $captcha('after_fail', 'payment_processing_request');
        $afterFail['config']['customer/captcha/failed_attempts_login'] = '0';
        self::assertSame(['captcha'], $this->skeleton($afterFail)->getOptionalSections(), 'no attempt is allowed');
        $alwaysFor = $captcha('after_fail', 'payment_processing_request');
        $alwaysFor['flags']['customer/captcha/always_for/payment_processing_request'] = true;
        self::assertSame(['captcha'], $this->skeleton($alwaysFor)->getOptionalSections());
    }

    public function testTheRecaptchaClientIsAnOptionalSectionOfAStoreThatProtectsAnAction(): void
    {
        self::assertSame(['recaptcha'], $this->skeleton(['recaptcha' => true])->getOptionalSections());
        self::assertSame(
            ['agreements', 'recaptcha'],
            $this->skeleton([
                'recaptcha' => true,
                'flags' => ['checkout/options/enable_agreements' => true],
            ])->getOptionalSections()
        );
    }

    /**
     * @param array<string, mixed> $config
     * @param string[] $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('bodySectionProvider')]
    public function testTheSectionsOfTheConfigurationFollowWhatTheApplicationAwaitsBeforeTheMount(
        array $config,
        bool $virtual,
        array $expected
    ): void {
        $skeleton = $this->skeleton(['quote' => $this->quote(['virtual' => $virtual])]);
        self::assertSame($expected, $skeleton->getBodySections($config));
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1: bool, 2: string[]}>
     */
    public static function bodySectionProvider(): array
    {
        $offline = [
            'id' => 'offline',
            'method' => null,
            'pattern' => '^(checkmo|banktransfer|cashondelivery|free)$',
            'builtin' => 'offline',
            'sortOrder' => 10,
        ];
        $card = ['id' => 'braintree_card', 'method' => 'braintree', 'pattern' => null, 'builtin' => 'braintree-card'];
        $config = static fn (array $methods, string $total = '25.0000', array $extra = []): array => [
            'totalsData' => ['grand_total' => $total],
            'hyperion' => array_merge([
                'paymentRenderers' => [$offline, $card],
                'initial' => ['paymentMethods' => $methods],
            ], $extra),
        ];
        $checkmo = ['code' => 'checkmo', 'title' => 'Check'];
        $free = ['code' => 'free', 'title' => 'No Payment Information Required'];
        $braintree = ['code' => 'braintree', 'title' => 'Card'];
        return [
            'the only offered offline method is selected' => [$config([$checkmo]), false, ['payment-host']],
            'free at a zero total is selected' => [$config([$checkmo, $free], '0.0000'), false, ['payment-host']],
            'free above zero selects nothing' => [$config([$checkmo, $free]), false, []],
            'several methods select nothing' => [$config([$checkmo, $braintree]), false, []],
            'a gateway is never selected' => [$config([$braintree]), false, []],
            'a virtual quote has no initial state to select from' => [$config([$checkmo]), true, []],
            'without an initial state nothing is selected' => [['hyperion' => ['paymentRenderers' => [$offline]]], false, []],
            'a method no entry serves is not selected' => [
                ['hyperion' => ['paymentRenderers' => [$card], 'initial' => ['paymentMethods' => [$checkmo]]]],
                false,
                [],
            ],
            'the only row is selected next to a method without a renderer' => [
                $config([$checkmo, ['code' => 'unserved', 'title' => 'Unserved']]), false, ['payment-host'],
            ],
            'the only row is selected next to a withheld method' => [
                $config([$checkmo, $braintree], '25.0000', [
                    'paymentRenderers' => [$offline, ['withheld' => ['braintree']] + $card],
                ]),
                false,
                ['payment-host'],
            ],
            'the only row is selected next to a method marked as not presentable' => [
                ['payment' => ['braintree' => ['isVisible' => false]]] + $config([$checkmo, $braintree]),
                false,
                ['payment-host'],
            ],
            'the only row is selected next to a vault method without a stored token' => [
                ['vault' => ['braintree_cc_vault' => ['is_enabled' => true]]] + $config(
                    [$checkmo, ['code' => 'braintree_cc_vault', 'title' => 'Stored Cards']],
                    '25.0000',
                    ['paymentRenderers' => [$offline, ['method' => 'braintree_cc_vault', 'builtin' => 'braintree-vault']]]
                ),
                false,
                ['payment-host'],
            ],
            'a withheld offline method is not selected' => [
                $config([$checkmo], '25.0000', ['paymentRenderers' => [['withheld' => ['checkmo']] + $offline]]),
                false,
                [],
            ],
            'the diagnostic rows need the host' => [
                $config([$checkmo, $braintree], '25.0000', ['debug' => ['showUnsupportedPayments' => true]]),
                false,
                ['payment-host'],
            ],
            'declared address fields' => [
                $config([$checkmo, $braintree], '25.0000', ['addressFields' => [['code' => 'fiscal_code']]]),
                false,
                ['address-fields'],
            ],
            'no declared address field' => [$config([$checkmo, $braintree], '25.0000', ['addressFields' => []]), false, []],
        ];
    }

    public function testAnUnreadableRecaptchaSetupIsLoggedAndPreloadsNothing(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('hasRecaptcha'));

        self::assertSame([], $this->skeleton(['recaptcha' => null], $logger)->getOptionalSections());
    }

    public function testACustomerThatCannotBeLoadedCountsNoAddress(): void
    {
        $skeleton = $this->skeleton(['customerAddresses' => null]);

        self::assertSame(0, $skeleton->getSavedAddressCount());
    }

    public function testTheTotalsRowsFollowTheQuote(): void
    {
        self::assertSame(2, $this->skeleton(['quote' => $this->quote([])])->getTotalsRowCount());
        self::assertSame(
            4,
            $this->skeleton(['quote' => $this->quote(['discount' => -5.0, 'tax' => 1.2])])->getTotalsRowCount()
        );
        self::assertSame(
            1,
            $this->skeleton(['quote' => $this->quote(['virtual' => true])])->getTotalsRowCount(),
            'a virtual quote has no shipping row'
        );
    }

    public function testVirtualQuoteAndCouponAreReadFromTheQuote(): void
    {
        $skeleton = $this->skeleton(['quote' => $this->quote(['virtual' => true, 'coupon' => 'H20'])]);

        self::assertTrue($skeleton->isVirtual());
        self::assertTrue($skeleton->hasCoupon());
        self::assertFalse($this->skeleton(['quote' => $this->quote([])])->hasCoupon());
    }

    public function testGiftOptionsNeedTheModuleAndOneOfTheSettings(): void
    {
        $on = ['sales/gift_options/allow_items' => true];

        self::assertTrue($this->skeleton(['flags' => $on, 'giftModule' => true])->hasGiftOptions());
        self::assertFalse($this->skeleton(['flags' => $on, 'giftModule' => false])->hasGiftOptions());
        self::assertFalse($this->skeleton(['giftModule' => true])->hasGiftOptions());
    }

    public function testAQuoteThatCannotBeReadIsLoggedOnceAndGivesAnEmptyGuestCheckout(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('getQuote'));
        $skeleton = $this->skeleton(['quote' => null], $logger);

        self::assertSame([], $skeleton->getItems());
        self::assertFalse($skeleton->isVirtual());
        self::assertFalse($skeleton->hasCoupon());
        self::assertSame(1, $skeleton->getTotalsRowCount());
    }

    /**
     * @param array{items?: int[], virtual?: bool, coupon?: string, discount?: float, tax?: float} $shape
     *        `items`: the number of options of each visible item
     */
    private function quote(array $shape): Quote
    {
        $items = [];
        foreach ($shape['items'] ?? [] as $options) {
            $item = $this->createStub(QuoteItem::class);
            $item->method('getProductType')->willReturn('options-' . $options);
            $items[] = $item;
        }
        $address = $this->createStub(QuoteAddress::class);
        $address->method('getData')->willReturnMap([
            ['discount_amount', null, $shape['discount'] ?? 0.0],
            ['tax_amount', null, $shape['tax'] ?? 0.0],
        ]);

        $quote = $this->createStub(Quote::class);
        $quote->method('getAllVisibleItems')->willReturn($items);
        $quote->method('isVirtual')->willReturn($shape['virtual'] ?? false);
        $quote->method('getData')->willReturnMap([['coupon_code', null, $shape['coupon'] ?? null]]);
        $quote->method('getShippingAddress')->willReturn($address);
        $quote->method('getBillingAddress')->willReturn($address);

        return $quote;
    }

    /**
     * @param array{
     *     quote?: Quote|null,
     *     config?: array<string, string>,
     *     flags?: array<string, bool>,
     *     name?: array<string, string>,
     *     customerAddresses?: int|array<int, array{company?: ?string, telephone?: ?string}>|null,
     *     giftModule?: bool,
     *     recaptcha?: bool|null
     * } $state `quote` null: the session throws; `customerAddresses` absent: a guest, null: the customer
     *          cannot be loaded, a number: that many addresses, a list: one address per entry with
     *          its company and telephone; `recaptcha` null: its setup cannot be read; settings that
     *          are not listed keep their stock values
     * @param LoggerInterface|null $logger
     */
    private function skeleton(array $state, ?LoggerInterface $logger = null): CheckoutSkeleton
    {
        $checkoutSession = $this->createStub(CheckoutSession::class);
        if (array_key_exists('quote', $state) && $state['quote'] === null) {
            $checkoutSession->method('getQuote')->willThrowException(new NoSuchEntityException());
        } else {
            $checkoutSession->method('getQuote')->willReturn($state['quote'] ?? $this->quote([]));
        }

        $loggedIn = array_key_exists('customerAddresses', $state);
        $customerSession = $this->createStub(CustomerSession::class);
        $customerSession->method('isLoggedIn')->willReturn($loggedIn);
        $customerSession->method('getCustomerId')->willReturn($loggedIn ? 5 : null);

        $customerRepository = $this->createStub(CustomerRepositoryInterface::class);
        if ($loggedIn && $state['customerAddresses'] === null) {
            $customerRepository->method('getById')->willThrowException(new NoSuchEntityException());
        } else {
            $book = $state['customerAddresses'] ?? 0;
            $addresses = [];
            foreach (is_array($book) ? $book : array_fill(0, $book, []) as $lines) {
                $address = $this->createStub(AddressInterface::class);
                $address->method('getCompany')->willReturn($lines['company'] ?? null);
                $address->method('getTelephone')->willReturn($lines['telephone'] ?? null);
                $addresses[] = $address;
            }
            $customer = $this->createStub(CustomerInterface::class);
            $customer->method('getAddresses')->willReturn($addresses);
            $customerRepository->method('getById')->willReturn($customer);
        }

        $config = ($state['config'] ?? []) + [
            'customer/address/street_lines' => '2',
            'customer/address/company_show' => 'opt',
            'customer/address/telephone_show' => 'req',
            'customer/address/fax_show' => '',
        ];
        $flags = $state['flags'] ?? [];
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')
            ->willReturnCallback(static fn (string $path): ?string => $config[$path] ?? null);
        $scopeConfig->method('isSetFlag')
            ->willReturnCallback(static fn (string $path): bool => $flags[$path] ?? false);

        $name = $state['name'] ?? [];
        $addressHelper = $this->createStub(AddressHelper::class);
        $addressHelper->method('getConfig')
            ->willReturnCallback(static fn (string $key): string => $name[$key] ?? '');

        $configurationPool = $this->createStub(ConfigurationPool::class);
        $configurationPool->method('getByProductType')->willReturnCallback(
            function (string $type): ConfigurationInterface {
                $helper = $this->createStub(ConfigurationInterface::class);
                $helper->method('getOptions')
                    ->willReturn(array_fill(0, (int) substr($type, strlen('options-')), ['label' => 'Size']));
                return $helper;
            }
        );

        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn($state['giftModule'] ?? false);

        $captchaConfigProvider = $this->createStub(CaptchaConfigProvider::class);
        if (array_key_exists('recaptcha', $state) && $state['recaptcha'] === null) {
            $captchaConfigProvider->method('hasRecaptcha')->willThrowException(new \RuntimeException('unreadable'));
        } else {
            $captchaConfigProvider->method('hasRecaptcha')->willReturn($state['recaptcha'] ?? false);
        }

        return new CheckoutSkeleton(
            $checkoutSession,
            $customerSession,
            $customerRepository,
            $scopeConfig,
            $addressHelper,
            $configurationPool,
            $moduleManager,
            $logger ?? $this->createStub(LoggerInterface::class),
            $captchaConfigProvider
        );
    }
}
