<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Plugin\Framework\View\Page;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Exception\FileSystemException;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Page\Config as PageConfig;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheet;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetKindCache;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetLink;
use Magentofullstackdev\HyperionSampleData\Plugin\Framework\View\Page\ConfigPlugin;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class ConfigPluginTest extends TestCase
{
    /** The link exactly as the Luma sample data writes it. */
    private const LINK = '<link  rel="stylesheet" type="text/css"  media="all" href="{{MEDIA_URL}}styles.css" />';
    private const MEDIA_URL = 'https://shop.example/media/';
    private const SCRIPT = '<script type="text/javascript">window.x=1</script>';
    private const OTHER_LINK = '<link rel="stylesheet" href="{{MEDIA_URL}}brand.css" />';

    private const LUMA = '.block-promo-wrapper .block-promo{float:left} .contact-info-number{font-size:18px}';
    private const MODULE_COPY = '/* Hyperion: replaces the Luma sample data stylesheet (fixtures). */ .blocks-promo{}';
    private const MERCHANT = '.my-banner{float:left}';

    /** @var string|null content of pub/media/styles.css, null when there is none */
    private ?string $file = null;

    /** @var int how many times the content of the media file was read */
    private int $reads = 0;

    /** @var array<string, string> the application cache */
    private array $cacheEntries = [];

    /** @var bool whether reading the content fails as it does for a file php cannot open */
    private bool $unreadable = false;

    /**
     * @return array<string, array{0: ?string}>
     */
    public static function sampleFiles(): array
    {
        return [
            'the Luma sample data file' => [self::LUMA],
            'the copy an earlier release of the module wrote' => [self::MODULE_COPY],
            'the sheet without rules' => [MediaStylesheet::EMPTY_SHEET],
            'no file' => [null],
        ];
    }

    #[DataProvider('sampleFiles')]
    public function testTheLinkIsDroppedOnAHyperionStoreViewWhileTheFileIsASampleOne(?string $file): void
    {
        $this->file = $file;

        self::assertSame(self::SCRIPT, $this->after(self::SCRIPT . "\n" . self::LINK, true));
    }

    #[DataProvider('sampleFiles')]
    public function testTheLinkIsDroppedAfterTheSampleDataReplacedThePlaceholder(?string $file): void
    {
        $this->file = $file;
        $resolved = str_replace(MediaStylesheetLink::MEDIA_URL_PLACEHOLDER, self::MEDIA_URL, self::LINK);

        self::assertSame(self::SCRIPT, $this->after(self::SCRIPT . "\n" . $resolved, true));
    }

    public function testTheLinkStaysOnAStoreViewThatDoesNotRunHyperion(): void
    {
        $this->file = self::LUMA;
        $value = self::SCRIPT . "\n" . self::LINK;

        self::assertSame($value, $this->after($value, false));
        self::assertSame(0, $this->reads, 'the file is not looked at');
    }

    public function testTheLinkStaysWhenTheFileIsAStylesheetOfTheMerchant(): void
    {
        $this->file = self::MERCHANT;
        $value = self::SCRIPT . "\n" . self::LINK;

        self::assertSame($value, $this->after($value, true));
    }

    public function testEveryOtherIncludeStaysByteForByte(): void
    {
        $this->file = self::LUMA;
        $before = "  <meta name=\"a\" content=\"b\">\r\n" . self::SCRIPT;
        $after = "\n" . self::OTHER_LINK . "\n<style>.x{color:red}</style>\n";

        self::assertSame($before . $after, $this->after($before . "\n" . self::LINK . $after, true));
    }

    /**
     * @return array<string, array{0: mixed}>
     */
    public static function valuesWithoutTheLink(): array
    {
        return [
            'null' => [null],
            'an empty value' => [''],
            'includes without the link' => [self::SCRIPT . "\n" . self::OTHER_LINK],
            'a styles.css of another host' => ['<link rel="stylesheet" href="https://cdn.example/styles.css" />'],
        ];
    }

    #[DataProvider('valuesWithoutTheLink')]
    public function testAValueWithoutTheLinkPassesThroughWithoutAskingTheTheme(mixed $value): void
    {
        $this->file = self::LUMA;
        $themeScope = $this->createMock(ThemeScope::class);
        $themeScope->expects(self::never())->method('isHyperionActive');

        $plugin = $this->plugin($themeScope);

        self::assertSame($value, $plugin->afterGetIncludes($this->createStub(PageConfig::class), $value));
        self::assertSame(0, $this->reads);
    }

    public function testAFailureIsLoggedAndTheValueIsKept(): void
    {
        $this->file = self::LUMA;
        $value = self::SCRIPT . "\n" . self::LINK;
        $themeScope = $this->createStub(ThemeScope::class);
        $themeScope->method('isHyperionActive')->willThrowException(new \RuntimeException('design not loaded'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('error')
            ->with(self::stringContains('design not loaded'));

        self::assertSame(
            $value,
            $this->plugin($themeScope, $logger)->afterGetIncludes($this->createStub(PageConfig::class), $value)
        );
    }

    public function testTheFileIsReadOnceForManyPages(): void
    {
        $this->file = self::LUMA;
        for ($page = 1; $page <= 3; $page++) {
            $themeScope = $this->createStub(ThemeScope::class);
            $themeScope->method('isHyperionActive')->willReturn(true);
            $plugin = $this->plugin($themeScope);
            self::assertSame('', $plugin->afterGetIncludes($this->createStub(PageConfig::class), self::LINK));
        }

        self::assertSame(1, $this->reads);
    }

    public function testAnUnreadableFileKeepsTheLinkAndIsLoggedOnceForManyPages(): void
    {
        $this->file = self::LUMA;
        $this->unreadable = true;
        $value = self::SCRIPT . "\n" . self::LINK;
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('error');
        $logger->expects(self::once())->method('warning')->with(self::stringContains('cannot be read'));

        for ($page = 1; $page <= 3; $page++) {
            $themeScope = $this->createStub(ThemeScope::class);
            $themeScope->method('isHyperionActive')->willReturn(true);
            self::assertSame(
                $value,
                $this->plugin($themeScope, $logger)->afterGetIncludes($this->createStub(PageConfig::class), $value)
            );
        }
        self::assertSame(1, $this->reads, 'tried once, then answered from the cache');
    }

    public function testThePluginIsDeclaredForTheStorefrontOnly(): void
    {
        $moduleDir = dirname(__DIR__, 6);
        self::assertFileExists($moduleDir . '/etc/frontend/di.xml');
        $frontend = new \DOMDocument();
        self::assertTrue($frontend->load($moduleDir . '/etc/frontend/di.xml'));
        $plugins = (new \DOMXPath($frontend))->query(
            '/config/type[@name="Magento\\Framework\\View\\Page\\Config"]/plugin[@type="' . ConfigPlugin::class . '"]'
        );
        self::assertSame(1, $plugins === false ? 0 : $plugins->length);

        foreach (['/etc/di.xml', '/etc/adminhtml/di.xml'] as $otherScope) {
            $file = $moduleDir . $otherScope;
            $declaration = is_file($file) ? (string) file_get_contents($file) : '';
            self::assertStringNotContainsString('ConfigPlugin', $declaration, $otherScope);
        }
    }

    private function after(string $value, bool $hyperion): string
    {
        $themeScope = $this->createStub(ThemeScope::class);
        $themeScope->method('isHyperionActive')->willReturn($hyperion);

        return $this->plugin($themeScope)->afterGetIncludes($this->createStub(PageConfig::class), $value);
    }

    private function plugin(ThemeScope $themeScope, ?LoggerInterface $logger = null): ConfigPlugin
    {
        $media = $this->createStub(ReadInterface::class);
        $media->method('isFile')->willReturnCallback(
            fn ($path): bool => $path === MediaStylesheet::FILE && $this->file !== null
        );
        $media->method('readFile')->willReturnCallback(function (): string {
            $this->reads++;
            if ($this->unreadable) {
                throw new FileSystemException(__('The file "%1" cannot be read', MediaStylesheet::FILE));
            }
            return (string) $this->file;
        });
        $media->method('stat')->willReturnCallback(
            fn (): array => ['mtime' => 100, 'size' => strlen((string) $this->file), 'ino' => 7]
        );
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')->willReturn($media);
        $url = $this->createStub(UrlInterface::class);
        $url->method('getBaseUrl')->willReturnMap([[['_type' => UrlInterface::URL_TYPE_MEDIA], self::MEDIA_URL]]);

        $logger ??= $this->createStub(LoggerInterface::class);

        return new ConfigPlugin(
            $themeScope,
            new MediaStylesheetKindCache(
                $filesystem,
                new MediaStylesheet($filesystem),
                $this->memoryCache(),
                $logger
            ),
            new MediaStylesheetLink(),
            $url,
            $logger
        );
    }

    private function memoryCache(): CacheInterface
    {
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturnCallback(fn ($key): string|false => $this->cacheEntries[$key] ?? false);
        $cache->method('save')->willReturnCallback(function ($data, $key): bool {
            $this->cacheEntries[$key] = $data;
            return true;
        });

        return $cache;
    }
}
