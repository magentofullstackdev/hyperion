<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Plugin\Catalog\Product\Image;

use Magento\Catalog\Model\Product\Image as ProductImage;
use Magento\Catalog\Model\View\Asset\Image as ImageAsset;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Service\ConversionService;
use Psr\Log\LoggerInterface;
use ReflectionClass;
use Throwable;

/**
 * Hooks `Magento\Catalog\Model\Product\Image::saveFile` so every
 * cached JPG/PNG written to `pub/media/catalog/product/cache/...`
 * triggers WebP/AVIF generation.
 *
 * Architecture contract:
 *   - JPG is the foundation; Magento writes it via stock cache flow.
 *   - WebP/AVIF are async optimizations layered on top.
 *   - A browser that picked a `<source>` by its type does NOT fall back
 *     to the `<img>` when that file answers 404: the image is broken.
 *     Templates therefore print a `<source>` only for a companion that
 *     exists, and a companion is never deleted ahead of its replacement.
 *
 * Per the admin `conversion_mode` setting:
 *   - `queue` (default) -- publish; cron consumer encodes async.
 *   - `sync`            -- encode in-process (slow first render;
 *                         only for environments without cron).
 *
 * Two safety filters before dispatch:
 *   1. Skip placeholders (`Magento_Catalog/images/product/placeholder/...`):
 *      converting the placeholder PNG produces companions that mask
 *      product-not-yet-resized cases and pollute cache.
 *   2. The conversion is dispatched with `force`: the hook means
 *      Magento just rewrote the source, so a `.webp` / `.avif` already
 *      on disk is from an older bytestream. The converter encodes again
 *      and renames the new file over the old one, so the old companion
 *      keeps serving until its replacement is complete and no page that
 *      already prints its `<source>` ever points at a missing file.
 *
 * Magento's `saveFile()` writes to `$this->imageAsset->getPath()`
 * (private property on `ProductImage`). The legacy `getNewFile()`
 * accessor is set elsewhere in the cache pipeline and is not
 * populated by `saveFile()` itself, so reading it returns null in
 * this hook. We pull the path via Reflection -- narrow, localized
 * read of a private property; no behavioral change to Magento.
 */
class ScheduleConversionPlugin
{
    public function __construct(
        private readonly Config $config,
        private readonly ConversionService $conversionService,
        private readonly LoggerInterface $logger,
        private readonly MediaStorage $mediaStorage
    ) {
    }

    /**
     * @param ProductImage $subject
     * @param mixed $result
     * @return mixed same as the original return for plugin compatibility
     */
    public function afterSaveFile(ProductImage $subject, $result)
    {
        if (!$this->config->isEnabled() || $this->mediaStorage->isRemote()) {
            return $result;
        }

        try {
            if ($this->isPlaceholder($subject)) {
                return $result;
            }

            $absolutePath = $this->resolveSavedPath($subject);
            if ($absolutePath === null) {
                return $result;
            }

            $this->conversionService->dispatch($absolutePath, true);
        } catch (Throwable $e) {
            // Image cache writes must NEVER fail because of WebP plugin --
            // log and let the original path return to the caller.
            $this->logger->warning('HyperionImage: schedule failed: ' . $e->getMessage());
        }

        return $result;
    }

    /**
     * True when the cached image originates from Magento's product
     * placeholder (no real product image uploaded). Converting the
     * placeholder produces .webp companions that would persist past
     * the moment the merchant uploads a real image, so we skip.
     */
    private function isPlaceholder(ProductImage $subject): bool
    {
        $baseFile = $subject->getBaseFile();
        if (!$baseFile) {
            return true;
        }
        if (str_contains($baseFile, '/placeholder/')) {
            return true;
        }
        if (preg_match('#Magento_Catalog/images/product/placeholder#', $baseFile) === 1) {
            return true;
        }
        return false;
    }


    /**
     * Resolve the absolute path Magento just wrote to. Reads the
     * private `imageAsset` on the Image subject via Reflection
     * because the public accessor (`getNewFile`) is not populated
     * by `saveFile()` on this Magento version.
     */
    private function resolveSavedPath(ProductImage $subject): ?string
    {
        $imageAsset = $this->readImageAsset($subject);
        if (!$imageAsset instanceof ImageAsset) {
            return null;
        }

        $path = $imageAsset->getPath();
        if (!is_string($path) || $path === '') {
            return null;
        }
        if (!$this->mediaStorage->exists($path)) {
            return null;
        }
        return $path;
    }

    private function readImageAsset(ProductImage $subject): ?object
    {
        // Walk the inheritance chain because `imageAsset` is declared on
        // the concrete class -- `ReflectionClass::getProperty()` on a
        // child that doesn't redeclare it would throw otherwise.
        $reflection = new ReflectionClass($subject);
        while ($reflection !== false) {
            if ($reflection->hasProperty('imageAsset')) {
                $property = $reflection->getProperty('imageAsset');
                $value = $property->getValue($subject);
                return is_object($value) ? $value : null;
            }
            $reflection = $reflection->getParentClass();
        }
        return null;
    }
}
