<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Model\Listing;

use Magento\Catalog\Model\Product\ProductList\Toolbar as ToolbarModel;
use Magento\Catalog\Model\Product\ProductList\ToolbarMemorizer;
use Magento\Catalog\Model\Session as CatalogSession;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Psr\Log\LoggerInterface;

/**
 * "Remember Category Pagination" (`catalog/frontend/remember_pagination`) for
 * the listing fragments, the way core's category and search pages do it:
 *
 *   - remember(), before the fragment layout is built: the toolbar values the
 *     request carries (sort order, direction, mode, page size) are written to
 *     the catalog session (`ToolbarMemorizer::memorizeParams()`, which also
 *     reads the remembered values before the page cache empties the catalog
 *     session during the layout build), and the remembered values go into
 *     the HTTP context as core's `Magento\Catalog\Plugin\Framework\App\Action\ContextPlugin`
 *     puts them there for a page action. A sort or filter swap then uses the
 *     remembered page size like the full page, and the grid's block cache key
 *     and the vary string of the answer are those of the page;
 *   - applyTo(), on the finished answer: when the request changed a
 *     remembered value, the answer is private. Its vary string is new, and a
 *     stored answer would never hand the new `X-Magento-Vary` cookie to the
 *     browser (the edge drops the cookie of what it stores): the next page
 *     would be served from the bucket of the old values. Core's page answers
 *     a toolbar request with a redirect for the same reason. remember()
 *     records the change on RequestContext::markVaryChanged(), so the answer
 *     sends the new cookie even when the render fails afterwards and the
 *     degraded answer is a private fragment
 *     (HyperionCore Plugin\Framework\App\Response\SendVaryGuardPlugin).
 *
 * With the setting off nothing happens and no session is read.
 */
class ToolbarMemory implements ResetAfterRequestInterface
{
    private const PARAMS = [
        ToolbarModel::ORDER_PARAM_NAME,
        ToolbarModel::DIRECTION_PARAM_NAME,
        ToolbarModel::MODE_PARAM_NAME,
        ToolbarModel::LIMIT_PARAM_NAME,
    ];

    /** Whether remember() changed a remembered value in this request. */
    private bool $changed = false;

    public function __construct(
        private readonly ToolbarMemorizer $toolbarMemorizer,
        private readonly CatalogSession $catalogSession,
        private readonly HttpContext $httpContext,
        private readonly LoggerInterface $logger,
        private readonly RequestContext $requestContext,
        private readonly RememberedToolbar $rememberedToolbar
    ) {
    }

    /**
     * Remembers the toolbar values of the request and puts the remembered
     * values into the HTTP context. Call it before the fragment layout exists.
     *
     * @return bool whether a remembered value changed
     */
    public function remember(): bool
    {
        $this->changed = false;
        try {
            if (!$this->toolbarMemorizer->isMemorizingAllowed()) {
                return false;
            }
            $before = $this->remembered();
            $this->toolbarMemorizer->memorizeParams();
            $after = $this->remembered();
            foreach ($after as $name => $value) {
                $this->httpContext->setValue($name, $value, false);
            }
            $this->rememberedToolbar->record($after);
            $this->changed = $before !== $after;
            if ($this->changed) {
                $this->requestContext->markVaryChanged();
            }
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog ToolbarMemory: toolbar values not remembered -- ' . $e->getMessage());
        }

        return $this->changed;
    }

    /**
     * Makes $result private when remember() changed a remembered value.
     *
     * @param Raw $result
     * @return Raw
     */
    public function applyTo(Raw $result): Raw
    {
        if (!$this->changed) {
            return $result;
        }
        $result->setHeader('Cache-Control', 'private, no-store, no-cache, must-revalidate', true);
        $result->setHeader('Pragma', 'no-cache', true);
        $result->setHeader('Expires', '0', true);
        // A zero lifetime tells Plugin\Framework\App\Response\PublicRouteCacheHeadersPlugin
        // (HyperionCore) to drop its marker and leave the private header alone.
        $result->setHeader('X-Hyperion-Public-Cache', '0', true);

        return $result;
    }

    /**
     * @return void
     */
    public function _resetState(): void
    {
        $this->changed = false;
    }

    /**
     * The non empty toolbar values of the catalog session.
     *
     * @return array<string, string>
     */
    private function remembered(): array
    {
        $values = [];
        foreach (self::PARAMS as $name) {
            $value = $this->catalogSession->getData($name);
            if (is_scalar($value) && (string) $value !== '') {
                $values[$name] = (string) $value;
            }
        }

        return $values;
    }
}
