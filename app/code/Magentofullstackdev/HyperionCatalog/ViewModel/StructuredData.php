<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Attribute\Source\Status;
use Magento\Catalog\Pricing\Price\FinalPrice;
use Magento\Catalog\Pricing\Price\FinalPriceInterface;
use Magento\Catalog\Pricing\Price\SpecialPrice;
use Magento\ConfigurableProduct\Model\Product\Type\Configurable;
use Magento\Eav\Model\Config as EavConfig;
use Magento\Eav\Model\Entity\Attribute\AbstractAttribute;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\Registry;
use Magento\Framework\Stdlib\DateTime\TimezoneInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Review\Model\ResourceModel\Review\CollectionFactory as ReviewCollectionFactory;
use Magento\Review\Model\Review;
use Magento\Review\Model\ReviewSummary;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use Psr\Log\LoggerInterface;

/**
 * schema.org data of a product page as JSON-LD: ONE `Product` (a
 * `ProductGroup` for a configurable product). The `BreadcrumbList` of the
 * page comes from the breadcrumbs template (HyperionCore\ViewModel\JsonLd).
 *
 * The product document is printed inside the product block, which is block
 * cached with the HTTP context vary string in its key (currency, customer
 * group, login state) and edge cached per vary cookie. Everything here is
 * catalog and store data: the offer price is the final price in the display
 * currency, with tax as the catalog displays it, for the customer group of
 * the context the block renders for (a guest, and therefore a crawler, gets
 * the NOT LOGGED IN group's price). No session value is read.
 *
 * A product or variant whose page shows the MSRP instead of its price
 * (MapPriceGate) carries no `offers`: an Offer without a price is an invalid
 * item for the search engines' merchant listings, a Product without offers
 * is still valid (and keeps its reviews).
 *
 * One source per page: when MageOS_Seo owns the structured data
 * (JsonLd::isOwnedExternally()) Hyperion prints none.
 *
 * @internal Builds a schema.org document, whose shape follows the search engines.
 */
class StructuredData implements ArgumentInterface
{
    /**
     * `<`, `>`, `&`, `'` and `"` become `<` and so on: the document can
     * never close its `<script>` element or open a comment.
     */
    public const JSON_FLAGS = JsonLd::JSON_FLAGS;

    /**
     * Above this many saleable variants a group carries one AggregateOffer
     * and no `hasVariant` list.
     */
    public const VARIANT_LIMIT = 50;

    private const DESCRIPTION_LIMIT = 5000;
    private const REVIEW_LIMIT = 10;

    private const XML_PATH_BRAND_ATTRIBUTE = 'hyperion/seo/brand_attribute';
    private const XML_PATH_GTIN_ATTRIBUTE = 'hyperion/seo/gtin_attribute';
    private const XML_PATH_RETURN_DAYS = 'hyperion/seo/return_days';
    private const XML_PATH_RETURN_FEES = 'hyperion/seo/return_fees';
    private const XML_PATH_SHIPPING_RATE = 'hyperion/seo/shipping_rate';
    private const XML_PATH_SHIPPING_COUNTRY = 'hyperion/seo/shipping_country';
    private const XML_PATH_DEFAULT_COUNTRY = 'general/country/default';
    private const XML_PATH_REVIEW_ACTIVE = 'catalog/review/active';

    /**
     * The image of a variant: the size core's configurable gallery already uses.
     */
    private const VARIANT_IMAGE_ID = 'product_page_image_large';

    /**
     * Super attribute codes that map to a schema.org Product property.
     */
    private const VARIES_BY = [
        'color' => 'https://schema.org/color',
        'size' => 'https://schema.org/size',
    ];

    private const RETURN_FEES = [
        'free' => 'https://schema.org/FreeReturn',
        'customer' => 'https://schema.org/ReturnFeesCustomerResponsibility',
    ];

