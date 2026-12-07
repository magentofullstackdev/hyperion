<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Exception\FileSystemException;
use Magento\Framework\Filesystem;
use Psr\Log\LoggerInterface;

/**
 * What `pub/media/styles.css` holds (MediaStylesheet::kind()), for code that
 * asks on every page and must not read the file each time.
 *
 * The kind is kept in the application cache (no tag, no lifetime of its own)
 * next to a signature of the file: its modification time, its size and
 * whether PHP can read it, or "missing". Each call stats the file and
 * compares the signature; only a different signature (the file written,
 * replaced, removed, created, or made readable or unreadable) reads the
 * content again and stores the new pair, so no flush is needed after the file
 * changes. The signature holds no value that belongs to one machine (such as
 * the inode): servers that keep their own copy of the media directory behind
 * one shared cache would otherwise see different signatures for the same file
 * and overwrite each other's entry on every page. The modification time is
 * shared only by copies that preserve it: copies made without preserved times
 * give each server its own signature, with that effect.
 *
 * A file replaced by one of the same size and the same modification time
 * keeps the stored kind until the entry is dropped: when it expires (the
 * default cache frontend of Magento 2.4.9 and Mage-OS gives an entry without a
 * lifetime 7200 seconds, the one of Magento 2.4.8 keeps it), at a cache flush
 * or clean, and at `setup:upgrade`.
 *
 * The signature is taken again after the read, and the kind is stored only
 * when both are equal: a file written or moved while it was read gives the
 * kind just computed without storing it. A file that cannot be read (owner
 * or mode) counts as a stylesheet of the merchant, the answer that keeps its
 * link; it is stored like any other kind and logged as a warning once per
 * stored entry, so the warning comes back whenever the entry is dropped and
 * the file is still unreadable.
 */
class MediaStylesheetKindCache
{
    public const CACHE_KEY = 'hyperion_sample_data_media_stylesheet_kind';
    private const MISSING = 'missing';

    /**
     * @param Filesystem $filesystem
     * @param MediaStylesheet $mediaStylesheet
     * @param CacheInterface $cache
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly Filesystem $filesystem,
        private readonly MediaStylesheet $mediaStylesheet,
        private readonly CacheInterface $cache,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the file is a sample one in the sense of MediaStylesheet::isSampleFile(), or there is none.
     *
     * @return bool
     */
    public function isSampleFile(): bool
    {
        return $this->kind() !== MediaStylesheet::KIND_OTHER;
    }

    /**
     * One of the MediaStylesheet::KIND_* constants, read from the cache while the file keeps its signature.
     *
     * @return string
     */
    public function kind(): string
    {
        $signature = $this->signature();
        $cached = $this->cache->load(self::CACHE_KEY);
        if (is_string($cached) && $cached !== '') {
            [$kind, $stored] = array_pad(explode('|', $cached, 2), 2, '');
            if ($kind !== '' && $stored === $signature) {
                return $kind;
            }
        }
        $kind = MediaStylesheet::KIND_MISSING;
        $unreadable = null;
        if ($signature !== self::MISSING) {
            try {
                $kind = $this->mediaStylesheet->kind();
            } catch (FileSystemException $e) {
                $kind = MediaStylesheet::KIND_OTHER;
                $unreadable = $e;
            }
            if ($this->signature() !== $signature) {
                if ($unreadable !== null) {
                    $this->logger->debug(
                        'HyperionSampleData: pub/media/styles.css cannot be read and changed while it was read,'
                        . ' its kind is not stored: ' . $unreadable->getMessage()
                    );
                }
                return $kind;
            }
        }
        $this->cache->save($kind . '|' . $signature, self::CACHE_KEY);
        if ($unreadable !== null) {
            $this->logger->warning(
                'HyperionSampleData: pub/media/styles.css cannot be read, it is treated as a stylesheet of the'
                . ' merchant and its head link is kept: ' . $unreadable->getMessage()
            );
        }

        return $kind;
    }

    /**
     * The modification time, size and readability of the media file, "missing" when there is none.
     *
     * @return string
     */
    private function signature(): string
    {
        $media = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        if (!$media->isFile(MediaStylesheet::FILE)) {
            return self::MISSING;
        }
        $stat = $media->stat(MediaStylesheet::FILE);

        return sprintf(
            '%s:%s:%d',
            $stat['mtime'] ?? '',
            $stat['size'] ?? '',
            (int) $media->isReadable(MediaStylesheet::FILE)
        );
    }
}
