<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Observer;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Cms\Model\Page as CmsPage;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\Registry;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\LayoutInterface;
use Magento\Framework\View\Page\Config as PageConfig;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Theme\Block\Html\Breadcrumbs;
use Magentofullstackdev\HyperionCore\Model\Breadcrumb\TrailCategories;
use Psr\Log\LoggerInterface;

/**
 * Server-side breadcrumb population -- supplements Magento core.
 *
 * Magento core populates the server side breadcrumbs of category pages
 * (Magento\Catalog\Block\Category\View::_prepareLayout()); when a block already
 * holds crumbs we respect them and do nothing. On all other pages (product,
 * CMS, customer account, checkout, wishlist, etc.) core leaves the block empty
 * (its product page trail is built by a script the theme does not load), so we
 * fill it in here -- always prefixing "Home".
 *
 * The trail depends on the URL only, never on the session: the page is cached
 * for every visitor.
 *
 * @internal
 */
class PopulateBreadcrumbs implements ObserverInterface
{
    /**
     * @param Registry $registry
     * @param UrlInterface $urlBuilder
     * @param HttpRequest $request
     * @param CategoryCollectionFactory $categoryCollectionFactory
     * @param LoggerInterface $logger
     * @param PageConfig $pageConfig
     * @param StoreManagerInterface $storeManager
     * @param TrailCategories $trailCategories
     */
    public function __construct(
        private readonly Registry $registry,
        private readonly UrlInterface $urlBuilder,
        private readonly HttpRequest $request,
        private readonly CategoryCollectionFactory $categoryCollectionFactory,
        private readonly LoggerInterface $logger,
        private readonly PageConfig $pageConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly TrailCategories $trailCategories
    ) {
    }

    /**
     * Fill an empty breadcrumbs block of the generated layout.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer): void
    {
        /** @var LayoutInterface|null $layout */
        $layout = $observer->getData('layout');
        if (!$layout) {
            return;
        }

        $breadcrumbs = $layout->getBlock('breadcrumbs');
        if (!$breadcrumbs instanceof Breadcrumbs) {
            return;
        }

        // Respect core: if core (or any other module) already populated crumbs,
        // do nothing. Peek at the protected _crumbs property read-only.
        if ($this->blockHasCrumbs($breadcrumbs)) {
            return;
        }

        // Always add Home first on pages core doesn't touch.
        $breadcrumbs->addCrumb('home', [
            'label' => (string) __('Home'),
            'title' => (string) __('Go to Home Page'),
            'link' => $this->urlBuilder->getUrl(''),
        ]);

        $cmsPage = $this->registry->registry('cms_page');
        if ($cmsPage instanceof CmsPage && $cmsPage->getId()) {
            $breadcrumbs->addCrumb('cms_page', [
                'label' => (string) $cmsPage->getTitle(),
                'title' => (string) $cmsPage->getTitle(),
            ]);
            return;
        }

        // Catalog pages are already handled by core, but if somehow a PDP or PLP
        // reaches here with an empty crumb list, fall back to our own resolution.
        $product = $this->registry->registry('current_product');
        $category = $this->registry->registry('current_category');

        if ($product instanceof Product) {
            $this->addProductCrumbs($breadcrumbs, $product);
            return;
        }

        if ($category instanceof Category) {
            $this->addCategoryPathCrumbs($breadcrumbs, $category, true);
            return;
        }

