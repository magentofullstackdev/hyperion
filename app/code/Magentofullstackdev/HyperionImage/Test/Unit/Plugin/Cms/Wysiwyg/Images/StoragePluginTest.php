<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Plugin\Cms\Wysiwyg\Images;

use Magento\Cms\Model\Wysiwyg\Images\Storage;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Plugin\Cms\Wysiwyg\Images\StoragePlugin;
use Magentofullstackdev\HyperionImage\Service\CompanionCleaner;
use Magentofullstackdev\HyperionImage\Service\CompanionScheduler;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use RuntimeException;

/**
 * @covers \Magentofullstackdev\HyperionImage\Plugin\Cms\Wysiwyg\Images\StoragePlugin
 * @covers \Magentofullstackdev\HyperionImage\Service\CompanionCleaner
 */
class StoragePluginTest extends TestCase
{
    use LocalMediaStorageTrait;

    private string $root = '';
    private string $dir = '';

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/hyperion-wysiwyg-' . bin2hex(random_bytes(4));
        $this->dir = $this->root . '/wysiwyg/banners';
        mkdir($this->dir, 0777, true);
    }

    protected function tearDown(): void
    {
        array_map('unlink', glob($this->dir . '/*') ?: []);
        rmdir($this->dir);
        rmdir($this->root . '/wysiwyg');
        rmdir($this->root);
    }

    public function testADeletedImageLosesEveryCompanionAndVariant(): void
    {
        $source = $this->dir . '/hero.jpg';
        $companions = [
            $source . '.webp',
            $source . '.avif',
            $source . '.w640.webp',
            $source . '.w640.avif',
            $source . '.avif.skip',
        ];
        foreach ($companions as $file) {
            file_put_contents($file, 'x');
        }
        file_put_contents($this->dir . '/other.jpg.webp', 'x');
        $scheduler = $this->createMock(CompanionScheduler::class);
        $scheduler->expects(self::never())->method('scheduleIfMissing');

        $result = $this->makePlugin($scheduler)->afterDeleteFile($this->createStub(Storage::class), 'kept', $source);

        self::assertSame('kept', $result);
        foreach ($companions as $file) {
            self::assertFileDoesNotExist($file);
        }
        self::assertFileExists($this->dir . '/other.jpg.webp', 'another image keeps its companion');
    }

    public function testAnUploadedImageIsScheduled(): void
    {
        $scheduler = $this->createMock(CompanionScheduler::class);
        $scheduler->expects(self::once())->method('scheduleIfMissing')->with($this->dir . '/hero_1.jpg');
        $upload = ['path' => $this->dir . '/', 'file' => 'hero_1.jpg'];

        self::assertSame(
            $upload,
            $this->makePlugin($scheduler)->afterUploadFile($this->createStub(Storage::class), $upload, $this->dir)
        );
    }

    public function testAFailedSchedulingIsLoggedAndTheUploadStands(): void
    {
        $scheduler = $this->createStub(CompanionScheduler::class);
        $scheduler->method('scheduleIfMissing')->willThrowException(new RuntimeException('queue gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('queue gone'));
        $upload = ['path' => $this->dir, 'file' => 'hero.jpg'];

        self::assertSame(
            $upload,
            $this->makePlugin($scheduler, $logger)->afterUploadFile($this->createStub(Storage::class), $upload, $this->dir)
        );
    }

    private function makePlugin(CompanionScheduler $scheduler, ?LoggerInterface $logger = null): StoragePlugin
    {
        $config = $this->createStub(Config::class);
        $config->method('getVariantWidths')->willReturn([640]);
        $storage = $this->localMediaStorage($this->root);
        $cleaner = new CompanionCleaner(
            new PathResolver(),
            new Variants($config, new PathResolver(), new WebpFormat(), new AvifFormat(), $storage),
            $storage
        );

        return new StoragePlugin($cleaner, $scheduler, $logger ?? $this->createStub(LoggerInterface::class));
    }
}
