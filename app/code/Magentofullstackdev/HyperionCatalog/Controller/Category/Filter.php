<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Controller\Category;

use Magentofullstackdev\HyperionCatalog\Model\Listing\FragmentResponse;
use Magentofullstackdev\HyperionCatalog\Model\Listing\ToolbarMemory;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use Magento\Catalog\Api\CategoryRepositoryInterface;
use Magento\Catalog\Helper\Category as CategoryHelper;
use Magento\Catalog\Model\Category;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Registry;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * `/hyperion/category/filter?id=...`: the product grid of a category as an
 * htmx fragment (filters, sort, page size, mode, page, append). The handle pulls
 * the category page handles; it is loaded on a fragment layout after
 * FragmentLayoutFactory::ROOT_HANDLE, which declares the page containers and
 * `default` blocks the grid and the layered navigation need.
 *
 * A category that does not exist for the store, or whose display mode is
 * "Static block only" (its page shows no product list), answers 404. The
 * toolbar values the request carries are remembered like on the category
 * page when "Remember Category Pagination" is on (ToolbarMemory).
 */
class Filter implements HttpGetActionInterface
{
    /**
     * @param FragmentLayoutFactory $fragmentLayoutFactory
     * @param RawFactory $rawFactory
     * @param CategoryRepositoryInterface $categoryRepository
     * @param Registry $registry
     * @param RequestInterface $request
     * @param LoggerInterface $logger
     * @param FragmentResponse $fragmentResponse
     * @param StoreManagerInterface $storeManager
     * @param CategoryHelper $categoryHelper
     * @param ToolbarMemory $toolbarMemory
     */
    public function __construct(
        private readonly FragmentLayoutFactory $fragmentLayoutFactory,
        private readonly RawFactory $rawFactory,
        private readonly CategoryRepositoryInterface $categoryRepository,
        private readonly Registry $registry,
        private readonly RequestInterface $request,
        private readonly LoggerInterface $logger,
        private readonly FragmentResponse $fragmentResponse,
        private readonly StoreManagerInterface $storeManager,
        private readonly CategoryHelper $categoryHelper,
        private readonly ToolbarMemory $toolbarMemory
    ) {
    }

    /**
     * @return Raw
     */
    public function execute(): Raw
    {
        try {
            $id = (int) $this->request->getParam('id');
            if ($id < 1) {
                $this->logger->warning('HyperionCatalog Filter: missing or invalid category id');
                return $this->rawFactory->create()->setHttpResponseCode(404)->setContents('');
            }

            try {
                $category = $this->categoryRepository->get($id, (int) $this->storeManager->getStore()->getId());
            } catch (\Throwable $e) {
                $this->logger->warning('HyperionCatalog Filter: category not found id=' . $id);
                return $this->rawFactory->create()->setHttpResponseCode(404)->setContents('');
            }

            // Same rule as core's category page: active and inside the root
            // category of the current store, otherwise it does not exist.
            if (!$category instanceof Category || !$this->categoryHelper->canShow($category)) {
                return $this->rawFactory->create()->setHttpResponseCode(404)->setContents('');
            }
            if ($category->getDisplayMode() === Category::DM_PAGE) {
                return $this->rawFactory->create()->setHttpResponseCode(404)->setContents('');
            }

            $this->registry->unregister('current_category');
            $this->registry->register('current_category', $category);
            $this->toolbarMemory->remember();

            $layout = $this->fragmentLayoutFactory->get(
                'hyperion_catalog_category_filter',
                [FragmentLayoutFactory::ROOT_HANDLE]
            );
            $block = $layout->getBlock('category.products.list')
                ?: $layout->getBlock('product_list');

            if (!$block instanceof AbstractBlock) {
                $this->logger->warning('HyperionCatalog Filter: product list block not found in layout');
                return $this->rawFactory->create()->setHttpResponseCode(200)->setContents('');
            }

            return $this->toolbarMemory->applyTo($this->fragmentResponse->build(
                $layout,
                $block,
                'catalog.leftnav',
                'category-filter',
                ['cat_c_' . $category->getId()]
            ));
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog Filter: unexpected failure -- ' . $e->getMessage());

            return $this->degraded('category-filter');
        }
    }

    /**
     * The listing could not be rendered (in practice: the search engine did
     * not answer): the shopper gets the "try again" message in place of the
     * grid, and no cache keeps it. An empty 500 only as the last resort.
     */
    private function degraded(string $fragmentName): Raw
    {
        try {
            return $this->fragmentResponse->buildDegraded($fragmentName);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog listing fragment: degraded answer failed -- ' . $e->getMessage());

            return $this->rawFactory->create()->setHttpResponseCode(500)->setContents('');
        }
    }
}
