<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\ViewModel;

use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Model\Storage\MediaStorage;
use Magentofullstackdev\HyperionImage\Service\CompanionScheduler;
use Magentofullstackdev\HyperionImage\ViewModel\ImageConfig;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;

/**
 * @covers \Magentofullstackdev\HyperionImage\ViewModel\ImageConfig
 */
class ImageConfigTest extends TestCase
{
    use LocalMediaStorageTrait;

    private const MEDIA_URL = 'https://shop.test/media/';
    private const RELATIVE = 'catalog/product/cache/0a1b2c/m/b/mb01-blue-0.jpg';

    private string $root;
    private string $source;
    /** @var Config&Stub */
    private Config $config;
    private bool $avif = false;

    protected function setUp(): void
    {
        $this->root = sys_get_temp_dir() . '/hyperion-imageconfig-' . bin2hex(random_bytes(4));
        $this->source = $this->root . '/' . self::RELATIVE;
        mkdir(dirname($this->source), 0777, true);
        file_put_contents($this->source, 'jpg');

        $this->config = $this->createStub(Config::class);
        $this->config->method('isEnabled')->willReturn(true);
        $this->config->method('isWebpEnabled')->willReturn(true);
        $this->avif = false;
        $this->config->method('isAvifEnabled')->willReturnCallback(fn (): bool => $this->avif);
        $this->config->method('isMarkupEnabled')->willReturn(true);
        $this->config->method('isWebpMarkupEnabled')->willReturn(true);
        $this->config->method('isAvifMarkupEnabled')->willReturnCallback(fn (): bool => $this->avif);
    }

    protected function tearDown(): void
    {
        if (!is_dir($this->root)) {
            return;
        }
        $entries = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($this->root, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST
        );
        foreach ($entries as $entry) {
            $entry->isDir() ? rmdir($entry->getPathname()) : unlink($entry->getPathname());
        }
        rmdir($this->root);
    }

