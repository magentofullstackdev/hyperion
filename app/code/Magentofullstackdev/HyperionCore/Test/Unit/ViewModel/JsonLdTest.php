<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\JsonLd
 */
class JsonLdTest extends TestCase
{
    private const CURRENT = 'https://shop.test/gear/bags.html?product_list_order=price#top';

    public function testTwoCrumbsMakeAListWhoseLastItemIsTheCurrentPage(): void
    {
        $list = json_decode($this->viewModel()->getBreadcrumbJson([
            'home' => ['label' => 'Home', 'link' => 'https://shop.test/'],
            'cms_page' => ['label' => 'About us', 'link' => ''],
        ]), true);

        self::assertSame('https://schema.org', $list['@context']);
        self::assertSame('BreadcrumbList', $list['@type']);
        self::assertSame(
            [
                ['@type' => 'ListItem', 'position' => 1, 'name' => 'Home', 'item' => 'https://shop.test/'],
                ['@type' => 'ListItem', 'position' => 2, 'name' => 'About us', 'item' => 'https://shop.test/gear/bags.html'],
            ],
            $list['itemListElement']
        );
    }

    public function testThreeCrumbsKeepTheirOrderAndLinks(): void
    {
        $list = $this->viewModel()->buildBreadcrumbList(
            [
                'home' => ['label' => 'Home', 'link' => 'https://shop.test/'],
                'category3' => ['label' => 'Gear', 'link' => 'https://shop.test/gear.html'],
                'category4' => ['label' => 'Bags'],
            ],
            self::CURRENT
        );

        self::assertSame([1, 2, 3], array_column($list['itemListElement'], 'position'));
        self::assertSame(['Home', 'Gear', 'Bags'], array_column($list['itemListElement'], 'name'));
        self::assertSame(
            ['https://shop.test/', 'https://shop.test/gear.html', 'https://shop.test/gear/bags.html'],
            array_column($list['itemListElement'], 'item')
        );
    }

    public function testTheLastCrumbTakesTheCurrentUrlEvenWhenItCarriesALink(): void
    {
        $list = $this->viewModel()->buildBreadcrumbList(
            [
                ['label' => 'Home', 'link' => 'https://shop.test/'],
                ['label' => 'Bags', 'link' => 'https://shop.test/other.html'],
            ],
            'https://shop.test/gear/bags.html?p=2'
        );

        self::assertSame('https://shop.test/gear/bags.html', $list['itemListElement'][1]['item']);
    }

    public function testAMiddleCrumbWithoutALinkIsLeftOutAndThePositionsStayConsecutive(): void
    {
        $list = $this->viewModel()->buildBreadcrumbList(
            [
                ['label' => 'Home', 'link' => 'https://shop.test/'],
                ['label' => 'Not a page'],
                ['label' => 'Bags'],
            ],
            self::CURRENT
        );

        self::assertSame([1, 2], array_column($list['itemListElement'], 'position'));
        self::assertSame(['Home', 'Bags'], array_column($list['itemListElement'], 'name'));
    }

    public function testACategoryNameCannotCloseTheScriptElement(): void
    {
        $name = 'Bags </script><script>alert(1)</script> & Totes';

        $json = $this->viewModel()->getBreadcrumbJson([
            ['label' => 'Home', 'link' => 'https://shop.test/'],
            ['label' => $name, 'link' => 'https://shop.test/bags.html'],
            ['label' => 'Joust Duffle Bag'],
        ]);

        self::assertStringNotContainsString('<', $json);
        self::assertStringNotContainsString('&', $json);
        self::assertSame($name, json_decode($json, true)['itemListElement'][1]['name']);
    }

    public function testAnEmptyTrailPrintsNothing(): void
    {
        self::assertSame('', $this->viewModel()->getBreadcrumbJson([]));
    }

    public function testASingleCrumbPrintsNothing(): void
    {
        self::assertSame('', $this->viewModel()->getBreadcrumbJson([['label' => 'Home', 'link' => 'https://shop.test/']]));
    }

    public function testNothingIsPrintedWhenMageOsSeoOwnsTheStructuredData(): void
    {
        $viewModel = $this->viewModel(true);

        self::assertTrue($viewModel->isOwnedExternally());
        self::assertSame('', $viewModel->getBreadcrumbJson([
            ['label' => 'Home', 'link' => 'https://shop.test/'],
            ['label' => 'Bags'],
        ]));
    }

    public function testTheModuleWithItsStructuredDataOffLeavesTheDataToHyperion(): void
    {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn(true);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturn(false);

        $viewModel = new JsonLd(
            $moduleManager,
            $scopeConfig,
            $this->createStub(UrlInterface::class),
            $this->createStub(LoggerInterface::class)
        );

        self::assertFalse($viewModel->isOwnedExternally());
    }

    public function testEncodingEscapesEveryHtmlSpecialCharacter(): void
    {
        $json = JsonLd::encode(['name' => '<!-- \' " & > </script>', 'url' => 'https://shop.test/a/b']);

        self::assertStringNotContainsString('<', $json);
        self::assertStringNotContainsString('>', $json);
        self::assertStringNotContainsString("'", $json);
        self::assertStringContainsString('https://shop.test/a/b', $json);
    }

    private function viewModel(bool $seoModule = false): JsonLd
    {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturnCallback(
            static fn (string $name): bool => $seoModule && $name === 'MageOS_Seo'
        );
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $seoModule && $path === 'mageos_seo_general/structured_data/enabled'
        );
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getCurrentUrl')->willReturn(self::CURRENT);

        return new JsonLd($moduleManager, $scopeConfig, $urlBuilder, $this->createStub(LoggerInterface::class));
    }
}
