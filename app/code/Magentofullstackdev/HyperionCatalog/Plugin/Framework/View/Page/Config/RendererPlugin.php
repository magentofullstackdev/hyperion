<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Plugin\Framework\View\Page\Config;

use Magento\Catalog\Model\Product;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Registry;
use Magento\Framework\View\Page\Config\Renderer;
use Magentofullstackdev\HyperionCatalog\Model\GalleryPreload;
use Magentofullstackdev\HyperionCatalog\Model\OpenGraph;
use Psr\Log\LoggerInterface;

/**
 * Appends the preload of the first gallery image (Model\GalleryPreload) and
 * the Open Graph tags to the `<head>` content of product pages.
 *
 * The head is rendered before the body blocks, from the page config, so a
 * template cannot add to it; core's own block (`opengraph.general` in
 * `head.additional`) is removed by the theme. The product comes from the
 * registry entry the catalog controller sets (`current_product`), the page
 * from the request's full action name. Nothing is appended when another
 * module owns the tags (OpenGraph::isOwnedExternally()); the preload does
 * not depend on that. Each part fails on its own: a failing preload never
 * costs the Open Graph tags and the other way round.
 */
class RendererPlugin
{
    private const PRODUCT_ACTION = 'catalog_product_view';

    /**
     * @param OpenGraph $openGraph
     * @param Registry $registry
     * @param RequestInterface $request
     * @param LoggerInterface $logger
     * @param GalleryPreload $galleryPreload
     */
    public function __construct(
        private readonly OpenGraph $openGraph,
        private readonly Registry $registry,
        private readonly RequestInterface $request,
        private readonly LoggerInterface $logger,
        private readonly GalleryPreload $galleryPreload
    ) {
    }

    /**
     * @param Renderer $subject
     * @param string $result
     * @return string
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterRenderHeadContent(Renderer $subject, string $result): string
    {
        try {
            if (!$this->request instanceof HttpRequest
                || $this->request->getFullActionName() !== self::PRODUCT_ACTION
            ) {
                return $result;
            }
            $product = $this->registry->registry('current_product');
            if (!$product instanceof Product || !$product->getId()) {
                return $result;
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion RendererPlugin -- ' . $e->getMessage());

            return $result;
        }

        return $result . $this->galleryPreload->render($product) . $this->renderOpenGraph($product);
    }

    /**
     * @param Product $product
     * @return string
     */
    private function renderOpenGraph(Product $product): string
    {
        try {
            return $this->openGraph->isOwnedExternally() ? '' : $this->openGraph->render($product);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion OpenGraph RendererPlugin -- ' . $e->getMessage());

            return '';
        }
    }
}
