<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model;

use Magentofullstackdev\HyperionImage\Exception\EncoderException;
use Magentofullstackdev\HyperionImage\Model\Encoder\EncoderFactory;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\FormatInterface;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * High-level orchestrator for converting one source image to all
 * enabled companion formats (WebP, AVIF). Idempotent -- re-running
 * for an already-converted source is a no-op, unless a companion is
 * older than its source (stale: encoded again and replaced in place).
 *
 * Concurrency: each per-format encode acquires a non-blocking
 * `flock` on `<target>.lock` so two parallel queue consumers can't
 * stomp on the same file. The losing process exits cleanly without
 * an error -- the winner produces the file and any later request
 * sees it through the idempotency check.
 *
 * The plan defines this class to take per-format flags from
 * `Model\Config`. We honor `skip_if_larger`: if the encoded result
 * is bigger than the source, the file is removed so the storefront
 * keeps serving the smaller original.
 */
class Converter
{
    public function __construct(
        private readonly Config $config,
        private readonly PathResolver $pathResolver,
        private readonly EncoderFactory $encoderFactory,
        private readonly WebpFormat $webpFormat,
        private readonly AvifFormat $avifFormat,
        private readonly LoggerInterface $logger,
        private readonly Variants $variants,
        private readonly MediaStorage $mediaStorage
    ) {
    }

    /**
     * Convert source image to all enabled companion formats.
     *
     * `$force` encodes again over companions that exist (the source was
     * rewritten): the new file replaces the old one through the encoder's
     * atomic rename, so the old companion stays readable until then and
     * no request ever finds the companion missing.
     *
     * `true` means a NEW companion was encoded during this call.
     * `false` covers three skipped cases -- already existed
     * (idempotency hit), encoded result was bigger than source so
     * we discarded it, or the encoder failed. Callers that count
     * "actually new conversions" -- e.g. the CLI batch deciding
     * which products to invalidate -- read this map and skip the
     * no-op cases.
     *
     * @return array<string, bool> map of format slug -> newly-encoded?
     */
    public function convert(string $sourcePath, bool $force = false): array
    {
        $results = [];

        if (!$this->config->isEnabled() || $this->mediaStorage->isRemote()) {
            return $results;
        }
        if (!$this->pathResolver->isConvertibleSource($sourcePath)) {
            return $results;
        }
        if (!$this->mediaStorage->exists($sourcePath)) {
            $this->logger->warning('HyperionImage: source missing for conversion: ' . $sourcePath);
            return $results;
        }

        $sourceSize = (int) ($this->mediaStorage->stat($sourcePath)['size'] ?? 0);
        if ($sourceSize <= 0) {
            return $results;
        }

        if ($this->config->isWebpEnabled()) {
            $results['webp'] = $this->convertSingle(
                $sourcePath,
                $this->pathResolver->resolve($sourcePath, $this->webpFormat),
                $this->webpFormat,
                $this->config->getWebpQuality(),
                $sourceSize,
                $this->config->shouldSkipWebpIfLarger(),
                0,
                $force
            );
        }

        if ($this->config->isAvifEnabled()) {
            $results['avif'] = $this->convertSingle(
                $sourcePath,
                $this->pathResolver->resolve($sourcePath, $this->avifFormat),
                $this->avifFormat,
                $this->config->getAvifQuality(),
                $sourceSize,
                $this->config->shouldSkipAvifIfLarger(),
                0,
                $force
            );
        }

        // Resized variants of content images (`banner.jpg.w640.webp`), one per
        // configured width below the source width and per enabled format.
        foreach ($this->variants->widthsFor($sourcePath) as $width) {
            foreach ($this->variants->enabledFormats() as $format) {
                $webp = $format instanceof WebpFormat;
                $results[$format->getName() . '@' . $width] = $this->convertSingle(
                    $sourcePath,
                    $this->pathResolver->resolveVariant($sourcePath, $format, $width),
                    $format,
                    $webp ? $this->config->getWebpQuality() : $this->config->getAvifQuality(),
                    $sourceSize,
                    $webp ? $this->config->shouldSkipWebpIfLarger() : $this->config->shouldSkipAvifIfLarger(),
                    $width,
                    $force
                );
            }
        }

        return $results;
    }

