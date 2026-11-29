<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Model;

use Magento\Catalog\Model\Product;
use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductView;
use Psr\Log\LoggerInterface;

/**
 * The `<link rel="preload">` of the first gallery image of a product page.
 *
 * Appended to the head by Plugin\Framework\View\Page\Config\RendererPlugin.
 * The candidates come from ProductView::getGalleryImages(), the same entries
 * the product block prints in its `<picture>`, with the same `sizes`.
 *
 * A preload cannot negotiate a format, so exactly ONE is printed, for the
 * best format every candidate has: AVIF (`type="image/avif"`, a browser
 * without AVIF skips a typed preload), else WebP (`type="image/webp"`),
 * else the JPEG set untyped. Nothing for a product without candidates (the
 * placeholder) or a video as first entry.
 */
class GalleryPreload
{
    /**
     * @param ProductView $productView
     * @param Escaper $escaper
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ProductView $productView,
        private readonly Escaper $escaper,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The preload tag followed by a newline, or an empty string.
     *
     * @param Product $product
     * @return string
     */
    public function render(Product $product): string
    {
        try {
            $images = $this->productView->getGalleryImages($product);
            $first = $images[0] ?? null;
            if ($first === null || $first['type'] !== 'image') {
                return '';
            }
            $sources = array_values(array_filter(
                $first['sources'],
                static fn (array $source): bool => $source['w'] > 0 && $source['url'] !== ''
            ));
            if ($sources === []) {
                return '';
            }

            [$key, $type] = $this->bestCompleteFormat($sources);
            $srcset = implode(', ', array_map(
                static fn (array $source): string => $source[$key] . ' ' . $source['w'] . 'w',
                $sources
            ));

            $attributes = [
                'rel' => 'preload',
                'as' => 'image',
                'imagesrcset' => $srcset,
                'imagesizes' => $this->productView->getGallerySizes(),
                'fetchpriority' => 'high',
            ];
            if ($type !== '') {
                $attributes['type'] = $type;
            }

            // Double quoted values: escaping the double quote is enough, and the
            // candidate list keeps its commas and spaces readable.
            $html = '<link';
            foreach ($attributes as $name => $value) {
                $html .= ' ' . $name . '="' . $this->escaper->escapeHtmlAttr($value, false) . '"';
            }

            return $html . '/>' . "\n";
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion GalleryPreload: ' . $e->getMessage());

            return '';
        }
    }

    /**
     * The source key and MIME type of the best format that every candidate has.
     *
     * @param array<int, array{w: int, url: string, webp: string, avif: string}> $sources
     * @return array{0: string, 1: string}
     */
    private function bestCompleteFormat(array $sources): array
    {
        foreach (['avif' => 'image/avif', 'webp' => 'image/webp'] as $key => $type) {
            $complete = true;
            foreach ($sources as $source) {
                if ($source[$key] === '') {
                    $complete = false;
                    break;
                }
            }
            if ($complete) {
                return [$key, $type];
            }
        }

        return ['url', ''];
    }
}
