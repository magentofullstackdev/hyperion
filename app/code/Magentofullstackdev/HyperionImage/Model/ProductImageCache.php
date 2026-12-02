<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Psr\Log\LoggerInterface;

/**
 * The cache files core wrote for one product image. Core lays the cache
 * out as `catalog/product/cache/<hash><gallery value>`, one hash directory
 * per image size of every theme, so the files of an image are found by
 * trying its gallery value under every hash directory. The list of hash
 * directories is kept for the process: a queue consumer or a resize
 * command looks up thousands of images against the same few directories.
 *
 * A long-running process (the queue consumer) asks for fresh lookups: a
 * hash directory can appear while it runs (a new image size, a changed
 * quality or watermark). The list is then read again when the cache
 * directory's modification time changed since the last read, or when a
 * lookup finds no file, at most once per lookup. Other callers (the resize
 * command, a web request) keep the single read.
 */
class ProductImageCache
{
    private const CACHE_PATH = 'catalog/product/cache';

    /** @var string[]|null media relative hash directories */
    private ?array $hashDirectories = null;

    /** Modification time of the cache directory when the list was read, null when unknown. */
    private ?int $listedAt = null;

    public function __construct(
        private readonly Filesystem $filesystem,
        private readonly LoggerInterface $logger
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
     * @param string $imageName
     * @param bool $fresh find hash directories created since the list was read
     * @return string[]
     */
    public function filesFor(string $imageName, bool $fresh = false): array
    {
        $imageName = $this->normalize($imageName);
        if ($imageName === null) {
            return [];
        }
        $mediaDir = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        $reread = $fresh && $this->hashDirectories !== null && $this->listChanged($mediaDir);
        if ($reread) {
            $this->hashDirectories = null;
        }
        $files = $this->lookup($mediaDir, $imageName);
        if ($files === [] && $fresh && !$reread && $this->hashDirectories !== []) {
            $this->hashDirectories = null;
            $files = $this->lookup($mediaDir, $imageName);
        }

        return $files;
    }

    /**
     * @param ReadInterface $mediaDir
     * @param string $imageName
     * @return string[]
     */
    private function lookup(ReadInterface $mediaDir, string $imageName): array
    {
        $files = [];
        foreach ($this->hashDirectories($mediaDir) as $directory) {
            $relative = $directory . $imageName;
            if ($mediaDir->isFile($relative)) {
                $files[] = $mediaDir->getAbsolutePath($relative);
            }
        }

        return $files;
    }

    /**
     * The hash directories, read once and kept. A missing cache directory
     * (an image cache flush) is not kept as an empty list: nothing is known
     * yet, and the next lookup looks again.
     *
     * @param ReadInterface $mediaDir
     * @return string[]
     */
    private function hashDirectories(ReadInterface $mediaDir): array
    {
        if ($this->hashDirectories !== null) {
            return $this->hashDirectories;
        }
        $this->listedAt = null;
        if (!$mediaDir->isDirectory(self::CACHE_PATH)) {
            return [];
        }
        $this->listedAt = $this->modifiedAt($mediaDir);
        $directories = [];
        foreach ($mediaDir->read(self::CACHE_PATH) as $entry) {
            $directories[] = rtrim((string) $entry, '/');
        }

        return $this->hashDirectories = $directories;
    }

    /**
     * Whether the cache directory changed since its list was read: it was
     * removed (an image cache flush), or its known time differs. An unknown
     * time never counts as a change.
     *
     * @param ReadInterface $mediaDir
     * @return bool
     */
    private function listChanged(ReadInterface $mediaDir): bool
    {
        if ($this->listedAt === null) {
            return false;
        }
        if (!$mediaDir->isDirectory(self::CACHE_PATH)) {
            return true;
        }
        $now = $this->modifiedAt($mediaDir);

        return $now !== null && $now !== $this->listedAt;
    }

    /**
     * @param ReadInterface $mediaDir
     * @return int|null
     */
    private function modifiedAt(ReadInterface $mediaDir): ?int
    {
        try {
            $stat = $mediaDir->stat(self::CACHE_PATH);
        } catch (\Throwable $e) {
            $this->logger->warning(
                'HyperionImage cannot read the modification time of ' . self::CACHE_PATH . ': ' . $e->getMessage()
            );

            return null;
        }

        return isset($stat['mtime']) && is_numeric($stat['mtime']) ? (int) $stat['mtime'] : null;
    }
}
