<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Block;

use Magentofullstackdev\HyperionNavigation\Model\LogoResolver;
use Magentofullstackdev\HyperionNavigation\Model\StoreBrand;
use Magento\Catalog\Helper\Category as CategoryHelper;
use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory;
use Magento\Cms\Api\Data\BlockInterface as CmsBlockInterface;
use Magento\Cms\Api\Data\PageInterface;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Cms\Api\GetPageByIdentifierInterface;
use Magento\Cms\Model\Block as CmsBlock;
use Magento\Cms\Model\Page as CmsPage;
use Magento\Cms\Model\Template\Filter as CmsFilter;
use Magento\Cms\Model\Template\FilterProvider;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Data\Collection;
use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\Element\Template\Context;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Psr\Log\LoggerInterface;

/**
 * The storefront footer: brand, the optional about block, the top level categories, the service
 * links, the newsletter form and the store and currency switchers.
 *
 * The block is not stored in the block cache unless a layout sets `cache_lifetime` on it: on a
 * page that can be stored the page cache already holds the footer, and the store switcher links
 * return to the current page, so an entry would serve one URL only. With that argument it is
 * stored on a page that can be stored, per store, vary string of the HTTP context (currency,
 * customer group, login state) and page URL; on a page that cannot it renders every time, as
 * the currency and newsletter forms carry the visitor's own form key there.
 *
 * Its identities name the linked categories (and the bare category tag, so a top category added,
 * removed or hidden purges it), the linked CMS pages and the about block. A failure to load any
 * of them marks the answer degraded, so an incomplete footer is never stored.
 *
 * @api
 */
class Footer extends Template implements IdentityInterface
{
    /**
     * Identifier of the optional CMS block printed under the footer logo.
     */
    public const ABOUT_BLOCK_IDENTIFIER = 'hyperion-footer-about';

    /**
     * Name of core's footer links block: modules add their links to it, the footer lists them.
     */
    private const CORE_LINKS_BLOCK = 'footer_links';

    private const XML_PATH_TERMS = 'hyperion/footer/terms_cms_identifier';
    private const XML_PATH_PRIVACY = 'hyperion/footer/privacy_cms_identifier';
    private const XML_PATH_COPYRIGHT = 'design/footer/copyright';
    private const XML_PATH_CONTACT_ENABLED = 'contact/contact/enabled';

    /**
     * The about block of the current store: null until asked, false when there is none.
     *
     * @var CmsBlockInterface|false|null
     */
    private CmsBlockInterface|false|null $aboutBlock = null;

    /**
     * The shop links of this block, null until asked.
     *
     * @var array<int, array{name: string, url: string}>|null
     */
    private ?array $shopLinks = null;

    /**
     * Ids of the categories the shop links point to.
     *
     * @var int[]
     */
    private array $shopCategoryIds = [];

    /**
     * Active CMS pages of the current store by identifier, false for none.
     *
     * @var array<string, PageInterface|false>
     */
    private array $cmsPages = [];

    /**
     * @param Context $context
     * @param StoreManagerInterface $storeManager
     * @param ScopeConfigInterface $scopeConfig
     * @param GetPageByIdentifierInterface $getPageByIdentifier
     * @param CollectionFactory $collectionFactory
     * @param CategoryHelper $categoryHelper
     * @param LogoResolver $logoResolver
     * @param LoggerInterface $logger
     * @param StoreBrand $storeBrand
     * @param GetBlockByIdentifierInterface $getBlockByIdentifier
     * @param FilterProvider $filterProvider
     * @param HttpContext $httpContext
     * @param DegradedResponse $degradedResponse
     * @param array $data
     */
    public function __construct(
        Context $context,
        private readonly StoreManagerInterface $storeManager,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly GetPageByIdentifierInterface $getPageByIdentifier,
        private readonly CollectionFactory $collectionFactory,
        private readonly CategoryHelper $categoryHelper,
        private readonly LogoResolver $logoResolver,
        private readonly LoggerInterface $logger,
        private readonly StoreBrand $storeBrand,
        private readonly GetBlockByIdentifierInterface $getBlockByIdentifier,
        private readonly FilterProvider $filterProvider,
        private readonly HttpContext $httpContext,
        private readonly DegradedResponse $degradedResponse,
        array $data = []
    ) {
        parent::__construct($context, $data);
    }

