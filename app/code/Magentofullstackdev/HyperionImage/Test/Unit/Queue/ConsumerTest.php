<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Queue;

use Magentofullstackdev\HyperionImage\Cache\BatchInvalidator;
use Magentofullstackdev\HyperionImage\Model\ConversionRequest;
use Magentofullstackdev\HyperionImage\Model\Converter;
use Magentofullstackdev\HyperionImage\Model\ProductImageCache;
use Magentofullstackdev\HyperionImage\Queue\Consumer;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use RuntimeException;

/**
 * @covers \Magentofullstackdev\HyperionImage\Queue\Consumer
 */
class ConsumerTest extends TestCase
{
    private const FILES = [
        '/var/www/html/pub/media/catalog/product/cache/aaa111/m/b/mb01-blue-0.jpg',
        '/var/www/html/pub/media/catalog/product/cache/bbb222/m/b/mb01-blue-0.jpg',
    ];

    public function testAProductImageMessageConvertsEveryCacheFileOfTheImage(): void
    {
        $cache = $this->createStub(ProductImageCache::class);
        // The consumer asks for fresh lookups: it runs long enough to see new hash directories.
        $cache->method('filesFor')->willReturnMap([['/m/b/mb01-blue-0.jpg', true, self::FILES]]);
        $converted = [];
        $converter = $this->createMock(Converter::class);
        $converter->expects(self::exactly(2))->method('convert')->willReturnCallback(
            static function (string $path, bool $force) use (&$converted): array {
                $converted[] = [$path, $force];
                return ['webp' => $path === self::FILES[0]];
            }
        );
        $invalidator = $this->createMock(BatchInvalidator::class);
        $invalidator->expects(self::once())->method('recordConversion')->with(self::FILES[0]);

        $this->makeConsumer($converter, $invalidator, $cache)
            ->process(new ConversionRequest('', false, '/m/b/mb01-blue-0.jpg'));

        self::assertSame([[self::FILES[0], false], [self::FILES[1], false]], $converted);
    }

    public function testAFileMessageConvertsThatFileWithItsForceFlag(): void
    {
        $cache = $this->createMock(ProductImageCache::class);
        $cache->expects(self::never())->method('filesFor');
        $converter = $this->createMock(Converter::class);
        $converter->expects(self::once())->method('convert')->with(self::FILES[1], true)->willReturn(['webp' => true]);
        $invalidator = $this->createMock(BatchInvalidator::class);
        $invalidator->expects(self::once())->method('recordConversion')->with(self::FILES[1]);

        $this->makeConsumer($converter, $invalidator, $cache)->process(new ConversionRequest(self::FILES[1], true));
    }

    public function testOneFailingFileDoesNotStopTheOthersAndIsLogged(): void
    {
        $cache = $this->createStub(ProductImageCache::class);
        $cache->method('filesFor')->willReturn(self::FILES);
        $converter = $this->createMock(Converter::class);
        $converter->expects(self::exactly(2))->method('convert')->willReturnCallback(
            static fn (string $path): array => $path === self::FILES[0]
                ? throw new RuntimeException('disk full')
                : ['webp' => true]
        );
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('disk full'));
        $invalidator = $this->createMock(BatchInvalidator::class);
        $invalidator->expects(self::once())->method('recordConversion')->with(self::FILES[1]);

        (new Consumer($converter, $invalidator, $logger, $cache))
            ->process(new ConversionRequest('', false, '/m/b/mb01-blue-0.jpg'));
    }

    private function makeConsumer(
        Converter $converter,
        BatchInvalidator $invalidator,
        ProductImageCache $cache
    ): Consumer {
        return new Consumer($converter, $invalidator, $this->createStub(LoggerInterface::class), $cache);
    }
}