        // Fallback: the page title the controller or its blocks set ("Checkout",
        // "Order # 000000012", "My Wish List"); the route name only when a page
        // has no title at all.
        $fullAction = (string) $this->request->getFullActionName();
        if ($fullAction !== '' && $fullAction !== 'cms_index_index') {
            $label = trim((string) $this->pageConfig->getTitle()->getShort()) ?: $this->humanizeAction($fullAction);
            $breadcrumbs->addCrumb('current', [
                'label' => $label,
                'title' => $label,
            ]);
        }
    }

    /**
     * Read-only check: does the breadcrumbs block already have crumbs in its internal array?
     */
    private function blockHasCrumbs(Breadcrumbs $breadcrumbs): bool
    {
        try {
            $prop = new \ReflectionProperty($breadcrumbs, '_crumbs');
            $value = $prop->getValue($breadcrumbs);
            return is_array($value) && $value !== [];
        } catch (\ReflectionException $e) {
            $this->logger->warning(
                'PopulateBreadcrumbs::blockHasCrumbs could not read the _crumbs property of ' . $breadcrumbs::class,
                ['exception' => $e]
            );
            return false;
        }
    }

    /**
     * Crumbs for the path of a category below the store root, the category itself included.
     *
     * The tree root and the store root are removed by their position in the path, so a
     * store whose root category is not the default one gets the same trail shape.
     *
     * @param Breadcrumbs $breadcrumbs
     * @param Category $category
     * @param bool $currentIsLast the category is the current page (no link on its crumb)
     * @return void
     */
    private function addCategoryPathCrumbs(Breadcrumbs $breadcrumbs, Category $category, bool $currentIsLast): void
    {
        $pathIds = $this->trailIds((string) $category->getPath());
        if ($pathIds === []) {
            return;
        }
        // Every category of the path, a disabled one included (enabling it changes the trail):
        // Block\Breadcrumb\TrailIdentities turns them into the page's cat_c_<id> tags.
        $this->trailCategories->set($pathIds);

        $categories = $this->categoryCollectionFactory->create();
        $categories->setStoreId($this->getStoreId());
        $categories->addAttributeToSelect(['name', 'url_key', 'url_path', 'is_active']);
        $categories->addAttributeToFilter('entity_id', ['in' => $pathIds]);

        $byId = [];
        foreach ($categories as $cat) {
            if ($cat instanceof Category && $cat->getIsActive()) {
                $byId[(int) $cat->getId()] = $cat;
            }
        }

        $lastId = (int) $category->getId();
        foreach ($pathIds as $id) {
            $cat = $byId[$id] ?? null;
            if (!$cat) {
                continue;
            }
            $isLast = $currentIsLast && $id === $lastId;
            // Match Magento core's crumb key format: category<id> (no underscore).
            $breadcrumbs->addCrumb('category' . $id, [
                'label' => (string) $cat->getName(),
                'title' => (string) $cat->getName(),
                'link' => $isLast ? '' : (string) $cat->getUrl(),
            ]);
        }
    }

    /**
     * Product page trail: the category of the URL, else a deterministic pick among the product's categories.
     *
     * The registry's `current_category` is NOT read here: on a product URL without a category
     * core fills it from the visitor's last visited category, which would print one visitor's
     * history into a page the edge cache serves to everybody.
     *
     * @param Breadcrumbs $breadcrumbs
     * @param Product $product
     * @return void
     */
    private function addProductCrumbs(Breadcrumbs $breadcrumbs, Product $product): void
    {
        $category = $this->resolveProductCategory($product);
        if ($category !== null) {
            $this->addCategoryPathCrumbs($breadcrumbs, $category, false);
        }

        $breadcrumbs->addCrumb('product', [
            'label' => (string) $product->getName(),
            'title' => (string) $product->getName(),
        ]);
    }

    /**
     * The category whose path the product trail shows, or null for a trail without categories.
     *
     * 1. The `category` request parameter (set by the URL rewrite of a product URL that carries
     *    its category), when that category is one of the product's, active and under the store root.
     * 2. Otherwise, among the product's active categories under the store root: the deepest,
     *    ties broken by the lowest id.
     *
     * @param Product $product
     * @return Category|null
     */
    private function resolveProductCategory(Product $product): ?Category
    {
        $categoryIds = array_values(array_unique(array_filter(
            array_map('intval', (array) $product->getCategoryIds()),
            static fn(int $id): bool => $id > 0
        )));
        if ($categoryIds === []) {
            return null;
        }

        $categories = $this->categoryCollectionFactory->create();
        $categories->setStoreId($this->getStoreId());
        $categories->addAttributeToSelect(['name', 'url_key', 'url_path', 'is_active']);
        $categories->addAttributeToFilter('entity_id', ['in' => $categoryIds]);

        $eligible = [];
        foreach ($categories as $candidate) {
            if (!$candidate instanceof Category || !$candidate->getIsActive()) {
                continue;
            }
            $id = (int) $candidate->getId();
            if (in_array($id, $categoryIds, true) && $this->trailIds((string) $candidate->getPath()) !== []) {
                $eligible[$id] = $candidate;
            }
        }
        if ($eligible === []) {
            return null;
        }

        $requested = (int) $this->request->getParam('category');
        if ($requested > 0 && isset($eligible[$requested])) {
            return $eligible[$requested];
        }

        $best = null;
        $bestDepth = -1;
        ksort($eligible);
        foreach ($eligible as $candidate) {
            $depth = count(explode('/', (string) $candidate->getPath()));
            if ($depth > $bestDepth) {
                $best = $candidate;
                $bestDepth = $depth;
            }
        }

        return $best;
    }

    /**
     * Ids of a category path below the store root, or [] when the path is not under it.
     *
     * @param string $path category path, `1/<store root id>/<id>/...`
     * @return int[]
     */
    private function trailIds(string $path): array
    {
        $ids = array_map('intval', explode('/', $path));
        if (count($ids) < 3
            || $ids[0] !== Category::TREE_ROOT_ID
            || $ids[1] !== $this->getRootCategoryId()
        ) {
            return [];
        }

        return array_values(array_slice($ids, 2));
    }

    /**
     * Root category id of the current store's group (0 when it cannot be read: no trail then).
     *
     * @return int
     */
    private function getRootCategoryId(): int
    {
        try {
            return (int) $this->storeManager->getGroup()->getRootCategoryId();
        } catch (\Exception $e) {
            $this->logger->warning(
                'PopulateBreadcrumbs could not read the root category of the current store',
                ['exception' => $e]
            );
            return 0;
        }
    }

    /**
     * Id of the current store, for the store scoped category names and statuses.
     *
     * @return int
     */
    private function getStoreId(): int
    {
        try {
            return (int) $this->storeManager->getStore()->getId();
        } catch (\Exception $e) {
            $this->logger->warning(
                'PopulateBreadcrumbs could not read the current store',
                ['exception' => $e]
            );
            return 0;
        }
    }

    private function humanizeAction(string $fullAction): string
    {
        $parts = array_filter(preg_split('/[_\-]/', $fullAction) ?: []);
        return implode(' ', array_map('ucfirst', $parts));
    }
}
