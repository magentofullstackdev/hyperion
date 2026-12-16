<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment\Braintree;

use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Api\Data\AddressInterface;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Customer\Api\Data\RegionInterface;
use Magento\Customer\Block\Address\Renderer\RendererInterface;
use Magento\Customer\Model\Address\Config as AddressConfig;
use Magento\Customer\Model\Address\Mapper as AddressMapper;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\VaultAddConfig;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The Braintree "add a card" and "add a PayPal account" forms of the Stored
 * Payment Methods page are offered to a signed-in customer only while the
 * method and its vault are active and the gateway gave a client token, and
 * carry what the browser needs to store the method.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\VaultAddConfig
 */
class VaultAddConfigTest extends TestCase
{
    private const CARD_PROVIDER = 'PayPal\\Braintree\\Model\\Ui\\ConfigProvider';
    private const PAYPAL_PROVIDER = 'PayPal\\Braintree\\Model\\Ui\\PayPal\\ConfigProvider';
    private const THREE_D_SECURE_PROVIDER = 'PayPal\\Braintree\\Model\\Ui\\ThreeDeeSecure\\ConfigProvider';

    /** @var array<string, mixed> */
    private array $state = [];

    /** @var string[] */
    private array $errors = [];

    protected function setUp(): void
    {
        $this->state = [
            'loggedIn' => true,
            'moduleEnabled' => true,
            'config' => [
                'payment/braintree_cc_vault/active' => true,
                'payment/braintree_paypal_vault/active' => true,
                'payment/braintree/merchant_account_id' => 'usd-account',
            ],
            'card' => [
                'isActive' => true,
                'clientToken' => 'card-token',
                'environment' => 'sandbox',
                'availableCardTypes' => ['VI', 'MC', 7],
                'ccTypesMapper' => ['visa' => 'VI', 'master-card' => 'MC'],
            ],
            'paypal' => [
                'isActive' => true,
                'clientToken' => 'paypal-token',
                'environment' => 'sandbox',
                'locale' => 'en_US',
                'merchantName' => 'Shop',
            ],
            'threeDSecure' => [
                'enabled' => true,
                'challengeRequested' => true,
                'thresholdAmount' => '25.5',
                'specificCountries' => ['US', 'GB'],
                'ccVaultCode' => 'braintree_cc_vault',
                'useCvvVault' => false,
                'ipAddress' => '203.0.113.9',
            ],
            'providerThrows' => false,
        ];
        $this->errors = [];
    }

    public function testTheCardFormCarriesTheGatewaySettingsTheAddressesAndTheVaultEndpoint(): void
    {
        $config = $this->config(VaultAddConfig::MODE_CARD);

        self::assertTrue($config->isAvailable());
        $options = $config->getOptions();
        self::assertSame('card', $options['mode']);
        self::assertSame('card-token', $options['clientToken']);
        self::assertSame('sandbox', $options['environment']);
        self::assertSame(['VI', 'MC'], $options['availableCardTypes']);
        self::assertSame(['visa' => 'VI', 'master-card' => 'MC'], $options['ccTypesMapper']);
        self::assertSame('usd-account', $options['merchantAccountId']);
        self::assertSame('https://shop.test/rest/default/V1/braintree/mine/payment/vault', $options['vaultUrl']);
        self::assertSame([
            'enabled' => true,
            'challengeRequested' => true,
            'thresholdAmount' => 25.5,
            'specificCountries' => ['US', 'GB'],
            'useCvvVault' => false,
            'ipAddress' => '203.0.113.9',
        ], $options['threeDSecure']);
        self::assertSame('https://shop.test/customer/address/new/', $options['newAddressUrl']);
        self::assertSame('roni_cost@example.com', $options['email']);
        self::assertSame([
            [
                'id' => '11',
                'label' => 'Veronica Costello, 6146 Honey Bluff Parkway, Calder',
                'isDefault' => false,
                'address' => [
                    'firstname' => 'Veronica',
                    'lastname' => 'Costello',
                    'telephone' => '555-229-3326',
                    'street' => ['6146 Honey Bluff Parkway'],
                    'city' => 'Calder',
                    'region_code' => 'MI',
                    'postcode' => '49628',
                    'country_id' => 'US',
                ],
            ],
            [
                'id' => '12',
                'label' => 'Veronica Costello, 1 Main Street Suite 2, Detroit, 48201, US',
                'isDefault' => true,
                'address' => [
                    'firstname' => 'Veronica',
                    'lastname' => 'Costello',
                    'telephone' => '555-000-0000',
                    'street' => ['1 Main Street', 'Suite 2'],
                    'city' => 'Detroit',
                    'region_code' => '',
                    'postcode' => '48201',
                    'country_id' => 'US',
                ],
            ],
        ], $options['addresses']);
    }

