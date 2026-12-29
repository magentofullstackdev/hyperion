<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\ViewModel;

use Magento\Catalog\Helper\Product\ConfigurationPool;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Helper\Address as AddressHelper;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Quote\Model\Quote;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCheckout\Model\Checkout\CaptchaConfigProvider;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Payment\RendererPool;
use Magentofullstackdev\HyperionCheckout\Model\Shipping\ExtensionPool;
use Psr\Log\LoggerInterface;

/**
 * Geometry of the server rendered checkout skeleton (`checkout.phtml`).
 *
 * The skeleton fills `#checkout-root` until the Lit application replaces it,
 * and it has to occupy the same boxes: how many summary rows, which address
 * fields, a form or the saved address cards. Every answer comes from the
 * session quote and from the configuration paths the application itself is
 * fed with (`Model\ConfigProvider`, `Model\Checkout\NameFieldsConfigProvider`),
 * so both sides count the same fields.
 *
 * A skeleton is a placeholder: no method throws. A read that fails is logged
 * and answers the shape of an empty guest checkout.
 *
 * @internal Mirrors the markup of the checkout application.
 */
class CheckoutSkeleton implements ArgumentInterface
{
    /** Saved address cards drawn at most; a longer address book only makes the page longer. */
    public const MAX_SAVED_ADDRESSES = 4;

    /** Option lines drawn at most under one summary item. */
    public const MAX_OPTION_LINES = 6;

    private const STREET_LINES_PATH = 'customer/address/street_lines';
    private const COMPANY_SHOW_PATH = 'customer/address/company_show';
    private const TELEPHONE_SHOW_PATH = 'customer/address/telephone_show';
    private const FAX_SHOW_PATH = 'customer/address/fax_show';
    private const VAT_FRONTEND_VISIBILITY_PATH = 'customer/create_account/vat_frontend_visibility';
    private const GUEST_CHECKOUT_LOGIN_PATH = 'checkout/options/enable_guest_checkout_login';
    private const GIFT_ALLOW_ORDER_PATH = 'sales/gift_options/allow_order';
    private const GIFT_ALLOW_ITEMS_PATH = 'sales/gift_options/allow_items';
    private const AGREEMENTS_PATH = 'checkout/options/enable_agreements';
    private const CAPTCHA_ENABLE_PATH = 'customer/captcha/enable';
    private const CAPTCHA_MODE_PATH = 'customer/captcha/mode';
    private const CAPTCHA_FORMS_PATH = 'customer/captcha/forms';
    private const CAPTCHA_MODE_ALWAYS = 'always';
    private const CAPTCHA_MODE_AFTER_FAIL = 'after_fail';
    private const CAPTCHA_ATTEMPTS_PATH = 'customer/captcha/failed_attempts_login';
    private const CAPTCHA_ALWAYS_FOR_PATH = 'customer/captcha/always_for/';

    /** The image CAPTCHA forms of the checkout: inline login, coupon, place order. */
    private const CAPTCHA_FORMS = ['user_login', 'sales_rule_coupon_request', 'payment_processing_request'];
    private const GIFT_MESSAGE_MODULE = 'Magento_GiftMessage';

    private const DEFAULT_STREET_LINES = 2;

    private const FREE_METHOD = 'free';

    /** The renderer entries whose row the application draws with a description. */
    private const DESCRIBED_ENTRY_TYPES = [
        RendererPool::TYPE_REDIRECT,
        RendererPool::TYPE_REDIRECT_BEFORE_ORDER,
        RendererPool::TYPE_FORM,
    ];

    /**
     * Time slots of a day the `delivery-date` kit lists as radio rows; above
     * it the kit draws a select (`SLOT_RADIO_LIMIT` of `kits/delivery-date.ts`).
     */
    public const DELIVERY_SLOT_RADIO_LIMIT = 4;

    /** Where a declared address field keeps a value that belongs to the order (`components/address-fields.ts`). */
    private const ORDER_FIELD_TARGET = 'extension_attributes';

    /** The control types of a declared address field (`TYPES` of `components/address-fields.ts`). */
    private const ADDRESS_FIELD_TYPES = ['text', 'tel', 'email', 'date', 'select', 'checkbox'];

    /** The in-store pickup rate the application leaves out of the stored rate list (`isPickupRate()`). */
    private const PICKUP_CARRIER = 'instore';
    private const PICKUP_METHOD = 'pickup';

    /** The delivery modes of `getDeliveryMode()`: an order delivered to the shopper, or collected in store. */
    public const DELIVERY_MODE_SHIP = 'ship';
    public const DELIVERY_MODE_PICKUP = 'pickup';

    /** The name on a pickup address that leaves out the "who collects" fields (`nameOnAddress`). */
    private const NAME_ON_ADDRESS_STORE = 'store';

    /** `utils/distance.ts`: the units of the distance line of a pickup card. */
    private const METERS_PER_MILE = 1609.344;
    private const FEET_PER_METER = 3.280839895;

    /** Control characters the browser drops from a summary text (`plainMessage()`). */
    private const CONTROL_CHARACTERS = '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/';

    /** What the browser's `String.prototype.trim()` removes besides the ASCII white space. */
    private const JS_TRIM = '/^[\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+'
        . '|[\s\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]+$/u';

    /** `YYYY-MM-DD`, the civil date of a delivery day; `\z` refuses a trailing line break like the browser's `$`. */
    private const CIVIL_DATE_PATTERN = '/^(\d{4})-(\d{2})-(\d{2})\z/';

    /** Braintree methods that cannot take a payment without a client token. */
    private const CLIENT_TOKEN_METHODS = ['braintree', 'braintree_paypal', 'braintree_googlepay'];

    /** Braintree ACH Direct Debit: US merchants, charged in US dollars. */
    private const BRAINTREE_ACH = 'braintree_ach_direct_debit';

    /** Braintree local payment methods (iDEAL, Bancontact, BLIK, ...). */
    private const BRAINTREE_LPM = 'braintree_local_payment';

    /** Braintree Venmo: US merchants. */
    private const BRAINTREE_VENMO = 'braintree_venmo';

    /** The local payment method the checkout does not offer. */
    private const LPM_PAY_UPON_INVOICE = 'pay_upon_invoice';

    /**
     * Payment method codes the first-party renderer entries serve
     * (`etc/frontend/di.xml`, `Model\Payment\RendererPool`). Used only when
     * the page carries no `hyperion.paymentRenderers` list (the provider is
     * missing): every other method then keeps the taller "not supported" row.
     */
    public const SUPPORTED_PAYMENT_METHODS = [
        'checkmo',
        'banktransfer',
        'cashondelivery',
        'free',
        'purchaseorder',
        'braintree',
        'braintree_paypal',
        'braintree_cc_vault',
        'braintree_paypal_vault',
        'braintree_googlepay',
        'braintree_googlepay_vault',
        'braintree_ach_direct_debit',
        'braintree_ach_direct_debit_vault',
        'braintree_local_payment',
        'braintree_venmo',
        'braintree_venmo_vault',
        'paypal_express',
        'payflow_express',
    ];

    private ?Quote $quote = null;
    private bool $quoteLoaded = false;

    /** @var array<int, array{options: int}>|null */
    private ?array $items = null;

    /** @var array<int, array{lines: int}>|null */
    private ?array $savedAddressCards = null;

    /**
     * @param CheckoutSession $checkoutSession
     * @param CustomerSession $customerSession
     * @param CustomerRepositoryInterface $customerRepository
     * @param ScopeConfigInterface $scopeConfig
     * @param AddressHelper $addressHelper
     * @param ConfigurationPool $configurationPool
     * @param ModuleManager $moduleManager
     * @param LoggerInterface $logger
     * @param CaptchaConfigProvider $captchaConfigProvider
     */
    public function __construct(
        private readonly CheckoutSession $checkoutSession,
        private readonly CustomerSession $customerSession,
        private readonly CustomerRepositoryInterface $customerRepository,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly AddressHelper $addressHelper,
        private readonly ConfigurationPool $configurationPool,
        private readonly ModuleManager $moduleManager,
        private readonly LoggerInterface $logger,
        private readonly CaptchaConfigProvider $captchaConfigProvider
    ) {
    }

    /**
     * One entry per visible quote item, with the number of option lines the
     * summary prints under its name (the same options core's checkout
     * configuration lists for the item).
     *
     * @return array<int, array{options: int}>
     */
    public function getItems(): array
    {
        if ($this->items !== null) {
            return $this->items;
        }
        $this->items = [];
        $quote = $this->getQuote();
        if ($quote === null) {
            return $this->items;
        }
        try {
            foreach ($quote->getAllVisibleItems() as $item) {
                $this->items[] = ['options' => $this->countOptionLines($item)];
            }
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::getItems -- ' . $e->getMessage());
        }
        return $this->items;
    }

    /**
     * @return int
     */
    public function getItemCount(): int
    {
        return count($this->getItems());
    }

    /**
     * A virtual quote has no shipping section and enters its address in the payment section.
     *
     * @return bool
     */
    public function isVirtual(): bool
    {
        try {
            return (bool) $this->getQuote()?->isVirtual();
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::isVirtual -- ' . $e->getMessage());
            return false;
        }
    }

