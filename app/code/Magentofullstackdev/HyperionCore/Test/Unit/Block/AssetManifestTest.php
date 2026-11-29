<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Block;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\Component\ComponentRegistrarInterface;
use Magento\Framework\Filesystem\Driver\File as FileDriver;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Template\Context;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Block\AssetManifest;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The critical CSS reader: the tokens sheet without a type, the page type
 * sheet with one, nothing (and one warning) for a type the manifest does
 * not list, one read per entry and request. The inline asset reader on the
 * same path, the sprite's symbol list and the static import preloads. The
 * manifest and its lookup index in the application cache, per build.
 *
 * @covers \Magentofullstackdev\HyperionCore\Block\AssetManifest
 */
class AssetManifestTest extends TestCase
{
    private const THEME_PATH = '/srv/theme';

    private const MANIFEST = [
        'src/css/source/critical.css' => ['file' => 'assets/critical.A.css', 'src' => 'src/css/source/critical.css'],
        'src/css/critical/category.css' => ['file' => 'assets/critical-category.B.css', 'src' => 'src/css/critical/category.css'],
        'src/js/entry.js' => [
            'file' => 'assets/entry.C.js',
            'name' => 'entry',
            'isEntry' => true,
            'css' => ['assets/entry.D.css'],
            'imports' => ['_lit.E.js', '_htmx.F.js', '_lit.E.js', '_gone.js', 'src/js/entry.js', '_shared.G.js'],
        ],
        'src/js/components/hyperion-tabs.js' => [
            'file' => 'assets/hyperion-tabs.H.js',
            'name' => 'hyperion-tabs',
            'isDynamicEntry' => true,
        ],
        '_lit.E.js' => ['file' => 'assets/lit.E.js'],
        '_htmx.F.js' => ['file' => 'assets/htmx.F.js'],
        '_shared.G.js' => ['file' => 'assets/lit.E.js'],
        'icons' => [
            'file' => 'assets/icons.I.svg',
            'name' => 'icons',
            'symbols' => ['cart', 'heart', 7, 'cart'],
        ],
        'stale' => ['file' => 'assets/stale.J.svg', 'name' => 'stale'],
    ];

    private const STATIC_BASE_URL = 'https://shop.test/static/';

    private const STATIC_PREFIX = self::STATIC_BASE_URL . 'frontend/Magentofullstackdev/hyperion/en_US/';

    private const FILES = [
        self::THEME_PATH . '/web/manifest.json' => '',
        self::THEME_PATH . '/web/assets/critical.A.css' => ':root{--color-primary:37 99 235}',
        self::THEME_PATH . '/web/assets/critical-category.B.css' => '.page-header{position:sticky}',
        self::THEME_PATH . '/web/assets/icons.I.svg' => '<svg xmlns="http://www.w3.org/2000/svg" hidden></svg>',
    ];

    public function testWithoutATypeTheTokensSheetIsRead(): void
    {
        $block = $this->block($this->fileDriver());

        self::assertSame(':root{--color-primary:37 99 235}', $block->getCriticalCss());
    }

    public function testATypeReadsThePageSheet(): void
    {
        $block = $this->block($this->fileDriver());

        self::assertSame('.page-header{position:sticky}', $block->getCriticalCss('category'));
        self::assertSame(':root{--color-primary:37 99 235}', $block->getCriticalCss(), 'the two entries are cached apart');
    }

    public function testAnUnknownTypeIsEmptyAndWarnsOnce(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('critical CSS'), ['entry' => 'critical-cart']);
        $block = $this->block($this->fileDriver(), $logger);

