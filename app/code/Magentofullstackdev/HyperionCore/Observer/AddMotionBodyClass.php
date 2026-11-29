<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Observer;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\View\Page\Config as PageConfig;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * `layout_generate_blocks_after` (storefront): the body class that turns on the
 * shared element transition from a product tile to the product page
 * (`hyperion/performance/product_transition`). The theme's motion sheet scopes
 * the view transition name of the product page image to the class, and the
 * listing script installs its navigation listener only when the class is
 * present.
 *
 * The class is part of the cached page: a change of the setting reaches cached
 * pages once the page cache is flushed, as every setting that changes the
 * markup.
 *
 * @internal
 */
class AddMotionBodyClass implements ObserverInterface
{
    public const XML_PATH_PRODUCT_TRANSITION = 'hyperion/performance/product_transition';

    public const BODY_CLASS = 'hyperion-vt-product';

    /**
     * @param ScopeConfigInterface $scopeConfig
     * @param PageConfig $pageConfig
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly PageConfig $pageConfig,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Adds the body class while the store has the product transition on.
     *
     * @param Observer $observer
     * @return void
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function execute(Observer $observer): void
    {
        try {
            if ($this->scopeConfig->isSetFlag(self::XML_PATH_PRODUCT_TRANSITION, ScopeInterface::SCOPE_STORE)) {
                $this->pageConfig->addBodyClass(self::BODY_CLASS);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion AddMotionBodyClass: body class not added -- ' . $e->getMessage());
        }
    }
}
