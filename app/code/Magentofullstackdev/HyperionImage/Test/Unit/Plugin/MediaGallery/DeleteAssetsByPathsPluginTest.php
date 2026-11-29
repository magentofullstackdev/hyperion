<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Plugin\MediaGallery;

use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Plugin\MediaGallery\DeleteAssetsByPathsPlugin;
use Magentofullstackdev\HyperionImage\Service\CompanionCleaner;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionImage\Plugin\MediaGallery\DeleteAssetsByPathsPlugin
 */
class DeleteAssetsByPathsPluginTest extends TestCase
{
    use LocalMediaStorageTrait;

    private string $root = '';

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/hyperion-gallery-' . bin2hex(random_bytes(4));
        mkdir($this->root . '/catalog/category', 0777, true);
        mkdir($this->root . '/customer', 0777, true);
    }

    protected function tearDown(): void
    {
        foreach (['/catalog/category', '/customer'] as $dir) {
            array_map('unlink', glob($this->root . $dir . '/*') ?: []);
            rmdir($this->root . $dir);
        }
        rmdir($this->root . '/catalog');
        rmdir($this->root);
    }

    public function testCompanionsOfDeletedAssetsAreRemovedInsideTheAllowListOnly(): void
    {
        file_put_contents($this->root . '/catalog/category/men.jpg.webp', 'x');
        file_put_contents($this->root . '/catalog/category/men.jpg.avif', 'x');
        file_put_contents($this->root . '/customer/avatar.jpg.webp', 'x');

        $storage = $this->localMediaStorage($this->root);
        $plugin = new DeleteAssetsByPathsPlugin(
            new CompanionCleaner(
                new PathResolver(),
                new Variants($this->createStub(Config::class), new PathResolver(), new WebpFormat(), new AvifFormat(), $storage),
                $storage
            ),
            $storage,
            $this->createStub(LoggerInterface::class)
        );

        $result = $plugin->afterExecute(new \stdClass(), null, ['catalog/category/men.jpg', 'customer/avatar.jpg', 'catalog']);

        self::assertNull($result);
        self::assertFileDoesNotExist($this->root . '/catalog/category/men.jpg.webp');
        self::assertFileDoesNotExist($this->root . '/catalog/category/men.jpg.avif');
        self::assertFileExists($this->root . '/customer/avatar.jpg.webp', 'outside the allow list');
    }
}