    public function testAnEmptyCardTypeMapperIsAnObjectAndThreeDSecureIsNullWithoutItsSlice(): void
    {
        unset($this->state['card']['ccTypesMapper'], $this->state['threeDSecure']);

        $options = $this->config(VaultAddConfig::MODE_CARD)->getOptions();

        self::assertInstanceOf(\stdClass::class, $options['ccTypesMapper']);
        self::assertSame('{}', json_encode($options['ccTypesMapper']));
        self::assertNull($options['threeDSecure']);
    }

    public function testThePaypalFormCarriesTheSdkSettingsAndTheBaseCurrency(): void
    {
        $config = $this->config(VaultAddConfig::MODE_PAYPAL);

        self::assertTrue($config->isAvailable());
        self::assertSame([
            'mode' => 'paypal',
            'clientToken' => 'paypal-token',
            'environment' => 'sandbox',
            'locale' => 'en_US',
            'currency' => 'USD',
            'merchantName' => 'Shop',
            'vaultUrl' => 'https://shop.test/rest/default/V1/braintree/mine/payment/vault',
        ], $config->getOptions());
    }

    /**
     * @return array<string, array{0: string, 1: callable(array<string, mixed>): array<string, mixed>}>
     */
    public static function unavailableStates(): array
    {
        $set = static fn (string $key, mixed $value): \Closure => static function (array $state) use ($key, $value): array {
            $path = explode('.', $key);
            $node = &$state;
            foreach ($path as $part) {
                $node = &$node[$part];
            }
            $node = $value;
            return $state;
        };

        return [
            'card, a guest' => ['card', $set('loggedIn', false)],
            'card, the gateway module is disabled' => ['card', $set('moduleEnabled', false)],
            'card, the card vault is not active' => ['card', $set('config.payment/braintree_cc_vault/active', false)],
            'card, the card method is not active' => ['card', $set('card', [])],
            'card, the slice says inactive' => ['card', $set('card.isActive', false)],
            'card, no client token' => ['card', $set('card.clientToken', '')],
            'card, an error object instead of a token' => ['card', $set('card.clientToken', new \stdClass())],
            'paypal, a guest' => ['paypal', $set('loggedIn', false)],
            'paypal, the PayPal vault is not active' => ['paypal', $set('config.payment/braintree_paypal_vault/active', false)],
            'paypal, the PayPal method is not active' => ['paypal', $set('paypal', [])],
            'paypal, no client token' => ['paypal', $set('paypal.clientToken', null)],
        ];
    }

    /**
     * @param callable(array<string, mixed>): array<string, mixed> $change
     */
    #[DataProvider('unavailableStates')]
    public function testTheFormIsNotOfferedWhenTheGatewayCannotStoreTheMethod(string $mode, callable $change): void
    {
        $this->state = $change($this->state);

        $config = $this->config($mode);

        self::assertFalse($config->isAvailable());
        self::assertSame([], $config->getOptions());
        self::assertSame([], $this->errors);
    }

    public function testAFailingGatewayLeavesTheFormOutAndIsLogged(): void
    {
        $this->state['providerThrows'] = true;

        self::assertFalse($this->config(VaultAddConfig::MODE_CARD)->isAvailable());
        self::assertCount(1, $this->errors);
    }

    public function testTheOptionsAreBuiltOnceAndClearedForTheNextRequest(): void
    {
        $config = $this->config(VaultAddConfig::MODE_PAYPAL);
        self::assertTrue($config->isAvailable());

        $this->state['providerThrows'] = true;
        self::assertTrue($config->isAvailable());

        $config->_resetState();
        self::assertFalse($config->isAvailable());
    }

