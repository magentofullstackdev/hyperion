<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Block;

use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory as CategoryCollectionFactory;
use Magento\Cms\Api\Data\BlockInterface as CmsBlockInterface;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Cms\Block\Block as CmsBlockRenderer;
use Magento\Cms\Model\Block as CmsBlock;
use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\Element\Template\Context;

/**
 * Renders the CMS-driven homepage hero section.
 *
 * Attempts to load and render the CMS block identified by "hyperion_hero" for the
 * current store. Falls back to a static translated placeholder when the block is absent.
 *
 * The page carries the tag of the identifier whether the block exists or not, so
 * creating, enabling or editing it purges the cached page, plus the tag of its id
 * when it exists.
 */
class Hero extends Template implements IdentityInterface
{
    /**
     * CMS block identifier used for the hero content.
     */
    private const HERO_CMS_IDENTIFIER = 'hyperion_hero';

    /** The loaded block, false when absent, null before the first lookup. */
    private CmsBlockInterface|false|null $cmsBlock = null;

    /**
     * @param Context $context
     * @param GetBlockByIdentifierInterface $getBlockByIdentifier
     * @param CategoryCollectionFactory $categoryCollectionFactory
     * @param array<string, mixed> $data
     */
    public function __construct(
        Context $context,
        private readonly GetBlockByIdentifierInterface $getBlockByIdentifier,
        private readonly CategoryCollectionFactory $categoryCollectionFactory,
        array $data = []
    ) {
        parent::__construct($context, $data);
    }

    /**
     * Return the rendered HTML of the "hyperion_hero" CMS block, or null when absent or disabled.
     *
     * @return string|null
     */
    public function getHeroContent(): ?string
    {
        $cmsBlock = $this->getCmsBlock();
        if ($cmsBlock === null || !$cmsBlock->isActive()) {
            return null;
        }

        // Render via the cms/block template so directives ({{store url="..."}}, etc.) are processed.
        $block = $this->getLayout()->createBlock(
            CmsBlockRenderer::class,
            '',
            ['data' => ['block_id' => self::HERO_CMS_IDENTIFIER]]
        );
        return $block->toHtml();
    }

    /**
     * Return a URL pointing to the first active top-level category, or the store's base URL
     * when the store has none (a fixed category id would point at a root that is not displayable).
     */
    public function getShopUrl(): string
    {
        $store = $this->_storeManager->getStore();
        $rootId = (int) $this->_storeManager->getGroup()->getRootCategoryId();

        $collection = $this->categoryCollectionFactory->create();
        $collection->setStoreId((int) $store->getId());
        $collection->addFieldToFilter('parent_id', $rootId);
        $collection->addAttributeToFilter('include_in_menu', ['eq' => 1]);
        $collection->addIsActiveFilter();
        $collection->addOrder('position', \Magento\Framework\Data\Collection::SORT_ORDER_ASC);
        $collection->setPageSize(1);
        $collection->addAttributeToSelect('url_key');

        $first = $collection->getFirstItem();

        if ($first instanceof Category && $first->getId()) {
            return (string) $first->getUrl();
        }

        return (string) $this->getBaseUrl();
    }

    /**
     * Cache tags of the hero: the identifier tag always, the id tag when the block exists.
     *
     * @return string[]
     */
    public function getIdentities(): array
    {
        $identities = [CmsBlock::CACHE_TAG . '_' . self::HERO_CMS_IDENTIFIER];
        $cmsBlock = $this->getCmsBlock();
        if ($cmsBlock !== null) {
            $identities[] = CmsBlock::CACHE_TAG . '_' . (int) $cmsBlock->getId();
        }

        return $identities;
    }

    /**
     * The hero CMS block of the current store, loaded once per block instance.
     *
     * @return CmsBlockInterface|null
     */
    private function getCmsBlock(): ?CmsBlockInterface
    {
        if ($this->cmsBlock === null) {
            try {
                $storeId = (int) $this->_storeManager->getStore()->getId();
                $this->cmsBlock = $this->getBlockByIdentifier->execute(self::HERO_CMS_IDENTIFIER, $storeId);
            } catch (NoSuchEntityException $e) {
                $this->_logger->debug(
                    'Hyperion hero: no CMS block "' . self::HERO_CMS_IDENTIFIER . '" for the store, placeholder shown',
                    ['exception' => $e]
                );
                $this->cmsBlock = false;
            }
        }

        return $this->cmsBlock === false ? null : $this->cmsBlock;
    }
}
