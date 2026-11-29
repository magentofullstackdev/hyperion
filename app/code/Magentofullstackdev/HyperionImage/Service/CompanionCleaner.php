<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Service;

use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Model\Variants;

/**
 * Removes every companion of a source image that was deleted: the full
 * size `.webp` / `.avif` files, every resized variant the source may
 * have had under any configuration, and their skip markers. Without it the companions of a
 * deleted content image stay on disk, and a new upload under the same
 * name would be served the old picture by every browser that picks a
 * `<source>`.
 */
class CompanionCleaner
{
    public function __construct(
        private readonly PathResolver $pathResolver,
        private readonly Variants $variants,
        private readonly MediaStorage $mediaStorage
    ) {
    }

    /**
     * Delete the companions of the source; returns how many files were
     * removed. A path that is not a convertible media image, or that does not
     * resolve inside the media root (a `..` segment, a path elsewhere, a
     * relative path, a symbolic link that leads out), is ignored, and so is
     * every companion that does not resolve inside it: nothing is touched then.
     */
    public function removeFor(string $sourcePath): int
    {
        if (!$this->pathResolver->isConvertibleSource($sourcePath)
            || $this->mediaStorage->isRemote()
            || !$this->isInsideMedia($sourcePath)
        ) {
            return 0;
        }
        $removed = 0;
        $paths = array_merge(
            $this->pathResolver->getCompanionPaths($sourcePath),
            $this->variants->allPossiblePaths($sourcePath)
        );
        foreach ($paths as $companion) {
            foreach ([$companion, $this->pathResolver->skipMarker($companion)] as $file) {
                if ($this->isInsideMedia($file) && $this->mediaStorage->delete($file)) {
                    $removed++;
                }
            }
        }

        return $removed;
    }

    /**
     * True when the path resolves inside the media root.
     */
    private function isInsideMedia(string $path): bool
    {
        return !str_contains($path, "\0") && $this->mediaStorage->getRelativePath($path) !== null;
    }
}
