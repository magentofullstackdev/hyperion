<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Plugin\Catalog\Product\Image;

use Magento\Catalog\Model\Product\Image as ProductImage;
use Magento\Catalog\Model\View\Asset\Image as ImageAsset;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Plugin\Catalog\Product\Image\ScheduleConversionPlugin;
use Magentofullstackdev\HyperionImage\Service\ConversionService;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use ReflectionProperty;

/**
 * @covers \Magentofullstackdev\HyperionImage\Plugin\Catalog\Product\Image\ScheduleConversionPlugin
 */
class ScheduleConversionPluginTest extends TestCase
{
    use LocalMediaStorageTrait;

    private string $root = '';
    private string $source = '';

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/hyperion-saveplugin-' . bin2hex(random_bytes(4));
        mkdir($this->root, 0777, true);
        $this->source = $this->root . '/mb01-blue-0.jpg';
        file_put_contents($this->source, 'jpg');
        file_put_contents($this->source . '.webp', 'old webp');
    }

    protected function tearDown(): void
    {
        array_map('unlink', glob($this->root . '/*') ?: []);
        rmdir($this->root);
    }

    public function testARewrittenSourceIsConvertedWithForceAndItsCompanionIsKept(): void
    {
        $service = $this->createMock(ConversionService::class);
        $service->expects(self::once())->method('dispatch')->with($this->source, true);

        $result = $this->makePlugin($service)->afterSaveFile($this->savedImage(), 'saved');

        self::assertSame('saved', $result);
        self::assertSame('old webp', file_get_contents($this->source . '.webp'), 'served until the rename replaces it');
    }

    public function testNothingIsDispatchedOnRemoteStorage(): void
    {
        $service = $this->createMock(ConversionService::class);
        $service->expects(self::never())->method('dispatch');
        $config = $this->createStub(Config::class);
        $config->method('isEnabled')->willReturn(true);
        $plugin = new ScheduleConversionPlugin(
            $config,
            $service,
            $this->createStub(LoggerInterface::class),
            $this->remoteMediaStorage()
        );

        self::assertSame('saved', $plugin->afterSaveFile($this->savedImage(), 'saved'));
    }

    private function makePlugin(ConversionService $service): ScheduleConversionPlugin
    {
        $config = $this->createStub(Config::class);
        $config->method('isEnabled')->willReturn(true);

        return new ScheduleConversionPlugin(
            $config,
            $service,
            $this->createStub(LoggerInterface::class),
            $this->localMediaStorage($this->root)
        );
    }

    private function savedImage(): ProductImage
    {
        $asset = $this->createStub(ImageAsset::class);
        $asset->method('getPath')->willReturn($this->source);
        $image = $this->createStub(ProductImage::class);
        $image->method('getBaseFile')->willReturn('/m/b/mb01-blue-0.jpg');
        (new ReflectionProperty(ProductImage::class, 'imageAsset'))->setValue($image, $asset);

        return $image;
    }
}
