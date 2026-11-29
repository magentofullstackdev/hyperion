<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;

/**
 * The cache files core wrote for one product image. Core lays the cache
 * out as `catalog/product/cache/<hash><gallery value>`, one hash directory
 * per image size of every theme, so the files of an image are found by
 * trying its gallery value under every hash directory. The list of hash
 * directories is read once per process: a queue consumer or a resize
 * command looks up thousands of images against the same few directories.
 */
class ProductImageCache
{
    private const CACHE_PATH = 'catalog/product/cache';

    /** @var string[]|null media relative hash directories, read once */
    private ?array $hashDirectories = null;

    public function __construct(
        private readonly Filesystem $filesystem
    ) {
    }

    /**
     * The gallery value in its canonical form (`/m/b/mb01-blue-0.jpg`), or
     * null when it is empty or tries to leave the cache directory.
     */
    public function normalize(string $imageName): ?string
    {
        $imageName = '/' . ltrim($imageName, '/');
        if ($imageName === '/' || str_contains($imageName, '..')) {
            return null;
        }

        return $imageName;
    }

    /**
     * Absolute paths of the cache files that exist for the gallery value.
     *
     * @return string[]
     */
    public function filesFor(string $imageName): array
    {
        $imageName = $this->normalize($imageName);
        if ($imageName === null) {
            return [];
        }
        $mediaDir = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        $files = [];
        foreach ($this->hashDirectories() as $directory) {
            $relative = $directory . $imageName;
            if ($mediaDir->isFile($relative)) {
                $files[] = $mediaDir->getAbsolutePath($relative);
            }
        }

        return $files;
    }

    /**
     * @return string[]
     */
    private function hashDirectories(): array
    {
        if ($this->hashDirectories !== null) {
            return $this->hashDirectories;
        }
        $mediaDir = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        $directories = [];
        if ($mediaDir->isDirectory(self::CACHE_PATH)) {
            foreach ($mediaDir->read(self::CACHE_PATH) as $entry) {
                $directories[] = rtrim((string) $entry, '/');
            }
        }

        return $this->hashDirectories = $directories;
    }
}
