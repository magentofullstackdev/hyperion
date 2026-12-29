<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\ViewModel;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\FormatInterface;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Service\CompanionScheduler;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * View model for `.phtml` consumers -- exposes the format-enable
 * flags AND a per-image existence check so templates only emit
 * `<source>` when the companion file is actually on disk.
 *
 * Why per-image existence matters: browsers do **not** fall through
 * `<picture>` to the `<img>` fallback on a 404. Once a `<source>` is
 * selected by `type` capability, the browser commits -- and a missing
 * companion file produces a broken image. The only way to keep the
 * `<img>` JPG as the safe baseline is to omit the `<source>` tag
 * entirely when the companion isn't available yet.
 *
 * Cost: one `is_file()` per image per render. With Tailwind/PHP
 * opcache hot, a category page with 12 tiles costs ~12 stat() calls.
 * Per-request memoized below so the same URL only stats once.
 *
 * Safety net: a companion that is missing while the source exists is
 * handed to `CompanionScheduler::scheduleOnceIfMissing()` (queue or
 * sync per the admin mode, one attempt a day per file), so the next
 * render of the page ships the `<source>` instead of staying without
 * one forever (the gallery sizes written by `catalog:images:resize`
 * otherwise never get a companion).
 *
 * @api
 */
class ImageConfig implements ArgumentInterface
{
    /** @var array<string, bool> per-request stat-cache, keyed by absolute path */
    private array $existsCache = [];

    /** @var string|null cached media URL prefix (one resolution per request) */
    private ?string $mediaUrlPrefix = null;

    /** @var array<string, array{int, int}|null> */
    private array $sizeCache = [];

    public function __construct(
        private readonly Config $config,
        private readonly Filesystem $filesystem,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger,
        private readonly CompanionScheduler $companionScheduler,
        private readonly Variants $variants,
        private readonly MediaStorage $mediaStorage
    ) {
    }

    /**
     * True when this store view prints `<source>` elements (the store view
     * value of the switches). False on remote media storage too: nothing
     * is converted there, so no `<source>` is ever printed.
     */
    public function isEnabled(): bool
    {
        return $this->config->isMarkupEnabled() && !$this->mediaStorage->isRemote();
    }

    public function isWebpEnabled(): bool
    {
        return $this->isEnabled() && $this->config->isWebpMarkupEnabled();
    }

    public function isAvifEnabled(): bool
    {
        return $this->isEnabled() && $this->config->isAvifMarkupEnabled();
    }

    /**
     * Companion URL convention: append `.<ext>` to the source URL.
     * Always returns the calculated URL -- caller MUST check
     * `hasWebpCompanion()` / `hasAvifCompanion()` before emitting
     * the `<source>` tag, since the URL may correspond to a missing
     * file on disk.
     */
    public function getWebpUrl(string $sourceUrl): string
    {
        return $sourceUrl . '.webp';
    }

    public function getAvifUrl(string $sourceUrl): string
    {
        return $sourceUrl . '.avif';
    }

    /**
     * True iff the WebP companion exists on disk AND WebP is admin-
     * enabled. Returns false when WebP is disabled, when the source
     * URL doesn't live under `/media/` (defensive -- non-media
     * URLs aren't ours to optimize), or when the file isn't there
     * yet (fresh upload, queue not drained).
     */
    public function hasWebpCompanion(string $sourceUrl): bool
    {
        if (!$this->isWebpEnabled()) {
            return false;
        }
        return $this->companionExists($sourceUrl, 'webp');
    }

    public function hasAvifCompanion(string $sourceUrl): bool
    {
        if (!$this->isAvifEnabled()) {
            return false;
        }
        return $this->companionExists($sourceUrl, 'avif');
    }

    /**
     * The companion URLs of a set of width candidates in one format
     * (`webp` or `avif`), keys and order kept, or an empty array unless
     * EVERY candidate has its companion. A `<source>` is chosen by its type
     * alone, so a partial set would serve its narrowest file to a screen
     * that needs the widest: the format is then left out and the `<img>`
     * candidates serve. Every candidate is checked (no early return), so
     * each missing companion is scheduled as `hasWebpCompanion()` does.
     *
     * @param array<int|string, string> $urls candidate URLs, in the order of the `<img>` srcset
     * @return array<int|string, string>
     */
    public function getCompanionUrls(array $urls, string $format): array
    {
        if ($urls === [] || !in_array($format, ['webp', 'avif'], true)) {
            return [];
        }
        $companions = [];
        $complete = true;
        foreach ($urls as $key => $url) {
            $exists = $format === 'webp' ? $this->hasWebpCompanion($url) : $this->hasAvifCompanion($url);
            if (!$exists) {
                $complete = false;
                continue;
            }
            $companions[$key] = $format === 'webp' ? $this->getWebpUrl($url) : $this->getAvifUrl($url);
        }

        return $complete ? $companions : [];
    }

    /**
     * True when `<source>.<extension>` exists next to the local source
     * file. A miss for an existing source schedules the conversion once
     * (see the class doc) so a later render finds the companion.
     */
    private function companionExists(string $sourceUrl, string $extension): bool
    {
        $sourcePath = $this->urlToAbsolutePath($sourceUrl);
        if ($sourcePath === null) {
            return false;
        }
        $absolutePath = $sourcePath . '.' . $extension;
        if (isset($this->existsCache[$absolutePath])) {
            return $this->existsCache[$absolutePath];
        }
        try {
            $exists = $this->mediaStorage->isFile($absolutePath);
            if (!$exists) {
                $this->companionScheduler->scheduleOnceIfMissing($sourcePath);
            }
        } catch (Throwable $e) {
            $this->logger->error(
                'ImageConfig::companionExists failed for ' . $absolutePath,
                ['exception' => $e]
            );
            $exists = false;
        }
        return $this->existsCache[$absolutePath] = $exists;
    }