    /**
     * @return bool
     */
    public function isLoggedIn(): bool
    {
        try {
            return (bool) $this->customerSession->isLoggedIn();
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::isLoggedIn -- ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Saved addresses of the customer, at most MAX_SAVED_ADDRESSES; 0 for a guest.
     *
     * With at least one the application shows the address cards instead of the form.
     *
     * @return int
     */
    public function getSavedAddressCount(): int
    {
        return count($this->getSavedAddressCards());
    }

    /**
     * One entry per saved address card, with the text lines the card prints:
     * the name, the street, the city line and the country, plus the company
     * and the telephone when the address has them.
     *
     * @return array<int, array{lines: int}>
     */
    public function getSavedAddressCards(): array
    {
        if ($this->savedAddressCards !== null) {
            return $this->savedAddressCards;
        }
        $this->savedAddressCards = [];
        if (!$this->isLoggedIn()) {
            return $this->savedAddressCards;
        }
        try {
            $addresses = $this->customerRepository
                ->getById((int) $this->customerSession->getCustomerId())
                ->getAddresses();
            foreach (array_slice($addresses ?? [], 0, self::MAX_SAVED_ADDRESSES) as $address) {
                $lines = 4;
                if (trim((string) $address->getCompany()) !== '') {
                    $lines++;
                }
                if (trim((string) $address->getTelephone()) !== '') {
                    $lines++;
                }
                $this->savedAddressCards[] = ['lines' => $lines];
            }
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::getSavedAddressCards -- ' . $e->getMessage());
        }
        return $this->savedAddressCards;
    }

    /**
     * The checkout configuration the page hands to the application, decoded
     * once so the skeleton counts the very lists the application starts with.
     *
     * @param string $configJson
     * @return array<string, mixed>
     */
    public function readConfig(string $configJson): array
    {
        try {
            $config = json_decode($configJson, true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::readConfig -- ' . $e->getMessage());
            return [];
        }
        return is_array($config) ? $config : [];
    }

    /**
     * The rows of the payment method list at the application's first frame,
     * top to bottom: the methods the configuration already carries (the
     * initial state of a quote with a confirmed shipping method, or core's
     * list for a virtual quote). Empty when the application starts without
     * a list.
     *
     * A checkout that starts in pickup mode (`getDeliveryMode()`) lists the
     * initial methods only when the quote confirmed the pickup rate and holds
     * a billing address of its own (`hydratePickupPaymentMethods()` of
     * `store/hydrate.ts`), and leaves out the codes the in-store pickup entry
     * lists in `options.blockedPaymentMethods` (`applyDeliveryMode()`, read
     * by `offeredPaymentMethods()` of `utils/payment-offer.ts`) before the
     * other rules.
     *
     * The same rules as the application: at a zero grand total only `free`
     * is listed when it is offered; a vault method has no row of its own but
     * one per stored token of the customer, ahead of the other methods, when
     * the bundle has a module for it; a method its gateway module marks as
     * not presentable (`payment.<code>.isVisible` false) has no row.
     * A method is served when an entry of `hyperion.paymentRenderers` (the
     * list the application matches with, `RendererPool::matchEmitted()`)
     * renders it. A method nobody serves has no row, as the application hides
     * it from shoppers, except when `hyperion.debug.showUnsupportedPayments`
     * is on: it then keeps the taller row of the diagnostic line, marked
     * `supported` false. Every served row has the same collapsed height
     * whatever renders it (a built-in element, a form, a redirect, a third
     * party element) apart from its description and logo: a row's body exists
     * only once the method is selected.
     *
     * A method its entry lists in `withheld` has no row, not even a
     * diagnostic one. The title is the one of `methods[code]` of the entry
     * when it gives one; the description and the logo come from there, else
     * from the entry (null for a stored token and a method nobody serves, and
     * the row of an element has no description).
     *
     * @param array<string, mixed> $config
     * @return array<int, array{title: string, supported: bool, description: string|null, logoUrl: string|null}>
     */
    public function getPaymentRows(array $config): array
    {
        $methods = $this->firstFramePaymentMethods($config);
        if ($methods === null) {
            return [];
        }
        $renderers = $this->paymentRenderers($config);
        $showUnsupported = $renderers === null
            || ($config['hyperion']['debug']['showUnsupportedPayments'] ?? false) === true;
        return array_column($this->renderedPayments($config, $methods, $renderers, $showUnsupported), 'row');
    }

    /**
     * The payment rows of a method list, each with the code of its method,
     * by the rules of `getPaymentRows()`.
     *
     * @param array<string, mixed> $config
     * @param array<mixed> $methods
     * @param array<mixed>|null $renderers
     * @param bool $showUnsupported
     * @return list<array{code: string, row: array{title: string, supported: bool, description: string|null, logoUrl: string|null}}>
     */
    private function renderedPayments(array $config, array $methods, ?array $renderers, bool $showUnsupported): array
    {
        $blocked = $this->blockedPaymentMethods($config);
        $vault = $this->vaultTokenCounts($config);
        $tokenRows = [];
        $rows = [];
        $free = null;
        foreach ($methods as $method) {
            $code = is_array($method) ? (string) ($method['code'] ?? '') : '';
            if ($code === '' || in_array($code, $blocked, true) || !$this->isPresentable($config, $code)) {
                continue;
            }
            $entry = $this->servingEntry($renderers, $code);
            if ($this->isWithheld($entry, $code)) {
                continue;
            }
            $served = $entry !== null;
            if (isset($vault[$code])) {
                $tokens = $served ? $vault[$code] : 0;
                for ($i = 0; $i < $tokens; $i++) {
                    $tokenRows[] = ['code' => $code, 'row' => [
                        'title' => (string) ($method['title'] ?? ''),
                        'supported' => true,
                        'description' => null,
                        'logoUrl' => null,
                    ]];
                }
                continue;
            }
            if (!$served && !$showUnsupported) {
                continue;
            }
            $row = ['code' => $code, 'row' => [
                'title' => $this->rowText($entry, $code, 'title') ?? (string) ($method['title'] ?? ''),
                'supported' => $served,
                'description' => $this->rowText($entry, $code, 'description'),
                'logoUrl' => $this->rowText($entry, $code, 'logoUrl'),
            ]];
            if ($code === self::FREE_METHOD) {
                $free = $row;
            }
            $rows[] = $row;
        }
        $grandTotal = $config['totalsData']['grand_total'] ?? null;
        if ($free !== null && is_numeric($grandTotal) && abs((float) $grandTotal) < 0.005) {
            return [$free];
        }
        return array_merge($tokenRows, $rows);
    }

    /**
     * The payment methods the application holds at its first frame; null when it holds no list.
     *
     * The initial state of the quote, else core's list. In pickup mode the
     * initial state counts only when the quote confirmed the pickup rate and
     * holds a billing address of its own; core's list stays otherwise.
     *
     * @param array<string, mixed> $config
     * @return array<mixed>|null
     */
    private function firstFramePaymentMethods(array $config): ?array
    {
        $initial = $config['hyperion']['initial'] ?? null;
        $initialMethods = is_array($initial) ? ($initial['paymentMethods'] ?? null) : null;
        if ($this->getDeliveryMode($config) === self::DELIVERY_MODE_PICKUP) {
            $seeded = is_array($initial)
                && $this->isPickupRate($initial['appliedShippingMethod'] ?? null)
                && $this->hasOwnBillingAddress($config);
            $methods = $seeded ? ($initialMethods ?? []) : ($config['paymentMethods'] ?? []);
        } else {
            $methods = is_array($initialMethods) ? $initialMethods : ($config['paymentMethods'] ?? []);
        }
        return is_array($methods) ? $methods : null;
    }

    /**
     * Whether the quote holds a billing address entered on its own, as the
     * application hydrates it (`hydrateCustomer()` / `hydrateGuest()` of
     * `store/hydrate.ts`): for a customer (`customerData` with an `id`) the
     * quote addresses of the initial state with a billing address and
     * `billingSameAsShipping` off, for a guest the billing address of
     * `hyperion.guestQuote`.
     *
     * @param array<string, mixed> $config
     * @return bool
     */
    private function hasOwnBillingAddress(array $config): bool
    {
        $customer = $config['customerData'] ?? null;
        if (is_array($customer) && array_key_exists('id', $customer)) {
            $initial = $config['hyperion']['initial'] ?? null;
            $addresses = is_array($initial) ? ($initial['quoteAddresses'] ?? null) : null;
            $billing = is_array($addresses) ? ($addresses['billing'] ?? null) : null;
            return is_array($addresses) && empty($addresses['billingSameAsShipping'])
                && is_array($billing) && $billing !== [];
        }
        $guest = $config['hyperion']['guestQuote'] ?? null;
        $billing = is_array($guest) ? ($guest['billingAddress'] ?? null) : null;
        return is_array($billing) && $billing !== [];
    }

    /**
     * The payment method codes pickup mode does not offer: the strings of the
     * in-store pickup entry's `options.blockedPaymentMethods` when the
     * checkout starts in pickup mode, none otherwise.
     *
     * @param array<string, mixed> $config
     * @return string[]
     */
    private function blockedPaymentMethods(array $config): array
    {
        if ($this->getDeliveryMode($config) !== self::DELIVERY_MODE_PICKUP) {
            return [];
        }
        $options = $this->storePickupEntry($config)['options'] ?? null;
        $blocked = is_array($options) ? ($options['blockedPaymentMethods'] ?? null) : null;
        if (!is_array($blocked) || !array_is_list($blocked)) {
            return [];
        }
        return array_values(array_filter($blocked, 'is_string'));
    }

    /**
     * The entries of the shipping method list at the application's first
     * frame, top to bottom: `rate` for a method row, `heading` for the
     * subheading of a carrier that offers several methods, `text` for the
     * one line shown while the address is not enough for rates, `loading`
     * for a placeholder row while the rates of a known address are asked.
     * The in-store pickup rate is no row: the application leaves it out of
     * the stored list (`isPickupRate()` of `store/delivery-mode-actions.ts`).
     *
     * @param array<string, mixed> $config
     * @return array<int, string>
     */
    public function getShippingRows(array $config): array
    {
        $initial = $config['hyperion']['initial'] ?? null;
        $stored = is_array($initial) ? ($initial['shippingMethods'] ?? null) : null;
        $methods = is_array($stored)
            ? array_values(array_filter($stored, fn (mixed $method): bool => !$this->isPickupRate($method)))
            : [];
        if ($methods === []) {
            return $this->getSavedAddressCount() > 0 ? ['loading', 'loading'] : ['text'];
        }
        $perCarrier = [];
        foreach ($methods as $method) {
            if ($this->isUsableRate($method)) {
                $carrier = (string) ($method['carrier_code'] ?? '');
                $perCarrier[$carrier] = ($perCarrier[$carrier] ?? 0) + 1;
            }
        }
        $rows = [];
        $headed = [];
        foreach ($methods as $method) {
            $carrier = is_array($method) ? (string) ($method['carrier_code'] ?? '') : '';
            if ($this->isUsableRate($method) && ($perCarrier[$carrier] ?? 0) > 1 && !isset($headed[$carrier])) {
                $headed[$carrier] = true;
                $rows[] = 'heading';
            }
            $rows[] = 'rate';
        }
        return $rows;
    }

    /**
     * The first-party kits the checkout draws under the shipping methods for the rate the page starts with,
     * in the order it draws them.
     *
     * The same rules as the shipping extension host of the application
     * (`shipping-extension-host.ts`): the entries of `hyperion.shippingExtensions`
     * in `sortOrder` (list order on a tie), of the `after-methods` slot, that
     * are active for the starting rate (`startingShippingRate()`): an entry
     * without `match` always, an entry with one when the rate fits it (each
     * part an exact code, `*`, or a pattern between slashes matching the
     * whole code). Only the kits `delivery-note` and `delivery-date` have a
     * record; a malformed entry has none. A virtual quote has no shipping step.
     *
     * `delivery-note`: `label` (empty for the kit's own label) and `leaveSafe`.
     * `delivery-date` (`kits/delivery-date.ts`): the day control is one
     * field of the same height whatever the number of days (a select or a
     * date input); `slots` the labels of the time slots offered for the day
     * the entry's value holds and `slotPicker` how the kit draws them:
     * `radios` up to DELIVERY_SLOT_RADIO_LIMIT slots, `select` above. A rate
     * with no selectable day has no record, as the kit renders nothing.
     *
     * A checkout that starts in pickup mode (`getDeliveryMode()`) draws no
     * method list, and no kit under it.
     *
     * @param array<string, mixed> $config the decoded checkout configuration (readConfig())
     * @return array<int, array<string, mixed>>
     */
    public function getShippingKitRows(array $config): array
    {
        $entries = $config['hyperion']['shippingExtensions'] ?? null;
        if (!is_array($entries) || $entries === [] || $this->isVirtual()
            || $this->getDeliveryMode($config) === self::DELIVERY_MODE_PICKUP
        ) {
            return [];
        }
        $rate = $this->startingShippingRate($config);
        $rows = [];
        foreach ($this->sortedShippingEntries($entries) as $entry) {
            $kit = $entry['kit'] ?? null;
            if (($entry['slot'] ?? null) !== ExtensionPool::SLOT_AFTER_METHODS
                || ($kit !== ExtensionPool::KIT_DELIVERY_NOTE && $kit !== ExtensionPool::KIT_DELIVERY_DATE)
            ) {
                continue;
            }
            $match = $entry['match'] ?? null;
            $options = $entry['options'] ?? [];
            if (($match !== null && !$this->isShippingMatch($match)) || !is_array($options)) {
                continue;
            }
            if ($match !== null && ($rate === null || !$this->matchesShippingRate($match, $rate))) {
                continue;
            }
            if ($kit === ExtensionPool::KIT_DELIVERY_NOTE) {
                $label = $options['label'] ?? null;
                $rows[] = [
                    'id' => $entry['id'],
                    'kit' => $kit,
                    'label' => is_string($label) ? trim($label) : '',
                    'leaveSafe' => $this->isOn($options['leaveSafe'] ?? null),
                ];
                continue;
            }
            // The kit gets no method for an entry without `match`.
            $code = $match !== null && $rate !== null ? $rate['carrier_code'] . '_' . $rate['method_code'] : null;
            $row = $this->deliveryDateRow((string) $entry['id'], $options, $entry['value'] ?? null, $code);
            if ($row !== null) {
                $rows[] = $row;
            }
        }
        return $rows;
    }

    /**
     * The delivery mode the checkout starts in, or null when the page has no delivery mode control.
     *
     * The rules of the application: the in-store pickup entry is the first
     * entry of `hyperion.shippingExtensions` with the kit `store-pickup`
     * (`storePickupEntry()` of `store/delivery-mode-actions.ts`). The control
     * is drawn when that entry can serve the cart (`options.available` true,
     * `availableStorePickup()`) and on a quote already collected in store,
     * even when the store can no longer serve it (`hasDeliveryModeControl()`
     * of `components/checkout-shipping.ts`). The checkout starts in pickup
     * mode when the method core emits for the quote (`selectedShippingMethod`)
     * is the pickup rate and the entry holds a value (`isPickupQuote()`, read
     * by `store/hydrate.ts`). A virtual quote has no shipping step.
     *
     * @param array<string, mixed> $config
     * @return string|null 'ship' or 'pickup'
     */
    public function getDeliveryMode(array $config): ?string
    {
        if ($this->isVirtual()) {
            return null;
        }
        $entry = $this->storePickupEntry($config);
        if ($entry === null) {
            return null;
        }
        if (($entry['value'] ?? null) !== null && $this->isPickupRate($config['selectedShippingMethod'] ?? null)) {
            return self::DELIVERY_MODE_PICKUP;
        }
        $options = $entry['options'] ?? null;

        return is_array($options) && ($options['available'] ?? null) === true ? self::DELIVERY_MODE_SHIP : null;
    }

    /**
     * The pickup panel the checkout draws in the place of the address form when it starts in pickup mode.
     *
     * Null unless `getDeliveryMode()` is `pickup` and the entry's value
     * restores a store: `value.state.location` with a code and a name, as
     * the kit reads it (`restoredLocation()` and `parseLocation()` of
     * `components/kits/store-pickup.ts`); a value without one makes the kit
     * open its search, which has no record here. The record describes the
     * kit's restored first render, box by box:
     *
     *   - `id`, `kit`: the entry id and `store-pickup`;
     *   - `contact`: the "who collects the order" fields are drawn (every
     *     `nameOnAddress` but `store`);
     *   - `card`: the text lines of the selected card under its heading, in
     *     order (`components/points/point-card.ts`): the name, the address
     *     line ("street, postcode city", the parts the store has) and the
     *     distance when the location carries `hyperion_distance_km`, written
     *     like the kit writes it for an English locale;
     *   - `phone`: the telephone line of the card, '' without one;
     *   - `description`: the open "Opening hours and information" details
     *     (a description that is not blank);
     *   - `map`: the "Show map" button (`options.map` with a module URL);
     *   - `directions`: the "Get directions" link of the card
     *     (`options.directionsUrl` is a web address and the location has
     *     both coordinates).
     *
     * @param array<string, mixed> $config
     * @return array<string, mixed>|null
     */
    public function getPickupPanelRow(array $config): ?array
    {
        if ($this->getDeliveryMode($config) !== self::DELIVERY_MODE_PICKUP) {
            return null;
        }
        $entry = $this->storePickupEntry($config) ?? [];
        $id = $entry['id'] ?? null;
        $value = $entry['value'] ?? null;
        $state = $this->isRecord($value) ? ($value['state'] ?? null) : null;
        $location = $this->isRecord($state) ? ($state['location'] ?? null) : null;
        if (!is_string($id) || $id === '' || !is_array($location) || !$this->isRecord($location)) {
            return null;
        }
        $name = $this->jsTrim($this->text($location['name'] ?? null));
        if ($name === '' || $this->jsTrim($this->text($location['pickup_location_code'] ?? null)) === '') {
            return null;
        }
        $options = $entry['options'] ?? null;
        $options = is_array($options) && $this->isRecord($options) ? $options : [];

        $card = [$name];
        $address = $this->pickupAddressLine($location);
        if ($address !== '') {
            $card[] = $address;
        }
        $extension = $location['extension_attributes'] ?? null;
        $km = is_array($extension) ? $this->finiteNumber($extension['hyperion_distance_km'] ?? null) : null;
        $distance = $km === null ? '' : $this->distanceText($km, ($options['distanceUnit'] ?? null) === 'mi');
        if ($distance !== '') {
            $card[] = $distance;
        }
        $description = $location['description'] ?? null;
        $map = $options['map'] ?? null;

        return [
            'id' => $id,
            'kit' => ExtensionPool::KIT_STORE_PICKUP,
            'contact' => ($options['nameOnAddress'] ?? null) !== self::NAME_ON_ADDRESS_STORE,
            'card' => $card,
            'phone' => $this->jsTrim($this->text($location['phone'] ?? null)),
            'description' => is_string($description) && $this->jsTrim($description) !== '',
            'map' => is_array($map) && $this->isRecord($map)
                && $this->jsTrim($this->text($map['moduleUrl'] ?? null)) !== '',
            'directions' => $this->hasDirections($options['directionsUrl'] ?? null, $location),
        ];
    }

    /**
     * The read-only card the address step starts with when the quote ships
     * to a pickup point an extension put in place of the typed address.
     *
     * The rule of the application (`extension/restored-override.ts`, applied
     * by `store/hydrate.ts`): outside pickup mode, the first shipping
     * extension entry in the host's order with the kit `pickup-points`,
     * `options.overrideAddress` true and a `match` that fits the starting
     * rate, whose value holds `state.point.address` with a country; and a
     * shipping address of the quote that is its own (a guest's, or a
     * customer's without an address book id). The card shows that address
     * as `components/address-card.ts` writes it, line by line:
     *
     *   - `lines`: the full name, the company when there is one, the street
     *     lines joined by ", ", the city line ("city, region, postcode", the
     *     parts the address has; the region only with a region id), the
     *     country's name, the telephone when there is one;
     *   - `separateBilling`: the payment section draws no "same as shipping"
     *     box (`options.separateBilling`).
     *
     * @param array<string, mixed> $config the decoded checkout configuration (readConfig())
     * @return array{id: string, lines: string[], separateBilling: bool}|null
     */
    public function getReplacedAddressCard(array $config): ?array
    {
        $entries = $config['hyperion']['shippingExtensions'] ?? null;
        if (!is_array($entries) || $entries === [] || $this->isVirtual()
            || $this->getDeliveryMode($config) === self::DELIVERY_MODE_PICKUP
        ) {
            return null;
        }
        $rate = $this->startingShippingRate($config);
        $address = $this->quoteShippingAddress($config);
        if ($rate === null || $address === null) {
            return null;
        }
        foreach ($this->sortedShippingEntries($entries) as $entry) {
            $options = $entry['options'] ?? null;
            $match = $entry['match'] ?? null;
            if (($entry['kit'] ?? null) !== ExtensionPool::KIT_PICKUP_POINTS
                || !is_array($options) || ($options['overrideAddress'] ?? null) !== true
                || !$this->isRecord($match) || !$this->isShippingMatch($match)
                || !$this->matchesShippingRate($match, $rate)
                || !$this->restoresPointAddress($entry['value'] ?? null)
            ) {
                continue;
            }
            return [
                'id' => (string) $entry['id'],
                'lines' => $this->addressCardLines($address, $config),
                'separateBilling' => ($options['separateBilling'] ?? null) === true,
            ];
        }
        return null;
    }

    /**
     * Whether a value's `state.point.address` holds a country (`restoresPointAddress()` of the application).
     *
     * @param mixed $value
     * @return bool
     */
    private function restoresPointAddress(mixed $value): bool
    {
        $state = $this->isRecord($value) ? ($value['state'] ?? null) : null;
        $point = $this->isRecord($state) ? ($state['point'] ?? null) : null;
        $address = $this->isRecord($point) ? ($point['address'] ?? null) : null;
        $country = $this->isRecord($address) ? ($address['country_id'] ?? null) : null;

        return is_string($country) && $this->jsTrim($country) !== '';
    }

    /**
     * The quote's own shipping address as the configuration carries it: a
     * guest's (`hyperion.guestQuote`), or a customer's from the initial state
     * without an address book id. Null without a country.
     *
     * @param array<string, mixed> $config
     * @return array<string, mixed>|null
     */
    private function quoteShippingAddress(array $config): ?array
    {
        $customer = $config['customerData'] ?? null;
        if (is_array($customer) && array_key_exists('id', $customer)) {
            $initial = $config['hyperion']['initial'] ?? null;
            $addresses = is_array($initial) ? ($initial['quoteAddresses'] ?? null) : null;
            $address = is_array($addresses) ? ($addresses['shipping'] ?? null) : null;
            $bookId = is_array($address) ? $this->fieldText($address['customer_address_id'] ?? null) : '';
            if ($bookId !== '' && $bookId !== '0') {
                return null;
            }
        } else {
            $guest = $config['hyperion']['guestQuote'] ?? null;
            $address = is_array($guest) ? ($guest['shippingAddress'] ?? null) : null;
        }
        return is_array($address) && $this->fieldText($address['country_id'] ?? null) !== '' ? $address : null;
    }

    /**
     * The lines `<address-card>` draws for a quote address (`normaliseQuoteAddress()`, then `render()`).
     *
     * @param array<string, mixed> $address
     * @param array<string, mixed> $config
     * @return string[]
     */
    private function addressCardLines(array $address, array $config): array
    {
        $field = fn (string $key): string => $this->fieldText($address[$key] ?? null);
        $name = implode(' ', array_filter(
            [$field('prefix'), $field('firstname'), $field('middlename'), $field('lastname'), $field('suffix')],
            static fn (string $part): bool => $part !== ''
        ));
        $street = $address['street'] ?? null;
        $streetLines = array_filter(
            array_map(fn ($line): string => $this->fieldText($line), is_array($street) ? $street : [$street]),
            static fn (string $line): bool => $line !== ''
        );
        // The region shows only as the record a region id gives it.
        $regionId = $field('region_id');
        $region = ctype_digit($regionId) && (int) $regionId > 0 ? $field('region') : '';
        $country = $field('country_id');
        $countries = $config['directoryData'] ?? null;
        $countryName = is_array($countries) && is_array($countries[$country] ?? null)
            ? ($countries[$country]['name'] ?? null) : null;

        $lines = [$name];
        if ($field('company') !== '') {
            $lines[] = $field('company');
        }
        $lines[] = implode(', ', $streetLines);
        $lines[] = implode(', ', array_filter(
            [$field('city'), $region, $field('postcode')],
            static fn (string $part): bool => $part !== ''
        ));
        $lines[] = is_string($countryName) && $countryName !== '' ? $countryName : $country;
        if ($field('telephone') !== '') {
            $lines[] = $field('telephone');
        }
        return $lines;
    }

    /**
     * The application's `text()` of a configuration value: a string or a number, trimmed; '' otherwise.
     *
     * @param mixed $raw
     * @return string
     */
    private function fieldText(mixed $raw): string
    {
        return $this->jsTrim($this->text($raw));
    }

    /**
     * The lines the order summary draws under its shipping row at the first
     * frame: one per shipping extension entry, of any slot, that is active
     * for the starting rate and whose value holds a summary.
     *
     * The rules of the application (`components/shipping-extension-host.ts`):
     * the value the server emitted for an entry (`cleanShippingValue()`; a
     * later entry with the same id takes its place) is the entry's value
     * while it is active (`activeRateKey()`), and `renderSummaries()` draws
     * one line for each active value whose `summary` has a label or a line
     * that is not blank. The starting rate is the pickup rate when the
     * checkout starts in pickup mode (`getDeliveryMode()`), otherwise the
     * rate of `getShippingKitRows()`; an entry without `match` is active for
     * every rate and without one. A virtual quote has no shipping row, a
     * malformed entry or value has no line.
     *
     * @param array<string, mixed> $config the decoded checkout configuration (readConfig())
     * @return int
     */
    public function getShippingSummaryLineCount(array $config): int
    {
        $entries = $config['hyperion']['shippingExtensions'] ?? null;
        if (!is_array($entries) || $entries === [] || $this->isVirtual()) {
            return 0;
        }
        $rate = $this->getDeliveryMode($config) === self::DELIVERY_MODE_PICKUP
            ? ['carrier_code' => self::PICKUP_CARRIER, 'method_code' => self::PICKUP_METHOD]
            : $this->startingShippingRate($config);
        $summaries = [];
        $active = [];
        foreach ($this->sortedShippingEntries($entries) as $entry) {
            $id = (string) $entry['id'];
            $value = $entry['value'] ?? null;
            if (is_array($value) && $this->isRecord($value)) {
                $summaries[$id] = $this->hasSummary($value);
            }
            $match = $entry['match'] ?? null;
            if ($match !== null
                && (!$this->isShippingMatch($match) || $rate === null || !$this->matchesShippingRate($match, $rate))
            ) {
                continue;
            }
            $active[$id] = true;
        }
        $count = 0;
        foreach (array_keys($active) as $id) {
            if ($summaries[$id] ?? false) {
                $count++;
            }
        }
        return $count;
    }

    /**
     * The first entry of kit `store-pickup` of the shipping extension list; null without one.
     *
     * @param array<string, mixed> $config
     * @return array<string, mixed>|null
     */
    private function storePickupEntry(array $config): ?array
    {
        $entries = $config['hyperion']['shippingExtensions'] ?? null;
        if (!is_array($entries) || !array_is_list($entries)) {
            return null;
        }
        foreach ($entries as $entry) {
            if (is_array($entry) && ($entry['kit'] ?? null) === ExtensionPool::KIT_STORE_PICKUP) {
                return $entry;
            }
        }
        return null;
    }

    /**
     * Whether a rate is the in-store pickup rate (`isPickupRate()`).
     *
     * @param mixed $rate
     * @return bool
     */
    private function isPickupRate(mixed $rate): bool
    {
        return is_array($rate)
            && ($rate['carrier_code'] ?? null) === self::PICKUP_CARRIER
            && ($rate['method_code'] ?? null) === self::PICKUP_METHOD;
    }

    /**
     * Whether an entry value's `summary` gives a line: a label or one line that
     * is a text with something left once control characters and spaces go
     * (`plainMessage()` of `extension/public-error.ts`).
     *
     * @param array<mixed> $value
     * @return bool
     */
    private function hasSummary(array $value): bool
    {
        $summary = $value['summary'] ?? null;
        if (!is_array($summary) || !$this->isRecord($summary)) {
            return false;
        }
        if ($this->isPlainText($summary['label'] ?? null)) {
            return true;
        }
        $lines = $summary['lines'] ?? null;
        if (!is_array($lines) || !array_is_list($lines)) {
            return false;
        }
        foreach ($lines as $line) {
            if ($this->isPlainText($line)) {
                return true;
            }
        }
        return false;
    }

    /**
     * @param mixed $raw
     * @return bool
     */
    private function isPlainText(mixed $raw): bool
    {
        return is_string($raw) && $this->jsTrim((string) preg_replace(self::CONTROL_CHARACTERS, '', $raw)) !== '';
    }

    /**
     * A JSON object as decoded into an array; a list is not one (an empty array may be either).
     *
     * @param mixed $raw
     * @return bool
     */
    private function isRecord(mixed $raw): bool
    {
        return is_array($raw) && ($raw === [] || !array_is_list($raw));
    }

    /**
     * The browser's `trim()`: the Unicode spaces and line terminators go too.
     *
     * @param string $text
     * @return string
     */
    private function jsTrim(string $text): string
    {
        return preg_replace(self::JS_TRIM, '', $text) ?? trim($text);
    }

    /**
     * The kit's `text()`: a string as it is, a finite number written out, '' otherwise.
     *
     * @param mixed $raw
     * @return string
     */
    private function text(mixed $raw): string
    {
        if (is_string($raw)) {
            return $raw;
        }
        if (is_int($raw) || (is_float($raw) && is_finite($raw))) {
            return (string) $raw;
        }
        return '';
    }

    /**
     * The kit's `finite()`: a finite number, or a text that is one; null otherwise.
     *
     * @param mixed $raw
     * @return float|null
     */
    private function finiteNumber(mixed $raw): ?float
    {
        if (is_int($raw) || is_float($raw)) {
            return is_finite((float) $raw) ? (float) $raw : null;
        }
        if (!is_string($raw)) {
            return null;
        }
        $text = $this->jsTrim($raw);
        return $text !== '' && is_numeric($text) && is_finite((float) $text) ? (float) $text : null;
    }

    /**
     * `addressLine()` of `components/points/point-text.ts`: the street as the
     * store holds it, then "postcode city", the parts that are not empty.
     *
     * @param array<mixed> $location
     * @return string
     */
    private function pickupAddressLine(array $location): string
    {
        $street = $this->text($location['street'] ?? null);
        if ($this->jsTrim($street) === '') {
            $street = '';
        }
        $place = implode(' ', array_filter(
            [$this->text($location['postcode'] ?? null), $this->text($location['city'] ?? null)],
            static fn (string $part): bool => $part !== ''
        ));
        return implode(', ', array_filter([$street, $place], static fn (string $part): bool => $part !== ''));
    }

    /**
     * `formatDistance()` of `utils/distance.ts` in English: meters rounded to
     * 10 below one kilometer, kilometers with one decimal below 10, without
     * above; feet below a tenth of a mile, miles likewise. '' for a negative
     * distance.
     *
     * @param float $km
     * @param bool $miles
     * @return string
     */
    private function distanceText(float $km, bool $miles): string
    {
        // `Math.round()`: halves go up.
        $meters = floor($km * 1000 + 0.5);
        if ($meters < 0) {
            return '';
        }
        if ($miles) {
            $mi = $meters / self::METERS_PER_MILE;
            if ($mi < 0.1) {
                return $this->numberText(floor($meters * self::FEET_PER_METER / 10 + 0.5) * 10, 0) . ' ft';
            }
            return $this->numberText($mi, $mi < 9.95 ? 1 : 0) . ' mi';
        }
        $rounded = floor($meters / 10 + 0.5) * 10;
        if ($rounded < 1000) {
            return $this->numberText($rounded, 0) . ' m';
        }
        $kilometers = $meters / 1000;
        return $this->numberText($kilometers, $kilometers < 9.95 ? 1 : 0) . ' km';
    }

    /**
     * A number with at most `$digits` decimals and grouped thousands; a trailing `.0` goes.
     *
     * @param float $value
     * @param int $digits
     * @return string
     */
    private function numberText(float $value, int $digits): string
    {
        $text = number_format($value, $digits, '.', ',');
        return $digits > 0 ? (string) preg_replace('/\.0+$/', '', $text) : $text;
    }

    /**
     * Whether the card has its directions link (`_directionsUrl()` of the kit,
     * `webUrl()` of the card): a template, both coordinates, and an address
     * that is relative to the page or of the `http` / `https` scheme.
     *
     * @param mixed $template
     * @param array<mixed> $location
     * @return bool
     */
    private function hasDirections(mixed $template, array $location): bool
    {
        $url = $this->jsTrim($this->text($template));
        if ($url === ''
            || $this->finiteNumber($location['latitude'] ?? null) === null
            || $this->finiteNumber($location['longitude'] ?? null) === null
        ) {
            return false;
        }
        if (preg_match('/^([A-Za-z][A-Za-z0-9+.\-]*):/', $url, $scheme) === 1) {
            return in_array(strtolower($scheme[1]), ['http', 'https'], true);
        }
        return true;
    }

    /**
     * The shipping rate the application holds at its first frame (`store/hydrate.ts`):
     * the method the quote confirmed (`hyperion.initial.appliedShippingMethod`),
     * else the quote's method as core emits it (`selectedShippingMethod`), when
     * it is a usable rate of the stored list the page starts with; null otherwise.
     * The in-store pickup rate is not part of that list.
     *
     * @param array<string, mixed> $config
     * @return array{carrier_code: string, method_code: string}|null
     */
    private function startingShippingRate(array $config): ?array
    {
        $initial = $config['hyperion']['initial'] ?? null;
        $rates = is_array($initial) ? ($initial['shippingMethods'] ?? null) : null;
        if (!is_array($rates)) {
            return null;
        }
        $candidates = [is_array($initial) ? ($initial['appliedShippingMethod'] ?? null) : null];
        $candidates[] = $config['selectedShippingMethod'] ?? null;
        foreach ($candidates as $candidate) {
            $carrier = is_array($candidate) ? ($candidate['carrier_code'] ?? null) : null;
            $method = is_array($candidate) ? ($candidate['method_code'] ?? null) : null;
            if (!is_string($carrier) || $carrier === '' || !is_string($method) || $method === '') {
                continue;
            }
            if ($this->isPickupRate($candidate)) {
                continue;
            }
            foreach ($rates as $rate) {
                if ($this->isUsableRate($rate)
                    && ($rate['carrier_code'] ?? null) === $carrier
                    && ($rate['method_code'] ?? null) === $method
                ) {
                    return ['carrier_code' => $carrier, 'method_code' => $method];
                }
            }
        }
        return null;
    }

    /**
     * The shipping extension entries with an id, lowest `sortOrder` first, list order on a tie.
     *
     * @param array<mixed> $entries
     * @return array<int, array<string, mixed>>
     */
    private function sortedShippingEntries(array $entries): array
    {
        $kept = [];
        $index = 0;
        foreach ($entries as $entry) {
            if (is_array($entry) && is_string($entry['id'] ?? null) && $entry['id'] !== '') {
                // `Number(sortOrder) || 0`: a value that is not a number sorts as 0.
                $order = $this->jsNumber($entry['sortOrder'] ?? null) ?? 0.0;
                $kept[] = ['order' => $order, 'index' => $index, 'entry' => $entry];
            }
            $index++;
        }
        usort(
            $kept,
            static fn (array $a, array $b): int => [$a['order'], $a['index']] <=> [$b['order'], $b['index']]
        );
        return array_column($kept, 'entry');
    }

    /**
     * Whether a `match` has the shape the host reads: an object whose `carrier` and `method` are strings or absent.
     *
     * @param mixed $match
     * @return bool
     */
    private function isShippingMatch(mixed $match): bool
    {
        if (!is_array($match)) {
            return false;
        }
        foreach (['carrier', 'method'] as $part) {
            $rule = $match[$part] ?? null;
            if ($rule !== null && !is_string($rule)) {
                return false;
            }
        }
        return true;
    }

    /**
     * Whether the rate fits a well-formed `match` (`extension/match-shipping.ts`).
     *
     * @param array<string, mixed> $match
     * @param array<string, string> $rate `carrier_code` and `method_code` of the rate
     * @return bool
     */
    private function matchesShippingRate(array $match, array $rate): bool
    {
        return $this->matchesShippingPart($match['carrier'] ?? null, $rate['carrier_code'])
            && $this->matchesShippingPart($match['method'] ?? null, $rate['method_code']);
    }

    /**
     * One part of a `match`: absent, empty or `*` fits every code, a pattern
     * between slashes must match the whole code, anything else is an exact code.
     *
     * @param string|null $rule
     * @param string $code
     * @return bool
     */
    private function matchesShippingPart(?string $rule, string $code): bool
    {
        if ($rule === null || $rule === '' || $rule === '*') {
            return true;
        }
        if (strlen($rule) > 2 && str_starts_with($rule, '/') && str_ends_with($rule, '/')) {
            return EntryRules::matchesWhole(substr($rule, 1, -1), $code);
        }
        return $rule === $code;
    }

    /**
     * The record of a `delivery-date` entry for the method code `<carrier>_<method>`
     * (null for an entry the kit serves without a method); null when no day is selectable.
     *
     * @param string $id
     * @param array<mixed> $options
     * @param mixed $value
     * @param string|null $code
     * @return array<string, mixed>|null
     */
    private function deliveryDateRow(string $id, array $options, mixed $value, ?string $code): ?array
    {
        $listed = $options['days'] ?? null;
        $days = [];
        $seen = [];
        foreach (is_array($listed) && array_is_list($listed) ? $listed : [] as $day) {
            $date = is_array($day) ? ($day['date'] ?? null) : null;
            if (!is_string($date) || !$this->isCivilDate($date) || isset($seen[$date])) {
                continue;
            }
            // The first entry of a date decides, as in the kit.
            $seen[$date] = true;
            if ($this->isOffered($this->stringList($day['methods'] ?? null), $code)) {
                $days[] = $date;
            }
        }
        if ($days === []) {
            return null;
        }
        $information = is_array($value) ? ($value['information'] ?? null) : null;
        $restored = is_array($information) ? ($information['hyperion_delivery_date'] ?? null) : null;
        // A restored day the rate does not offer is cleared by the kit, and with it the slot group.
        $slots = is_string($restored) && in_array($restored, $days, true)
            ? $this->slotLabels($options['slots'] ?? null, $restored, $code)
            : [];
        return [
            'id' => $id,
            'kit' => ExtensionPool::KIT_DELIVERY_DATE,
            'slots' => $slots,
            'slotPicker' => count($slots) <= self::DELIVERY_SLOT_RADIO_LIMIT ? 'radios' : 'select',
        ];
    }

    /**
     * The labels of the time slots offered on `$date` for the method code, in the order of the options.
     *
     * @param mixed $slots
     * @param string $date a valid civil date
     * @param string|null $code
     * @return string[]
     */
    private function slotLabels(mixed $slots, string $date, ?string $code): array
    {
        if (!is_array($slots) || !array_is_list($slots)) {
            return [];
        }
        $weekday = (int) gmdate('N', (int) gmmktime(
            0,
            0,
            0,
            (int) substr($date, 5, 2),
            (int) substr($date, 8, 2),
            (int) substr($date, 0, 4)
        ));
        $labels = [];
        foreach ($slots as $slot) {
            $slotCode = is_array($slot) ? ($slot['code'] ?? null) : null;
            if (!is_string($slotCode) || $slotCode === '') {
                continue;
            }
            if (!$this->isOffered($this->stringList($slot['methods'] ?? null), $code)
                || !$this->isSlotOnDay($slot['weekdays'] ?? null, $weekday)
            ) {
                continue;
            }
            $label = $slot['label'] ?? null;
            $labels[] = is_string($label) && $label !== '' ? $label : $slotCode;
        }
        return $labels;
    }

    /**
     * Whether a slot is offered on the weekday (1 Monday to 7 Sunday): no
     * list, or a list without a whole number, is every day; 0 is understood
     * as Sunday too.
     *
     * @param mixed $weekdays
     * @param int $weekday
     * @return bool
     */
    private function isSlotOnDay(mixed $weekdays, int $weekday): bool
    {
        if (!is_array($weekdays) || !array_is_list($weekdays)) {
            return true;
        }
        $days = [];
        foreach ($weekdays as $raw) {
            $number = $this->jsNumber($raw);
            if ($number !== null && floor($number) === $number) {
                $days[] = (int) $number;
            }
        }
        if ($days === []) {
            return true;
        }
        return in_array($weekday, $days, true) || ($weekday === 7 && in_array(0, $days, true));
    }

    /**
     * A `methods` list of the kit options: null (every method) unless it is a list, its strings otherwise.
     *
     * @param mixed $raw
     * @return string[]|null
     */
    private function stringList(mixed $raw): ?array
    {
        if (!is_array($raw) || !array_is_list($raw)) {
            return null;
        }
        return array_values(array_filter($raw, 'is_string'));
    }

    /**
     * @param string[]|null $methods
     * @param string|null $code
     * @return bool
     */
    private function isOffered(?array $methods, ?string $code): bool
    {
        return $methods === null || ($code !== null && in_array($code, $methods, true));
    }

    /**
     * A real `YYYY-MM-DD` date; the browser maps the years 0 to 99 to the
     * twentieth century, so they are not one.
     *
     * @param string $date
     * @return bool
     */
    private function isCivilDate(string $date): bool
    {
        if (preg_match(self::CIVIL_DATE_PATTERN, $date, $parts) !== 1) {
            return false;
        }
        return (int) $parts[1] >= 100 && checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]);
    }

    /**
     * A flag of the kit options: `true`, or `1` / `"1"` as a configuration value may arrive.
     *
     * @param mixed $raw
     * @return bool
     */
    private function isOn(mixed $raw): bool
    {
        return $raw === true || $raw === 1 || $raw === 1.0 || $raw === '1';
    }

    /**
     * The browser's `Number()` of a decoded configuration value; null where it gives `NaN`.
     *
     * @param mixed $raw
     * @return float|null
     */
    private function jsNumber(mixed $raw): ?float
    {
        if (is_int($raw) || is_float($raw)) {
            return (float) $raw;
        }
        if (is_bool($raw)) {
            return $raw ? 1.0 : 0.0;
        }
        if ($raw === null) {
            return 0.0;
        }
        if (!is_string($raw)) {
            return null;
        }
        $text = trim($raw);
        if ($text === '') {
            return 0.0;
        }
        return is_numeric($text) ? (float) $text : null;
    }

    /**
     * The "see our shipping policy" line under the shipping methods.
     *
     * @param array<string, mixed> $config
     * @return bool
     */
    public function hasShippingPolicy(array $config): bool
    {
        $policy = $config['shippingPolicy'] ?? null;

        return is_array($policy)
            && !empty($policy['isEnabled'])
            && trim(strip_tags((string) ($policy['shippingPolicyContent'] ?? ''))) !== '';
    }

    /**
     * The declared address fields kept with the order that the application
     * draws under the saved address cards (`data-hyperion-address-order-fields`
     * of `components/address-selector.ts`), in their order; empty when it
     * draws none, so the skeleton prints nothing there.
     *
     * The fields come from the checkout configuration the page prints
     * (`hyperion.addressFields`, after every plugin of the configuration
     * providers), never from the pool: a field a plugin dropped reserves no
     * room. The rules are the application's: a customer with saved addresses
     * (`customerData`); the address step of the quote (shipping, or billing
     * for a virtual quote); the saved address selected at the first frame
     * (`hydrateCustomer()` of `store/hydrate.ts`: the address of the quote
     * when it names a saved one, else the default address, else the first
     * saved address in a country the store sells to; an address the quote
     * holds without a saved id opens the form, and no field is drawn); the
     * well formed fields (`declaredFields()` of `components/address-fields.ts`)
     * in `sortOrder`, stored in `extension_attributes`, of a form of the step
     * (the shipping step carries the billing fields while the billing address
     * follows it), for the country of that address.
     *
     * Each field is `code`, `type`, `label` (the code when it has none),
     * `required` and `hint` (the note under a text control or a checkbox, ''
     * for a select, whose control shows none).
     *
     * @param array<string, mixed> $config the decoded checkout configuration
     * @return array<int, array{code: string, type: string, label: string, required: bool, hint: string}>
     */
    public function getAddressOrderFields(array $config): array
    {
        try {
            $declared = $config['hyperion']['addressFields'] ?? null;
            $customer = $config['customerData'] ?? null;
            if (!is_array($declared) || $declared === []
                || !$this->isRecord($customer) || !array_key_exists('id', $customer)
            ) {
                return [];
            }
            $virtual = $this->isVirtual();
            $allowed = $this->usableSavedAddresses($config, $customer);
            $selected = $this->firstFrameSavedAddress($config, $customer, $allowed, $virtual);
            if ($selected === null) {
                return [];
            }
            if ($virtual) {
                $forms = ['billing'];
            } else {
                $forms = $this->billingFollowsShipping($config, $allowed) ? ['shipping', 'billing'] : ['shipping'];
            }
            $country = $this->jsTrim($this->text($selected['country_id'] ?? null));

            $fields = [];
            foreach (array_values($declared) as $index => $field) {
                if (!is_array($field) || !$this->isWellFormedAddressField($field)) {
                    continue;
                }
                $countries = is_array($field['countries'] ?? null) ? $field['countries'] : [];
                if ($field['target'] !== self::ORDER_FIELD_TARGET
                    || array_intersect($forms, array_filter($field['forms'], 'is_string')) === []
                    || ($countries !== [] && !in_array($country, $countries, true))
                ) {
                    continue;
                }
                $label = $field['label'] ?? null;
                $hint = $field['hint'] ?? null;
                $fields[] = [
                    'code' => $field['code'],
                    'type' => $field['type'],
                    'label' => is_string($label) && $label !== '' ? $label : $field['code'],
                    'required' => !empty($field['required']),
                    'hint' => $field['type'] !== 'select' && is_string($hint) ? $hint : '',
                    'sort' => $this->jsNumber($field['sortOrder'] ?? null) ?? 0.0,
                    'index' => $index,
                ];
            }
            usort(
                $fields,
                static fn (array $a, array $b): int => [$a['sort'], $a['index']] <=> [$b['sort'], $b['index']]
            );
            return array_map(static fn (array $field): array => [
                'code' => $field['code'],
                'type' => $field['type'],
                'label' => $field['label'],
                'required' => $field['required'],
                'hint' => $field['hint'],
            ], $fields);
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::getAddressOrderFields -- ' . $e->getMessage());
            return [];
        }
    }

    /**
     * The saved addresses of the customer in a country the store sells to
     * (`isCountryAllowed()`: every country while the page lists none), in
     * the order of the address book.
     *
     * @param array<string, mixed> $config
     * @param array<string, mixed> $customer the `customerData` of the page
     * @return array<int, array<string, mixed>>
     */
    private function usableSavedAddresses(array $config, array $customer): array
    {
        $book = $customer['addresses'] ?? null;
        $directory = $config['directoryData'] ?? null;
        $allowed = [];
        foreach (is_array($book) ? array_values($book) : [] as $address) {
            $country = is_array($address) ? ($address['country_id'] ?? null) : null;
            if (is_array($address) && (!is_array($directory) || $directory === []
                || (is_string($country) && array_key_exists($country, $directory)))
            ) {
                $allowed[] = $address;
            }
        }
        return $allowed;
    }

    /**
     * The saved address the address step shows selected at the first frame,
     * null when the step opens the new address form instead.
     *
     * @param array<string, mixed> $config
     * @param array<string, mixed> $customer the `customerData` of the page
     * @param array<int, array<string, mixed>> $allowed the usable saved addresses
     * @param bool $virtual
     * @return array<string, mixed>|null
     */
    private function firstFrameSavedAddress(array $config, array $customer, array $allowed, bool $virtual): ?array
    {
        if ($allowed === []) {
            return null;
        }
        $selected = null;
        $default = $customer[$virtual ? 'default_billing' : 'default_shipping'] ?? null;
        if ($this->isJsTruthy($default)) {
            $selected = $this->findSaved($allowed, $default) ?? $allowed[0];
        }
        $quote = $config['hyperion']['initial']['quoteAddresses'] ?? null;
        if (is_array($quote)) {
            $fromQuote = null;
            if (!$virtual) {
                $fromQuote = $this->quoteAddress($quote['shipping'] ?? null, $allowed);
            } elseif (!$this->isJsTruthy($quote['billingSameAsShipping'] ?? null)) {
                $fromQuote = $this->quoteAddress($quote['billing'] ?? null, $allowed);
            }
            if ($fromQuote === true) {
                // An address typed in the checkout: the form opens with it.
                return null;
            }
            if (is_array($fromQuote)) {
                $selected = $fromQuote;
            }
        }
        return $selected ?? $allowed[0];
    }

    /**
     * What a quote address gives the address step (`quoteAddressOf()` of
     * `store/hydrate.ts`): the saved address it names, true for an address
     * without a saved id, null when it gives nothing (none, no country, a
     * saved address that is gone or not usable).
     *
     * @param mixed $raw
     * @param array<int, array<string, mixed>> $allowed
     * @return array<string, mixed>|true|null
     */
    private function quoteAddress(mixed $raw, array $allowed): array|bool|null
    {
        if (!$this->isRecord($raw) || $raw === []
            || $this->jsTrim($this->text($raw['country_id'] ?? null)) === ''
        ) {
            return null;
        }
        $id = $raw['customer_address_id'] ?? null;
        $text = (is_string($id) || is_int($id) || is_float($id)) ? $this->jsTrim((string) $id) : '';
        if ($text === '' || (is_numeric($text) && (float) $text === 0.0)) {
            return true;
        }
        return $this->findSaved($allowed, $text);
    }

    /**
     * The usable saved address whose id reads as `$id` (`String(a.id) === String(id)`).
     *
     * @param array<int, array<string, mixed>> $allowed
     * @param mixed $id
     * @return array<string, mixed>|null
     */
    private function findSaved(array $allowed, mixed $id): ?array
    {
        foreach ($allowed as $address) {
            if ($this->jsString($address['id'] ?? null) === $this->jsString($id)) {
                return $address;
            }
        }
        return null;
    }

    /**
     * Whether the billing address follows the shipping address at the first
     * frame ("same as shipping"): on, unless the quote holds a billing
     * address of its own that the step can use.
     *
     * @param array<string, mixed> $config
     * @param array<int, array<string, mixed>> $allowed
     * @return bool
     */
    private function billingFollowsShipping(array $config, array $allowed): bool
    {
        $quote = $config['hyperion']['initial']['quoteAddresses'] ?? null;
        if (!is_array($quote) || $this->isJsTruthy($quote['billingSameAsShipping'] ?? null)) {
            return true;
        }
        return $this->quoteAddress($quote['billing'] ?? null, $allowed) === null;
    }

    /**
     * A declared address field the application keeps (`declaredFields()`).
     *
     * @param array<mixed> $field
     * @return bool
     */
    private function isWellFormedAddressField(array $field): bool
    {
        return is_string($field['code'] ?? null)
            && preg_match('/^[a-z][a-z0-9_]*$/', $field['code']) === 1
            && in_array($field['type'] ?? null, self::ADDRESS_FIELD_TYPES, true)
            && in_array($field['target'] ?? null, ['custom_attributes', self::ORDER_FIELD_TARGET], true)
            && is_array($field['forms'] ?? null) && array_is_list($field['forms']);
    }

    /**
     * The browser's `String(value)` for the scalar values an id takes.
     *
     * @param mixed $value
     * @return string
     */
    private function jsString(mixed $value): string
    {
        return match (true) {
            $value === null => 'null',
            is_bool($value) => $value ? 'true' : 'false',
            is_string($value) => $value,
            is_int($value), is_float($value) => (string) $value,
            default => '',
        };
    }

    /**
     * The browser's truthiness of a JSON value.
     *
     * @param mixed $value
     * @return bool
     */
    private function isJsTruthy(mixed $value): bool
    {
        return match (true) {
            $value === null, $value === false, $value === '' => false,
            is_int($value), is_float($value) => $value != 0,
            default => true,
        };
    }

    /**
     * A customer who types an address (none saved yet) gets the "save in
     * address book" box under the form.
     *
     * @return bool
     */
    public function hasSaveInAddressBook(): bool
    {
        return $this->isLoggedIn() && $this->getSavedAddressCount() === 0;
    }

    /**
     * Rows of the address form, top to bottom, in the order the application
     * renders them. `columns` is the number of fields side by side from the
     * `md` breakpoint (they stack below it); `narrow` marks a field that does
     * not take the full width (prefix, suffix).
     *
     * @return array<int, array{field: string, columns: int, narrow: bool}>
     */
    public function getAddressRows(): array
    {
        $rows = [];
        if ($this->isNameFieldShown('prefix_show')) {
            $rows[] = $this->row('prefix', 1, true);
        }
        $rows[] = $this->row('name', 2);
        if ($this->isNameFieldShown('middlename_show')) {
            $rows[] = $this->row('middlename', 1);
        }
        if ($this->isNameFieldShown('suffix_show')) {
            $rows[] = $this->row('suffix', 1, true);
        }
        if ($this->isShown(self::COMPANY_SHOW_PATH, true)) {
            $rows[] = $this->row('company', 1);
        }
        // The country comes before the fields it decides.
        $rows[] = $this->row('country', 1);
        for ($line = 0; $line < $this->getStreetLines(); $line++) {
            $rows[] = $this->row('street', 1);
        }
        // The region keeps its place whether it is a list, a text field or
        // hidden for the country, so this row never depends on the country.
        $rows[] = $this->row('postcode_city_region', 3);
        if ($this->isShown(self::TELEPHONE_SHOW_PATH, true)) {
            $rows[] = $this->row('telephone', 1);
        }
        if ($this->isShown(self::FAX_SHOW_PATH, false)) {
            $rows[] = $this->row('fax', 1);
        }
        if ($this->isVatShown()) {
            $rows[] = $this->row('vat_id', 1);
        }
        return $rows;
    }

    /**
     * Whether the email step of a guest keeps a line for the "an account
     * exists, sign in" notice (`checkout/options/enable_guest_checkout_login`).
     *
     * @return bool
     */
    public function isGuestLoginOffered(): bool
    {
        return $this->scopeConfig->isSetFlag(self::GUEST_CHECKOUT_LOGIN_PATH, ScopeInterface::SCOPE_STORE);
    }

    /**
     * Street lines of the address form (`customer/address/street_lines`, 2 when unset).
     *
     * @return int
     */
    public function getStreetLines(): int
    {
        $lines = (int) $this->scopeConfig->getValue(self::STREET_LINES_PATH, ScopeInterface::SCOPE_STORE);

        return $lines > 0 ? $lines : self::DEFAULT_STREET_LINES;
    }

    /**
     * Rows of the totals list before the grand total: the subtotal, the
     * shipping line of a quote that ships, a discount and a tax line when
     * the quote carries the amount.
     *
     * @return int
     */
    public function getTotalsRowCount(): int
    {
        $rows = 1;
        try {
            $quote = $this->getQuote();
            if ($quote === null) {
                return $rows;
            }
            $virtual = (bool) $quote->isVirtual();
            if (!$virtual) {
                $rows++;
            }
            $address = $virtual ? $quote->getBillingAddress() : $quote->getShippingAddress();
            if (abs((float) $address->getData('discount_amount')) > 0.0001) {
                $rows++;
            }
            if ((float) $address->getData('tax_amount') > 0.0001) {
                $rows++;
            }
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::getTotalsRowCount -- ' . $e->getMessage());
        }
        return $rows;
    }

    /**
     * An applied coupon shows as a two line box instead of the "have a code" link.
     *
     * @return bool
     */
    public function hasCoupon(): bool
    {
        try {
            return trim((string) $this->getQuote()?->getData('coupon_code')) !== '';
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::hasCoupon -- ' . $e->getMessage());
            return false;
        }
    }

    /**
     * The gift options link between the shipping and the payment sections.
     *
     * @return bool
     */
    public function hasGiftOptions(): bool
    {
        if (!$this->moduleManager->isEnabled(self::GIFT_MESSAGE_MODULE)) {
            return false;
        }
        return $this->scopeConfig->isSetFlag(self::GIFT_ALLOW_ORDER_PATH, ScopeInterface::SCOPE_STORE)
            || $this->scopeConfig->isSetFlag(self::GIFT_ALLOW_ITEMS_PATH, ScopeInterface::SCOPE_STORE);
    }

    /**
     * The optional parts of the application this store shows, by the names
     * `Block\Checkout::getPreloadUrls()` takes: the gift options, the terms
     * to accept, the image CAPTCHA field of a store that always asks for it
     * on a form of the checkout, and the reCAPTCHA client of a store that
     * protects an action of the checkout. The application loads their
     * chunks on the same switches; a preload that turns out unused costs
     * one request.
     *
     * @return string[]
     */
    public function getOptionalSections(): array
    {
        $sections = [];
        if ($this->hasGiftOptions()) {
            $sections[] = 'gift-options';
        }
        if ($this->scopeConfig->isSetFlag(self::AGREEMENTS_PATH, ScopeInterface::SCOPE_STORE)) {
            $sections[] = 'agreements';
        }
        if ($this->isCaptchaShownFromTheStart()) {
            $sections[] = 'captcha';
        }
        if ($this->hasRecaptcha()) {
            $sections[] = 'recaptcha';
        }
        return $sections;
    }

    /**
     * The parts of the application this page loads before the mount that
     * only its checkout configuration tells, by the names
     * `Block\Checkout::getSectionPreloadUrls()` takes:
     *
     *   - `payment-host`: the payment host, when the application starts with
     *     a payment method selected or shows the diagnostic rows of the
     *     methods it cannot render (`hyperion.debug.showUnsupportedPayments`).
     *     The application selects a method at boot from the initial state
     *     of a physical quote (`hyperion.initial.paymentMethods`): `free` at
     *     a zero grand total, or the method of the only row when an offline
     *     renderer of the bundle serves it. A method put back from the
     *     shopper's draft of the tab is not known here, and is not preloaded.
     *   - `address-fields`: the renderer of the address fields the store
     *     declares (`hyperion.addressFields`).
     *
     * @param array<string, mixed> $config the decoded checkout configuration
     * @return string[]
     */
    public function getBodySections(array $config): array
    {
        $sections = [];
        $debug = ($config['hyperion']['debug']['showUnsupportedPayments'] ?? false) === true;
        if ($debug || $this->preselectsPaymentMethod($config)) {
            $sections[] = 'payment-host';
        }
        $fields = $config['hyperion']['addressFields'] ?? null;
        if (is_array($fields) && $fields !== []) {
            $sections[] = 'address-fields';
        }
        return $sections;
    }

    /**
     * Whether the application selects a payment method at boot (its
     * `reconcilePaymentSelection()` on the initial state).
     *
     * @param array<string, mixed> $config
     * @return bool
     */
    private function preselectsPaymentMethod(array $config): bool
    {
        $initial = $config['hyperion']['initial'] ?? null;
        $methods = is_array($initial) ? ($initial['paymentMethods'] ?? null) : null;
        if (!is_array($methods) || $this->isVirtual()) {
            return false;
        }
        $renderers = $config['hyperion']['paymentRenderers'] ?? null;
        $renderers = is_array($renderers) ? $renderers : null;
        $rows = $this->renderedPayments($config, $methods, $renderers, false);
        if (count($rows) !== 1) {
            return false;
        }
        $code = $rows[0]['code'];
        $grandTotal = $config['totalsData']['grand_total'] ?? null;
        if ($code === self::FREE_METHOD && is_numeric($grandTotal) && abs((float) $grandTotal) < 0.005) {
            return true;
        }
        return ($this->servingEntry($renderers, $code)['builtin'] ?? null) === 'offline';
    }

    /**
     * At least one action of the checkout is protected by reCAPTCHA.
     *
     * @return bool
     */
    private function hasRecaptcha(): bool
    {
        try {
            return $this->captchaConfigProvider->hasRecaptcha();
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::hasRecaptcha -- ' . $e->getMessage());
            return false;
        }
    }

    /**
     * @param string $field
     * @param int $columns
     * @param bool $narrow
     * @return array{field: string, columns: int, narrow: bool}
     */
    private function row(string $field, int $columns, bool $narrow = false): array
    {
        return ['field' => $field, 'columns' => $columns, 'narrow' => $narrow];
    }

    /**
     * A no / opt / req setting: shown unless it says no; an unknown value falls back to the default.
     *
     * @param string $path
     * @param bool $default
     * @return bool
     */
    private function isShown(string $path, bool $default): bool
    {
        $raw = (string) $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE);
        if ($raw === 'req' || $raw === 'opt') {
            return true;
        }
        if ($raw === '' || $raw === '0') {
            return false;
        }
        return $default;
    }

