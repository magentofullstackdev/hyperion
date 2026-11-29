<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model\Storage;

use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\WriteInterface;
use Magento\Framework\Filesystem\Driver\File as LocalFileDriver;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * The one place where the image module touches a file of the media
 * directory. The pipeline works on absolute paths (`pub/media/...`), the
 * way core's image helper and resize service report them.
 *
 * On local storage every method is the plain PHP call the module used
 * before (`is_file`, `file_exists`, `filesize` / `filemtime`, `unlink`,
 * `rename`), so behavior is unchanged; on another driver the same
 * operations go through the media directory of that driver. `isRemote()` tells whether the
 * media directory lives on another driver (the `remote-storage`
 * configuration, for example S3): the module does not convert there.
 * Every entry point asks `isRemote()` first and stands down, and the
 * first positive answer of the process logs one warning, so a store on
 * remote storage sees why no `<source>` is printed.
 */
class MediaStorage
{
    public const REMOTE_WARNING = 'HyperionImage does not convert images on remote storage';

    private ?WriteInterface $directory = null;

    private ?bool $remote = null;

    private bool $warned = false;

    public function __construct(
        private readonly Filesystem $filesystem,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * True when the media directory is not served by the local file
     * driver. Resolved once per process; the first true answer logs
     * `REMOTE_WARNING`. A failure to read the driver counts as local
     * (the behavior the module always had) and is logged.
     */
    public function isRemote(): bool
    {
        if ($this->remote === null) {
            try {
                $this->remote = !$this->getDirectory()->getDriver() instanceof LocalFileDriver;
            } catch (Throwable $e) {
                $this->logger->error('HyperionImage: cannot read the media storage driver', ['exception' => $e]);
                $this->remote = false;
            }
        }
        if ($this->remote && !$this->warned) {
            $this->warned = true;
            $this->logger->warning(self::REMOTE_WARNING);
        }

        return $this->remote;
    }

    /**
     * The path relative to the media root, or null when the path is not
     * inside it: a `..` segment, a path outside the root, or a file whose
     * real location (symbolic links resolved) is outside the real root.
     */
    public function getRelativePath(string $absolutePath): ?string
    {
        $normalized = str_replace('\\', '/', $absolutePath);
        if ($normalized === '' || in_array('..', explode('/', $normalized), true)) {
            return null;
        }
        try {
            $root = rtrim(str_replace('\\', '/', (string) $this->getDirectory()->getAbsolutePath()), '/') . '/';
        } catch (Throwable $e) {
            $this->logger->error('HyperionImage: cannot resolve the media root', ['exception' => $e]);
            return null;
        }
        if (!str_starts_with($normalized, $root)) {
            return null;
        }
        $relative = substr($normalized, strlen($root));
        if ($relative === '' || str_starts_with($relative, '/')) {
            return null;
        }
        if ($this->remote !== true) {
            $realRoot = realpath($root);
            $realPath = realpath($normalized);
            if ($realRoot !== false && $realPath !== false
                && !str_starts_with(str_replace('\\', '/', $realPath) . '/', rtrim(str_replace('\\', '/', $realRoot), '/') . '/')
            ) {
                return null;
            }
        }

        return $relative;
    }

    /**
     * The absolute path of a media relative path.
     */
    public function getAbsolutePath(string $relativePath): string
    {
        return (string) $this->getDirectory()->getAbsolutePath(ltrim($relativePath, '/'));
    }

    /**
     * True when a regular file exists at the path.
     */
    public function isFile(string $path): bool
    {
        $relative = $this->remoteRelativePath($path);
        if ($relative !== null) {
            return $this->getDirectory()->isFile($relative);
        }
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        return is_file($path);
    }

    /**
     * True when anything (a file or a directory) exists at the path.
     */
    public function exists(string $path): bool
    {
        $relative = $this->remoteRelativePath($path);
        if ($relative !== null) {
            return $this->getDirectory()->isExist($relative);
        }
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        return file_exists($path);
    }

    /**
     * Size in bytes and modification time of a file, null when it cannot be read.
     *
     * @return array{size: int, mtime: int}|null
     */
    public function stat(string $path): ?array
    {
        $relative = $this->remoteRelativePath($path);
        if ($relative !== null) {
            try {
                $stat = $this->getDirectory()->stat($relative);
            } catch (Throwable $e) {
                $this->logger->warning('HyperionImage: cannot stat ' . $path . ': ' . $e->getMessage());
                return null;
            }
            return ['size' => (int) ($stat['size'] ?? 0), 'mtime' => (int) ($stat['mtime'] ?? 0)];
        }
        set_error_handler(static fn (): bool => true);
        try {
            // phpcs:ignore Magento2.Functions.DiscouragedFunction
            $size = filesize($path);
            // phpcs:ignore Magento2.Functions.DiscouragedFunction
            $mtime = filemtime($path);
        } finally {
            restore_error_handler();
        }
        if (!is_int($size) || !is_int($mtime)) {
            return null;
        }

        return ['size' => $size, 'mtime' => $mtime];
    }

    /**
     * A local file holding the content of the path, for a decoder. On
     * local storage that is the path itself; on another driver a copy in
     * the system temp directory, which the caller removes with `delete()`.
     */
    public function readToLocalTemp(string $path): string
    {
        if (!$this->isRemote()) {
            return $path;
        }
        $relative = $this->getRelativePath($path) ?? throw new \InvalidArgumentException(
            'Not a media path: ' . $path
        );
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        $local = tempnam(sys_get_temp_dir(), 'hyperion-image-');
        if ($local === false) {
            throw new \RuntimeException('Cannot create a temporary file for ' . $path);
        }
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        file_put_contents($local, (string) $this->getDirectory()->readFile($relative));

        return $local;
    }

    /**
     * Move a local file to the path. On local storage a `rename()`, the
     * atomic replacement the encoders rely on; on another driver the
     * content is written to the path and the local file removed.
     */
    public function writeFromLocal(string $localPath, string $path): bool
    {
        if (!$this->isRemote()) {
            set_error_handler(static fn (): bool => true);
            try {
                // phpcs:ignore Magento2.Functions.DiscouragedFunction
                return rename($localPath, $path);
            } finally {
                restore_error_handler();
            }
        }
        $relative = $this->getRelativePath($path);
        if ($relative === null) {
            return false;
        }
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        $content = file_get_contents($localPath);
        if ($content === false) {
            return false;
        }
        $this->getDirectory()->writeFile($relative, $content);
        $this->delete($localPath);

        return true;
    }

    /**
     * Create or truncate a file to zero bytes (a marker); false on failure.
     */
    public function writeEmpty(string $path): bool
    {
        $relative = $this->remoteRelativePath($path);
        if ($relative !== null) {
            try {
                $this->getDirectory()->writeFile($relative, '');
                return true;
            } catch (Throwable $e) {
                $this->logger->warning('HyperionImage: cannot write ' . $path . ': ' . $e->getMessage());
                return false;
            }
        }
        set_error_handler(static fn (): bool => true);
        try {
            // phpcs:ignore Magento2.Functions.DiscouragedFunction
            return file_put_contents($path, '') !== false;
        } finally {
            restore_error_handler();
        }
    }

    /**
     * Delete a file; false when it did not exist or could not be removed.
     * Never throws and never warns.
     */
    public function delete(string $path): bool
    {
        $relative = $this->remoteRelativePath($path);
        if ($relative !== null) {
            try {
                return $this->getDirectory()->isExist($relative) && $this->getDirectory()->delete($relative);
            } catch (Throwable $e) {
                $this->logger->warning('HyperionImage: cannot delete ' . $path . ': ' . $e->getMessage());
                return false;
            }
        }
        if (!$this->exists($path)) {
            return false;
        }
        set_error_handler(static fn (): bool => true);
        try {
            // phpcs:ignore Magento2.Functions.DiscouragedFunction
            return unlink($path);
        } finally {
            restore_error_handler();
        }
    }

    /**
     * The media relative path when the media directory is remote and the
     * path is inside it, null otherwise (local storage, or a local file
     * such as a temporary copy).
     */
    private function remoteRelativePath(string $path): ?string
    {
        return $this->isRemote() ? $this->getRelativePath($path) : null;
    }

    private function getDirectory(): WriteInterface
    {
        return $this->directory ??= $this->filesystem->getDirectoryWrite(DirectoryList::MEDIA);
    }
}
