<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Service;

use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\ConversionRequest;
use Magentofullstackdev\HyperionImage\Model\Converter;
use Magentofullstackdev\HyperionImage\Queue\Publisher;
use Magentofullstackdev\HyperionImage\Service\ConversionRequestFactory;
use Magentofullstackdev\HyperionImage\Service\ConversionService;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionImage\Service\ConversionService
 */
class ConversionServiceTest extends TestCase
{
    private const SOURCE = '/var/www/html/pub/media/catalog/product/cache/0a1b2c/m/b/mb01-blue-0.jpg';

    public function testDispatchEncodesInlineInSyncMode(): void
    {
        $config = $this->createStub(Config::class);
        $config->method('getConversionMode')->willReturn(Config::MODE_SYNC);

        $converter = $this->createMock(Converter::class);
        $converter->expects(self::once())->method('convert')->with(self::SOURCE)->willReturn(['webp' => true]);
        $publisher = $this->createMock(Publisher::class);
        $publisher->expects(self::never())->method('publish');

        $service = new ConversionService($converter, $publisher, new ConversionRequestFactory(), $config);
        $service->dispatch(self::SOURCE);
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('queueModes')]
    public function testDispatchPublishesInQueueMode(string $mode): void
    {
        $config = $this->createStub(Config::class);
        $config->method('getConversionMode')->willReturn($mode);

        $converter = $this->createMock(Converter::class);
        $converter->expects(self::never())->method('convert');
        $publisher = $this->createMock(Publisher::class);
        $publisher->expects(self::once())->method('publish')->with(
            self::callback(static fn (ConversionRequest $request): bool => $request->getSourcePath() === self::SOURCE)
        );

        $service = new ConversionService($converter, $publisher, new ConversionRequestFactory(), $config);
        $service->dispatch(self::SOURCE);
    }

    public function testAForcedDispatchCarriesTheFlagToTheConverterAndTheMessage(): void
    {
        $sync = $this->createStub(Config::class);
        $sync->method('getConversionMode')->willReturn(Config::MODE_SYNC);
        $converter = $this->createMock(Converter::class);
        $converter->expects(self::once())->method('convert')->with(self::SOURCE, true)->willReturn([]);
        $idle = $this->createMock(Publisher::class);
        $idle->expects(self::never())->method('publish');
        (new ConversionService($converter, $idle, new ConversionRequestFactory(), $sync))->dispatch(self::SOURCE, true);

        $queue = $this->createStub(Config::class);
        $queue->method('getConversionMode')->willReturn(Config::MODE_QUEUE);
        $unused = $this->createMock(Converter::class);
        $unused->expects(self::never())->method('convert');
        $publisher = $this->createMock(Publisher::class);
        $publisher->expects(self::once())->method('publish')->with(
            self::callback(static fn (ConversionRequest $request): bool => $request->getSourcePath() === self::SOURCE
                && $request->getForce())
        );
        (new ConversionService($unused, $publisher, new ConversionRequestFactory(), $queue))->dispatch(self::SOURCE, true);
    }

    public function testAProductImageIsOneMessageInQueueModeAndEveryFileInlineInSyncMode(): void
    {
        $queue = $this->createStub(Config::class);
        $queue->method('getConversionMode')->willReturn(Config::MODE_QUEUE);
        $idle = $this->createMock(Converter::class);
        $idle->expects(self::never())->method('convert');
        $publisher = $this->createMock(Publisher::class);
        $publisher->expects(self::once())->method('publish')->with(
            self::callback(static fn (ConversionRequest $request): bool => $request->getProductImage() === '/m/b/mb01.jpg'
                && $request->getSourcePath() === '')
        );
        (new ConversionService($idle, $publisher, new ConversionRequestFactory(), $queue))
            ->dispatchProductImage('/m/b/mb01.jpg', [self::SOURCE, self::SOURCE . '2']);

        $sync = $this->createStub(Config::class);
        $sync->method('getConversionMode')->willReturn(Config::MODE_SYNC);
        $converter = $this->createMock(Converter::class);
        $converter->expects(self::exactly(2))->method('convert')->willReturn([]);
        $silent = $this->createMock(Publisher::class);
        $silent->expects(self::never())->method('publish');
        (new ConversionService($converter, $silent, new ConversionRequestFactory(), $sync))
            ->dispatchProductImage('/m/b/mb01.jpg', [self::SOURCE, self::SOURCE . '2']);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function queueModes(): array
    {
        return [
            'queue' => [Config::MODE_QUEUE],
            'unknown value falls back to the queue' => ['something-else'],
        ];
    }
}