    private function makeViewModel(CompanionScheduler $scheduler, ?MediaStorage $storage = null): ImageConfig
    {
        $directory = $this->createStub(ReadInterface::class);
        $directory->method('getAbsolutePath')->willReturnCallback(
            fn (string $path): string => $this->root . '/' . $path
        );
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')->willReturn($directory);

        $store = $this->createStub(Store::class);
        $store->method('getBaseUrl')->willReturnCallback(
            static fn (string $type): string => $type === UrlInterface::URL_TYPE_MEDIA ? self::MEDIA_URL : 'https://shop.test/'
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return new ImageConfig(
            $this->config,
            $filesystem,
            $storeManager,
            $this->createStub(LoggerInterface::class),
            $scheduler,
            new Variants($this->config, new PathResolver(), new WebpFormat(), new AvifFormat(), $this->localMediaStorage()),
            $storage ?? $this->localMediaStorage($this->root)
        );
    }

    /**
     * @return CompanionScheduler&MockObject
     */
    private function scheduledTimes(int $times): CompanionScheduler
    {
        $scheduler = $this->createMock(CompanionScheduler::class);
        $scheduler->expects(self::exactly($times))->method('scheduleOnceIfMissing')->with($this->source);

        return $scheduler;
    }

    public function testMissingCompanionSchedulesTheConversionOncePerRequest(): void
    {
        $viewModel = $this->makeViewModel($this->scheduledTimes(1));
        $url = self::MEDIA_URL . self::RELATIVE;

        self::assertFalse($viewModel->hasWebpCompanion($url));
        // Memoised: the second ask of the same render neither stats nor schedules again.
        self::assertFalse($viewModel->hasWebpCompanion($url));
    }

    public function testExistingCompanionIsReportedAndNothingScheduled(): void
    {
        file_put_contents($this->source . '.webp', 'webp');
        $viewModel = $this->makeViewModel($this->scheduledTimes(0));

        self::assertTrue($viewModel->hasWebpCompanion(self::MEDIA_URL . self::RELATIVE));
        self::assertSame(self::MEDIA_URL . self::RELATIVE . '.webp', $viewModel->getWebpUrl(self::MEDIA_URL . self::RELATIVE));
    }

    public function testDisabledFormatNeverSchedules(): void
    {
        self::assertFalse($this->makeViewModel($this->scheduledTimes(0))->hasAvifCompanion(self::MEDIA_URL . self::RELATIVE));
    }

    /** A real 1280 x 460 PNG under wysiwyg, the shape of a landing page banner. */
    private function writeBanner(): string
    {
        mkdir($this->root . '/wysiwyg', 0777, true);
        $path = $this->root . '/wysiwyg/hero.png';
        $image = imagecreatetruecolor(1280, 460);
        imagepng($image, $path);

        return $path;
    }

    public function testSrcsetListsTheVariantsThatExistAndTheFullSizeCompanion(): void
    {
        $this->config->method('isVariantsEnabled')->willReturn(true);
        $this->config->method('getVariantWidths')->willReturn([640, 960, 2000]);
        $banner = $this->writeBanner();
        file_put_contents($banner . '.w640.webp', 'webp');
        file_put_contents($banner . '.w960.webp', 'webp');
        $viewModel = $this->makeViewModel($this->scheduledTimes(0));
        $url = self::MEDIA_URL . 'wysiwyg/hero.png';

        self::assertSame(
            $url . '.w640.webp 640w, ' . $url . '.w960.webp 960w, ' . $url . '.webp 1280w',
            $viewModel->getSrcset($url, new WebpFormat()),
            'the 2000 px width is wider than the source and never listed'
        );
        self::assertSame('(min-width: 1280px) 1280px, 100vw', $viewModel->getSizes($url));
    }

    public function testAMissingVariantIsScheduledAndLeavesTheFullSizeCompanionAlone(): void
    {
        $this->config->method('isVariantsEnabled')->willReturn(true);
        $this->config->method('getVariantWidths')->willReturn([640, 960]);
        $banner = $this->writeBanner();
        file_put_contents($banner . '.w640.webp', 'webp');
        $scheduler = $this->createMock(CompanionScheduler::class);
        $scheduler->expects(self::once())->method('scheduleOnceIfMissing')->with($banner);

        self::assertSame(
            '',
            $this->makeViewModel($scheduler)->getSrcset(self::MEDIA_URL . 'wysiwyg/hero.png', new WebpFormat()),
            'no partial variant set: the source then carries the full size companion only'
        );
    }

    public function testEveryCandidateWithItsCompanionGivesTheFullSet(): void
    {
        $sources = $this->writeCandidates([240, 400, 600]);
        foreach ($sources as $path) {
            file_put_contents($path . '.webp', 'webp');
        }
        $urls = $this->candidateUrls([240, 400, 600]);

        self::assertSame(
            [240 => $urls[240] . '.webp', 400 => $urls[400] . '.webp', 600 => $urls[600] . '.webp'],
            $this->makeViewModel($this->scheduledTimesAny(0))->getCompanionUrls($urls, 'webp')
        );
    }

    public function testOneMissingCompanionDropsThatFormatOnlyAndIsQueuedOnce(): void
    {
        $this->avif = true;
        $sources = $this->writeCandidates([240, 400, 600]);
        file_put_contents($sources[240] . '.webp', 'webp');
        foreach ($sources as $path) {
            file_put_contents($path . '.avif', 'avif');
        }
        $urls = $this->candidateUrls([240, 400, 600]);
        $queued = [];
        $scheduler = $this->createMock(CompanionScheduler::class);
        $scheduler->expects(self::exactly(2))->method('scheduleOnceIfMissing')->willReturnCallback(
            static function (string $path) use (&$queued): bool {
                $queued[] = $path;
                return true;
            }
        );
        $viewModel = $this->makeViewModel($scheduler);

        self::assertSame([], $viewModel->getCompanionUrls($urls, 'webp'), 'the 240 companion alone is no source');
        self::assertSame([], $viewModel->getCompanionUrls($urls, 'webp'), 'a second render of the request asks again from the memo');
        self::assertSame(
            [240 => $urls[240] . '.avif', 400 => $urls[400] . '.avif', 600 => $urls[600] . '.avif'],
            $viewModel->getCompanionUrls($urls, 'avif'),
            'the other format is unaffected'
        );
        self::assertSame([$sources[400], $sources[600]], $queued, 'each missing companion queued once');
    }

    public function testASingleCandidateKeepsItsCompanion(): void
    {
        $sources = $this->writeCandidates([400]);
        file_put_contents($sources[400] . '.webp', 'webp');
        $urls = $this->candidateUrls([400]);
        $viewModel = $this->makeViewModel($this->scheduledTimesAny(0));

        self::assertSame([400 => $urls[400] . '.webp'], $viewModel->getCompanionUrls($urls, 'webp'));
        self::assertSame([], $viewModel->getCompanionUrls([], 'webp'));
        self::assertSame([], $viewModel->getCompanionUrls($urls, 'jxl'));
    }

    /**
     * @param int[] $widths
     * @return array<int, string> absolute path of one cache file per width
     */
    private function writeCandidates(array $widths): array
    {
        $paths = [];
        foreach ($widths as $width) {
            $path = $this->root . '/catalog/product/cache/w' . $width . '/m/b/mb01-blue-0.jpg';
            if (!is_dir(dirname($path))) {
                mkdir(dirname($path), 0777, true);
            }
            file_put_contents($path, 'jpg');
            $paths[$width] = $path;
        }

        return $paths;
    }

    /**
     * @param int[] $widths
     * @return array<int, string>
     */
    private function candidateUrls(array $widths): array
    {
        $urls = [];
        foreach ($widths as $width) {
            $urls[$width] = self::MEDIA_URL . 'catalog/product/cache/w' . $width . '/m/b/mb01-blue-0.jpg';
        }

        return $urls;
    }

    /**
     * @return CompanionScheduler&MockObject
     */
    private function scheduledTimesAny(int $times): CompanionScheduler
    {
        $scheduler = $this->createMock(CompanionScheduler::class);
        $scheduler->expects(self::exactly($times))->method('scheduleOnceIfMissing');

        return $scheduler;
    }

    public function testNoSrcsetWhileNoVariantExistsOrForACatalogImage(): void
    {
        $this->config->method('isVariantsEnabled')->willReturn(true);
        $this->config->method('getVariantWidths')->willReturn([640]);
        $banner = $this->writeBanner();
        $viewModel = $this->makeViewModel($this->createStub(CompanionScheduler::class));

        self::assertSame('', $viewModel->getSrcset(self::MEDIA_URL . 'wysiwyg/hero.png', new WebpFormat()));
        self::assertSame('', $viewModel->getSrcset(self::MEDIA_URL . self::RELATIVE, new WebpFormat()));
        self::assertFileExists($banner);
    }

    public function testRemoteStorageEmitsNoSourceNoSrcsetAndNoIntrinsicSize(): void
    {
        file_put_contents($this->source . '.webp', 'webp');
        $viewModel = $this->makeViewModel($this->scheduledTimes(0), $this->remoteMediaStorage());
        $url = self::MEDIA_URL . self::RELATIVE;

        self::assertFalse($viewModel->isEnabled());
        self::assertFalse($viewModel->isWebpEnabled());
        self::assertFalse($viewModel->hasWebpCompanion($url));
        self::assertNull($viewModel->getIntrinsicSize($url));
    }

    public function testUrlOutsideTheMediaRootIsNotOurs(): void
    {
        $viewModel = $this->makeViewModel($this->scheduledTimes(0));

        self::assertFalse($viewModel->hasWebpCompanion('https://cdn.example/catalog/product/cache/0a1b2c/m/b/mb01-blue-0.jpg'));
        self::assertFalse($viewModel->hasWebpCompanion(self::MEDIA_URL . '../etc/env.php'));
    }
}
