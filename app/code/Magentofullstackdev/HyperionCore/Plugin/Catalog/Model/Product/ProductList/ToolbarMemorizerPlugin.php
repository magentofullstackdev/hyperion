<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Catalog\Model\Product\ProductList;

use Magento\Catalog\Model\Product\ProductList\Toolbar as ToolbarModel;
use Magento\Catalog\Model\Product\ProductList\ToolbarMemorizer;
use Magento\Catalog\Model\Session as CatalogSession;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Psr\Log\LoggerInterface;

/**
 * Records the remembered toolbar values (`catalog/frontend/remember_pagination`)
 * at the moment the memorizer stored them in the catalog session.
 *
 * Core's category action memorizes the request's toolbar values and then
 * answers with a redirect to the listing. The same action already builds the
 * page layout (Page\Config::addBodyClass() generates it), and the page cache's
 * depersonalization empties the catalog session once the layout exists: after
 * the action, the session no longer tells what was stored. Read right after
 * ToolbarMemorizer::memorizeParams(), it holds every remembered value, so the
 * redirect counts the new value in its vary string exactly like the listing it
 * leads to (RememberedToolbar::recordStored()).
 *
 * @internal
 */
class ToolbarMemorizerPlugin
{
    private const PARAMS = [
        ToolbarModel::ORDER_PARAM_NAME,
        ToolbarModel::DIRECTION_PARAM_NAME,
        ToolbarModel::MODE_PARAM_NAME,
        ToolbarModel::LIMIT_PARAM_NAME,
    ];

    /**
     * @param CatalogSession $catalogSession
     * @param RememberedToolbar $rememberedToolbar
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly CatalogSession $catalogSession,
        private readonly RememberedToolbar $rememberedToolbar,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Hands the values the catalog session holds after the memorization to RememberedToolbar.
     *
     * @param ToolbarMemorizer $subject
     * @param mixed $result
     * @return mixed
     */
    public function afterMemorizeParams(ToolbarMemorizer $subject, mixed $result): mixed
    {
        try {
            if (!$subject->isMemorizingAllowed()) {
                return $result;
            }
            $stored = [];
            foreach (self::PARAMS as $param) {
                $stored[$param] = $this->catalogSession->getData($param);
            }
            $this->rememberedToolbar->recordStored($stored);
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion ToolbarMemorizerPlugin: memorized toolbar values not recorded -- ' . $e->getMessage()
            );
        }

        return $result;
    }
}