    /**
     * @param Registry $registry
     * @param ProductView $productView
     * @param ImageRenderer $imageRenderer
     * @param StoreManagerInterface $storeManager
     * @param ScopeConfigInterface $scopeConfig
     * @param ModuleManager $moduleManager
     * @param PriceCurrencyInterface $priceCurrency
     * @param ReviewSummary $reviewSummary
     * @param ReviewCollectionFactory $reviewCollectionFactory
     * @param LoggerInterface $logger
     * @param EavConfig $eavConfig
     * @param JsonLd $jsonLd
     * @param TimezoneInterface $localeDate
     * @param MapPriceGate $mapPriceGate
     * @param Stock $stock
     */
    public function __construct(
        private readonly Registry $registry,
        private readonly ProductView $productView,
        private readonly ImageRenderer $imageRenderer,
        private readonly StoreManagerInterface $storeManager,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly ModuleManager $moduleManager,
        private readonly PriceCurrencyInterface $priceCurrency,
        private readonly ReviewSummary $reviewSummary,
        private readonly ReviewCollectionFactory $reviewCollectionFactory,
        private readonly LoggerInterface $logger,
        private readonly EavConfig $eavConfig,
        private readonly JsonLd $jsonLd,
        private readonly TimezoneInterface $localeDate,
        private readonly MapPriceGate $mapPriceGate,
        private readonly Stock $stock
    ) {
    }

    /**
     * Whether another module prints the structured data of the current store.
     *
     * @return bool
     */
    public function isOwnedExternally(): bool
    {
        return $this->jsonLd->isOwnedExternally();
    }

