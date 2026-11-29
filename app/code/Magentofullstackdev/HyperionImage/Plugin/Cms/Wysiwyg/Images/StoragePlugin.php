<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Plugin\Cms\Wysiwyg\Images;

use Magento\Cms\Model\Wysiwyg\Images\Storage;
use Magentofullstackdev\HyperionImage\Service\CompanionCleaner;
use Magentofullstackdev\HyperionImage\Service\CompanionScheduler;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * Keeps the companions of the WYSIWYG image library in step with its
 * files: a deleted image loses its companions, an uploaded one is
 * scheduled for conversion (a companion left from an older file of the
 * same name is older than the upload, so it counts as missing and is
 * replaced). A failure here never fails the admin action.
 */
class StoragePlugin
{
    public function __construct(
        private readonly CompanionCleaner $cleaner,
        private readonly CompanionScheduler $scheduler,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param Storage $subject
     * @param mixed $result
     * @param string $target absolute path of the deleted file
     * @return mixed unchanged
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterDeleteFile(Storage $subject, $result, $target)
    {
        try {
            $this->cleaner->removeFor((string) $target);
        } catch (Throwable $e) {
            $this->logger->warning(
                'HyperionImage: removing the companions of ' . (string) $target . ' failed: ' . $e->getMessage()
            );
        }

        return $result;
    }

    /**
     * @param Storage $subject
     * @param mixed $result the uploader result: `path` (directory) and `file` (stored name)
     * @param string $targetPath
     * @param string|null $type
     * @return mixed unchanged
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterUploadFile(Storage $subject, $result, $targetPath, $type = null)
    {
        if (!is_array($result) || !isset($result['path'], $result['file'])) {
            return $result;
        }
        $path = rtrim((string) $result['path'], '/') . '/' . ltrim((string) $result['file'], '/');
        try {
            $this->scheduler->scheduleIfMissing($path);
        } catch (Throwable $e) {
            $this->logger->warning('HyperionImage: scheduling ' . $path . ' after upload failed: ' . $e->getMessage());
        }

        return $result;
    }
}
