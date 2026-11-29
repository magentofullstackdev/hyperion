<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionImage\Model\Config;
use PHPUnit\Framework\TestCase;

/**
 * A store view that turns the switches off keeps the conversion running
 * (one file serves every store view) and only stops printing `<source>`.
 *
 * @covers \Magentofullstackdev\HyperionImage\Model\Config
 */
class ConfigTest extends TestCase
{
    /** Values per scope type: the default scope converts everything, the store view prints nothing. */
    private const VALUES = [
        ScopeConfigInterface::SCOPE_TYPE_DEFAULT => [
            Config::XML_PATH_ENABLED => '1',
            Config::XML_PATH_WEBP_ENABLED => '1',
            Config::XML_PATH_AVIF_ENABLED => '1',
            Config::XML_PATH_WEBP_QUALITY => '70',
            Config::XML_PATH_AVIF_QUALITY => '60',
            Config::XML_PATH_WEBP_SKIP_IF_LARGER => '1',
            Config::XML_PATH_MAX_PIXELS => '1000',
            Config::XML_PATH_VARIANTS_ENABLED => '1',
            Config::XML_PATH_VARIANTS_WIDTHS => '480',
            Config::XML_PATH_CONVERSION_MODE => 'sync',
        ],
        ScopeInterface::SCOPE_STORE => [
            Config::XML_PATH_ENABLED => '1',
            Config::XML_PATH_WEBP_ENABLED => '0',
            Config::XML_PATH_AVIF_ENABLED => '1',
            Config::XML_PATH_WEBP_QUALITY => '10',
            Config::XML_PATH_AVIF_QUALITY => '10',
            Config::XML_PATH_WEBP_SKIP_IF_LARGER => '0',
            Config::XML_PATH_MAX_PIXELS => '5',
            Config::XML_PATH_VARIANTS_ENABLED => '0',
            Config::XML_PATH_VARIANTS_WIDTHS => '100',
            Config::XML_PATH_CONVERSION_MODE => 'queue',
        ],
    ];

    public function testConversionSettingsAreReadAtTheDefaultScopeOnly(): void
    {
        $config = $this->makeConfig();

        self::assertTrue($config->isEnabled());
        self::assertTrue($config->isWebpEnabled());
        self::assertTrue($config->isAvifEnabled());
        self::assertSame(70, $config->getWebpQuality());
        self::assertSame(60, $config->getAvifQuality());
        self::assertTrue($config->shouldSkipWebpIfLarger());
        self::assertSame(1000, $config->getMaxPixels());
        self::assertTrue($config->isVariantsEnabled());
        self::assertSame([480], $config->getVariantWidths());
        self::assertSame(Config::MODE_SYNC, $config->getConversionMode());
    }

    public function testMarkupFollowsTheStoreView(): void
    {
        $config = $this->makeConfig();

        self::assertTrue($config->isMarkupEnabled());
        self::assertFalse($config->isWebpMarkupEnabled(), 'the store view turned WebP off');
        self::assertTrue($config->isAvifMarkupEnabled());
    }

    private function makeConfig(): Config
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path, string $scope = ScopeConfigInterface::SCOPE_TYPE_DEFAULT): ?string
                => self::VALUES[$scope][$path] ?? null
        );
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path, string $scope = ScopeConfigInterface::SCOPE_TYPE_DEFAULT): bool
                => (bool) (self::VALUES[$scope][$path] ?? false)
        );

        return new Config($scopeConfig);
    }
}
