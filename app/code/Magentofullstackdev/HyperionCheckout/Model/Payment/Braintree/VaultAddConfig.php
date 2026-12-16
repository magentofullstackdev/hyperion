<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree;

use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Api\Data\AddressInterface;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Customer\Model\Address\Config as AddressConfig;
use Magento\Customer\Model\Address\Mapper as AddressMapper;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Api\VaultManagementProviderInterface;
use Psr\Log\LoggerInterface;

/**
 * Options of `<hyperion-vault-add-braintree>`, the form that stores a
 * Braintree card or PayPal account from the Stored Payment Methods page
 * (entries `braintree_card` and `braintree_paypal` of
 * `Model\Payment\VaultManagementPool`, `etc/frontend/di.xml`; the PayPal
 * entry is the virtual type `VaultAddPaypalConfig` with `mode` "paypal").
 *
 * Available for a signed-in customer while the gateway module is enabled,
 * its method is active (the slice of its checkout configuration provider
 * exists and says so), its vault is active
 * (`payment/braintree_cc_vault/active`, `payment/braintree_paypal_vault/active`)
 * and the gateway gave a client token. The element stores the method
 * through Braintree's `POST <rest>/V1/braintree/mine/payment/vault`.
 *
 * Card options: `mode`, `clientToken`, `environment`, `availableCardTypes`,
 * `ccTypesMapper`, `merchantAccountId`, `vaultUrl`, `threeDSecure` (the
 * `ThreeDSecureConfig` shape of the shared package, null without the
 * slice), `addresses` (the customer's address book: `id`, `label` on one
 * line, `isDefault` for the default billing address, `address` in the REST
 * shape), `newAddressUrl`, `email`. PayPal options: `mode`, `clientToken`,
 * `environment`, `locale`, `currency` (the base currency of the store
 * view), `merchantName`, `vaultUrl`.
 *
 * The page is private (the vault list blocks are not cacheable), so the
 * client token and the addresses may be printed in it.
 *
 * `PayPal_Braintree` is optional: its configuration providers are reached
 * by class name, only while the module is enabled.
 */
class VaultAddConfig implements VaultManagementProviderInterface, ResetAfterRequestInterface
{
    public const MODE_CARD = 'card';
    public const MODE_PAYPAL = 'paypal';

    private const MODULE = 'PayPal_Braintree';
    private const CARD_PROVIDER = 'PayPal\\Braintree\\Model\\Ui\\ConfigProvider';
    private const PAYPAL_PROVIDER = 'PayPal\\Braintree\\Model\\Ui\\PayPal\\ConfigProvider';
    private const THREE_D_SECURE_PROVIDER = 'PayPal\\Braintree\\Model\\Ui\\ThreeDeeSecure\\ConfigProvider';
    private const CARD_CODE = 'braintree';
    private const PAYPAL_CODE = 'braintree_paypal';
    private const THREE_D_SECURE_CODE = 'three_d_secure';
    private const CARD_VAULT_ACTIVE = 'payment/braintree_cc_vault/active';
    private const PAYPAL_VAULT_ACTIVE = 'payment/braintree_paypal_vault/active';
    private const MERCHANT_ACCOUNT_ID = 'payment/braintree/merchant_account_id';
    private const VAULT_PATH = 'braintree/mine/payment/vault';

    /** @var array<string, mixed>|null the options of the request, [] when not available */
    private ?array $options = null;

    /**
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param ScopeConfigInterface $scopeConfig
     * @param CustomerSession $customerSession
     * @param CustomerRepositoryInterface $customerRepository
     * @param AddressConfig $addressConfig
     * @param AddressMapper $addressMapper
     * @param StoreManagerInterface $storeManager
     * @param UrlInterface $urlBuilder
     * @param LoggerInterface $logger
     * @param string $mode MODE_CARD or MODE_PAYPAL
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly CustomerSession $customerSession,
        private readonly CustomerRepositoryInterface $customerRepository,
        private readonly AddressConfig $addressConfig,
        private readonly AddressMapper $addressMapper,
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $urlBuilder,
        private readonly LoggerInterface $logger,
        private readonly string $mode = self::MODE_CARD
    ) {
    }

    /**
     * @inheritDoc
     */
    public function isAvailable(): bool
    {
        return $this->options() !== [];
    }

    /**
     * @inheritDoc
     */
    public function getOptions(): array
    {
        return $this->options();
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->options = null;
    }