    /**
     * Map a public URL like
     * `https://hyperion.local/media/catalog/product/cache/abc/foo.jpg.webp`
     * back to the absolute filesystem path under `pub/media/`.
     * Returns null when the URL doesn't sit under the media root --
     * e.g. theme assets or cross-origin URLs aren't ours.
     */
    /**
     * The pixel size of a local media image (no layout shift): `[width, height]`
     * for a URL under the media root whose file exists and is an image, null
     * otherwise (remote images, theme assets, missing files). Cached for the
     * request; the CMS output that carries the result is cached by the page.
     *
     * @return array{int, int}|null
     */
    /**
     * The `srcset` of a content image's companion in one format: every
     * resized variant plus the full size companion, each with its width
     * descriptor. Empty unless EVERY variant exists (the plain companion is
     * then the only source, as for an image without variants) or when the
     * width of the source is unknown; a missing variant is scheduled like a
     * missing companion.
     *
     * @internal
     */
    public function getSrcset(string $sourceUrl, FormatInterface $format): string
    {
        $sourcePath = $this->urlToAbsolutePath($sourceUrl);
        if ($sourcePath === null) {
            return '';
        }
        $widths = $this->variants->widthsFor($sourcePath);
        if ($widths === []) {
            return '';
        }
        $size = $this->getIntrinsicSize($sourceUrl);
        if ($size === null) {
            return '';
        }
        $candidates = [];
        $missing = false;
        foreach ($widths as $width) {
            $suffix = '.w' . $width . '.' . $format->getExtension();
            if ($this->mediaStorage->isFile($sourcePath . $suffix)) {
                $candidates[] = $sourceUrl . $suffix . ' ' . $width . 'w';
            } else {
                $missing = true;
            }
        }
        if ($missing) {
            try {
                $this->companionScheduler->scheduleOnceIfMissing($sourcePath);
            } catch (Throwable $e) {
                $this->logger->error('ImageConfig::getSrcset could not schedule ' . $sourcePath, ['exception' => $e]);
            }
        }
        if ($missing || $candidates === []) {
            return '';
        }
        $candidates[] = $sourceUrl . '.' . $format->getExtension() . ' ' . $size[0] . 'w';

        return implode(', ', $candidates);
    }

    /**
     * The `sizes` that goes with `getSrcset()`: a content image fills the
     * viewport up to its own width, never beyond it.
     *
     * @internal
     */
    public function getSizes(string $sourceUrl): string
    {
        $size = $this->getIntrinsicSize($sourceUrl);
        if ($size === null) {
            return '100vw';
        }

        return '(min-width: ' . $size[0] . 'px) ' . $size[0] . 'px, 100vw';
    }

    /**
     * @internal
     */
    public function getIntrinsicSize(string $url): ?array
    {
        if (isset($this->sizeCache[$url]) || array_key_exists($url, $this->sizeCache)) {
            return $this->sizeCache[$url];
        }
        $size = null;
        try {
            // Remote media storage: no local file to read the header from.
            $path = $this->mediaStorage->isRemote() ? null : $this->urlToAbsolutePath($url);
            // Raster formats getimagesize() reads; anything else (SVG, a missing or foreign file) has no size here.
            $extension = strtolower((string) pathinfo((string) parse_url($url, PHP_URL_PATH), PATHINFO_EXTENSION));
            if ($path !== null && in_array($extension, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp'], true)
                && $this->mediaStorage->isFile($path)
            ) {
                // phpcs:ignore Magento2.Functions.DiscouragedFunction
                $info = getimagesize($path);
                if (is_array($info) && (int) $info[0] > 0 && (int) $info[1] > 0) {
                    $size = [(int) $info[0], (int) $info[1]];
                }
            }
        } catch (Throwable $e) {
            $this->logger->error('ImageConfig::getIntrinsicSize failed', ['exception' => $e, 'url' => $url]);
        }
        $this->sizeCache[$url] = $size;

        return $size;
    }

    private function urlToAbsolutePath(string $url): ?string
    {
        $prefix = $this->getMediaUrlPrefix();
        if ($prefix === '' || !str_starts_with($url, $prefix)) {
            return null;
        }
        $relative = ltrim(substr($url, strlen($prefix)), '/');
        if ($relative === '' || str_contains($relative, '..')) {
            return null;
        }
        $mediaDir = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        return $mediaDir->getAbsolutePath($relative);
    }

    private function getMediaUrlPrefix(): string
    {
        if ($this->mediaUrlPrefix !== null) {
            return $this->mediaUrlPrefix;
        }
        try {
            $store = $this->storeManager->getStore();
            $url = $store instanceof Store ? $store->getBaseUrl(UrlInterface::URL_TYPE_MEDIA) : '';
            $this->mediaUrlPrefix = rtrim((string) $url, '/');
        } catch (Throwable $e) {
            $this->logger->error(
                'ImageConfig::getMediaUrlPrefix failed to resolve the media base URL',
                ['exception' => $e]
            );
            $this->mediaUrlPrefix = '';
        }
        return $this->mediaUrlPrefix;
    }
}
