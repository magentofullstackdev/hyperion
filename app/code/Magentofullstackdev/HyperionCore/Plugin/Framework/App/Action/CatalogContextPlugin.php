<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action;

use Magento\Catalog\Model\Product\ProductList\Toolbar as ToolbarModel;
use Magento\Catalog\Model\Product\ProductList\ToolbarMemorizer;
use Magento\Catalog\Model\Session as CatalogSession;
use Magento\Framework\App\Action\AbstractAction;
use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Psr\Log\LoggerInterface;

/**
 * The remembered toolbar values (`catalog/frontend/remember_pagination`) in the
 * HTTP context of controllers that implement ActionInterface directly.
 *
 * Core puts them there in Magento\Catalog\Plugin\Framework\App\Action\ContextPlugin,
 * a plugin on AbstractAction::dispatch(), so a Hyperion fragment never got them:
 * its vary string differed from the page's. The plugin also builds the catalog
 * session before the action runs, as core's plugin does for a page. A session
 * object built later starts the PHP session again: the page cache's
 * depersonalization closes the session once the layout is generated, and the
 * catalog session that its catalog plugin built at that moment reopened it,
 * so the storage it then clears was written at the end of the request. A
 * public fragment (the menu included through ESI) forgot every remembered
 * value of the visitor, and the next page deleted the vary cookie.
 *
 * For every action, core's included, the remembered values are recorded on
 * Model\Http\RememberedToolbar while the catalog session still holds them
 * (the depersonalization empties it once the layout exists), so that every
 * answer counts them in its vary string the same way. Values the action
 * memorizes are recorded by Plugin\Catalog\Model\Product\ProductList\ToolbarMemorizerPlugin
 * as soon as they are stored: once the action ran, the session may already be
 * empty.
 *
 * @internal
 */
class CatalogContextPlugin
{
    private const PARAMS = [
        ToolbarModel::ORDER_PARAM_NAME,
        ToolbarModel::DIRECTION_PARAM_NAME,
        ToolbarModel::MODE_PARAM_NAME,
        ToolbarModel::LIMIT_PARAM_NAME,
    ];

    /**
     * @param ToolbarMemorizer $toolbarMemorizer
     * @param CatalogSession $catalogSession built with the plugin, before the action and its layout
     * @param HttpContext $httpContext
     * @param LoggerInterface $logger
     * @param RememberedToolbar $rememberedToolbar
     */
    public function __construct(
        private readonly ToolbarMemorizer $toolbarMemorizer,
        private readonly CatalogSession $catalogSession,
        private readonly HttpContext $httpContext,
        private readonly LoggerInterface $logger,
        private readonly RememberedToolbar $rememberedToolbar
    ) {
    }

    /**
     * Puts the remembered values into the context of a Hyperion action and records them.
     *
     * Same values as core's ContextPlugin::beforeDispatch(); core's actions get
     * them from core, and only the record here.
     *
     * @param ActionInterface $subject
     * @return void
     */
    public function beforeExecute(ActionInterface $subject): void
    {
        try {
            if (!$this->toolbarMemorizer->isMemorizingAllowed()) {
                return;
            }
            $remembered = [];
            foreach (self::PARAMS as $param) {
                $value = $this->catalogSession->getData($param);
                if ($value) {
                    $remembered[$param] = $value;
                }
            }
            $this->rememberedToolbar->record($remembered);
            if ($subject instanceof AbstractAction) {
                return;
            }
            foreach ($remembered as $param => $value) {
                $this->httpContext->setValue($param, $value, false);
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion CatalogContextPlugin: toolbar context not set -- ' . $e->getMessage());
        }
    }
}
