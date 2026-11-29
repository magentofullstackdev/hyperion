<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit;

use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\WriteInterface;
use Magento\Framework\Filesystem\Driver\File;
use Magento\Framework\Filesystem\DriverInterface;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Psr\Log\LoggerInterface;

/**
 * A real `MediaStorage` over the local file driver, its media root at the
 * given directory (the temporary tree of a test), or over a driver that is
 * not the local one (remote storage).
 */
trait LocalMediaStorageTrait
{
    private function localMediaStorage(string $mediaRoot = '/var/www/html/pub/media'): MediaStorage
    {
        $directory = $this->createStub(WriteInterface::class);
        $directory->method('getDriver')->willReturn(new File());
        $directory->method('getAbsolutePath')->willReturnCallback(
            static fn ($path = null): string => rtrim($mediaRoot, '/') . '/' . ltrim((string) $path, '/')
        );
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryWrite')->willReturn($directory);

        return new MediaStorage($filesystem, $this->createStub(LoggerInterface::class));
    }

    private function remoteMediaStorage(?LoggerInterface $logger = null): MediaStorage
    {
        $directory = $this->createStub(WriteInterface::class);
        $directory->method('getDriver')->willReturn($this->createStub(DriverInterface::class));
        $directory->method('getAbsolutePath')->willReturnCallback(
            static fn ($path = null): string => 'https://bucket.test/media/' . ltrim((string) $path, '/')
        );
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryWrite')->willReturn($directory);

        return new MediaStorage($filesystem, $logger ?? $this->createStub(LoggerInterface::class));
    }
}
