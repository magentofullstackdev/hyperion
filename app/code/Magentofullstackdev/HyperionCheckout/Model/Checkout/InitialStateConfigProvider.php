<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Checkout;

use Magentofullstackdev\HyperionCheckout\Model\ConfigProvider;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Config\Source\RateFields;
use Magento\Checkout\Model\ConfigProviderInterface;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Reflection\DataObjectProcessor;
use Magento\Quote\Api\Data\ShippingMethodInterface;
use Magento\Quote\Api\PaymentMethodManagementInterface;
use Magento\Quote\Model\Cart\ShippingMethodConverter;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\ResourceModel\Quote\Address\CollectionFactory as AddressCollectionFactory;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * What the quote already holds when the checkout page is rendered
 * (`checkoutConfig.hyperion.initial`), so a returning shopper's checkout
 * starts with its shipping rates, payment methods and applied shipping
 * method in place instead of asking for them again.
 *
 * Emitted only when all of this holds, null otherwise:
 *
 * - the quote has items and is not virtual;
 * - its shipping address has a country and a shipping method;
 * - that address has a stored rate with that code which is not an error;
 * - the visitor owns the data: a logged in customer, or a guest whose quote
 *   has no customer id (a quote restored from the persistent cart cookie
 *   belongs to a customer who is not logged in).
 *
 * Everything is read, nothing is computed again: no carrier is asked, no
 * total is collected and the quote is not saved.
 *
 * The addresses are the PERSISTED rows of the quote, loaded here by quote
 * id, not the address objects of the session quote. The checkout page
 * controller assigns the customer to the quote, which copies the customer's
 * default addresses over the address fields in memory; the rows in the
 * database still hold what the shopper chose, and they are what the next
 * web API call works on.
 *
 * `shippingMethods` are the stored rates in the shape of the web API
 * (`ShippingMethodInterface`). After a shipping method was saved the quote
 * stores the rates of the chosen carrier only, so the list can be shorter
 * than a fresh estimate: it is enough to show and confirm the applied
 * method, and the bundle asks for the full list once it runs.
 *
 * `paymentMethods` are evaluated by core against the session quote, the
 * way `payment-information` evaluates them on its next call.
 *
 * `quoteAddresses` (a logged in customer only) are the addresses the customer
 * wrote. A visitor the persistent cookie remembers may have typed an address
 * into the customer's cart before the customer signed in; the quote records
 * no author, but it records the email each address was saved with. An address
 * counts as the customer's when it comes from the address book or carries the
 * email of the customer's cart; with any other address the key is null and
 * the checkout starts from the customer's own address book. A customer loses
 * nothing: the addresses typed in a signed-in checkout are saved with the
 * account's email. A visitor who left the email empty cannot be told apart.
 *
 * Nothing is emitted on a store view where `hyperion_checkout/general/enabled`
 * is off: core's checkout renders there and does not read the key.
 */
class InitialStateConfigProvider implements ConfigProviderInterface
{
    /** Rate of `Magento_InventoryInStorePickup`, by name so the module stays optional. */
    private const IN_STORE_PICKUP_METHOD = 'instore_pickup';

    public function __construct(
        private readonly CheckoutSession $checkoutSession,
        private readonly CustomerSession $customerSession,
        private readonly AddressCollectionFactory $addressCollectionFactory,
        private readonly ShippingMethodConverter $shippingMethodConverter,
        private readonly DataObjectProcessor $dataObjectProcessor,
        private readonly PaymentMethodManagementInterface $paymentMethodManagement,
        private readonly QuoteAddressExporter $addressExporter,
        private readonly RateFields $rateFields,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly LoggerInterface $logger,
        private readonly AddressFieldsValues $addressFieldsValues,
        private readonly RememberedCart $rememberedCart
    ) {
    }