    /**
     * Prefix, middle name and suffix follow the customer address settings.
     *
     * @param string $key
     * @return bool
     */
    private function isNameFieldShown(string $key): bool
    {
        try {
            $value = (string) $this->addressHelper->getConfig($key);
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::isNameFieldShown -- ' . $e->getMessage());
            return false;
        }
        return $value !== '' && $value !== '0';
    }

    /**
     * @return bool
     */
    private function isVatShown(): bool
    {
        return $this->scopeConfig->isSetFlag(self::VAT_FRONTEND_VISIBILITY_PATH, ScopeInterface::SCOPE_STORE);
    }

    /**
     * The image CAPTCHA is on for a form of the checkout and core shows it
     * without waiting for refused attempts: the mode asks every time, the
     * allowed number of attempts is zero, or the form is listed under
     * `always_for`.
     *
     * @return bool
     */
    private function isCaptchaShownFromTheStart(): bool
    {
        if (!$this->scopeConfig->isSetFlag(self::CAPTCHA_ENABLE_PATH, ScopeInterface::SCOPE_STORE)) {
            return false;
        }
        $enabled = array_map(
            'trim',
            explode(',', (string) $this->scopeConfig->getValue(self::CAPTCHA_FORMS_PATH, ScopeInterface::SCOPE_STORE))
        );
        $forms = array_intersect(self::CAPTCHA_FORMS, $enabled);
        if ($forms === []) {
            return false;
        }
        $mode = (string) $this->scopeConfig->getValue(self::CAPTCHA_MODE_PATH, ScopeInterface::SCOPE_STORE);
        if ($mode === self::CAPTCHA_MODE_ALWAYS) {
            return true;
        }
        $attempts = $this->scopeConfig->getValue(self::CAPTCHA_ATTEMPTS_PATH, ScopeInterface::SCOPE_STORE);
        if ($mode === self::CAPTCHA_MODE_AFTER_FAIL && $attempts !== null && (int) $attempts === 0) {
            return true;
        }
        foreach ($forms as $form) {
            if ($this->scopeConfig->isSetFlag(self::CAPTCHA_ALWAYS_FOR_PATH . $form, ScopeInterface::SCOPE_STORE)) {
                return true;
            }
        }
        return false;
    }