    private function config(string $mode): VaultAddConfig
    {
        $state = &$this->state;

        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturnCallback(
            static fn (string $module): bool => $module === 'PayPal_Braintree' && $state['moduleEnabled']
        );
        $provider = function (string $key, string $code) use (&$state): object {
            return new class ($state, $key, $code) {
                /** @param array<string, mixed> $state */
                public function __construct(private array &$state, private readonly string $key, private readonly string $code)
                {
                }

                /**
                 * @return array<string, mixed>
                 */
                public function getConfig(): array
                {
                    if ($this->state['providerThrows']) {
                        throw new \RuntimeException('Gateway down');
                    }
                    $slice = $this->state[$this->key] ?? [];
                    return $slice === [] ? [] : ['payment' => [$this->code => $slice]];
                }
            };
        };
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturnMap([
            [self::CARD_PROVIDER, $provider('card', 'braintree')],
            [self::PAYPAL_PROVIDER, $provider('paypal', 'braintree_paypal')],
            [self::THREE_D_SECURE_PROVIDER, $provider('threeDSecure', 'three_d_secure')],
        ]);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => (bool) ($state['config'][$path] ?? false)
        );
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): mixed => $state['config'][$path] ?? null
        );
        $customerSession = $this->createStub(CustomerSession::class);
        $customerSession->method('isLoggedIn')->willReturnCallback(static fn (): bool => (bool) $state['loggedIn']);
        $customerSession->method('getCustomerId')->willReturn(7);

        $customer = $this->createStub(CustomerInterface::class);
        $customer->method('getEmail')->willReturn('roni_cost@example.com');
        $customer->method('getDefaultBilling')->willReturn('12');
        $customer->method('getAddresses')->willReturn([
            $this->address(11, ['6146 Honey Bluff Parkway'], 'Calder', 'MI', '49628', '555-229-3326'),
            $this->address(12, ['1 Main Street', 'Suite 2'], 'Detroit', null, '48201', '555-000-0000'),
        ]);
        $repository = $this->createStub(CustomerRepositoryInterface::class);
        $repository->method('getById')->willReturn($customer);

        $renderer = $this->createStub(RendererInterface::class);
        $renderer->method('renderArray')->willReturnCallback(
            static fn (array $data): string => $data['id'] === 12
                ? ''
                : '<b>Veronica Costello</b>,  ' . implode(' ', $data['street']) . ",\n " . $data['city']
        );
        $addressConfig = $this->createStub(AddressConfig::class);
        $addressConfig->method('getFormatByCode')->willReturn(new DataObject(['renderer' => $renderer]));
        $mapper = $this->createStub(AddressMapper::class);
        $mapper->method('toFlatArray')->willReturnCallback(static fn (AddressInterface $address): array => [
            'id' => $address->getId(),
            'street' => $address->getStreet(),
            'city' => $address->getCity(),
        ]);

        $store = $this->createStub(Store::class);
        $store->method('getCode')->willReturn('default');
        $store->method('getBaseCurrencyCode')->willReturn('USD');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $urls = $this->createStub(UrlInterface::class);
        $urls->method('getBaseUrl')->willReturn('https://shop.test/');
        $urls->method('getUrl')->willReturnCallback(static fn (string $route): string => 'https://shop.test/' . $route . '/');
        $logger = $this->createStub(LoggerInterface::class);
        $logger->method('error')->willReturnCallback(function (string|\Stringable $message): void {
            $this->errors[] = (string) $message;
        });

        return new VaultAddConfig(
            $moduleManager,
            $objectManager,
            $scopeConfig,
            $customerSession,
            $repository,
            $addressConfig,
            $mapper,
            $storeManager,
            $urls,
            $logger,
            $mode
        );
    }

    /**
     * @param string[] $street
     */
    private function address(
        int $id,
        array $street,
        string $city,
        ?string $regionCode,
        string $postcode,
        string $telephone
    ): AddressInterface {
        $region = null;
        if ($regionCode !== null) {
            $region = $this->createStub(RegionInterface::class);
            $region->method('getRegionCode')->willReturn($regionCode);
        }
        $address = $this->createStub(AddressInterface::class);
        $address->method('getId')->willReturn($id);
        $address->method('getFirstname')->willReturn('Veronica');
        $address->method('getLastname')->willReturn('Costello');
        $address->method('getTelephone')->willReturn($telephone);
        $address->method('getStreet')->willReturn($street);
        $address->method('getCity')->willReturn($city);
        $address->method('getRegion')->willReturn($region);
        $address->method('getPostcode')->willReturn($postcode);
        $address->method('getCountryId')->willReturn('US');
        return $address;
    }
}
