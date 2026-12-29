<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Sales\Model\Order;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\Model\Config\Source\GtmConsentMode;
use Magentofullstackdev\HyperionCore\Model\Config\Source\GtmLoadPolicy;
use Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ContainerId;
use Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ScriptOrigin;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use Psr\Log\LoggerInterface;

/**
 * Google Analytics 4, Google Ads and Google Tag Manager configuration plus the
 * GA4 ecommerce event payloads for the `<hyperion-gtag>` element.
 *
 * Two modes. The direct Google tag reads the configuration paths of
 * Magento_GoogleGtag (whose own blocks are RequireJS only; the theme removes
 * them by name) without depending on that module: the paths simply read as
 * empty when it is absent. The container mode (`hyperion/gtm/*`) loads a Tag
 * Manager container instead and wins over the direct tag: the mount template
 * then prints no measurement or Ads id, the GA4 tag is configured inside the
 * container. The load policy and the consent mode apply to both modes.
 *
 * A stored container id or script origin is checked again on every read
 * (`ContainerId::normalize()`, `ScriptOrigin::normalize()`): a value that
 * fails is treated as not configured and logged once per request.
 *
 * Templates print the payloads as `data-hyperion-gtag-event` /
 * `data-hyperion-gtag-payload` attributes (`Model\Gtm\EventRecord`). A
 * product whose page hides its price behind the MSRP (`MapPriceGate`) is
 * described without `price`, and its single item events without `value`;
 * events built from the visitor's own quote or order keep their prices.
 */
class GoogleGtag implements ArgumentInterface, ResetAfterRequestInterface
{
    public const XML_PATH_GA4_ACTIVE = 'google/gtag/analytics4/active';
    public const XML_PATH_GA4_MEASUREMENT_ID = 'google/gtag/analytics4/measurement_id';
    public const XML_PATH_ADS_ACTIVE = 'google/gtag/adwords/active';
    public const XML_PATH_ADS_CONVERSION_ID = 'google/gtag/adwords/conversion_id';
    public const XML_PATH_ADS_CONVERSION_LABEL = 'google/gtag/adwords/conversion_label';
    public const XML_PATH_COOKIE_RESTRICTION = 'web/cookie/cookie_restriction';
    public const XML_PATH_GTM_ENABLED = 'hyperion/gtm/enabled';
    public const XML_PATH_GTM_CONTAINER_ID = 'hyperion/gtm/container_id';
    public const XML_PATH_GTM_SCRIPT_ORIGIN = 'hyperion/gtm/script_origin';
    public const XML_PATH_GTM_LOAD_POLICY = 'hyperion/gtm/load_policy';
    public const XML_PATH_GTM_CONSENT_MODE = 'hyperion/gtm/consent_mode';
    public const XML_PATH_GTM_NOSCRIPT_IFRAME = 'hyperion/gtm/noscript_iframe';

    /**
     * Configuration paths whose invalid stored value was already logged in this request.
     *
     * @var array<string, true>
     */
    private array $warned = [];

    /**
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     * @param ProductSummary $productSummary
     * @param LoggerInterface $logger
     * @param MapPriceGate $mapPriceGate
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly ProductSummary $productSummary,
        private readonly LoggerInterface $logger,
        private readonly MapPriceGate $mapPriceGate
    ) {
    }

    /**
     * Whether any Google tag runs on the storefront: the direct GA4 or Ads tag, or the container.
     *
     * @api
     * @return bool
     */
    public function isEnabled(): bool
    {
        return $this->isAnalyticsEnabled() || $this->isAdsEnabled() || $this->isContainerEnabled();
    }

    /**
     * The container mode: `hyperion/gtm/enabled` and a valid container id.
     *
     * @return bool
     */
    public function isContainerEnabled(): bool
    {
        return $this->getContainerId() !== '';
    }

