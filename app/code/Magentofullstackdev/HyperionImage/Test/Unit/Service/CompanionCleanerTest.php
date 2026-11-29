<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Test\Unit\Service;

use Magentofullstackdev\HyperionImage\Model\Config;
use Magentofullstackdev\HyperionImage\Model\Format\AvifFormat;
use Magentofullstackdev\HyperionImage\Model\Format\WebpFormat;
use Magentofullstackdev\HyperionImage\Model\PathResolver;
use Magentofullstackdev\HyperionImage\Model\Variants;
use Magentofullstackdev\HyperionImage\Service\CompanionCleaner;
use Magentofullstackdev\HyperionImage\Test\Unit\LocalMediaStorageTrait;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionImage\Service\CompanionCleaner
 */
class CompanionCleanerTest extends TestCase
{
    use LocalMediaStorageTrait;

    /**
     * Temporary tree: `media/` is the media root, `outside/` a sibling that
     * holds companions the cleaner must never reach.
     */
    private string $base = '';

    protected function setUp(): void
    {
        $this->base = sys_get_temp_dir() . '/hyperion-cleaner-' . bin2hex(random_bytes(4));
        mkdir($this->base . '/media/wysiwyg', 0777, true);
        mkdir($this->base . '/outside/wysiwyg', 0777, true);
        symlink($this->base . '/outside/wysiwyg', $this->base . '/media/wysiwyg/link');
    }

    protected function tearDown(): void
    {
        unlink($this->base . '/media/wysiwyg/link');
        foreach (['/media/wysiwyg', '/outside/wysiwyg'] as $dir) {
            array_map('unlink', glob($this->base . $dir . '/*') ?: []);
            rmdir($this->base . $dir);
        }
        rmdir($this->base . '/media');
        rmdir($this->base . '/outside');
        rmdir($this->base);
    }

    public function testANormalPathLosesItsCompanionsVariantsAndSkipMarkers(): void
    {
        $source = $this->base . '/media/wysiwyg/hero.jpg';
        $files = [
            $source . '.webp',
            $source . '.webp.skip',
            $source . '.avif',
            $source . '.w640.webp',
            $source . '.w640.avif.skip',
        ];
        foreach ($files as $file) {
            file_put_contents($file, 'x');
        }
        file_put_contents($this->base . '/media/wysiwyg/other.jpg.webp', 'x');

        self::assertSame(count($files), $this->cleaner()->removeFor($source));
        foreach ($files as $file) {
            self::assertFileDoesNotExist($file);
        }
        self::assertFileExists($this->base . '/media/wysiwyg/other.jpg.webp', 'another image keeps its companion');
    }

    /**
     * @return array<string, array{string}>
     */
    public static function pathsThatCannotReachOutsideTheMediaRoot(): array
    {
        return [
            'dot dot segments' => ['{media}/wysiwyg/../../outside/wysiwyg/hero.jpg'],
            'dot dot segments with backslashes' => ['{media}/wysiwyg\\..\\..\\outside/wysiwyg/hero.jpg'],
            'percent encoded dot dot segments' => ['{media}/wysiwyg/%2e%2e/%2e%2e/outside/wysiwyg/hero.jpg'],
            'an absolute path outside the root' => ['{base}/outside/wysiwyg/hero.jpg'],
            'a path relative to the working directory' => ['wysiwyg/../outside/wysiwyg/hero.jpg'],
            'a symbolic link that leads out of the root' => ['{media}/wysiwyg/link/hero.jpg'],
            'a null byte' => ["{media}/wysiwyg/link/hero.jpg\0.jpg"],
            'an empty string' => [''],
        ];
    }

    #[DataProvider('pathsThatCannotReachOutsideTheMediaRoot')]
    public function testAPathThatCannotReachOutsideTheMediaRootRemovesNothing(string $template): void
    {
        $outside = $this->base . '/outside/wysiwyg/hero.jpg';
        $files = [$outside . '.webp', $outside . '.webp.skip', $outside . '.avif', $outside . '.w640.webp'];
        foreach ($files as $file) {
            file_put_contents($file, 'x');
        }
        $path = strtr($template, ['{media}' => $this->base . '/media', '{base}' => $this->base]);

        self::assertSame(0, $this->cleaner()->removeFor($path));
        foreach ($files as $file) {
            self::assertFileExists($file);
        }
    }

    private function cleaner(): CompanionCleaner
    {
        $config = $this->createStub(Config::class);
        $config->method('getVariantWidths')->willReturn([640]);
        $storage = $this->localMediaStorage($this->base . '/media');

        return new CompanionCleaner(
            new PathResolver(),
            new Variants($config, new PathResolver(), new WebpFormat(), new AvifFormat(), $storage),
            $storage
        );
    }
}