    private function convertSingle(
        string $sourcePath,
        string $targetPath,
        FormatInterface $format,
        int $quality,
        int $sourceSize,
        bool $skipIfLarger,
        int $maxWidth = 0,
        bool $force = false
    ): bool {

        // Idempotency: a previous run already produced the target --
        // return false so the caller's "newly converted" tally
        // doesn't overcount cache-warm runs. A companion older than its
        // source is stale and encoded again, like every target of a forced
        // run; neither is deleted first: the encoder renames the new file
        // over the old one.
        if (!$force && $this->isCurrent($targetPath, $sourcePath)) {
            return false;
        }

        $lockPath = $targetPath . '.lock';
        $lockHandle = $this->openLock($lockPath);
        if ($lockHandle === null) {
            $this->logger->warning('HyperionImage: cannot open lock: ' . $lockPath);
            return false;
        }

        if (!flock($lockHandle, LOCK_EX | LOCK_NB)) {
            // Another process is converting the same file -- back off cleanly.
            fclose($lockHandle);
            return false;
        }

        // Re-check after acquiring the lock -- a sibling worker may have
        // finished while we were waiting. Treat as "skipped, not newly
        // encoded" so dirty-state tracking stays accurate.
        if (!$force && $this->isCurrent($targetPath, $sourcePath)) {
            flock($lockHandle, LOCK_UN);
            fclose($lockHandle);
            $this->mediaStorage->delete($lockPath);
            return false;
        }

        try {
            $encoder = $this->encoderFactory->get($format);
            $encoder->encode($sourcePath, $targetPath, $format, $quality, $maxWidth);

            $marker = $this->pathResolver->skipMarker($targetPath);
            if ($skipIfLarger && (int) ($this->mediaStorage->stat($targetPath)['size'] ?? 0) >= $sourceSize) {
                $this->mediaStorage->delete($targetPath);
                // Remembered, so the bigger file is not encoded again until the source changes.
                $this->mediaStorage->writeEmpty($marker);
                return false;
            }
            $this->mediaStorage->delete($marker);

            return true;
        } catch (EncoderException $e) {
            $this->logger->warning(
                'HyperionImage: ' . $format->getName() . ' conversion failed for '
                . $sourcePath . ': ' . $e->getMessage()
            );
            return false;
        } catch (Throwable $e) {
            $this->logger->error(
                'HyperionImage: unexpected error converting ' . $sourcePath . ': ' . $e->getMessage()
            );
            return false;
        } finally {
            flock($lockHandle, LOCK_UN);
            fclose($lockHandle);
            $this->mediaStorage->delete($lockPath);
        }
    }

    /**
     * True when the target, or the skip marker that replaces a companion
     * discarded by `skip_if_larger`, exists and is not older than its source.
     */
    private function isCurrent(string $targetPath, string $sourcePath): bool
    {
        if (!$this->mediaStorage->exists($targetPath)) {
            $targetPath = $this->pathResolver->skipMarker($targetPath);
            if (!$this->mediaStorage->exists($targetPath)) {
                return false;
            }
        }
        $targetMtime = $this->mediaStorage->stat($targetPath)['mtime'] ?? null;
        $sourceMtime = $this->mediaStorage->stat($sourcePath)['mtime'] ?? null;

        return $targetMtime === null || $sourceMtime === null || $targetMtime >= $sourceMtime;
    }

    /**
     * @return resource|null
     */
    private function openLock(string $path)
    {
        $previousHandler = set_error_handler(static fn (): bool => true);
        try {
            $handle = fopen($path, 'c');
        } finally {
            restore_error_handler();
        }
        return is_resource($handle) ? $handle : null;
    }
}