    /**
     * Whether the application lists the method: not when its gateway module
     * marks it as not presentable, and not a Braintree method that is
     * inactive or has no client token.
     *
     * ACH Direct Debit, the local payment methods and Venmo are listed only
     * with their slice, decided once from the configuration (never from the
     * address, so the list does not move while an address is typed):
     * ACH with `isActive`, a client token and a base currency of US dollars;
     * the local payment methods with a client token and one allowed method
     * other than Pay Upon Invoice whose `currencies` are empty or hold the
     * base currency; Venmo with `isAllowed` and a client token.
     *
     * @param array<string, mixed> $config
     */
    private function isPresentable(array $config, string $code): bool
    {
        $slice = $config['payment'][$code] ?? null;
        if (!is_array($slice)) {
            return !in_array($code, [self::BRAINTREE_ACH, self::BRAINTREE_LPM, self::BRAINTREE_VENMO], true);
        }
        if (($slice['isVisible'] ?? null) === false) {
            return false;
        }
        $baseCurrency = $config['quoteData']['base_currency_code'] ?? null;
        return match ($code) {
            self::BRAINTREE_ACH => $this->isJsTruthy($slice['isActive'] ?? null)
                && $this->hasClientToken($slice)
                && $baseCurrency === 'USD',
            self::BRAINTREE_LPM => $this->hasClientToken($slice)
                && $this->offersLocalPayment($slice['allowedMethods'] ?? null, $baseCurrency),
            self::BRAINTREE_VENMO => $this->isJsTruthy($slice['isAllowed'] ?? null) && $this->hasClientToken($slice),
            default => !in_array($code, self::CLIENT_TOKEN_METHODS, true)
                || (!empty($slice['isActive']) && $this->hasClientToken($slice)),
        };
    }

