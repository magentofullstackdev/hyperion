<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\ViewModel;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\Collection;
use Magento\Catalog\Model\ResourceModel\Category\Flat\Collection as FlatCollection;
use Magento\Catalog\Model\ResourceModel\Category\StateDependentCollectionFactory;
use Magento\Framework\Data\Collection as DataCollection;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The first level of the store's category navigation as plain links (name
 * and URL, unescaped: the template escapes them), for pages that point the
 * visitor back into the catalog, such as "page not found".
 *
 * The same selection as the category tree of the top menu: active
 * categories included in the menu, children of the store's root category,
 * in menu order. One query (the flat table when the flat category index is
 * available, the URL rewrite joined), made once per request and limit. A
 * store without categories gives an empty list; a failure is logged and
 * gives an empty list too.
 *
 * Cache: a page that prints these links already carries the category tags
 * of the top menu blocks (`cat_c` and one `cat_c_<id>` per menu category),
 * so a renamed or moved category purges it.
 *
 * @api
 */
class TopCategories implements ArgumentInterface, ResetAfterRequestInterface
{
    /** @var array<int, array<int, array{label: string, url: string}>> */
    private array $links = [];

    /**
     * @param StateDependentCollectionFactory $collectionFactory
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly StateDependentCollectionFactory $collectionFactory,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Forgets the links listed for the previous request's store.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->links = [];
    }

    /**
     * Up to `$limit` top level categories of the current store, in menu order.
     *
     * @param int $limit
     * @return array<int, array{label: string, url: string}>
     */
    public function getLinks(int $limit = 6): array
    {
        if ($limit < 1) {
            return [];
        }
        if (!array_key_exists($limit, $this->links)) {
            $this->links[$limit] = $this->load($limit);
        }

        return $this->links[$limit];
    }

    /**
     * One query for the first `$limit` menu categories under the store's root.
     *
     * @param int $limit
     * @return array<int, array{label: string, url: string}>
     */
    private function load(int $limit): array
    {
        try {
            /** @var \Magento\Store\Model\Store $store */
            $store = $this->storeManager->getStore();
            $rootId = (int) $store->getRootCategoryId();
            if ($rootId < 1) {
                return [];
            }

            /** @var Collection|FlatCollection $collection */
            $collection = $this->collectionFactory->create();
            $collection->setStoreId((int) $store->getId());
            $collection->addAttributeToSelect('name');
            $collection->addAttributeToFilter('parent_id', ['eq' => $rootId]);
            $collection->addAttributeToFilter('include_in_menu', ['eq' => 1]);
            $collection->addIsActiveFilter();
            $collection->addUrlRewriteToResult();
            $collection->addOrder('position', DataCollection::SORT_ORDER_ASC);
            $collection->addOrder('entity_id', DataCollection::SORT_ORDER_ASC);
            $collection->setPageSize($limit);

            $links = [];
            foreach ($collection as $category) {
                if (!$category instanceof Category) {
                    continue;
                }
                $label = trim((string) $category->getName());
                $url = (string) $category->getUrl();
                if ($label === '' || $url === '') {
                    continue;
                }
                $links[] = ['label' => $label, 'url' => $url];
            }

            return $links;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion navigation: the top categories could not be listed: ' . $e->getMessage());

            return [];
        }
    }
}