    /**
     * The options of the request, built once; [] when the entry is not available.
     *
     * @return array<string, mixed>
     */
    private function options(): array
    {
        if ($this->options !== null) {
            return $this->options;
        }
        $this->options = [];
        try {
            if ($this->customerSession->isLoggedIn() && $this->moduleManager->isEnabled(self::MODULE)) {
                $this->options = $this->mode === self::MODE_PAYPAL ? $this->paypalOptions() : $this->cardOptions();
            }
        } catch (\Throwable $e) {
            $this->logger->error(sprintf(
                'Hyperion vault management: the Braintree %s form is not offered, its configuration failed.',
                $this->mode
            ), ['exception' => $e]);
        }
        return $this->options;
    }

    /**
     * @return array<string, mixed>
     */
    private function cardOptions(): array
    {
        if (!$this->scopeConfig->isSetFlag(self::CARD_VAULT_ACTIVE, ScopeInterface::SCOPE_STORE)) {
            return [];
        }
        $slice = $this->slice(self::CARD_PROVIDER, self::CARD_CODE);
        if ($slice === null || empty($slice['isActive']) || !$this->hasToken($slice)) {
            return [];
        }
        $customer = $this->customerRepository->getById((int) $this->customerSession->getCustomerId());
        $mapper = $this->stringMap($slice['ccTypesMapper'] ?? null);
        $merchantAccountId = $this->scopeConfig->getValue(self::MERCHANT_ACCOUNT_ID, ScopeInterface::SCOPE_STORE);

        return [
            'mode' => self::MODE_CARD,
            'clientToken' => $slice['clientToken'],
            'environment' => is_string($slice['environment'] ?? null) ? $slice['environment'] : '',
            'availableCardTypes' => $this->stringList($slice['availableCardTypes'] ?? null),
            'ccTypesMapper' => $mapper === [] ? new \stdClass() : $mapper,
            'merchantAccountId' => is_string($merchantAccountId) ? $merchantAccountId : '',
            'vaultUrl' => $this->restUrl() . self::VAULT_PATH,
            'threeDSecure' => $this->threeDSecure(),
            'addresses' => $this->addresses($customer),
            'newAddressUrl' => (string) $this->urlBuilder->getUrl('customer/address/new', ['_secure' => true]),
            'email' => (string) $customer->getEmail(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function paypalOptions(): array
    {
        if (!$this->scopeConfig->isSetFlag(self::PAYPAL_VAULT_ACTIVE, ScopeInterface::SCOPE_STORE)) {
            return [];
        }
        $slice = $this->slice(self::PAYPAL_PROVIDER, self::PAYPAL_CODE);
        if ($slice === null || empty($slice['isActive']) || !$this->hasToken($slice)) {
            return [];
        }
        $store = $this->storeManager->getStore();

        return [
            'mode' => self::MODE_PAYPAL,
            'clientToken' => $slice['clientToken'],
            'environment' => is_string($slice['environment'] ?? null) ? $slice['environment'] : '',
            'locale' => is_string($slice['locale'] ?? null) ? $slice['locale'] : '',
            'currency' => $store instanceof Store ? (string) $store->getBaseCurrencyCode() : '',
            'merchantName' => is_string($slice['merchantName'] ?? null) ? $slice['merchantName'] : '',
            'vaultUrl' => $this->restUrl() . self::VAULT_PATH,
        ];
    }

    /**
     * The 3D Secure settings as the checkout reads them, null without the slice.
     *
     * @return array{enabled: bool, challengeRequested: bool, thresholdAmount: float, specificCountries: string[], useCvvVault: bool, ipAddress: string}|null
     */
    private function threeDSecure(): ?array
    {
        try {
            $slice = $this->slice(self::THREE_D_SECURE_PROVIDER, self::THREE_D_SECURE_CODE);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion vault management: the Braintree 3D Secure settings cannot be read.', [
                'exception' => $e,
            ]);
            return null;
        }
        if ($slice === null) {
            return null;
        }
        $threshold = $slice['thresholdAmount'] ?? 0;
        return [
            'enabled' => !empty($slice['enabled']),
            'challengeRequested' => !empty($slice['challengeRequested']),
            'thresholdAmount' => is_numeric($threshold) ? (float) $threshold : 0.0,
            'specificCountries' => $this->stringList($slice['specificCountries'] ?? null),
            'useCvvVault' => !empty($slice['useCvvVault']),
            'ipAddress' => is_string($slice['ipAddress'] ?? null) ? $slice['ipAddress'] : '',
        ];
    }

    /**
     * The customer's addresses, the default billing address marked.
     *
     * @param CustomerInterface $customer
     * @return array<int, array<string, mixed>>
     */
    private function addresses(CustomerInterface $customer): array
    {
        $defaultBilling = (string) $customer->getDefaultBilling();
        $addresses = [];
        foreach ($customer->getAddresses() ?? [] as $address) {
            $id = (string) $address->getId();
            if ($id === '') {
                continue;
            }
            $addresses[] = [
                'id' => $id,
                'label' => $this->label($address),
                'isDefault' => $id === $defaultBilling,
                'address' => [
                    'firstname' => (string) $address->getFirstname(),
                    'lastname' => (string) $address->getLastname(),
                    'telephone' => (string) $address->getTelephone(),
                    'street' => array_values(array_map('strval', $address->getStreet() ?? [])),
                    'city' => (string) $address->getCity(),
                    'region_code' => (string) $address->getRegion()?->getRegionCode(),
                    'postcode' => (string) $address->getPostcode(),
                    'country_id' => (string) $address->getCountryId(),
                ],
            ];
        }
        return $addresses;
    }

    /**
     * An address on one line of plain text, in the store's `oneline` format.
     *
     * @param AddressInterface $address
     * @return string
     */
    private function label(AddressInterface $address): string
    {
        try {
            $renderer = $this->addressConfig->getFormatByCode('oneline')->getData('renderer');
            if (is_object($renderer) && method_exists($renderer, 'renderArray')) {
                $text = (string) $renderer->renderArray($this->addressMapper->toFlatArray($address));
                $text = trim((string) preg_replace('/\s+/u', ' ', strip_tags($text)));
                if ($text !== '') {
                    return $text;
                }
            }
        } catch (\Throwable $e) {
            $this->logger->warning('Hyperion vault management: an address could not be formatted.', [
                'exception' => $e,
            ]);
        }
        return implode(', ', array_filter([
            trim($address->getFirstname() . ' ' . $address->getLastname()),
            implode(' ', $address->getStreet() ?? []),
            (string) $address->getCity(),
            (string) $address->getPostcode(),
            (string) $address->getCountryId(),
        ], static fn (string $part): bool => trim($part) !== ''));
    }

    /**
     * The slice of a payment method in a checkout configuration provider of
     * the gateway module, null when the provider gives none (a missing
     * provider throws, the caller logs it).
     *
     * @param string $class
     * @param string $code
     * @return array<string, mixed>|null
     */
    private function slice(string $class, string $code): ?array
    {
        $provider = $this->objectManager->get($class);
        if (!is_object($provider) || !method_exists($provider, 'getConfig')) {
            $this->logger->error('Hyperion vault management: ' . $class . ' has no getConfig().');
            return null;
        }
        $config = $provider->getConfig();
        $slice = is_array($config) ? ($config['payment'][$code] ?? null) : null;
        return is_array($slice) ? $slice : null;
    }

    /**
     * Whether a slice carries a client token: a non-empty string (the
     * gateway answers an error object when it cannot issue one).
     *
     * @param array<string, mixed> $slice
     * @return bool
     */
    private function hasToken(array $slice): bool
    {
        return is_string($slice['clientToken'] ?? null) && $slice['clientToken'] !== '';
    }

    /**
     * The REST root of the store view, as the checkout builds it.
     *
     * @return string
     */
    private function restUrl(): string
    {
        $base = rtrim((string) $this->urlBuilder->getBaseUrl(['_type' => UrlInterface::URL_TYPE_WEB]), '/');
        return $base . '/rest/' . rawurlencode((string) $this->storeManager->getStore()->getCode()) . '/V1/';
    }

    /**
     * @param mixed $value
     * @return string[]
     */
    private function stringList(mixed $value): array
    {
        return is_array($value) ? array_values(array_filter($value, 'is_string')) : [];
    }

    /**
     * @param mixed $value
     * @return array<string, string>
     */
    private function stringMap(mixed $value): array
    {
        $map = [];
        if (is_array($value)) {
            foreach ($value as $key => $entry) {
                if (is_string($entry)) {
                    $map[(string) $key] = $entry;
                }
            }
        }
        return $map;
    }
}
