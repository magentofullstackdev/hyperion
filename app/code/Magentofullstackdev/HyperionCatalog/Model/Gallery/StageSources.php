<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Model\Gallery;

use Magento\Catalog\Model\Product;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\View\ConfigInterface as ViewConfig;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;
use Psr\Log\LoggerInterface;

/**
 * The responsive candidates of one gallery image on the product page stage:
 * one URL per width of WIDTHS (each width has its own image id in the
 * theme's `etc/view.xml`, `hyperion_gallery_<width>`, framed into the stage
 * ratio), with the WebP and AVIF companion URLs of each, and the pixel size
 * of the full screen file.
 *
 * The gallery of the product (`ViewModel\ProductView::getGalleryImages()`)
 * and the variant images of the swatch configuration
 * (`ViewModel\SwatchConfig`) build those keys here, so a variant's slide
 * offers the same candidates as the product's own.
 *
 * URLs go through the image helper (`ImageRenderer`), which writes a cache
 * file that was never generated during the render. A companion URL is empty
 * when its file is not on disk: a `<source>` naming a missing file shows a
 * broken image instead of falling through to the `<img>`.
 */
class StageSources implements ResetAfterRequestInterface
{
    /** Widths of the stage candidates, smallest first. */
    public const WIDTHS = [400, 600, 800, 1200];

    /** Image ids the stage falls back to when a `hyperion_gallery_<width>` id is missing. */
    public const FALLBACK_MEDIUM = 'product_page_image_medium';
    public const FALLBACK_LARGE = 'product_page_image_large';

    private const ID_PREFIX = 'hyperion_gallery_';

    /** Widths above this one fall back to the large product page image, the others to the medium one. */
    private const MEDIUM_MAX_WIDTH = 800;

    /**
     * Resolved candidates (`w` = configured width, `id` = image id), once per request.
     *
     * @var array<int, array{w: int, id: string}>|null
     */
    private ?array $candidates = null;

    public function __construct(
        private readonly ImageRenderer $imageRenderer,
        private readonly ImageConfig $imageConfig,
        private readonly ViewConfig $viewConfig,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Forgets the candidates resolved for the request (the theme may differ on the next one).
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->candidates = null;
    }

    /**
     * The stage keys of one gallery file: `sources` (the candidates in width
     * order, `w` = the width descriptor) and `fullW` / `fullH` (the pixel
     * size of $fullUrl, null when the file is missing). $known holds URLs the
     * caller already resolved, keyed by image id (the medium and large
     * product page images): a candidate that falls back to one of them
     * reuses it instead of asking the helper again.
     *
     * @param Product $product
     * @param string $file the gallery file (`/m/h/mh01-black_main.jpg`)
     * @param string $fullUrl URL of the full screen image of that file
     * @param array<string, string> $known
     * @return array{sources: array<int, array{w: int, url: string, webp: string, avif: string}>, fullW: int|null, fullH: int|null}
     */
    public function describe(Product $product, string $file, string $fullUrl, array $known = []): array
    {
        $size = $fullUrl === '' ? null : $this->imageConfig->getIntrinsicSize($fullUrl);

        return [
            'sources' => $this->getSources($product, $file, $known),
            'fullW' => $size[0] ?? null,
            'fullH' => $size[1] ?? null,
        ];
    }

    /**
     * The stage candidates of one gallery file, in width order.
     *
     * @param Product $product
     * @param string $file
     * @param array<string, string> $known URLs already resolved for an image id
     * @return array<int, array{w: int, url: string, webp: string, avif: string}>
     */
    public function getSources(Product $product, string $file, array $known = []): array
    {
        $sources = [];
        foreach ($this->getCandidates() as $candidate) {
            $url = $known[$candidate['id']] ?? $this->imageRenderer->getUrl($product, $candidate['id'], $file);
            if ($url === '') {
                continue;
            }
            $sources[] = ['w' => $candidate['w'], 'url' => $url, 'webp' => '', 'avif' => ''];
        }
        // A format serves only when every candidate has its companion (same widths, same order):
        // a `<source>` is chosen by its type alone, so a partial set would serve its narrowest file.
        $urls = array_column($sources, 'url');
        foreach (['webp', 'avif'] as $format) {
            $companions = $this->imageConfig->getCompanionUrls($urls, $format);
            foreach (array_keys($sources) as $i) {
                $sources[$i][$format] = $companions[$i] ?? '';
            }
        }

        return $sources;
    }