    /**
     * @return string
     */
    public function getHomeUrl(): string
    {
        try {
            $store = $this->storeManager->getStore();
            return $store instanceof Store ? (string) $store->getBaseUrl() : '/';
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to get home URL: ' . $e->getMessage());
            return '/';
        }
    }

    /**
     * The merchant's brand name (never the store view name).
     *
     * @return string
     */
    public function getStoreName(): string
    {
        return $this->storeBrand->getName();
    }

    /**
     * Filtered content of the CMS block `hyperion-footer-about`, empty when the store has none.
     *
     * @return string
     */
    public function getAboutHtml(): string
    {
        $block = $this->getAboutBlock();
        if ($block === null) {
            return '';
        }

        try {
            $filter = $this->filterProvider->getBlockFilter();
            if ($filter instanceof CmsFilter) {
                $filter->setStoreId((int) $this->storeManager->getStore()->getId());
            }

            return (string) $filter->filter((string) $block->getContent());
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to render the about block: ' . $e->getMessage());
            $this->degradedResponse->mark();
            return '';
        }
    }

    /**
     * Cache tags of what the footer prints: the about block, the linked categories and the linked
     * CMS pages.
     *
     * The about block's identifier tag is always present, so creating the block later refreshes
     * the pages that were cached without it. The bare category tag is always present too: a
     * category save sends it when a category is added, removed or leaves the menu.
     *
     * @internal
     * @return string[]
     */
    public function getIdentities(): array
    {
        $identities = [CmsBlock::CACHE_TAG . '_' . self::ABOUT_BLOCK_IDENTIFIER];
        $block = $this->getAboutBlock();
        if ($block !== null) {
            $identities[] = CmsBlock::CACHE_TAG . '_' . $block->getId();
        }

        $identities[] = Category::CACHE_TAG;
        $this->getShopLinks();
        foreach ($this->shopCategoryIds as $categoryId) {
            $identities[] = Category::CACHE_TAG . '_' . $categoryId;
        }

        foreach ([self::XML_PATH_PRIVACY, self::XML_PATH_TERMS] as $path) {
            $page = $this->getConfiguredPage($path);
            if ($page !== null) {
                $identities[] = CmsPage::CACHE_TAG . '_' . $page->getId();
            }
        }

        return array_values(array_unique($identities));
    }

    /**
     * @return string
     */
    public function getLogoFile(): string
    {
        return $this->logoResolver->getLogoFile();
    }

    /**
     * Resolve the logo image URL via the shared LogoResolver.
     *
     * @see \Magentofullstackdev\HyperionNavigation\Model\LogoResolver for the resolution order.
     * @return string
     */
    public function getLogoUrl(): string
    {
        return $this->logoResolver->getLogoUrl();
    }

    /**
     * Width and height attributes of the logo image.
     *
     * @see \Magentofullstackdev\HyperionNavigation\Model\LogoResolver::getLogoDimensions()
     * @return array{width: int, height: int}
     */
    public function getLogoDimensions(): array
    {
        return $this->logoResolver->getLogoDimensions();
    }

    /**
     * @return string
     */
    public function getLogoAlt(): string
    {
        return $this->logoResolver->getLogoAlt();
    }

    /**
     * @return string
     */
    public function getCopyrightText(): string
    {
        try {
            return (string) $this->scopeConfig->getValue(
                self::XML_PATH_COPYRIGHT,
                ScopeInterface::SCOPE_STORE
            );
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to get copyright text: ' . $e->getMessage());
            return '';
        }
    }

    /**
     * @return int
     */
    public function getCurrentYear(): int
    {
        return (int) date('Y');
    }

    /**
     * The top level categories of the store that are in the menu, at most four, loaded once per block.
     *
     * @return array<int, array{name: string, url: string}>
     */
    public function getShopLinks(): array
    {
        return $this->shopLinks ??= $this->loadShopLinks();
    }

