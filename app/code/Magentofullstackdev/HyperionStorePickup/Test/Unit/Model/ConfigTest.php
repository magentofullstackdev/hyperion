<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Model\Config
 */
class ConfigTest extends TestCase
{
    /**
     * @return array<string, array{0: string|null, 1: int}>
     */
    public static function searchLimits(): array
    {
        return [
            'default' => ['20', 20],
            'below the range' => ['0', 1],
            'above the range' => ['500', 50],
            'empty' => [null, 20],
            'not a number' => ['many', 20],
        ];
    }

    #[DataProvider('searchLimits')]
    public function testTheSearchLimitIsClampedToOneToFifty(?string $stored, int $expected): void
    {
        self::assertSame($expected, $this->config([Config::XML_PATH_SEARCH_LIMIT => $stored])->getSearchLimit(1));
    }

    /**
     * @return array<string, array{0: string, 1: string, 2: string}>
     */
    public static function distanceUnits(): array
    {
        return [
            'automatic in the United States' => ['auto', 'en_US', 'mi'],
            'automatic in the United Kingdom' => ['auto', 'en_GB', 'mi'],
            'automatic in Italy' => ['auto', 'it_IT', 'km'],
            'kilometers' => ['km', 'en_US', 'km'],
            'miles' => ['mi', 'it_IT', 'mi'],
        ];
    }

    #[DataProvider('distanceUnits')]
    public function testTheDistanceUnitFollowsTheSettingOrTheLocale(string $unit, string $locale, string $expected): void
    {
        $config = $this->config([Config::XML_PATH_DISTANCE_UNIT => $unit, Config::XML_PATH_LOCALE => $locale]);

        self::assertSame($expected, $config->getDistanceUnit(1));
    }

    public function testTheDirectionsLinkReplacesTheCoordinates(): void
    {
        $config = $this->config([
            Config::XML_PATH_DIRECTIONS_URL => 'https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=17/{lat}/{lng}',
        ]);

        self::assertSame(
            'https://www.openstreetmap.org/?mlat=45.4642&mlon=9.19#map=17/45.4642/9.19',
            $config->buildDirectionsUrl(45.4642, 9.19, 1)
        );
        self::assertNull($config->buildDirectionsUrl(null, 9.19, 1));
    }

    public function testAnEmptyDirectionsTemplateHidesTheLink(): void
    {
        $config = $this->config([Config::XML_PATH_DIRECTIONS_URL => ' ']);

        self::assertNull($config->getDirectionsUrl(1));
        self::assertNull($config->buildDirectionsUrl(45.0, 9.0, 1));
    }

    public function testUnknownValuesFallBackToTheDefaults(): void
    {
        $config = $this->config([
            Config::XML_PATH_NAME_ON_ADDRESS => 'somebody',
            Config::XML_PATH_SEARCH_RADIUS => '',
            Config::XML_PATH_SEARCH_TERM_DELIMITER => '',
            Config::XML_PATH_MAP_ADAPTER => '',
        ]);

        self::assertSame('collector', $config->getNameOnAddress(1));
        self::assertSame(200, $config->getSearchRadiusKm(1));
        self::assertSame(':', $config->getSearchTermDelimiter(1));
        self::assertSame('none', $config->getMapAdapter(1));
    }

    /**
     * @param array<string, string|null> $values
     */
    private function config(array $values): Config
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path) => $values[$path] ?? null
        );
        return new Config($scopeConfig, $this->createStub(StoreManagerInterface::class));
    }
}
