<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Controller\Block;

use Magento\Cms\Api\Data\BlockInterface;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Cms\Model\Template\FilterProvider;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Psr\Log\LoggerInterface;

/**
 * GET /hyperion/block/sizeguide: the size guide of the product page as a
 * public fragment, fetched when the shopper opens the size guide dialog.
 *
 * Serves ONE block: the identifier that `hyperion/catalog/size_guide_block`
 * names for the current store view. It is not a reader of CMS blocks by
 * identifier: an `identifier` parameter that names any other block, an empty
 * setting, a block that does not exist for the store or a disabled one all
 * answer 404 (private, nothing stored).
 *
 * The content is store content only, so the answer is edge cached
 * (`Cache-Control: public, s-maxage=3600`, the route is registered in
 * HyperionCore's PublicRouteRegistry) and tagged with the block's identities
 * (`cms_b_<id>`, `cms_b_<identifier>`): saving the block purges it.
 */
class SizeGuide implements HttpGetActionInterface
{
    public const TTL_SECONDS = 3600;

    /**
     * Store view setting naming the CMS block of the size guide.
     */
    public const XML_PATH_SIZE_GUIDE_BLOCK = 'hyperion/catalog/size_guide_block';

    /**
     * @param RawFactory $rawFactory
     * @param CacheHeaders $cacheHeaders
     * @param RequestInterface $request
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     * @param GetBlockByIdentifierInterface $getBlockByIdentifier
     * @param FilterProvider $filterProvider
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly RawFactory $rawFactory,
        private readonly CacheHeaders $cacheHeaders,
        private readonly RequestInterface $request,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly GetBlockByIdentifierInterface $getBlockByIdentifier,
        private readonly FilterProvider $filterProvider,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @return Raw
     */
    public function execute(): Raw
    {
        $response = $this->rawFactory->create();
        $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
        $response->setHeader('X-Hyperion-Fragment', 'size-guide', true);
        // A fragment of the product page, never a search result of its own.
        $response->setHeader('X-Robots-Tag', 'noindex', true);

        try {
            $storeId = (int) $this->storeManager->getStore()->getId();
            $block = $this->resolveBlock($storeId);
            if ($block === null) {
                return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(404)->setContents(''));
            }

            // Same filter as core's CMS block (widgets, media and store directives,
            // the PageBuilder renderers), in the store the block belongs to.
            $filter = $this->filterProvider->getBlockFilter();
            if (method_exists($filter, 'setStoreId')) {
                $filter->setStoreId($storeId);
            }
            $html = (string) $filter->filter((string) $block->getContent());

            $tags = $block instanceof IdentityInterface
                ? array_values(array_unique(array_filter($block->getIdentities(), 'is_string')))
                : ['cms_b_' . (int) $block->getId()];
            if ($tags !== []) {
                $response->setHeader('X-Magento-Tags', implode(',', $tags), true);
            }

            $response->setHttpResponseCode(200)->setContents($html);

            return $this->cacheHeaders->applyPublic($response, self::TTL_SECONDS);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Cms\SizeGuide: rendering failed', ['exception' => $e]);

            return $this->cacheHeaders->applyPrivate($response->setHttpResponseCode(500)->setContents(''));
        }
    }

    /**
     * The configured, enabled block of the store, or null.
     *
     * @param int $storeId
     * @return BlockInterface|null
     */
    private function resolveBlock(int $storeId): ?BlockInterface
    {
        $identifier = trim((string) $this->scopeConfig->getValue(
            self::XML_PATH_SIZE_GUIDE_BLOCK,
            ScopeInterface::SCOPE_STORE
        ));
        if ($identifier === '') {
            return null;
        }
        $requested = $this->request->getParam('identifier');
        if ($requested !== null && (string) $requested !== $identifier) {
            return null;
        }

        try {
            $block = $this->getBlockByIdentifier->execute($identifier, $storeId);
        } catch (NoSuchEntityException $e) {
            $this->logger->debug('Hyperion Cms\SizeGuide: no size guide block -- ' . $e->getMessage());

            return null;
        }

        return $block->isActive() ? $block : null;
    }
}