    /**
     * The `Product` / `ProductGroup` document of the current product, encoded,
     * or an empty string.
     *
     * @return string
     */
    public function getProductJson(): string
    {
        try {
            $product = $this->currentProduct();
            if ($product === null || $this->isOwnedExternally()) {
                return '';
            }

            return self::encode($this->buildProduct($product));
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion StructuredData: product document failed -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * Encode a document for a `<script type="application/ld+json">` element.
     *
     * @param array<string, mixed> $document
     * @return string
     */
    public static function encode(array $document): string
    {
        return JsonLd::encode($document);
    }

    /**
     * @param Product $product
     * @return array<string, mixed>
     */
    public function buildProduct(Product $product): array
    {
        $url = $this->productUrl($product);
        $document = [
            '@context' => 'https://schema.org',
            '@type' => 'Product',
            'name' => (string) $product->getName(),
            'sku' => (string) $product->getSku(),
            'url' => $url,
        ];
        $images = $this->mainImages($product);
        if ($images !== []) {
            $document['image'] = $images;
        }
        $description = $this->plainDescription($product);
        if ($description !== '') {
            $document['description'] = $description;
        }
        $brand = $this->attributeValue($product, $this->config(self::XML_PATH_BRAND_ATTRIBUTE));
        if ($brand !== '') {
            $document['brand'] = ['@type' => 'Brand', 'name' => $brand];
        }
        $gtin = preg_replace('/\s+/', '', $this->attributeValue($product, $this->config(self::XML_PATH_GTIN_ATTRIBUTE)));
        if (is_string($gtin) && preg_match('/^\d{8,14}$/', $gtin) === 1) {
            $document['gtin'] = $gtin;
        }

        $typeInstance = $product->getTypeInstance();
        if ($typeInstance instanceof Configurable) {
            $document = $this->asProductGroup($document, $product, $typeInstance, $url);
        } elseif (in_array($product->getTypeId(), ['bundle', 'grouped'], true)) {
            $document = $this->withOffers($document, $this->aggregateOffer($product));
        } else {
            $document = $this->withOffers($document, $this->offer($product, $url));
        }

        return $this->withReviews($document, $product);
    }

    /**
     * @param array<string, mixed> $document
     * @param Product $product
     * @param Configurable $type
     * @param string $url
     * @return array<string, mixed>
     */
    private function asProductGroup(array $document, Product $product, Configurable $type, string $url): array
    {
        $document['@type'] = 'ProductGroup';
        $document['productGroupID'] = (string) $product->getSku();

        $codes = [];
        foreach ($type->getConfigurableAttributes($product) as $attribute) {
            $code = (string) $attribute->getProductAttribute()->getAttributeCode();
            if (isset(self::VARIES_BY[$code])) {
                $codes[] = $code;
            }
        }
        if ($codes !== []) {
            $document['variesBy'] = array_map(static fn (string $code): string => self::VARIES_BY[$code], $codes);
        }

        $children = [];
        foreach ($type->getUsedProducts($product) as $child) {
            if ($child instanceof Product
                && (int) $child->getStatus() === Status::STATUS_ENABLED
                && $child->isSalable()
            ) {
                $children[] = $child;
            }
        }

        if ($children === []) {
            return $this->withOffers($document, $this->offer($product, $url));
        }
        if (count($children) > self::VARIANT_LIMIT) {
            $prices = [];
            foreach ($children as $child) {
                if (!$this->mapPriceGate->isPriceHidden($child)) {
                    $prices[] = $this->finalPrice($child);
                }
            }
            if ($prices === []) {
                return $document;
            }
            $document['offers'] = $this->withOfferPolicies([
                '@type' => 'AggregateOffer',
                'lowPrice' => $this->formatPrice(min($prices)),
                'highPrice' => $this->formatPrice(max($prices)),
                'offerCount' => count($prices),
                'priceCurrency' => $this->currencyCode(),
                'availability' => $this->availability($product),
                'itemCondition' => 'https://schema.org/NewCondition',
            ]);

            return $document;
        }

        $variants = [];
        foreach ($children as $child) {
            $variant = [
                '@type' => 'Product',
                'sku' => (string) $child->getSku(),
                'name' => (string) $child->getName(),
            ];
            $image = (string) $child->getData('image');
            if ($image !== '' && $image !== 'no_selection') {
                $variant['image'] = $this->imageRenderer->getUrl($child, self::VARIANT_IMAGE_ID);
            }
            foreach ($codes as $code) {
                $value = $this->attributeValue($child, $code);
                if ($value !== '') {
                    $variant[$code] = $value;
                }
            }
            $variants[] = $this->withOffers($variant, $this->offer($child, $url));
        }
        $document['hasVariant'] = $variants;

        return $document;
    }

    /**
     * @param array<string, mixed> $document
     * @param array<string, mixed>|null $offers
     * @return array<string, mixed>
     */
    private function withOffers(array $document, ?array $offers): array
    {
        if ($offers !== null) {
            $document['offers'] = $offers;
        }

        return $document;
    }

    /**
     * The schema.org availability of an offer: OutOfStock when the product is
     * not available, otherwise BackOrder or PreOrder for those states of
     * ViewModel\Stock::getAvailability(), InStock for every other state. A
     * group of many variants takes the state of the parent product (a parent
     * with a future "available from" date is a preorder).
     *
     * @param Product $product
     * @return string
     */
    private function availability(Product $product): string
    {
        if (!$product->isAvailable()) {
            return 'https://schema.org/OutOfStock';
        }

        return match ($this->stock->getAvailability($product)['state']) {
            Stock::STATE_BACKORDER => 'https://schema.org/BackOrder',
            Stock::STATE_PREORDER => 'https://schema.org/PreOrder',
            default => 'https://schema.org/InStock',
        };
    }

    /**
     * The offer of a product, null when its page hides the price (MAP).
     *
     * @param Product $product
     * @param string $url
     * @return array<string, mixed>|null
     */
    private function offer(Product $product, string $url): ?array
    {
        if ($this->mapPriceGate->isPriceHidden($product)) {
            return null;
        }
        $offer = [
            '@type' => 'Offer',
            'price' => $this->formatPrice($this->finalPrice($product)),
            'priceCurrency' => $this->currencyCode(),
            'availability' => $this->availability($product),
            'url' => $url,
            'itemCondition' => 'https://schema.org/NewCondition',
        ];
        $validUntil = $this->priceValidUntil($product);
        if ($validUntil !== '') {
            $offer['priceValidUntil'] = $validUntil;
        }

        return $this->withOfferPolicies($offer);
    }

    /**
     * Bundle and grouped products: the lowest and, when known, the highest
     * price of what the page shows a price for; null when it shows none.
     *
     * @param Product $product
     * @return array<string, mixed>|null
     */
    private function aggregateOffer(Product $product): ?array
    {
        if ($this->mapPriceGate->isPriceHidden($product)) {
            return null;
        }
        $price = $product->getPriceInfo()->getPrice(FinalPrice::PRICE_CODE);
        $low = $this->finalPrice($product);
        $high = null;
        if ($price instanceof FinalPriceInterface) {
            $low = (float) $price->getMinimalPrice()->getValue();
            $high = (float) $price->getMaximalPrice()->getValue();
        }
        $typeInstance = $product->getTypeInstance();
        if ($product->getTypeId() === 'grouped') {
            $prices = [];
            $hidden = false;
            // Core documents the parameter as a type instance; the grouped type takes the product.
            // @phpstan-ignore-next-line
            foreach ((array) $typeInstance->getAssociatedProducts($product) as $associated) {
                if (!$associated instanceof Product || !$associated->isSalable()) {
                    continue;
                }
                if ($this->mapPriceGate->isPriceHidden($associated)) {
                    $hidden = true;
                    continue;
                }
                $prices[] = $this->finalPrice($associated);
            }
            if ($prices !== []) {
                $low = min($prices);
                $high = max($prices);
            } elseif ($hidden) {
                return null;
            }
        }

        $offer = [
            '@type' => 'AggregateOffer',
            'lowPrice' => $this->formatPrice($low),
        ];
        if ($high !== null && $high > $low) {
            $offer['highPrice'] = $this->formatPrice($high);
        }
        $offer += [
            'priceCurrency' => $this->currencyCode(),
            'availability' => $this->availability($product),
            'itemCondition' => 'https://schema.org/NewCondition',
        ];

        return $this->withOfferPolicies($offer);
    }

    /**
     * Shipping details and the return policy, each only when the store configures it.
     *
     * @param array<string, mixed> $offer
     * @return array<string, mixed>
     */
    private function withOfferPolicies(array $offer): array
    {
        $countries = $this->countries($this->config(self::XML_PATH_SHIPPING_COUNTRY));
        $rate = str_replace(',', '.', $this->config(self::XML_PATH_SHIPPING_RATE));
        if ($rate !== '' && is_numeric($rate) && $countries !== []) {
            $offer['shippingDetails'] = [
                '@type' => 'OfferShippingDetails',
                'shippingRate' => [
                    '@type' => 'MonetaryAmount',
                    'value' => $this->formatPrice((float) $this->priceCurrency->convertAndRound((float) $rate)),
                    'currency' => $this->currencyCode(),
                ],
                'shippingDestination' => [
                    '@type' => 'DefinedRegion',
                    'addressCountry' => count($countries) === 1 ? $countries[0] : $countries,
                ],
            ];
        }

        $days = $this->config(self::XML_PATH_RETURN_DAYS);
        if ($days !== '' && ctype_digit($days)) {
            $returnCountries = $countries !== []
                ? $countries
                : $this->countries($this->config(self::XML_PATH_DEFAULT_COUNTRY));
            $policy = ['@type' => 'MerchantReturnPolicy'];
            if ($returnCountries !== []) {
                $policy['applicableCountry'] = count($returnCountries) === 1 ? $returnCountries[0] : $returnCountries;
            }
            if ((int) $days === 0) {
                $policy['returnPolicyCategory'] = 'https://schema.org/MerchantReturnNotPermitted';
            } else {
                $policy['returnPolicyCategory'] = 'https://schema.org/MerchantReturnFiniteReturnWindow';
                $policy['merchantReturnDays'] = (int) $days;
                $fees = self::RETURN_FEES[$this->config(self::XML_PATH_RETURN_FEES)] ?? null;
                if ($fees !== null) {
                    $policy['returnFees'] = $fees;
                }
            }
            $offer['hasMerchantReturnPolicy'] = $policy;
        }

        return $offer;
    }

    /**
     * `aggregateRating` and the first reviews, when reviews are enabled and approved ones exist.
     *
     * @param array<string, mixed> $document
     * @param Product $product
     * @return array<string, mixed>
     */
    private function withReviews(array $document, Product $product): array
    {
        if (!$this->moduleManager->isEnabled('Magento_Review')
            || !$this->scopeConfig->isSetFlag(self::XML_PATH_REVIEW_ACTIVE, ScopeInterface::SCOPE_STORE)
        ) {
            return $document;
        }
        try {
            $storeId = (int) $this->storeManager->getStore()->getId();
            $this->reviewSummary->appendSummaryDataToObject($product, $storeId);
            $count = (int) $product->getData('reviews_count');
            $percent = (float) $product->getData('rating_summary');
            if ($count > 0 && $percent > 0) {
                $document['aggregateRating'] = [
                    '@type' => 'AggregateRating',
                    'ratingValue' => round($percent / 20, 1),
                    'bestRating' => 5,
                    'worstRating' => 1,
                    'reviewCount' => $count,
                ];
            }
            if ($count > 0) {
                $reviews = $this->reviews($product, $storeId);
                if ($reviews !== []) {
                    $document['review'] = $reviews;
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion StructuredData: reviews failed -- ' . $e->getMessage());
        }

        return $document;
    }

    /**
     * The newest approved reviews of the store, at most REVIEW_LIMIT, each
     * with one rating: the mean of its rating codes.
     *
     * @param Product $product
     * @param int $storeId
     * @return array<int, array<string, mixed>>
     */
    private function reviews(Product $product, int $storeId): array
    {
        $collection = $this->reviewCollectionFactory->create();
        $collection->addStoreFilter($storeId)
            ->addStatusFilter(Review::STATUS_APPROVED)
            ->addEntityFilter('product', (int) $product->getId())
            ->setDateOrder()
            ->setPageSize(self::REVIEW_LIMIT)
            ->setCurPage(1);
        $collection->load();
        $collection->addRateVotes();

        $result = [];
        foreach ($collection as $review) {
            $body = $this->plainText((string) $review->getData('detail'));
            $author = trim((string) $review->getData('nickname'));
            if ($body === '' || $author === '') {
                continue;
            }
            $entry = [
                '@type' => 'Review',
                'author' => ['@type' => 'Person', 'name' => $author],
                'datePublished' => substr((string) $review->getData('created_at'), 0, 10),
                'reviewBody' => $body,
            ];
            $title = trim((string) $review->getData('title'));
            if ($title !== '') {
                $entry['name'] = $title;
            }
            // addRateVotes() attaches the review's vote collection as `rating_votes`.
            $percents = [];
            $votes = $review->getData('rating_votes');
            if (is_iterable($votes)) {
                foreach ($votes as $vote) {
                    $percent = $vote instanceof DataObject ? (float) $vote->getData('percent') : 0.0;
                    if ($percent > 0) {
                        $percents[] = $percent;
                    }
                }
            }
            if ($percents !== []) {
                $entry['reviewRating'] = [
                    '@type' => 'Rating',
                    'ratingValue' => round(array_sum($percents) / count($percents) / 20, 1),
                    'bestRating' => 5,
                    'worstRating' => 1,
                ];
            }
            $result[] = $entry;
        }

        return $result;
    }

    /**
     * The 1200 stage candidate and the full image of the first gallery entry.
     *
     * @param Product $product
     * @return string[]
     */
    private function mainImages(Product $product): array
    {
        $first = $this->productView->getGalleryImages($product)[0] ?? null;
        if ($first === null) {
            return [];
        }
        $largest = '';
        $largestWidth = 0;
        foreach ($first['sources'] as $source) {
            if ($source['w'] > $largestWidth && $source['url'] !== '') {
                $largestWidth = $source['w'];
                $largest = $source['url'];
            }
        }

        return array_values(array_unique(array_filter([$largest, $first['full']])));
    }

    /**
     * @param Product $product
     * @return string
     */
    private function plainDescription(Product $product): string
    {
        $text = $this->plainText((string) $product->getData('description'));
        if ($text === '') {
            $text = $this->plainText((string) $product->getData('short_description'));
        }

        return $text;
    }

    /**
     * Text of stored HTML: no style or script content, no template directives,
     * entities decoded, white space collapsed, DESCRIPTION_LIMIT characters at most.
     *
     * @param string $html
     * @return string
     */
    private function plainText(string $html): string
    {
        if ($html === '') {
            return '';
        }
        $html = (string) preg_replace('#<(style|script)\b[^>]*>.*?</\1\s*>#is', ' ', $html);
        $html = (string) preg_replace('/\{\{.*?\}\}/s', ' ', $html);
        $html = (string) preg_replace('#<(br|/p|/div|/li|/h[1-6])\b[^>]*>#i', '$0 ', $html);
        $text = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $text = trim((string) preg_replace('/\s+/u', ' ', $text));

        return mb_substr($text, 0, self::DESCRIPTION_LIMIT);
    }

    /**
     * The store view's value of an attribute: the option labels of a select,
     * the value itself otherwise.
     *
     * @param Product $product
     * @param string $code
     * @return string
     */
    private function attributeValue(Product $product, string $code): string
    {
        if ($code === '') {
            return '';
        }
        $raw = $product->getData($code);
        if ($raw === null || $raw === '' || is_array($raw) || is_object($raw)) {
            return '';
        }
        $attribute = $this->eavConfig->getAttribute(Product::ENTITY, $code);
        if ($attribute instanceof AbstractAttribute && $attribute->getId() && $attribute->usesSource()) {
            $text = $product->getAttributeText($code);
            if (is_array($text)) {
                $text = implode(', ', array_map('strval', $text));
            }

            return trim((string) $text);
        }

        return trim((string) $raw);
    }

    /**
     * @param Product $product
     * @return float
     */
    private function finalPrice(Product $product): float
    {
        return (float) $product->getPriceInfo()->getPrice(FinalPrice::PRICE_CODE)->getAmount()->getValue();
    }

    /**
     * The end date of the special price, `Y-m-d`, while that price is the one
     * offered: a special price is set, today (in the store's time zone) is
     * inside its from / to window, the window has an end, and the final price
     * is the special price (a lower catalog rule or tier price would end on
     * another date). '' otherwise.
     *
     * @param Product $product
     * @return string
     */
    private function priceValidUntil(Product $product): string
    {
        $special = $product->getData('special_price');
        $until = $this->toDay($product->getData('special_to_date'));
        if ($special === null || $special === '' || $until === '') {
            return '';
        }
        $from = $this->toDay($product->getData('special_from_date'));
        $today = $this->localeDate->scopeDate($product->getStoreId())->format('Y-m-d');
        if (($from !== '' && $from > $today) || $until < $today) {
            return '';
        }
        $priceInfo = $product->getPriceInfo();
        $specialValue = $priceInfo->getPrice(SpecialPrice::PRICE_CODE)->getValue();
        if (!is_numeric($specialValue)) {
            return '';
        }
        $final = (float) $priceInfo->getPrice(FinalPrice::PRICE_CODE)->getValue();

        return $final < (float) $specialValue - 0.005 ? '' : $until;
    }

    /**
     * The `Y-m-d` part of a stored date, '' when it holds none.
     *
     * @param mixed $value
     * @return string
     */
    private function toDay(mixed $value): string
    {
        $value = is_scalar($value) ? trim((string) $value) : '';

        return preg_match('/^\d{4}-\d{2}-\d{2}/', $value) === 1 ? substr($value, 0, 10) : '';
    }

    /**
     * @param float $value
     * @return string
     */
    private function formatPrice(float $value): string
    {
        return number_format($value, 2, '.', '');
    }

    /**
     * @return string
     */
    private function currencyCode(): string
    {
        $store = $this->storeManager->getStore();

        return $store instanceof Store ? (string) $store->getCurrentCurrencyCode() : '';
    }

    /**
     * The canonical product URL (no category path).
     *
     * @param Product $product
     * @return string
     */
    private function productUrl(Product $product): string
    {
        return (string) $product->getUrlModel()->getUrl($product, ['_ignore_category' => true]);
    }

    /**
     * ISO country codes of a comma separated setting.
     *
     * @param string $value
     * @return string[]
     */
    private function countries(string $value): array
    {
        $codes = array_map(static fn (string $code): string => strtoupper(trim($code)), explode(',', $value));

        return array_values(array_unique(array_filter(
            $codes,
            static fn (string $code): bool => preg_match('/^[A-Z]{2}$/', $code) === 1
        )));
    }

    /**
     * @param string $path
     * @return string
     */
    private function config(string $path): string
    {
        return trim((string) $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE));
    }

    /**
     * @return Product|null
     */
    private function currentProduct(): ?Product
    {
        $product = $this->registry->registry('current_product');

        return $product instanceof Product && $product->getId() ? $product : null;
    }
}
