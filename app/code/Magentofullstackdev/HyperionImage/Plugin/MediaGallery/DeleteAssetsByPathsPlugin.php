<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Plugin\MediaGallery;

use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Service\CompanionCleaner;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * After `Magento\MediaGalleryApi\Api\DeleteAssetsByPathsInterface::execute()`
 * (the media gallery removed assets, for example images deleted from the
 * gallery or from `catalog/category/`), the companions of every deleted
 * image are removed. Paths are media relative; a directory prefix needs
 * nothing (its companions lived inside it). The media gallery modules are
 * optional, so the subject is not type hinted.
 */
class DeleteAssetsByPathsPlugin
{
    public function __construct(
        private readonly CompanionCleaner $cleaner,
        private readonly MediaStorage $mediaStorage,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param object $subject
     * @param mixed $result
     * @param string[] $paths media relative paths of the deleted assets
     * @return mixed unchanged
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterExecute(object $subject, $result, array $paths)
    {
        foreach ($paths as $path) {
            try {
                $this->cleaner->removeFor($this->mediaStorage->getAbsolutePath((string) $path));
            } catch (Throwable $e) {
                $this->logger->warning(
                    'HyperionImage: removing the companions of ' . (string) $path . ' failed: ' . $e->getMessage()
                );
            }
        }

        return $result;
    }
}