    /**
     * @inheritdoc
     *
     * @return array<string, mixed>
     */
    public function getConfig(): array
    {
        if (!$this->scopeConfig->isSetFlag(ConfigProvider::CONFIG_ENABLED, ScopeInterface::SCOPE_STORE)) {
            return [];
        }
        try {
            $initial = $this->build($this->checkoutSession->getQuote(), $this->customerSession->isLoggedIn());
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion checkout: initial state config unavailable: ' . $e->getMessage());
            $initial = null;
        }
        return ['hyperion' => ['initial' => $initial]];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function build(Quote $quote, bool $loggedIn): ?array
    {
        $quoteId = (int)$quote->getId();
        if ($quoteId === 0 || !$quote->hasItems() || $quote->isVirtual()) {
            return null;
        }
        if ($this->rememberedCart->isRemembered($quote)) {
            return null;
        }

        [$shipping, $billing] = $this->loadPersistedAddresses($quoteId);
        if ($shipping === null || trim((string)$shipping->getCountryId()) === '') {
            return null;
        }
        $code = trim((string)$shipping->getShippingMethod());
        if ($code === '') {
            return null;
        }
        // The rate models read the tax class of the customer through their address.
        $shipping->setQuote($quote);
        $applied = $shipping->getShippingRateByCode($code);
        if (!$applied
            || trim((string)$applied->getData('error_message')) !== ''
            || trim((string)$applied->getData('method')) === ''
        ) {
            return null;
        }

        return [
            'shippingMethods' => $this->storedShippingMethods(
                $shipping,
                (string)$quote->getData('quote_currency_code')
            ),
            'paymentMethods' => $this->paymentMethods($quoteId),
            'appliedShippingMethod' => [
                'carrier_code' => (string)$applied->getData('carrier'),
                'method_code' => (string)$applied->getData('method'),
            ],
            'quoteAddresses' => $loggedIn && $this->areCustomerAddresses($quote, $shipping, $billing)
                ? $this->quoteAddresses($shipping, $billing)
                : null,
            'fingerprint' => $this->fingerprint($quote, $shipping),
        ];
    }

    /**
     * The shipping and the billing address row of the quote as stored. No
     * shipping address when the quote has none or more than one.
     *
     * @return array{0: ?Address, 1: ?Address}
     */
    private function loadPersistedAddresses(int $quoteId): array
    {
        $shipping = [];
        $billing = null;
        foreach ($this->addressCollectionFactory->create()->setQuoteFilter($quoteId)->getItems() as $address) {
            if (!$address instanceof Address) {
                continue;
            }
            $type = (string)$address->getData('address_type');
            if ($type === Address::ADDRESS_TYPE_SHIPPING) {
                $shipping[] = $address;
            } elseif ($type === Address::ADDRESS_TYPE_BILLING && $billing === null) {
                $billing = $address;
            }
        }
        return [count($shipping) === 1 ? $shipping[0] : null, $billing];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function storedShippingMethods(Address $shipping, string $currencyCode): array
    {
        $methods = [];
        foreach ($shipping->getGroupedAllShippingRates() as $carrierRates) {
            foreach ($carrierRates as $rate) {
                $methods[] = $this->dataObjectProcessor->buildOutputDataArray(
                    $this->shippingMethodConverter->modelToDataObject($rate, $currencyCode),
                    ShippingMethodInterface::class
                );
            }
        }
        return $methods;
    }

    /**
     * @return array<int, array{code: string, title: string}>
     */
    private function paymentMethods(int $quoteId): array
    {
        $methods = [];
        foreach ($this->paymentMethodManagement->getList($quoteId) as $method) {
            $methods[] = ['code' => (string)$method->getCode(), 'title' => (string)$method->getTitle()];
        }
        return $methods;
    }

    /**
     * Whether the signed-in customer wrote the addresses of the quote.
     *
     * The shipping address of an order collected in store is the store's and
     * carries the store's email: the billing address alone decides there.
     */
    private function areCustomerAddresses(Quote $quote, Address $shipping, ?Address $billing): bool
    {
        $own = $this->normalizedEmail($quote->getData('customer_email'));
        $collected = (string)$shipping->getShippingMethod() === self::IN_STORE_PICKUP_METHOD;
        foreach ([$collected ? null : $shipping, $billing] as $address) {
            if ($address === null
                || $this->addressExporter->export($address) === null
                || (int)$address->getData('customer_address_id') > 0
            ) {
                continue;
            }
            $email = $this->normalizedEmail($address->getData('email'));
            if ($email !== '' && $email !== $own) {
                return false;
            }
        }
        return true;
    }

    private function normalizedEmail(mixed $email): string
    {
        return strtolower(trim((string)$email));
    }

    /**
     * @return array{shipping: array<string, mixed>, billing: array<string, mixed>|null, billingSameAsShipping: bool}
     */
    private function quoteAddresses(Address $shipping, ?Address $billing): array
    {
        $shippingData = $this->customerAddress($shipping) ?? [];
        $billingData = $billing === null ? null : $this->customerAddress($billing);
        // The declared address fields are compared too: isSame() reads the built-in fields only.
        if ($billingData !== null
            && $billingData['customer_address_id'] === ($shippingData['customer_address_id'] ?? null)
            && $this->addressExporter->isSame($shippingData, $billingData)
            && $this->declaredValues($billingData) == $this->declaredValues($shippingData)
        ) {
            $billingData = null;
        }
        if ($shippingData !== []) {
            $shippingData = $this->withScalarExtensionAttributes($shipping, $shippingData);
        }
        return [
            'shipping' => $shippingData,
            'billing' => $billingData,
            'billingSameAsShipping' => $billingData === null,
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function customerAddress(Address $address): ?array
    {
        $data = $this->addressExporter->export($address);
        if ($data === null) {
            return null;
        }
        $addressId = (int)$address->getData('customer_address_id');
        $data['customer_address_id'] = $addressId > 0 ? $addressId : null;
        $data['same_as_billing'] = (bool)$address->getData('same_as_billing');
        return $data + $this->addressFieldsValues->export($address);
    }

    /**
     * The exported shipping address with the scalar extension attributes of
     * the quote address under `extension_attributes`, keyed by code, so a
     * carrier's value provider and the hydrated address agree. Strings,
     * numbers and booleans only, empty values skipped; a declared address
     * field keeps its exported value.
     *
     * @param Address $address
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    private function withScalarExtensionAttributes(Address $address, array $data): array
    {
        try {
            $attributes = $address->getExtensionAttributes();
            $values = $attributes !== null && method_exists($attributes, '__toArray')
                ? (array) $attributes->__toArray()
                : [];
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion checkout: quote address extension attributes unavailable', [
                'exception' => $e,
            ]);
            return $data;
        }
        $scalars = [];
        foreach ($values as $code => $value) {
            if (is_string($code) && is_scalar($value) && $value !== '') {
                $scalars[$code] = $value;
            }
        }
        if ($scalars === []) {
            return $data;
        }
        $declared = is_array($data['extension_attributes'] ?? null) ? $data['extension_attributes'] : [];
        $data['extension_attributes'] = $declared + $scalars;
        return $data;
    }

    /**
     * The values of the declared address fields of an exported address.
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    private function declaredValues(array $data): array
    {
        return array_intersect_key($data, ['custom_attributes' => true, 'extension_attributes' => true]);
    }

    /**
     * A hash of what the stored rates were collected for: the address
     * fields that decide the rates and the content of the cart.
     */
    private function fingerprint(Quote $quote, Address $shipping): string
    {
        $fields = $this->rateFields->resolve($this->scopeConfig->getValue(
            RateFields::CONFIG_PATH,
            ScopeInterface::SCOPE_STORE
        ));
        $parts = [];
        foreach ($fields as $field) {
            $parts[] = match ($field) {
                'region' => (string)($shipping->getData('region_id') ?: $shipping->getData('region')),
                'postcode' => strtoupper(trim((string)$shipping->getData('postcode'))),
                'street' => implode("\n", array_map('strval', (array)$shipping->getStreet())),
                default => trim((string)$shipping->getData($field)),
            };
        }
        $parts[] = (string)(int)$quote->getItemsCount();
        $parts[] = (string)(float)$quote->getItemsQty();
        $parts[] = (string)(float)$quote->getData('subtotal');
        return sha1(implode('|', $parts));
    }
}
