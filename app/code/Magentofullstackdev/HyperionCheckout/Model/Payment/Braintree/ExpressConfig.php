<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree;

use Magento\Catalog\Model\Product;
use Magento\Customer\Model\Context as CustomerContext;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Locale\ResolverInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;

/**
 * What the Braintree express buttons read, from the store configuration
 * only: the product page, the cart and the mini-cart are cached, so nothing
 * here reads a session, a customer or the gateway (no client token: the
 * element asks for one through GraphQL when the shopper engages).
 *
 * The paths are the ones of `PayPal_Braintree` (an optional module, never
 * named by type). Its own configuration classes are not used: their store
 * resolver opens the admin quote session, which would start a session on a
 * cached page.
 */
class ExpressConfig
{
    public const MODULE = 'PayPal_Braintree';
    /** The element asks for its client token through the GraphQL mutation `createBraintreeClientToken`. */
    public const GRAPHQL_MODULES = ['Magento_GraphQl', 'PayPal_BraintreeGraphQl'];
    /** Height of one wallet button in px. */
    public const BUTTON_HEIGHT = 45;

    private const ENVIRONMENTS = ['sandbox', 'production'];
    private const CREDENTIALS = [
        'sandbox' => ['sandbox_merchant_id', 'sandbox_public_key', 'sandbox_private_key'],
        'production' => ['merchant_id', 'public_key', 'private_key'],
    ];
    private const GUEST_CHECKOUT = 'checkout/options/guest_checkout';
    private const AGREEMENTS = 'checkout/options/enable_agreements';
    private const MERCHANT_COUNTRY = 'paypal/general/merchant_country';
    private const DEFAULT_COUNTRY = 'general/country/default';
    private const STORE_NAME = 'general/store_information/name';
    private const PRICE_INCLUDES_TAX = 'tax/calculation/price_includes_tax';
    /** Top level names that never resolve on the public internet (RFC 2606, 6761, 6762 and common private ones). */
    private const PRIVATE_SUFFIXES = [
        'local', 'test', 'localhost', 'example', 'invalid', 'internal', 'lan', 'localdomain', 'home.arpa',
    ];

    /** @var bool|null */
    private ?bool $ready = null;

    /**
     * @param ModuleManager $moduleManager
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     * @param UrlInterface $urlBuilder
     * @param HttpContext $httpContext
     * @param ResolverInterface $localeResolver
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $urlBuilder,
        private readonly HttpContext $httpContext,
        private readonly ResolverInterface $localeResolver
    ) {
    }

    /**
     * Whether the gateway module and the GraphQL modules the element needs
     * are enabled, and the environment and its merchant account are set.
     * The credentials are only tested for presence, never read out.
     *
     * @return bool
     */
    public function isGatewayReady(): bool
    {
        if ($this->ready !== null) {
            return $this->ready;
        }
        $ready = $this->moduleManager->isEnabled(self::MODULE);
        foreach (self::GRAPHQL_MODULES as $module) {
            $ready = $ready && $this->moduleManager->isEnabled($module);
        }
        $environment = $this->getEnvironment();
        $ready = $ready && $environment !== '';
        foreach (self::CREDENTIALS[$environment] ?? [] as $field) {
            $ready = $ready && $this->value('payment/braintree/' . $field) !== '';
        }
        return $this->ready = $ready;
    }

    /**
     * `sandbox` or `production`, '' when the setting holds anything else.
     *
     * @return string
     */
    public function getEnvironment(): string
    {
        $environment = $this->value('payment/braintree/environment');
        return in_array($environment, self::ENVIRONMENTS, true) ? $environment : '';
    }

    /**
     * A store view flag.
     *
     * @param string $path
     * @return bool
     */
    public function flag(string $path): bool
    {
        return $this->scopeConfig->isSetFlag($path, ScopeInterface::SCOPE_STORE);
    }