    /**
     * Loads the shop links with the URL rewrites of the store in the same query.
     *
     * @return array<int, array{name: string, url: string}>
     */
    private function loadShopLinks(): array
    {
        $this->shopCategoryIds = [];
        try {
            $store = $this->storeManager->getStore();
            if (!$store instanceof Store) {
                return [];
            }
            $rootId = (int) $store->getRootCategoryId();

            $collection = $this->collectionFactory->create();
            $collection->setStoreId((int) $store->getId());
            $collection->addAttributeToSelect('name');
            $collection->addFieldToFilter('parent_id', $rootId);
            $collection->addAttributeToFilter('include_in_menu', ['eq' => 1]);
            $collection->addIsActiveFilter();
            $collection->addOrder('position', Collection::SORT_ORDER_ASC);
            $collection->setPageSize(4);
            $collection->addUrlRewriteToResult();

            $links = [];
            $categoryIds = [];
            foreach ($collection as $category) {
                $links[] = [
                    'name' => (string) $category->getName(),
                    'url' => (string) $this->categoryHelper->getCategoryUrl($category),
                ];
                $categoryIds[] = (int) $category->getId();
            }
            $this->shopCategoryIds = $categoryIds;

            return $links;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to load shop links: ' . $e->getMessage());
            $this->degradedResponse->mark();
            return [];
        }
    }