    /**
     * The container id, `''` while the container mode is off or the stored id is not valid.
     *
     * @return string
     */
    public function getContainerId(): string
    {
        if (!$this->flag(self::XML_PATH_GTM_ENABLED)) {
            return '';
        }
        $stored = $this->value(self::XML_PATH_GTM_CONTAINER_ID);
        $id = ContainerId::normalize($stored);
        if ($id === null) {
            $this->warnOnce(
                self::XML_PATH_GTM_CONTAINER_ID,
                'is not a Tag Manager container id, the container mode is off'
            );

            return '';
        }

        return $id;
    }

    /**
     * The origin of the container script, without a trailing slash; the default when empty or not valid.
     *
     * @return string
     */
    public function getScriptOrigin(): string
    {
        $origin = ScriptOrigin::normalize($this->value(self::XML_PATH_GTM_SCRIPT_ORIGIN));
        if ($origin === null) {
            $this->warnOnce(
                self::XML_PATH_GTM_SCRIPT_ORIGIN,
                'is not an https origin, ' . ScriptOrigin::DEFAULT_ORIGIN . ' is used'
            );

            return ScriptOrigin::DEFAULT_ORIGIN;
        }

        return $origin === '' ? ScriptOrigin::DEFAULT_ORIGIN : $origin;
    }

    /**
     * When the Google script is requested: `interaction` (also for an unknown value), `idle` or `immediate`.
     *
     * @return string
     */
    public function getLoadPolicy(): string
    {
        $policy = $this->value(self::XML_PATH_GTM_LOAD_POLICY);

        return in_array($policy, GtmLoadPolicy::VALUES, true) ? $policy : GtmLoadPolicy::INTERACTION;
    }

    /**
     * The consent mode: `off`, `basic` (also for an unknown value) or `advanced`.
     *
     * @return string
     */
    public function getConsentMode(): string
    {
        $mode = $this->value(self::XML_PATH_GTM_CONSENT_MODE);

        return in_array($mode, GtmConsentMode::VALUES, true) ? $mode : GtmConsentMode::BASIC;
    }

    /**
     * The `<noscript>` container frame: the setting, the container mode, and the cookie restriction mode off
     * (a frame that loads without consent cannot honor it).
     *
     * @return bool
     */
    public function isNoscriptIframeEnabled(): bool
    {
        return $this->flag(self::XML_PATH_GTM_NOSCRIPT_IFRAME)
            && $this->isContainerEnabled()
            && !$this->isCookieRestrictionEnabled();
    }

    /**
     * @return bool
     */
    public function isAnalyticsEnabled(): bool
    {
        return $this->flag(self::XML_PATH_GA4_ACTIVE) && $this->getMeasurementId() !== '';
    }

    /**
     * @return bool
     */
    public function isAdsEnabled(): bool
    {
        return $this->flag(self::XML_PATH_ADS_ACTIVE) && $this->getAdsConversionId() !== '';
    }

    /**
     * @return string
     */
    public function getMeasurementId(): string
    {
        return $this->value(self::XML_PATH_GA4_MEASUREMENT_ID);
    }

    /**
     * @return string
     */
    public function getAdsConversionId(): string
    {
        return $this->value(self::XML_PATH_ADS_CONVERSION_ID);
    }

    /**
     * @return string
     */
    public function getAdsConversionLabel(): string
    {
        return $this->value(self::XML_PATH_ADS_CONVERSION_LABEL);
    }

    /**
     * @return bool
     */
    public function isCookieRestrictionEnabled(): bool
    {
        return $this->flag(self::XML_PATH_COOKIE_RESTRICTION);
    }

    /**
     * @return int
     */
    public function getWebsiteId(): int
    {
        try {
            return (int) $this->storeManager->getWebsite()->getId();
        } catch (\Throwable $e) {
            $this->logger->error('GoogleGtag::getWebsiteId -- ' . $e->getMessage());

            return 0;
        }
    }