    /**
     * Whether a payment slice carries a client token (a non-empty string).
     *
     * @param array<mixed> $slice
     * @return bool
     */
    private function hasClientToken(array $slice): bool
    {
        return is_string($slice['clientToken'] ?? null) && $slice['clientToken'] !== '';
    }

    /**
     * Whether the `allowedMethods` list of the local payment slice holds a
     * method the checkout offers in the base currency: one other than Pay
     * Upon Invoice whose `currencies` list is empty (or missing) or holds the
     * base currency.
     *
     * @param mixed $allowedMethods
     * @param mixed $baseCurrency
     * @return bool
     */
    private function offersLocalPayment(mixed $allowedMethods, mixed $baseCurrency): bool
    {
        if (!is_array($allowedMethods) || !array_is_list($allowedMethods)) {
            return false;
        }
        foreach ($allowedMethods as $method) {
            if (!is_array($method) || ($method['method'] ?? null) === self::LPM_PAY_UPON_INVOICE) {
                continue;
            }
            $currencies = $method['currencies'] ?? null;
            if (!is_array($currencies) || $currencies === []
                || (is_string($baseCurrency) && in_array($baseCurrency, $currencies, true))
            ) {
                return true;
            }
        }
        return false;
    }

    /**
     * The renderer entries the page carries; null when it carries none (the
     * provider is missing) or they cannot be read, which keeps the fixed
     * first-party list.
     *
     * @param array<string, mixed> $config
     * @return array<mixed>|null
     */
    private function paymentRenderers(array $config): ?array
    {
        $renderers = $config['hyperion']['paymentRenderers'] ?? null;
        if (is_array($renderers) && array_is_list($renderers)) {
            return $renderers;
        }
        if (isset($config['hyperion']) && is_array($config['hyperion'])) {
            $this->logger->warning(
                'CheckoutSkeleton: the page carries no hyperion.paymentRenderers list, the payment rows follow'
                . ' the first-party renderers.'
            );
        }
        return null;
    }

