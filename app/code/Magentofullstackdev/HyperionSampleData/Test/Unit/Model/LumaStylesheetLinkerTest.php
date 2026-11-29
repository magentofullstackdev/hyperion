<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Model;

use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\DB\Adapter\AdapterInterface;
use Magento\Framework\DB\Select;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\View\Design\Theme\ThemeProviderInterface;
use Magento\Framework\View\Design\ThemeInterface;
use Magento\Framework\View\DesignInterface;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionSampleData\Model\LumaStylesheetLinker;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class LumaStylesheetLinkerTest extends TestCase
{
    private const LINK = '<link  rel="stylesheet" type="text/css"  media="all" href="{{MEDIA_URL}}styles.css" />';
    private const SCRIPT = '<script type="text/javascript">window.x=1</script>';
    private const SHEET = '/* Hyperion: replaces the Luma sample data stylesheet (sample content). */ .blocks-promo{}';

    private const THEME_LUMA = 3;
    private const THEME_HYPERION = 4;
    private const THEME_HYPERION_CHILD = 5;
    private const THEME_BROKEN = 9;

    /** @var array<int, array{0: string, 1: string, 2: string, 3: int}> every config write */
    private array $saved = [];

    private ?string $mediaFile = self::SHEET;
    private bool $themeSampleData = true;

    public function testTheLinkIsAddedToTheDefaultRowWhenEveryStoreViewRunsHyperion(): void
    {
        $linker = $this->linker(
            [['scope' => 'default', 'scope_id' => '0', 'value' => '']],
            [1 => [1, self::THEME_HYPERION], 2 => [1, self::THEME_HYPERION_CHILD]]
        );

        self::assertSame(1, $linker->link());
        self::assertSame([['design/head/includes', self::LINK, 'default', 0]], $this->saved);
    }

    public function testAStoreWithoutAnyRowGetsADefaultRow(): void
    {
        $linker = $this->linker([], [1 => [1, self::THEME_HYPERION]]);

        self::assertSame(1, $linker->link());
        self::assertSame([['design/head/includes', self::LINK, 'default', 0]], $this->saved);
    }

    public function testTheOtherIncludesOfARowStayInFrontOfTheLink(): void
    {
        $linker = $this->linker(
            [
                ['scope' => 'default', 'scope_id' => '0', 'value' => self::LINK],
                ['scope' => 'stores', 'scope_id' => '2', 'value' => self::SCRIPT . "\n"],
            ],
            [1 => [1, self::THEME_HYPERION], 2 => [1, self::THEME_HYPERION]]
        );

        self::assertSame(1, $linker->link());
        self::assertSame(
            [['design/head/includes', self::SCRIPT . "\n" . self::LINK, 'stores', 2]],
            $this->saved,
            'a row that already links the file is not written'
        );
    }

    public function testADefaultRowSharedWithALumaStoreViewStaysAndTheHyperionStoreViewsGetTheLinkedValue(): void
    {
        $linker = $this->linker(
            [['scope' => 'default', 'scope_id' => '0', 'value' => self::SCRIPT]],
            [1 => [1, self::THEME_LUMA], 2 => [1, self::THEME_HYPERION], 3 => [2, self::THEME_HYPERION_CHILD]]
        );

        self::assertSame(2, $linker->link());
        self::assertSame([
            ['design/head/includes', self::SCRIPT . "\n" . self::LINK, 'stores', 2],
            ['design/head/includes', self::SCRIPT . "\n" . self::LINK, 'stores', 3],
        ], $this->saved, 'the default row still serves the Luma store view');
    }

    public function testAWebsiteRowIsRewrittenOnlyWhenTheWholeWebsiteRunsHyperion(): void
    {
        $linker = $this->linker(
            [
                ['scope' => 'default', 'scope_id' => '0', 'value' => self::LINK],
                ['scope' => 'websites', 'scope_id' => '1', 'value' => ''],
                ['scope' => 'websites', 'scope_id' => '2', 'value' => ''],
            ],
            [1 => [1, self::THEME_LUMA], 2 => [1, self::THEME_HYPERION], 3 => [2, self::THEME_HYPERION]]
        );

        self::assertSame(2, $linker->link());
        self::assertSame([
            ['design/head/includes', self::LINK, 'websites', 2],
            ['design/head/includes', self::LINK, 'stores', 2],
        ], $this->saved);
    }

    public function testAStoreViewWhoseThemeCannotBeResolvedCountsAsNotHyperion(): void
    {
        $linker = $this->linker(
            [['scope' => 'default', 'scope_id' => '0', 'value' => '']],
            [1 => [1, self::THEME_BROKEN], 2 => [1, self::THEME_HYPERION]]
        );

        self::assertSame(1, $linker->link());
        self::assertSame([['design/head/includes', self::LINK, 'stores', 2]], $this->saved);
    }

    public function testAMediaFileThatIsNotTheSampleSheetIsNeverLinked(): void
    {
        $this->mediaFile = '.my-banner{float:left}';
        $linker = $this->linker([], [1 => [1, self::THEME_HYPERION]]);

        self::assertSame(0, $linker->link());
        self::assertSame([], $this->saved);
    }

    public function testNothingIsLinkedWithoutTheMediaFile(): void
    {
        $this->mediaFile = null;
        $linker = $this->linker([], [1 => [1, self::THEME_HYPERION]]);

        self::assertSame(0, $linker->link());
        self::assertSame([], $this->saved);
    }

    public function testNothingIsLinkedWhileTheThemeSampleDataModuleIsDisabled(): void
    {
        $this->themeSampleData = false;
        $linker = $this->linker([], [1 => [1, self::THEME_HYPERION]]);

        self::assertSame(0, $linker->link());
        self::assertSame([], $this->saved);
    }

    public function testAStoreWithoutHyperionStoreViewsIsNotTouched(): void
    {
        $linker = $this->linker([], [1 => [1, self::THEME_LUMA]]);

        self::assertSame(0, $linker->link());
        self::assertSame([], $this->saved);
    }

    /**
     * @param array<int, array<string, mixed>> $rows the design/head/includes rows
     * @param array<int, array{0: int, 1: int}> $stores website id and theme id by store view id
     */
    private function linker(array $rows, array $stores): LumaStylesheetLinker
    {
        $select = $this->createStub(Select::class);
        $select->method('from')->willReturnSelf();
        $select->method('where')->willReturnSelf();
        $connection = $this->createStub(AdapterInterface::class);
        $connection->method('select')->willReturn($select);
        $connection->method('fetchAll')->willReturn($rows);
        $resource = $this->createStub(ResourceConnection::class);
        $resource->method('getConnection')->willReturn($connection);
        $resource->method('getTableName')->willReturn('core_config_data');

        $writer = $this->createStub(WriterInterface::class);
        $writer->method('save')->willReturnCallback(function ($path, $value, $scope, $scopeId): void {
            $this->saved[] = [$path, $value, $scope, $scopeId];
        });

        $storeModels = [];
        foreach ($stores as $storeId => [$websiteId]) {
            $store = $this->createStub(StoreInterface::class);
            $store->method('getId')->willReturn($storeId);
            $store->method('getWebsiteId')->willReturn($websiteId);
            $storeModels[] = $store;
        }
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStores')->willReturn($storeModels);

        $design = $this->createStub(DesignInterface::class);
        $design->method('getConfigurationDesignTheme')->willReturnCallback(
            static fn ($area, array $params): string => (string) $stores[$params['store']][1]
        );

        $luma = $this->theme('Magento/luma', null);
        $hyperion = $this->theme('Magentofullstackdev/hyperion', null);
        $child = $this->theme('Acme/storefront', $hyperion);
        $themeProvider = $this->createStub(ThemeProviderInterface::class);
        $themeProvider->method('getThemeById')->willReturnCallback(
            static fn ($themeId): ThemeInterface => match ((int) $themeId) {
                self::THEME_LUMA => $luma,
                self::THEME_HYPERION => $hyperion,
                self::THEME_HYPERION_CHILD => $child,
                default => throw new \RuntimeException('Unknown theme.'),
            }
        );

        $media = $this->createStub(ReadInterface::class);
        $media->method('isFile')->willReturnCallback(fn (): bool => $this->mediaFile !== null);
        $media->method('readFile')->willReturnCallback(fn (): string => (string) $this->mediaFile);
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')
            ->willReturnMap([[DirectoryList::MEDIA, Filesystem\DriverPool::FILE, $media]]);

        $modules = $this->createStub(ModuleManager::class);
        $modules->method('isEnabled')->willReturnCallback(
            fn ($name): bool => $name === 'Magento_ThemeSampleData' && $this->themeSampleData
        );

        return new LumaStylesheetLinker(
            $resource,
            $writer,
            $storeManager,
            $design,
            $themeProvider,
            $filesystem,
            $modules,
            $this->createStub(LoggerInterface::class)
        );
    }

    private function theme(string $path, ?ThemeInterface $parent): ThemeInterface
    {
        $theme = $this->createStub(ThemeInterface::class);
        $theme->method('getThemePath')->willReturn($path);
        $theme->method('getParentTheme')->willReturn($parent);

        return $theme;
    }
}