    /**
     * Aspect ratio of the stage, reduced (`[4, 5]` for 400 x 500): the box of
     * the first candidate that has one. `[1, 1]` when none has.
     *
     * @return array{0: int, 1: int}
     */
    public function getRatio(): array
    {
        foreach ($this->getCandidates() as $candidate) {
            $attributes = $this->mediaAttributes($candidate['id']);
            $width = (int) ($attributes['width'] ?? 0);
            $height = (int) ($attributes['height'] ?? 0);
            if ($width > 0 && $height > 0) {
                $divisor = $this->greatestCommonDivisor($width, $height);

                return [intdiv($width, $divisor), intdiv($height, $divisor)];
            }
        }

        return [1, 1];
    }

    /**
     * The WebP companion URL of $url, '' when the file is not on disk.
     *
     * @param string $url
     * @return string
     */
    public function webpOf(string $url): string
    {
        return $this->imageConfig->hasWebpCompanion($url) ? $this->imageConfig->getWebpUrl($url) : '';
    }

    /**
     * The AVIF companion URL of $url, '' when the file is not on disk.
     *
     * @param string $url
     * @return string
     */
    public function avifOf(string $url): string
    {
        return $this->imageConfig->hasAvifCompanion($url) ? $this->imageConfig->getAvifUrl($url) : '';
    }

    /**
     * One candidate per WIDTHS entry whose image id exists in the theme's
     * `etc/view.xml`. A missing id falls back to the product page image of
     * the nearest size (FALLBACK_MEDIUM up to 800, FALLBACK_LARGE above) and
     * is logged once per request; candidates that end on the same image id
     * are kept once.
     *
     * @return array<int, array{w: int, id: string}>
     */
    private function getCandidates(): array
    {
        if ($this->candidates !== null) {
            return $this->candidates;
        }
        $candidates = [];
        $missing = [];
        foreach (self::WIDTHS as $width) {
            $imageId = self::ID_PREFIX . $width;
            $configured = (int) ($this->mediaAttributes($imageId)['width'] ?? 0);
            if ($configured <= 0) {
                $missing[] = $imageId;
                $large = $width > self::MEDIUM_MAX_WIDTH;
                $imageId = $large ? self::FALLBACK_LARGE : self::FALLBACK_MEDIUM;
                $configured = (int) ($this->mediaAttributes($imageId)['width'] ?? 0);
                if ($configured <= 0) {
                    $configured = $large ? 1200 : 800;
                }
            }
            $candidates[$imageId] ??= ['w' => $configured, 'id' => $imageId];
        }
        if ($missing !== []) {
            $this->logger->warning(
                'HyperionCatalog StageSources: image ids missing from etc/view.xml, the product page '
                . 'images serve instead: ' . implode(', ', $missing)
            );
        }
        $candidates = array_values($candidates);
        usort($candidates, static fn (array $a, array $b): int => $a['w'] <=> $b['w']);

        return $this->candidates = $candidates;
    }

    /**
     * Attributes of a catalog image id in the current theme's `etc/view.xml`.
     *
     * @param string $imageId
     * @return array<string, mixed>
     */
    private function mediaAttributes(string $imageId): array
    {
        try {
            return (array) $this->viewConfig->getViewConfig()->getMediaAttributes('Magento_Catalog', 'images', $imageId);
        } catch (\Throwable $e) {
            $this->logger->error('HyperionCatalog StageSources: view config failed -- ' . $e->getMessage());

            return [];
        }
    }

    /**
     * @param int $a
     * @param int $b
     * @return int
     */
    private function greatestCommonDivisor(int $a, int $b): int
    {
        while ($b !== 0) {
            [$a, $b] = [$b, $a % $b];
        }

        return max(1, $a);
    }
}