    /**
     * The renderer entry that serves the method, null when none does. For a
     * page without a renderer list (or one that cannot be read) a first-party
     * method is served by an entry that says nothing.
     *
     * @param array<mixed>|null $renderers
     * @param string $code
     * @return array<string, mixed>|null
     */
    private function servingEntry(?array $renderers, string $code): ?array
    {
        if ($renderers !== null) {
            try {
                return RendererPool::matchEmitted($renderers, $code);
            } catch (\Throwable $e) {
                $this->logger->error('CheckoutSkeleton::servingEntry -- ' . $e->getMessage());
            }
        }
        return in_array($code, self::SUPPORTED_PAYMENT_METHODS, true) ? [] : null;
    }

    /**
     * Whether the entry that serves the method withholds it from this page.
     *
     * @param array<string, mixed>|null $entry
     * @param string $code
     * @return bool
     */
    private function isWithheld(?array $entry, string $code): bool
    {
        $withheld = $entry['withheld'] ?? null;
        return is_array($withheld) && in_array($code, $withheld, true);
    }

    /**
     * A text of the row of a method: what its entry says for the code, else,
     * for the description and the logo, for all its codes. The row of an
     * element has no description.
     *
     * @param array<string, mixed>|null $entry
     * @param string $code
     * @param string $key `title`, `description` or `logoUrl`
     * @return string|null
     */
    private function rowText(?array $entry, string $code, string $key): ?string
    {
        if ($key === 'description' && !in_array($entry['type'] ?? null, self::DESCRIBED_ENTRY_TYPES, true)) {
            return null;
        }
        $texts = [$entry['methods'][$code][$key] ?? null];
        if ($key !== 'title') {
            $texts[] = $entry[$key] ?? null;
        }
        foreach ($texts as $text) {
            if (is_string($text) && $text !== '') {
                return $text;
            }
        }
        return null;
    }