    /**
     * The contact page URL, empty while "Enable Contact Us" is off (the page answers 404 then).
     *
     * @return string
     */
    public function getContactUrl(): string
    {
        try {
            if (!$this->scopeConfig->isSetFlag(self::XML_PATH_CONTACT_ENABLED, ScopeInterface::SCOPE_STORE)) {
                return '';
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to read the contact setting: ' . $e->getMessage());
            return '';
        }

        return $this->getUrl('contact');
    }

    /**
     * @return string
     */
    public function getOrderStatusUrl(): string
    {
        return $this->getUrl('sales/guest/form');
    }

    /**
     * @return string
     */
    public function getPrivacyPolicyUrl(): string
    {
        return $this->getConfiguredPageUrl(self::XML_PATH_PRIVACY);
    }

    /**
     * @return string
     */
    public function getTermsUrl(): string
    {
        return $this->getConfiguredPageUrl(self::XML_PATH_TERMS);
    }

    /**
     * The URL of the CMS page a configuration path names, empty when none is set or the page is
     * not active in the current store.
     *
     * @param string $path
     * @return string
     */
    private function getConfiguredPageUrl(string $path): string
    {
        $page = $this->getConfiguredPage($path);

        return $page === null ? '' : $this->getUrl('', ['_direct' => (string) $page->getIdentifier()]);
    }

    /**
     * The active CMS page of the current store a configuration path names, loaded once per block.
     *
     * @param string $path
     * @return PageInterface|null
     */
    private function getConfiguredPage(string $path): ?PageInterface
    {
        try {
            $identifier = (string) $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to read ' . $path . ': ' . $e->getMessage());
            return null;
        }
        if ($identifier === '') {
            return null;
        }

        if (!isset($this->cmsPages[$identifier])) {
            $this->cmsPages[$identifier] = false;
            try {
                $this->cmsPages[$identifier] = $this->getPageByIdentifier->execute(
                    $identifier,
                    (int) $this->storeManager->getStore()->getId()
                );
            } catch (NoSuchEntityException $e) {
                // No active page with this identifier in the store: the footer prints no link.
                $this->logger->debug('Hyperion Footer: no CMS page for ' . $path . ': ' . $e->getMessage());
            } catch (\Throwable $e) {
                $this->logger->error('Hyperion Footer: failed to load the CMS page of ' . $path . ': '
                    . $e->getMessage());
                $this->degradedResponse->mark();
            }
        }

        return $this->cmsPages[$identifier] ?: null;
    }

    /**
     * Links that modules added to core's `footer_links` block, minus the ones the footer designs itself.
     *
     * A link removed in layout XML or switched off by its `ifconfig` is not a child of the block,
     * so it never shows up here.
     *
     * @return array<int, array{label: string, url: string}>
     */
    public function getServiceLinks(): array
    {
        try {
            $seen = [];
            $designed = [
                $this->getContactUrl(),
                $this->getOrderStatusUrl(),
                $this->getPrivacyPolicyUrl(),
                $this->getTermsUrl(),
            ];
            foreach ($designed as $url) {
                if ($url !== '') {
                    $seen[$this->normalizeUrlPath($url)] = true;
                }
            }

            $links = [];
            foreach ($this->getLayout()->getChildBlocks(self::CORE_LINKS_BLOCK) as $child) {
                if (!$child instanceof AbstractBlock || !method_exists($child, 'getHref')) {
                    continue;
                }
                $label = $this->linkLabel($child);
                $url = (string) $child->getHref();
                if ($label === '' || $url === '') {
                    continue;
                }
                $path = $this->normalizeUrlPath($url);
                if (isset($seen[$path])) {
                    continue;
                }
                $seen[$path] = true;
                $links[] = ['label' => $label, 'url' => $url];
            }

            return $links;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to collect the service links: ' . $e->getMessage());
            return [];
        }
    }

    /**
     * The label of a link block: its own getLabel() when the class declares one (a label computed
     * by the block, without a `label` argument), the `label` layout argument otherwise. The child
     * is never rendered for it.
     *
     * @param AbstractBlock $link
     * @return string
     */
    private function linkLabel(AbstractBlock $link): string
    {
        $label = method_exists($link, 'getLabel') ? trim((string) $link->getLabel()) : '';

        return $label !== '' ? $label : trim((string) $link->getData('label'));
    }

    /**
     * The path of a URL without the host, the trailing slash and a trailing `/index`,
     * so two spellings of one page compare equal.
     *
     * @param string $url
     * @return string
     */
    private function normalizeUrlPath(string $url): string
    {
        $path = (string) parse_url($url, PHP_URL_PATH);
        $path = (string) preg_replace('#(/index)*/*$#', '', $path);

        return strtolower($path);
    }

    /**
     * The active about block of the current store, loaded once per request.
     *
     * @return CmsBlockInterface|null
     */
    private function getAboutBlock(): ?CmsBlockInterface
    {
        if ($this->aboutBlock === null) {
            $this->aboutBlock = false;
            try {
                $block = $this->getBlockByIdentifier->execute(
                    self::ABOUT_BLOCK_IDENTIFIER,
                    (int) $this->storeManager->getStore()->getId()
                );
                if ($block->isActive()) {
                    $this->aboutBlock = $block;
                }
            } catch (NoSuchEntityException $e) {
                // The block is optional: a store without it prints no paragraph.
                $this->logger->debug('Hyperion Footer: no about block for this store: ' . $e->getMessage());
                $this->aboutBlock = false;
            } catch (\Throwable $e) {
                $this->logger->error('Hyperion Footer: failed to load the about block: ' . $e->getMessage());
                $this->degradedResponse->mark();
            }
        }

        return $this->aboutBlock ?: null;
    }

    /**
     * The block cache key: the template's key, the store, the vary string of the HTTP context
     * (currency, customer group, login state) and the page URL, which the store switcher links
     * carry as their return address.
     *
     * @internal
     * @return array
     */
    public function getCacheKeyInfo(): array
    {
        try {
            $storeCode = (string) $this->storeManager->getStore()->getCode();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to get store code for cache key: ' . $e->getMessage());
            $storeCode = 'default';
        }

        return array_merge(
            parent::getCacheKeyInfo(),
            [
                'store_' . $storeCode,
                'vary=' . (string) $this->httpContext->getVaryString(),
                'url=' . $this->_urlBuilder->getCurrentUrl(),
            ]
        );
    }

    /**
     * The `cache_lifetime` a layout sets on the block, on a page that can be stored only: the
     * currency and newsletter forms print the visitor's own form key on a page that cannot.
     * Null (not stored) without that argument.
     *
     * @return int|null
     */
    protected function getCacheLifetime()
    {
        $lifetime = parent::getCacheLifetime();
        if ($lifetime === null) {
            return null;
        }

        try {
            return $this->getLayout()->isCacheable() ? $lifetime : null;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Footer: failed to read whether the page can be stored: '
                . $e->getMessage());
            return null;
        }
    }

    /**
     * The tags of the block cache entry: the identities, plus the bare `cms_b` / `cms_p` tag of
     * the CMS content the footer prints. A CMS model save cleans only its bare tag in the
     * application caches (its precise tags go to the page cache). The bare tags never reach the
     * page tags (getIdentities()).
     *
     * @return string[]
     */
    protected function getCacheTags()
    {
        $tags = (array) parent::getCacheTags();
        foreach ([CmsBlock::CACHE_TAG, CmsPage::CACHE_TAG] as $bareTag) {
            foreach ($tags as $tag) {
                if (str_starts_with((string) $tag, $bareTag . '_')) {
                    $tags[] = $bareTag;
                    break;
                }
            }
        }

        return array_values(array_unique($tags));
    }
}
