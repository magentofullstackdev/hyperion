<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Controller\Product;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Attribute\Source\Status;
use Magento\ConfigurableProduct\Model\Product\Type\Configurable;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\LayoutInterface;
use Magento\Framework\View\Result\PageFactory;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use Psr\Log\LoggerInterface;

/**
 * GET /hyperion/product/quickadd?id=<productId>: the options form of one
 * product (image, name, price, swatches, quantity, Add to Cart) as a public
 * fragment, loaded into the quick add dialog of a product tile.
 *
 * Only `id` is read. The product is admitted when it loads in the current
 * store, belongs to the current website, is enabled, visible in the catalog
 * and of a type the quick add serves (SERVED_TYPES); anything else answers 404
 * with an empty, private body. A product that is not salable is served: the
 * template shows its stock message instead of the form. The block receives
 * the product as `product` and the salable flag as `is_salable`.
 *
 * A stock change that flips the salability of the product or of a child
 * cleans `cat_p_<id>` of the products concerned (the stock indexer's cache
 * cleaner also names the parent of a child), which the answer carries.
 *
 * The answer is session agnostic: price and purchase policy follow the
 * currency, customer group and login state of the HTTP context, which are
 * part of the page cache key (`X-Magento-Vary`), and the form key of the add
 * form is filled in by the client after the swap. So it is edge cached
 * (`CacheHeaders::applyPublic()`, the route is registered in PublicRouteRegistry)
 * and tagged with the product and its used children (`cat_p_<id>`): saving
 * any of them purges it. A price that failed to render keeps it private
 * (DegradedResponse), as does a render that produced nothing.
 *
 * The block is rendered on the fragment layout of its handle, loaded after
 * FragmentLayoutFactory::ROOT_HANDLE (no `default`, no page layout): the root
 * handle declares `product.price.render.default`, without which the price box
 * prints its fallback. With the `useFragmentLayout` constructor argument set to
 * false in etc/frontend/di.xml the handle is added to a result page instead,
 * where `default` declares the same blocks.
 */
class Quickadd implements HttpGetActionInterface
{
    public const TTL_SECONDS = 3600;
    public const HANDLE = 'hyperion_catalog_product_quickadd';
    public const BLOCK = 'hyperion.product.quickadd';
    public const FRAGMENT_NAME = 'quick-add';

    /** Product types whose options the fragment renders. */
    public const SERVED_TYPES = [Configurable::TYPE_CODE];

    /** Product tags kept on one answer, as for the listing fragments. */
    public const MAX_PRODUCT_TAGS = 1000;

    private const PRODUCT_TAG_PREFIX = 'cat_p_';

    /**
     * @param RequestInterface $request
     * @param ProductRepositoryInterface $productRepository
     * @param StoreManagerInterface $storeManager
     * @param FragmentLayoutFactory $fragmentLayoutFactory
     * @param PageFactory $pageFactory
     * @param RawFactory $rawFactory
     * @param CacheHeaders $cacheHeaders
     * @param DegradedResponse $degradedResponse
     * @param LoggerInterface $logger
     * @param bool $useFragmentLayout false renders the handle on a result page (PageFactory)
     */
    public function __construct(
        private readonly RequestInterface $request,
        private readonly ProductRepositoryInterface $productRepository,
        private readonly StoreManagerInterface $storeManager,
        private readonly FragmentLayoutFactory $fragmentLayoutFactory,
        private readonly PageFactory $pageFactory,
        private readonly RawFactory $rawFactory,
        private readonly CacheHeaders $cacheHeaders,
        private readonly DegradedResponse $degradedResponse,
        private readonly LoggerInterface $logger,
        private readonly bool $useFragmentLayout = true
    ) {
    }

    /**
     * @return Raw
     */
    public function execute(): Raw
    {
        $response = $this->rawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setHeader('X-Hyperion-Fragment', self::FRAGMENT_NAME, true);
        // A part of the product tile, never a search result of its own.
        $response->setHeader('X-Robots-Tag', 'noindex', true);

        try {
            $id = (int) $this->request->getParam('id');
            $product = $id > 0 ? $this->loadServedProduct($id) : null;
            if ($product === null) {
                return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(404)->setContents(''));
            }

            $block = $this->getLayout()->getBlock(self::BLOCK);
            if (!$block instanceof AbstractBlock) {
                $this->logger->error('HyperionCatalog Quickadd: block ' . self::BLOCK . ' not found in layout');

                return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(500)->setContents(''));
            }
            $block->addData(['product' => $product, 'is_salable' => (bool) $product->isSalable()]);

            $html = (string) $block->toHtml();
            if (trim($html) === '') {
                // Nothing to show is a failure of the render: never store it.
                $this->logger->error('HyperionCatalog Quickadd: empty render for product ' . $id);

                return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(500)->setContents(''));
            }

            $response->setHeader('X-Magento-Tags', implode(',', $this->getTags($product)), true);
            $response->setHttpResponseCode(200)->setContents($html);

            return $this->cacheHeaders->applyPublic($response, self::TTL_SECONDS);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog Quickadd: rendering failed', ['exception' => $e]);

            return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(500)->setContents(''));
        }
    }

    /**
     * The layout that holds the fragment block.
     *
     * @return LayoutInterface
     */
    private function getLayout(): LayoutInterface
    {
        if ($this->useFragmentLayout) {
            return $this->fragmentLayoutFactory->get(self::HANDLE, [FragmentLayoutFactory::ROOT_HANDLE]);
        }
        $page = $this->pageFactory->create();
        $page->addHandle(self::HANDLE);

        return $page->getLayout();
    }

    /**
     * The product when the current storefront may show it in the quick add, null otherwise.
     *
     * @param int $productId
     * @return Product|null
     */
    private function loadServedProduct(int $productId): ?Product
    {
        $store = $this->storeManager->getStore();
        try {
            $product = $this->productRepository->getById($productId, false, (int) $store->getId());
        } catch (NoSuchEntityException $e) {
            $this->logger->info('HyperionCatalog Quickadd: no product ' . $productId . ' -- ' . $e->getMessage());

            return null;
        }
        if (!$product instanceof Product) {
            return null;
        }

        $websiteIds = array_map('intval', (array) $product->getWebsiteIds());
        if (!in_array((int) $store->getWebsiteId(), $websiteIds, true)
            || (int) $product->getStatus() !== Status::STATUS_ENABLED
            || !$product->isVisibleInCatalog()
            || !$product->isVisibleInSiteVisibility()
            || !in_array((string) $product->getTypeId(), self::SERVED_TYPES, true)
        ) {
            return null;
        }

        return $product;
    }

    /**
     * `cat_p_<id>` of the product and of every used child, at most
     * MAX_PRODUCT_TAGS. When the children cannot be listed the answer is
     * marked degraded (private): a stored copy would outlive a child's change.
     *
     * @param Product $product
     * @return string[]
     */
    private function getTags(Product $product): array
    {
        $ids = [(int) $product->getId()];
        try {
            $type = $product->getTypeInstance();
            if ($type instanceof Configurable) {
                foreach ($type->getUsedProductIds($product) as $childId) {
                    $ids[] = (int) $childId;
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionCatalog Quickadd: children of product ' . (int) $product->getId() . ' not listed -- ' . $e->getMessage()
            );
            $this->degradedResponse->mark();
        }

        $ids = array_slice(array_values(array_unique(array_filter($ids))), 0, self::MAX_PRODUCT_TAGS);

        return array_map(static fn (int $id): string => self::PRODUCT_TAG_PREFIX . $id, $ids);
    }
}