    /**
     * A store view value as a trimmed string, '' when not set.
     *
     * @param string $path
     * @return string
     */
    public function value(string $path): string
    {
        $value = $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE);
        return is_scalar($value) ? trim((string) $value) : '';
    }

    /**
     * The base currency of the store view: the gateway charges in it.
     *
     * @return string
     */
    public function getBaseCurrency(): string
    {
        $store = $this->storeManager->getStore();
        return $store instanceof Store ? (string) $store->getBaseCurrencyCode() : '';
    }

    /**
     * The merchant country PayPal knows (`paypal/general/merchant_country`),
     * the default country of the store view when it is not set.
     *
     * @return string
     */
    public function getMerchantCountry(): string
    {
        $country = $this->value(self::MERCHANT_COUNTRY);
        return $country !== '' ? $country : $this->value(self::DEFAULT_COUNTRY);
    }

    /**
     * The locale of the store view as PayPal reads it (Norwegian is `no_NO`, as the gateway module sends it).
     *
     * @return string
     */
    public function getPaypalLocale(): string
    {
        $locale = (string) $this->localeResolver->getLocale();
        return in_array($locale, ['nb_NO', 'nn_NO'], true) ? 'no_NO' : $locale;
    }

    /**
     * The store name of the store information, '' when not set.
     *
     * @return string
     */
    public function getStoreName(): string
    {
        return $this->value(self::STORE_NAME);
    }

    /**
     * Whether catalog prices include tax (the line items of a wallet sheet follow it).
     *
     * @return bool
     */
    public function priceIncludesTax(): bool
    {
        return $this->flag(self::PRICE_INCLUDES_TAX);
    }

    /**
     * Whether the store view lets guests check out.
     *
     * @return bool
     */
    public function isGuestAllowed(): bool
    {
        return $this->flag(self::GUEST_CHECKOUT);
    }

    /**
     * Whether a click must send the shopper to sign in first: guests may not
     * check out and the visitor is not signed in. The login state is the one
     * the page cache varies on, never the session.
     *
     * @return bool
     */
    public function requiresLogin(): bool
    {
        return !$this->isGuestAllowed() && !$this->httpContext->getValue(CustomerContext::CONTEXT_AUTH);
    }

    /**
     * Whether the order may be placed without the review page: the wallet's own
     * setting, on a store the wallet can reach. Never with checkout agreements on:
     * the review page is the only place to accept them, and the server refuses the
     * order without them after the shopper approved the payment.
     *
     * @param string $path the setting of the wallet
     * @return bool
     */
    public function canSkipReview(string $path): bool
    {
        return $this->flag($path) && !$this->flag(self::AGREEMENTS) && $this->isPublicStore();
    }

    /**
     * Whether the gateway's servers and the wallet can reach the store: the
     * secure base URL is HTTPS on a public name or a public address. A host
     * without a dot, a reserved or private top level name (`.local`, `.test`,
     * `localhost` and the like) and a private or reserved address are not public.
     *
     * @return bool
     */
    public function isPublicStore(): bool
    {
        $store = $this->storeManager->getStore();
        if (!$store instanceof Store) {
            return false;
        }
        return self::isPublicUrl((string) $store->getBaseUrl(UrlInterface::URL_TYPE_WEB, true));
    }

    /**
     * Whether an absolute URL is HTTPS on a public host.
     *
     * @param string $url
     * @return bool
     */
    public static function isPublicUrl(string $url): bool
    {
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        $parts = parse_url($url);
        if (!is_array($parts) || strtolower((string) ($parts['scheme'] ?? '')) !== 'https') {
            return false;
        }
        $host = strtolower(rtrim(trim((string) ($parts['host'] ?? ''), '[]'), '.'));
        if ($host === '') {
            return false;
        }
        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            return filter_var(
                $host,
                FILTER_VALIDATE_IP,
                FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
            ) !== false;
        }
        if (!str_contains($host, '.')) {
            return false;
        }
        foreach (self::PRIVATE_SUFFIXES as $suffix) {
            if ($host === $suffix || str_ends_with($host, '.' . $suffix)) {
                return false;
            }
        }
        return true;
    }

    /**
     * An absolute secure URL of a storefront route.
     *
     * @param string $route
     * @return string
     */
    public function url(string $route): string
    {
        return (string) $this->urlBuilder->getUrl($route, ['_secure' => true]);
    }

    /**
     * The REST root of the store view, `<base>/rest/<store code>/`.
     *
     * @return string
     */
    public function getRestUrl(): string
    {
        return $this->webUrl() . '/rest/' . rawurlencode($this->getStoreCode()) . '/';
    }

    /**
     * The GraphQL endpoint. It serves every store view: the request names one in its `Store` header.
     *
     * @return string
     */
    public function getGraphQlUrl(): string
    {
        return $this->webUrl() . '/graphql';
    }

    /**
     * The code of the store view.
     *
     * @return string
     */
    public function getStoreCode(): string
    {
        return (string) $this->storeManager->getStore()->getCode();
    }

    /**
     * The secure web base URL without its last slash.
     *
     * @return string
     */
    private function webUrl(): string
    {
        return rtrim(
            (string) $this->urlBuilder->getBaseUrl(['_type' => UrlInterface::URL_TYPE_WEB, '_secure' => true]),
            '/'
        );
    }

    /**
     * Whether a product can be bought with an express button: saleable and
     * with a price above zero, as the gateway module's product page buttons ask.
     *
     * @param Product $product
     * @return bool
     */
    public function isProductEligible(Product $product): bool
    {
        return $product->isSaleable() && $this->getProductAmount($product) > 0;
    }

    /**
     * The final price of the product (for a grouped product, its lowest
     * associated price), as the gateway module's product page buttons read it.
     *
     * @param Product $product
     * @return float
     */
    public function getProductAmount(Product $product): float
    {
        return (float) $product->getPriceInfo()->getPrice('final_price')->getAmount()->getValue();
    }

    /**
     * Whether a product ships nothing, or is a configurable product with a
     * child that ships nothing: the gateway module shows no PayPal button
     * on such a product page.
     *
     * @param Product $product
     * @return bool
     */
    public function isProductVirtual(Product $product): bool
    {
        if ($product->isVirtual()) {
            return true;
        }
        if ($product->getTypeId() === 'configurable') {
            $type = $product->getTypeInstance();
            if (method_exists($type, 'getUsedProducts')) {
                foreach ($type->getUsedProducts($product) as $child) {
                    if ($child instanceof Product && $child->isVirtual()) {
                        return true;
                    }
                }
            }
        }
        return false;
    }
}
