<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Model;

use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magentofullstackdev\HyperionImage\Model\ProductImageCache;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionImage\Model\ProductImageCache
 */
class ProductImageCacheTest extends TestCase
{
    public function testTheHashDirectoriesAreListedOncePerProcess(): void
    {
        $directory = $this->createMock(ReadInterface::class);
        $directory->method('isDirectory')->willReturn(true);
        $directory->expects(self::once())->method('read')->with('catalog/product/cache')
            ->willReturn(['catalog/product/cache/aaa111', 'catalog/product/cache/bbb222']);
        $directory->method('isFile')->willReturnCallback(
            static fn (string $path): bool => in_array($path, [
                'catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg',
                'catalog/product/cache/aaa111/w/s/ws12-orange-0.jpg',
                'catalog/product/cache/bbb222/w/s/ws12-orange-0.jpg',
            ], true)
        );
        $directory->method('getAbsolutePath')->willReturnCallback(static fn (string $path): string => '/media/' . $path);
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')->willReturn($directory);
        $cache = new ProductImageCache($filesystem);

        self::assertSame(['/media/catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg'], $cache->filesFor('m/b/mb01-blue-0.jpg'));
        self::assertSame(
            [
                '/media/catalog/product/cache/aaa111/w/s/ws12-orange-0.jpg',
                '/media/catalog/product/cache/bbb222/w/s/ws12-orange-0.jpg',
            ],
            $cache->filesFor('/w/s/ws12-orange-0.jpg')
        );
        self::assertSame([], $cache->filesFor('/../../app/etc/env.php'));
    }
}
