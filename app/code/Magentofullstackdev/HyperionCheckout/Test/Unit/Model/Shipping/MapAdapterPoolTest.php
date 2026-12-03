<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Shipping;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\ObjectManager\Config\Reader\Dom as DiReader;
use Magento\Framework\ObjectManager\Config\Reader\DomFactory;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\View\Asset\Repository as AssetRepository;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Api\MapAdapterOptionsInterface;
use Magentofullstackdev\HyperionCheckout\Model\Config\Source\MapAdapter;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Payment\LogOnce;
use Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Config\Source\MapAdapter
 */
class MapAdapterPoolTest extends TestCase
{
    private const BASE = 'https://shop.example/';
    private const STATIC = 'https://static.example/static/';

    /** @var string[] */
    private array $logged = [];

    /**
     * @param array<string, mixed> $adapters
     */
    private function pool(array $adapters, string $moduleBase = self::BASE): MapAdapterPool
    {
        $assets = $this->createStub(AssetRepository::class);
        $assets->method('getUrlWithParams')->willReturnCallback(
            static fn (string $id) => $moduleBase . 'frontend/Vendor/theme/en_US/' . str_replace('::', '/', $id)
        );
        $store = $this->createStub(Store::class);
        $store->method('isCurrentlySecure')->willReturn(true);
        $store->method('getBaseUrl')->willReturnCallback(
            static fn (string $type) => $type === 'static' ? self::STATIC : self::BASE
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $logger = $this->createStub(LoggerInterface::class);
        $logger->method('log')->willReturnCallback(function ($level, $message): void {
            $this->logged[] = (string) $message;
        });
        $logger->method('error')->willReturnCallback(function ($message): void {
            $this->logged[] = (string) $message;
        });
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturn(false);
        $logOnce = new LogOnce($logger, $cache);

        return new MapAdapterPool(
            new EntryRules($this->createStub(ObjectManagerInterface::class), $assets, $storeManager, $logOnce),
            $logOnce,
            $logger,
            $adapters
        );
    }

    private function options(array $options): MapAdapterOptionsInterface
    {
        $provider = $this->createStub(MapAdapterOptionsInterface::class);
        $provider->method('getOptions')->willReturn($options);
        return $provider;
    }

    public function testAnEmptyPoolResolvesEveryCodeToNoMap(): void
    {
        $pool = $this->pool([]);

        self::assertSame([], $pool->getLabels());
        self::assertSame(['adapter' => 'none', 'moduleUrl' => null, 'options' => []], $pool->resolve('none'));
        self::assertSame(['adapter' => 'none', 'moduleUrl' => null, 'options' => []], $pool->resolve(''));
        self::assertSame([], $this->logged);
    }

    public function testARegisteredAdapterResolvesToItsModuleUrlAndOptions(): void
    {
        $pool = $this->pool(['vendor_leaflet' => [
            'label' => 'OpenStreetMap',
            'module' => 'Vendor_Maps::js/leaflet-adapter.js',
            'options' => $this->options(['tiles' => 'https://tiles.example/{z}/{x}/{y}.png']),
        ]]);

        self::assertSame(
            [
                'adapter' => 'vendor_leaflet',
                'moduleUrl' => self::BASE . 'frontend/Vendor/theme/en_US/Vendor_Maps/js/leaflet-adapter.js',
                'options' => ['tiles' => 'https://tiles.example/{z}/{x}/{y}.png'],
            ],
            $pool->resolve('vendor_leaflet')
        );
        self::assertSame(['vendor_leaflet' => 'OpenStreetMap'], $pool->getLabels());
        self::assertSame([], $pool->getStaticOrigins(), 'the page origin needs no declaration');
    }

    public function testAModuleOnTheStaticOriginIsReportedUntilTheRequestEnds(): void
    {
        $pool = $this->pool(['vendor_leaflet' => ['module' => 'Vendor_Maps::js/leaflet-adapter.js']], self::STATIC);

        self::assertSame('vendor_leaflet', $pool->resolve('vendor_leaflet')['adapter']);
        self::assertSame(['https://static.example'], $pool->getStaticOrigins());

        $pool->_resetState();
        self::assertSame([], $pool->getStaticOrigins());
    }

    public function testAnUnknownCodeFallsBackToNoMapWithANotice(): void
    {
        $pool = $this->pool(['vendor_leaflet' => ['module' => 'Vendor_Maps::js/leaflet-adapter.js']]);

        self::assertSame(['adapter' => 'none', 'moduleUrl' => null, 'options' => []], $pool->resolve('vendor_gmaps'));
        self::assertStringContainsString('the map adapter "vendor_gmaps" is not registered', $this->logged[0]);
    }

    /**
     * @return array<string, array{0: string, 1: mixed, 2: string}>
     */
    public static function invalidAdapters(): array
    {
        return [
            'no module' => ['vendor_map', ['label' => 'Map'], '"module" is required'],
            'a URL as module' => ['vendor_map', ['module' => 'https://cdn.example/map.js'], 'asset id'],
            'options of the wrong type' => [
                'vendor_map',
                ['module' => 'Vendor_Maps::js/map.js', 'options' => new \stdClass()],
                '"options" must implement',
            ],
            'the reserved code' => ['none', ['module' => 'Vendor_Maps::js/map.js'], 'is reserved'],
            'a code that is not snake_case' => ['Vendor-Map', ['module' => 'Vendor_Maps::js/map.js'], 'snake_case'],
            'not an array' => ['vendor_map', 'Vendor_Maps::js/map.js', 'not an array'],
        ];
    }

    #[DataProvider('invalidAdapters')]
    public function testAnInvalidAdapterIsRejectedAndLogged(string $code, mixed $item, string $reason): void
    {
        $pool = $this->pool([$code => $item]);

        self::assertSame([], $pool->getLabels());
        self::assertStringContainsString('map adapter "' . $code . '" dropped', $this->logged[0]);
        self::assertStringContainsString($reason, $this->logged[0]);
    }

    public function testAThrowingOptionsProviderGivesNoMap(): void
    {
        $options = $this->createStub(MapAdapterOptionsInterface::class);
        $options->method('getOptions')->willThrowException(new \RuntimeException('no key'));
        $pool = $this->pool(['vendor_map' => ['module' => 'Vendor_Maps::js/map.js', 'options' => $options]]);

        self::assertSame('none', $pool->resolve('vendor_map')['adapter']);
        self::assertStringContainsString('the map adapter "vendor_map" is unavailable', $this->logged[0]);
    }

    public function testAModuleOnAForeignOriginGivesNoMap(): void
    {
        $pool = $this->pool(['vendor_map' => ['module' => 'Vendor_Maps::js/map.js']], 'https://evil.example/');

        self::assertNull($pool->resolve('vendor_map')['moduleUrl']);
    }

    public function testTheSourceModelListsNoneThenThePoolCodesAsStrings(): void
    {
        $pool = $this->pool(['vendor_leaflet' => ['label' => 'OpenStreetMap', 'module' => 'Vendor_Maps::js/a.js']]);
        $source = new MapAdapter($pool, $this->createStub(DomFactory::class), $this->createStub(LoggerInterface::class));

        $options = $source->toOptionArray();

        self::assertSame(['none', 'vendor_leaflet'], array_column($options, 'value'));
        self::assertSame('OpenStreetMap', (string) $options[1]['label']);
    }

    public function testInTheAdminTheSourceModelReadsTheFrontendRegistrations(): void
    {
        $reader = $this->createMock(DiReader::class);
        $reader->expects(self::once())->method('read')->with('frontend')->willReturn([
            MapAdapterPool::class => ['arguments' => ['adapters' => [
                'vendor_leaflet' => ['label' => 'OpenStreetMap', 'module' => 'Vendor_Maps::js/a.js'],
                'vendor_plain' => ['module' => 'Vendor_Maps::js/b.js', 'options' => ['instance' => 'Vendor\\Options']],
                'none' => ['module' => 'Vendor_Maps::js/c.js'],
            ]]],
        ]);
        $factory = $this->createStub(DomFactory::class);
        $factory->method('create')->willReturn($reader);
        $source = new MapAdapter($this->pool([]), $factory, $this->createStub(LoggerInterface::class));

        $options = $source->toOptionArray();

        self::assertSame(['none', 'vendor_leaflet', 'vendor_plain'], array_column($options, 'value'));
        self::assertSame('vendor_plain', (string) $options[2]['label']);
    }
}