    /**
     * The vault methods with the number of stored tokens of the customer:
     * the active methods the configuration lists (0 without a token) and the
     * ones the tokens name.
     *
     * @param array<string, mixed> $config
     * @return array<string, int>
     */
    private function vaultTokenCounts(array $config): array
    {
        $counts = [];
        $active = $config['vault'] ?? null;
        if (is_array($active)) {
            foreach (array_keys($active) as $code) {
                $counts[(string) $code] = 0;
            }
        }
        $tokens = $config['payment']['vault'] ?? null;
        if (is_array($tokens)) {
            foreach ($tokens as $token) {
                $code = is_array($token) ? (string) ($token['config']['code'] ?? '') : '';
                $hash = is_array($token) ? (string) ($token['config']['publicHash'] ?? '') : '';
                if ($code !== '' && $hash !== '') {
                    $counts[$code] = ($counts[$code] ?? 0) + 1;
                }
            }
        }
        return $counts;
    }

    /**
     * @param mixed $method
     * @return bool
     */
    private function isUsableRate($method): bool
    {
        return is_array($method)
            && ($method['available'] ?? true) !== false
            && trim((string) ($method['method_code'] ?? '')) !== '';
    }

    /**
     * @param \Magento\Quote\Model\Quote\Item $item
     * @return int
     */
    private function countOptionLines($item): int
    {
        try {
            $options = $this->configurationPool
                ->getByProductType((string) $item->getProductType())
                ->getOptions($item);

            return min(self::MAX_OPTION_LINES, count($options));
        } catch (\Throwable $e) {
            $this->logger->error('CheckoutSkeleton::countOptionLines -- ' . $e->getMessage());
            return 0;
        }
    }

    /**
     * @return Quote|null
     */
    private function getQuote(): ?Quote
    {
        if (!$this->quoteLoaded) {
            $this->quoteLoaded = true;
            try {
                $this->quote = $this->checkoutSession->getQuote();
            } catch (\Throwable $e) {
                $this->logger->error('CheckoutSkeleton::getQuote -- ' . $e->getMessage());
            }
        }
        return $this->quote;
    }
}
