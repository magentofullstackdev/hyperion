<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Plugin\MediaStorage\Service\ImageResize;

use Generator;
use Magento\MediaStorage\Service\ImageResize;
use Magentofullstackdev\HyperionImage\Cache\BatchInvalidator;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\ProductImageCache;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Service\CompanionScheduler;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * Schedules WebP / AVIF companions for the cache files core's
 * `Magento\MediaStorage\Service\ImageResize` writes.
 *
 * `ScheduleConversionPlugin` only sees `Product\Image::saveFile()`, the
 * resize the image helper performs while a page renders. Most cache files
 * of a store are written by this service instead, without `saveFile()`:
 * `bin/magento catalog:images:resize` (`resizeFromThemes`), the product
 * save observer and the `media.storage.catalog.image.resize` consumer
 * (`resizeFromImageName`), and `get.php` for a missing cache file (same
 * method). The service writes through the image adapter, so none of
 * those files would ever reach the conversion pipeline.
 *
 * The service exposes no list of the files it wrote: `resizeFromImageName`
 * returns nothing and `resizeFromThemes` yields the original image name
 * per product image. The cache files of the image are found the way the
 * cache is laid out (`ProductImageCache`), and only the files that lack
 * an enabled companion are handled (the service does not rewrite an
 * existing cache file, so an existing companion is current), which keeps
 * a second run of the command free of work:
 *
 *   - on the command line (the resize command, the resize consumer) the
 *     companions are encoded in the same loop, right after the sizes were
 *     written, and the cached pages of the products behind them are
 *     invalidated once when the process ends (`BatchInvalidator`), so they
 *     render again with complete `<source>` sets;
 *   - in a web request (`get.php`, a product save) ONE message names the
 *     image and the conversion consumer finds its cache files again, so a
 *     product with twenty sizes costs one queue row, not twenty.
 *
 * The generator of `resizeFromThemes` is wrapped lazily: each image is
 * handled when the command consumes its entry, and the entries are
 * yielded unchanged (the command reads `current()` for the total before
 * iterating).
 */
class ScheduleCompanionsPlugin
{
    private readonly bool $commandLine;

    private bool $flushRegistered = false;

    /**
     * @param Config $config
     * @param CompanionScheduler $scheduler
     * @param LoggerInterface $logger
     * @param MediaStorage $mediaStorage
     * @param ProductImageCache $productImageCache
     * @param BatchInvalidator $batchInvalidator
     * @param bool|null $commandLine null: detected from the PHP SAPI
     */
    public function __construct(
        private readonly Config $config,
        private readonly CompanionScheduler $scheduler,
        private readonly LoggerInterface $logger,
        private readonly MediaStorage $mediaStorage,
        private readonly ProductImageCache $productImageCache,
        private readonly BatchInvalidator $batchInvalidator,
        ?bool $commandLine = null
    ) {
        $this->commandLine = $commandLine ?? PHP_SAPI === 'cli';
    }

    /**
     * @param ImageResize $subject
     * @param mixed $result
     * @param string $originalImageName gallery value, e.g. `/m/b/mb01-blue-0.jpg`
     * @return mixed unchanged
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterResizeFromImageName(ImageResize $subject, $result, string $originalImageName)
    {
        $this->scheduleFor($originalImageName);

        return $result;
    }

    /**
     * @param ImageResize $subject
     * @param Generator $result
     * @return Generator the same entries, each handled before it is yielded
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterResizeFromThemes(ImageResize $subject, Generator $result): Generator
    {
        return $this->wrap($result);
    }

    private function wrap(Generator $inner): Generator
    {
        foreach ($inner as $info => $count) {
            if (is_array($info) && isset($info['filename']) && (string) ($info['error'] ?? '') === '') {
                $this->scheduleFor((string) $info['filename']);
            }
            yield $info => $count;
        }
    }

    /**
     * Convert or schedule the companions of every cache file of the image.
     * Returns the number of files converted inline, or 1 for the message
     * of a web request; never throws.
     */
    private function scheduleFor(string $originalImageName): int
    {
        if (!$this->config->isEnabled() || $this->mediaStorage->isRemote()) {
            return 0;
        }
        $imageName = $this->productImageCache->normalize($originalImageName);
        if ($imageName === null) {
            return 0;
        }

        $handled = 0;
        try {
            $files = $this->productImageCache->filesFor($imageName);
            if ($files === []) {
                return 0;
            }
            if (!$this->commandLine) {
                return $this->scheduler->scheduleProductImageIfMissing($imageName, $files) ? 1 : 0;
            }
            foreach ($files as $file) {
                if ($this->scheduler->convertIfMissing($file)) {
                    $handled++;
                    $this->batchInvalidator->recordConversion($file);
                    $this->registerFlush();
                }
            }
        } catch (Throwable $e) {
            // The resize succeeded; a conversion problem must not fail the command, the observer or get.php.
            $this->logger->warning(
                'HyperionImage: scheduling companions after resize failed for ' . $originalImageName
                . ': ' . $e->getMessage()
            );
        }

        return $handled;
    }

    /**
     * Shutdown handler of a command line run that converted files. Public
     * so PHP can call it; not part of the plugin contract.
     */
    public function flushOnShutdown(): void
    {
        try {
            $this->batchInvalidator->flushIfDirty();
        } catch (Throwable $e) {
            $this->logger->warning('HyperionImage: invalidation after resize failed: ' . $e->getMessage());
        }
    }

    private function registerFlush(): void
    {
        if (!$this->flushRegistered) {
            $this->flushRegistered = true;
            register_shutdown_function([$this, 'flushOnShutdown']);
        }
    }
}