        self::assertSame('', $block->getCriticalCss('cart'));
        self::assertSame('', $block->getCriticalCss('cart'), 'the miss is cached like a hit');
    }

    public function testEachEntryIsReadOncePerRequest(): void
    {
        $driver = $this->createMock(FileDriver::class);
        $driver->method('isExists')
            ->willReturnCallback(static fn (string $path): bool => array_key_exists($path, self::FILES));
        $driver->expects(self::exactly(3))
            ->method('fileGetContents')
            ->willReturnCallback(static fn (string $path): string => self::contents($path));
        $block = $this->block($driver);

        $block->getCriticalCss('category');
        $block->getCriticalCss('category');
        $block->getCriticalCss();
        $block->getCriticalCss();
        // The manifest, the category sheet and the tokens sheet: three reads.
    }

    public function testAnInlineAssetReturnsTheFileOfItsEntry(): void
    {
        $block = $this->block($this->fileDriver());

        self::assertSame('<svg xmlns="http://www.w3.org/2000/svg" hidden></svg>', $block->getInlineAsset('icons'));
    }

    public function testAnInlineAssetMissingFromTheManifestIsEmptyAndLoggedOnce(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('entry missing'), ['entry' => 'sprite']);
        $block = $this->block($this->fileDriver(), $logger);

        self::assertSame('', $block->getInlineAsset('sprite'));
        self::assertSame('', $block->getInlineAsset('sprite'), 'the miss is cached for the request');
    }

    public function testAnInlineAssetWhoseFileIsMissingIsEmptyAndLoggedOnce(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('missing on disk'), ['path' => self::THEME_PATH . '/web/assets/stale.J.svg']);
        $block = $this->block($this->fileDriver(), $logger);

        self::assertSame('', $block->getInlineAsset('stale'));
        self::assertSame('', $block->getInlineAsset('stale'));
    }

    public function testWithoutAManifestAnInlineAssetIsEmptyWithOneLogLine(): void
    {
        $driver = $this->createStub(FileDriver::class);
        $driver->method('isExists')->willReturn(false);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('manifest not found'), self::anything());
        $block = $this->block($driver, $logger);

        self::assertSame('', $block->getInlineAsset('icons'));
        self::assertSame([], $block->getIconSymbols());
        self::assertSame([], $block->getStaticImportUrls('entry'));
    }

    public function testTheIconSymbolsAreTheDistinctNamesOfTheManifest(): void
    {
        self::assertSame(['cart', 'heart'], $this->block($this->fileDriver())->getIconSymbols());
    }

    public function testAManifestWithoutIconsHasNoSymbols(): void
    {
        $manifest = self::MANIFEST;
        unset($manifest['icons']);

        self::assertSame([], $this->block($this->fileDriver($manifest))->getIconSymbols());
    }

    public function testMalformedIconSymbolsAreIgnored(): void
    {
        $manifest = self::MANIFEST;
        $manifest['icons']['symbols'] = 'cart,heart';

        self::assertSame([], $this->block($this->fileDriver($manifest))->getIconSymbols());
    }

    public function testStaticImportsResolveInManifestOrderWithoutDuplicatesOrTheEntryItself(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('import missing'), ['entry' => 'entry', 'import' => '_gone.js']);
        $block = $this->block($this->fileDriver(), $logger);

        $expected = [self::STATIC_PREFIX . 'assets/lit.E.js', self::STATIC_PREFIX . 'assets/htmx.F.js'];
        self::assertSame($expected, $block->getStaticImportUrls('entry'));
        self::assertSame($expected, $block->getStaticImportUrls('entry'), 'cached for the request, logged once');
    }

    public function testAnEntryWithoutImportsHasNoPreloads(): void
    {
        $block = $this->block($this->fileDriver());

        self::assertSame([], $block->getStaticImportUrls('hyperion-tabs'));
        self::assertSame([], $block->getStaticImportUrls('missing-entry'));
    }

    public function testEveryKindOfNameResolvesTheSameWithAColdAndAWarmCache(): void
    {
        $cache = $this->memoryCache();
        $names = [
            'src/js/entry.js' => 'assets/entry.C.js',
            'entry' => 'assets/entry.C.js',
            'hyperion-tabs.js' => 'assets/hyperion-tabs.H.js',
            '/components/hyperion-tabs.js' => 'assets/hyperion-tabs.H.js',
            'hyperion-tabs' => 'assets/hyperion-tabs.H.js',
            'critical' => 'assets/critical.A.css',
            'critical-category' => 'assets/critical-category.B.css',
            'critical-category.B' => 'assets/critical-category.B.css',
        ];

        foreach ([$this->block($this->fileDriver(), null, $cache), $this->block($this->fileDriver(), null, $cache)] as $block) {
            foreach ($names as $name => $file) {
                self::assertSame(self::STATIC_PREFIX . $file, $block->getAssetUrl($name), $name);
            }
            self::assertSame([self::STATIC_PREFIX . 'assets/entry.D.css'], $block->getEntryCssUrls('entry'));
        }
    }

    public function testASecondRequestOnAWarmCacheReadsNoFileToResolveEntries(): void
    {
        $cache = $this->memoryCache();
        $first = $this->block($this->fileDriver(), null, $cache);
        $expected = [
            $first->getAssetUrl('entry'),
            $first->getEntryCssUrls('entry'),
            $first->getStaticImportUrls('entry'),
            $first->getIconSymbols(),
        ];

        $driver = $this->createMock(FileDriver::class);
        $driver->method('isExists')
            ->willReturnCallback(static fn (string $path): bool => array_key_exists($path, self::FILES));
        $driver->method('stat')->willReturn(['mtime' => 1700000000, 'size' => 100]);
        $driver->expects(self::never())->method('fileGetContents');
        $second = $this->block($driver, null, $cache);

        self::assertSame($expected, [
            $second->getAssetUrl('entry'),
            $second->getEntryCssUrls('entry'),
            $second->getStaticImportUrls('entry'),
            $second->getIconSymbols(),
        ]);
    }

    public function testANewBuildOfTheManifestIsReadAgain(): void
    {
        $cache = $this->memoryCache();
        $this->block($this->fileDriver(), null, $cache)->getAssetUrl('entry');

        $manifest = self::MANIFEST;
        $manifest['src/js/entry.js']['file'] = 'assets/entry.Z.js';
        $driver = $this->createMock(FileDriver::class);
        $driver->method('isExists')
            ->willReturnCallback(static fn (string $path): bool => array_key_exists($path, self::FILES));
        $driver->method('stat')->willReturn(['mtime' => 1700000600, 'size' => 100]);
        $driver->expects(self::once())
            ->method('fileGetContents')
            ->willReturnCallback(static fn (string $path): string => self::contents($path, $manifest));

        self::assertSame(
            self::STATIC_PREFIX . 'assets/entry.Z.js',
            $this->block($driver, null, $cache)->getAssetUrl('entry')
        );
    }

    public function testResetStateForgetsWhatTheRequestRead(): void
    {
        $driver = $this->createMock(FileDriver::class);
        $driver->method('isExists')
            ->willReturnCallback(static fn (string $path): bool => array_key_exists($path, self::FILES));
        $driver->method('stat')->willReturn(['mtime' => 1700000000, 'size' => 100]);
        // The manifest once (then from the application cache), the sheet once per request.
        $driver->expects(self::exactly(3))
            ->method('fileGetContents')
            ->willReturnCallback(static fn (string $path): string => self::contents($path));
        $block = $this->block($driver, null, $this->memoryCache());

        self::assertSame('.page-header{position:sticky}', $block->getCriticalCss('category'));
        $block->_resetState();
        self::assertSame('.page-header{position:sticky}', $block->getCriticalCss('category'));
    }

    /**
     * A driver that only answers: the read-count tests build their own mock.
     *
     * @param array<string, mixed> $manifest
     */
    private function fileDriver(array $manifest = self::MANIFEST): FileDriver&Stub
    {
        $driver = $this->createStub(FileDriver::class);
        $driver->method('isExists')
            ->willReturnCallback(static fn (string $path): bool => array_key_exists($path, self::FILES));
        $driver->method('stat')->willReturn(['mtime' => 1700000000, 'size' => 100]);
        $driver->method('fileGetContents')
            ->willReturnCallback(static fn (string $path): string => self::contents($path, $manifest));
        return $driver;
    }

    /**
     * An application cache that keeps what is saved, shared by the blocks of one test.
     */
    private function memoryCache(): CacheInterface
    {
        /** @var array<string, string> $store */
        $store = [];
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturnCallback(
            static function (string $id) use (&$store): string|false {
                return $store[$id] ?? false;
            }
        );
        $cache->method('save')->willReturnCallback(
            static function (string $data, string $id) use (&$store): bool {
                $store[$id] = $data;
                return true;
            }
        );

        return $cache;
    }

    /**
     * @param array<string, mixed> $manifest
     */
    private static function contents(string $path, array $manifest = self::MANIFEST): string
    {
        if ($path === self::THEME_PATH . '/web/manifest.json') {
            return json_encode($manifest, JSON_THROW_ON_ERROR);
        }
        return self::FILES[$path] ?? '';
    }

    private function block(
        FileDriver $driver,
        ?LoggerInterface $logger = null,
        ?CacheInterface $cache = null
    ): AssetManifest {
        $registrar = $this->createStub(ComponentRegistrarInterface::class);
        $registrar->method('getPath')->willReturn(self::THEME_PATH);

        return new AssetManifest(
            $this->templateContext(),
            $registrar,
            $driver,
            $logger ?? $this->createStub(LoggerInterface::class),
            $cache ?? $this->createStub(CacheInterface::class)
        );
    }

    /**
     * The block context with a stub for every constructor argument (the unit
     * test helper's ObjectManager would hand out mocks, which PHPUnit expects
     * to carry expectations).
     */
    private function templateContext(): Context
    {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $type = $parameter->getType();
            if ($parameter->getName() === 'storeManager') {
                $arguments['storeManager'] = $this->storeManager();
            } elseif ($parameter->getName() === 'urlBuilder') {
                $urlBuilder = $this->createStub(UrlInterface::class);
                $urlBuilder->method('getBaseUrl')->willReturn(self::STATIC_BASE_URL);
                $arguments['urlBuilder'] = $urlBuilder;
            } elseif ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$parameter->getName()] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$parameter->getName()] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No stub for the context argument $%s.', $parameter->getName()));
            }
        }

        return new Context(...$arguments);
    }

    /** A store manager whose store has a code (the public URL reads the locale by store code). */
    private function storeManager(): StoreManagerInterface
    {
        $store = $this->createStub(StoreInterface::class);
        $store->method('getCode')->willReturn('default');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return $storeManager;
    }
}