    /**
     * @return string
     */
    public function getCurrencyCode(): string
    {
        try {
            $store = $this->storeManager->getStore();

            return $store instanceof Store ? (string) $store->getCurrentCurrencyCode() : '';
        } catch (\Throwable $e) {
            $this->logger->error('GoogleGtag::getCurrencyCode -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * `view_item` for a product page.
     *
     * @api
     * @param Product $product
     * @return array<string, mixed>
     */
    public function viewItem(Product $product): array
    {
        return $this->singleProductPayload($product);
    }

    /**
     * `add_to_wishlist` for a product added to the wish list.
     *
     * @api
     * @param Product $product
     * @return array<string, mixed>
     */
    public function addToWishlist(Product $product): array
    {
        return $this->singleProductPayload($product);
    }

    /**
     * `search` for a search results page.
     *
     * @api
     * @param string $term
     * @return array<string, mixed>
     */
    public function search(string $term): array
    {
        return ['search_term' => trim($term)];
    }

    /**
     * `view_item_list` for a listing (category, search, widget).
     *
     * @api
     * @param iterable<Product> $products
     * @param string $listId
     * @param string $listName
     * @return array<string, mixed>
     */
    public function viewItemList(iterable $products, string $listId, string $listName): array
    {
        $items = [];
        $index = 0;
        foreach ($products as $product) {
            if (!$product instanceof Product) {
                continue;
            }
            $items[] = $this->productItem($product) + ['index' => $index++];
        }

        return ['item_list_id' => $listId, 'item_list_name' => $listName, 'items' => $items];
    }

    /**
     * `add_to_cart` for the quote item an Add to Cart request created or increased.
     *
     * @param QuoteItem $item
     * @param float $qty the quantity of this request, not the line total
     * @return array<string, mixed>
     */
    public function addToCart(QuoteItem $item, float $qty): array
    {
        return $this->addToCartLines([['item' => $item, 'qty' => $qty]]);
    }

    /**
     * `add_to_cart` for every quote line one Add to Cart request created or increased (a grouped product adds several).
     *
     * The items keep the order of `$lines`; `value` is the sum of price times
     * quantity over them. One line gives exactly the payload of `addToCart()`.
     *
     * @param array<int, array{item: QuoteItem, qty: float}> $lines each with the quantity of this request
     * @return array<string, mixed>
     */
    public function addToCartLines(array $lines): array
    {
        $items = [];
        $value = 0.0;
        foreach ($lines as $line) {
            $item = $this->quoteItem($line['item'], $line['qty']);
            $value += $item['price'] * $line['qty'];
            $items[] = $item;
        }

        return ['currency' => $this->getCurrencyCode(), 'value' => round($value, 2), 'items' => $items];
    }

    /**
     * `remove_from_cart` for a quote item removed or decreased (same shape as `add_to_cart`).
     *
     * @param QuoteItem $item
     * @param float $qty the quantity removed, not the line total
     * @return array<string, mixed>
     */
    public function removeFromCart(QuoteItem $item, float $qty): array
    {
        return $this->addToCart($item, $qty);
    }

    /**
     * `view_cart` for the cart page.
     *
     * @param Quote $quote
     * @return array<string, mixed>
     */
    public function viewCart(Quote $quote): array
    {
        return $this->quotePayload($quote);
    }

    /**
     * `begin_checkout` for the quote entering the checkout.
     *
     * @param Quote $quote
     * @return array<string, mixed>
     */
    public function beginCheckout(Quote $quote): array
    {
        return $this->quotePayload($quote);
    }

    /**
     * The quote as a GA4 cart: currency, grand total, visible lines, and the coupon when there is one.
     *
     * @param Quote $quote
     * @return array<string, mixed>
     */
    private function quotePayload(Quote $quote): array
    {
        $items = [];
        foreach ($quote->getAllVisibleItems() as $item) {
            $items[] = $this->quoteItem($item, (float) $item->getQty());
        }
        $payload = [
            'currency' => (string) $quote->getQuoteCurrencyCode(),
            'value' => round((float) $quote->getGrandTotal(), 2),
            'items' => $items,
        ];
        if ((string) $quote->getCouponCode() !== '') {
            $payload['coupon'] = (string) $quote->getCouponCode();
        }

        return $payload;
    }

    /**
     * `purchase` for the order of the success page (same figures as core's `getOrdersTrackingData()`).
     *
     * @param Order $order
     * @return array<string, mixed>
     */
    public function purchase(Order $order): array
    {
        $items = [];
        foreach ($order->getAllVisibleItems() as $item) {
            $items[] = [
                'item_id' => (string) $item->getSku(),
                'item_name' => (string) $item->getName(),
                'price' => round((float) $item->getPrice(), 2),
                'quantity' => (int) $item->getQtyOrdered(),
            ];
        }
        $payload = [
            'transaction_id' => (string) $order->getIncrementId(),
            'value' => round((float) $order->getGrandTotal(), 2),
            'tax' => round((float) $order->getTaxAmount(), 2),
            'shipping' => round((float) $order->getShippingAmount(), 2),
            'currency' => (string) $order->getOrderCurrencyCode(),
            'items' => $items,
        ];
        if ((string) $order->getCouponCode() !== '') {
            $payload['coupon'] = (string) $order->getCouponCode();
        }

        return $payload;
    }

    /**
     * The payload as JSON for a `data-hyperion-gtag-payload` attribute; `''` when it cannot be encoded (logged).
     *
     * @api
     * @param array<string, mixed> $payload
     * @return string
     */
    public function toJson(array $payload): string
    {
        return $this->productSummary->toJson($payload);
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->warned = [];
    }

    /**
     * One product with its price as `value`; neither when the page hides the price.
     *
     * @param Product $product
     * @return array<string, mixed>
     */
    private function singleProductPayload(Product $product): array
    {
        $item = $this->productItem($product);
        $payload = ['currency' => $this->getCurrencyCode()];
        if (array_key_exists('price', $item)) {
            $payload['value'] = $item['price'];
        }
        $payload['items'] = [$item];

        return $payload;
    }

    /**
     * @param Product $product
     * @param float $quantity
     * @return array<string, mixed>
     */
    private function productItem(Product $product, float $quantity = 1): array
    {
        $item = [
            'item_id' => (string) $product->getSku(),
            'item_name' => (string) $product->getName(),
        ];
        if (!$this->mapPriceGate->isPriceHidden($product)) {
            $item['price'] = $this->productSummary->getFinalPrice($product);
        }
        $item['quantity'] = $quantity;

        return $item;
    }

    /**
     * @param QuoteItem $item
     * @param float $qty
     * @return array<string, mixed>
     */
    private function quoteItem(QuoteItem $item, float $qty): array
    {
        return [
            'item_id' => (string) $item->getSku(),
            'item_name' => (string) $item->getName(),
            'price' => round((float) $item->getPrice(), 2),
            'quantity' => $qty,
        ];
    }

    /**
     * @param string $path
     * @return bool
     */
    private function flag(string $path): bool
    {
        return $this->scopeConfig->isSetFlag($path, ScopeInterface::SCOPE_STORE);
    }

    /**
     * @param string $path
     * @return string
     */
    private function value(string $path): string
    {
        return trim((string) $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE));
    }

    /**
     * Log an invalid stored value of a path once per request (the value itself is not logged).
     *
     * @param string $path
     * @param string $consequence
     * @return void
     */
    private function warnOnce(string $path, string $consequence): void
    {
        if (isset($this->warned[$path])) {
            return;
        }
        $this->warned[$path] = true;
        $this->logger->warning(sprintf('Hyperion Google tag: the stored value of %s %s.', $path, $consequence));
    }
}
