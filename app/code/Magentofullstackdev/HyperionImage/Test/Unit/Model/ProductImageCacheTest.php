<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Model;

use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magentofullstackdev\HyperionImage\Model\ProductImageCache;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionImage\Model\ProductImageCache
 */
class ProductImageCacheTest extends TestCase
{
    public function testTheHashDirectoriesAreListedOncePerProcess(): void
    {
        $directory = $this->createMock(ReadInterface::class);
        $directory->method('isDirectory')->willReturn(true);
        $directory->method('stat')->willReturn(['mtime' => 1000]);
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
        $cache = $this->cache($directory);

        self::assertSame(['/media/catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg'], $cache->filesFor('m/b/mb01-blue-0.jpg'));
        self::assertSame(
            [
                '/media/catalog/product/cache/aaa111/w/s/ws12-orange-0.jpg',
                '/media/catalog/product/cache/bbb222/w/s/ws12-orange-0.jpg',
            ],
            $cache->filesFor('/w/s/ws12-orange-0.jpg')
        );
        // A miss without a fresh lookup keeps the list (the resize command's single read).
        self::assertSame([], $cache->filesFor('/n/o/none.jpg'));
        self::assertSame([], $cache->filesFor('/../../app/etc/env.php'));
    }

    public function testAFreshLookupThatFindsNothingReadsTheListAgainOnce(): void
    {
        $listings = [['catalog/product/cache/aaa111'], ['catalog/product/cache/aaa111', 'catalog/product/cache/ccc333']];
        $directory = $this->createMock(ReadInterface::class);
        $directory->method('isDirectory')->willReturn(true);
        // Same modification time: only the miss triggers the second read.
        $directory->method('stat')->willReturn(['mtime' => 1000]);
        $directory->expects(self::exactly(3))->method('read')->willReturnCallback(
            static function () use (&$listings): array {
                return count($listings) > 1 ? array_shift($listings) : $listings[0];
            }
        );
        $directory->method('isFile')->willReturnCallback(
            static fn (string $path): bool => $path === 'catalog/product/cache/ccc333/m/b/mb01-blue-0.jpg'
        );
        $directory->method('getAbsolutePath')->willReturnCallback(static fn (string $path): string => '/media/' . $path);
        $cache = $this->cache($directory);

        // The first read lists aaa111 only; the miss reads again and finds ccc333.
        self::assertSame(
            ['/media/catalog/product/cache/ccc333/m/b/mb01-blue-0.jpg'],
            $cache->filesFor('/m/b/mb01-blue-0.jpg', true)
        );
        // A file in no directory costs one more read, not a loop.
        self::assertSame([], $cache->filesFor('/n/o/none.jpg', true));
    }

    public function testAFreshLookupFindsADirectoryAddedNextToFilesAlreadyFound(): void
    {
        $mtime = 1000;
        $listing = ['catalog/product/cache/aaa111'];
        $directory = $this->createMock(ReadInterface::class);
        $directory->method('isDirectory')->willReturn(true);
        $directory->method('stat')->willReturnCallback(static function () use (&$mtime): array {
            return ['mtime' => $mtime];
        });
        $directory->expects(self::exactly(2))->method('read')->willReturnCallback(
            static function () use (&$listing): array {
                return $listing;
            }
        );
        $directory->method('isFile')->willReturnCallback(
            static fn (string $path): bool => str_ends_with($path, '/m/b/mb01-blue-0.jpg')
        );
        $directory->method('getAbsolutePath')->willReturnCallback(static fn (string $path): string => '/media/' . $path);
        $cache = $this->cache($directory);

        self::assertSame(
            ['/media/catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg'],
            $cache->filesFor('/m/b/mb01-blue-0.jpg', true)
        );

        $listing[] = 'catalog/product/cache/ddd444';
        $mtime = 1060;

        self::assertSame(
            [
                '/media/catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg',
                '/media/catalog/product/cache/ddd444/m/b/mb01-blue-0.jpg',
            ],
            $cache->filesFor('/m/b/mb01-blue-0.jpg', true)
        );
    }

    /**
     * @return array<string, array{bool}>
     */
    public static function lookupModeProvider(): array
    {
        return ['a fresh lookup' => [true], 'a plain lookup' => [false]];
    }

    #[DataProvider('lookupModeProvider')]
    public function testACacheDirectoryThatAppearsAfterAMissingOneIsFound(bool $fresh): void
    {
        $exists = false;
        $directory = $this->createMock(ReadInterface::class);
        $directory->method('isDirectory')->willReturnCallback(static function () use (&$exists): bool {
            return $exists;
        });
        $directory->method('stat')->willReturn(['mtime' => 1000]);
        $directory->expects(self::once())->method('read')->willReturn(['catalog/product/cache/aaa111']);
        $directory->method('isFile')->willReturnCallback(
            static fn (string $path): bool => $path === 'catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg'
        );
        $directory->method('getAbsolutePath')->willReturnCallback(static fn (string $path): string => '/media/' . $path);
        $cache = $this->cache($directory);

        // The image cache was flushed: no cache directory yet.
        self::assertSame([], $cache->filesFor('/m/b/mb01-blue-0.jpg', $fresh));

        $exists = true;

        self::assertSame(
            ['/media/catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg'],
            $cache->filesFor('/m/b/mb01-blue-0.jpg', $fresh)
        );
    }

    private function cache(ReadInterface $directory): ProductImageCache
    {
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')->willReturn($directory);

        return new ProductImageCache($filesystem, $this->createStub(LoggerInterface::class));
    }
}
