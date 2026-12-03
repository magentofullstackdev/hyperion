<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\View\Layout\ProcessorInterface;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magentofullstackdev\HyperionSampleData\Observer\AddSampleContentHandle;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class AddSampleContentHandleTest extends TestCase
{
    /**
     * @return array<string, array{0: string[], 1: bool, 2: bool}>
     */
    public static function pages(): array
    {
        return [
            'home page on Hyperion' => [
                ['default', 'cms_index_index', 'cms_page_view', 'cms_page_view_id_home'],
                true,
                true,
            ],
            'CMS page on Hyperion' => [['default', 'cms_page_view', 'cms_page_view_id_about-us'], true, true],
            '404 page on Hyperion' => [['default', 'cms_noroute_index', 'cms_page_view'], true, true],
            'category page on Hyperion' => [
                ['default', 'catalog_category_view', 'catalog_category_view_type_layered'],
                true,
                true,
            ],
            'product page on Hyperion' => [['default', 'catalog_product_view'], true, false],
            'cart on Hyperion' => [['default', 'checkout_cart_index'], true, false],
            'checkout on Hyperion' => [['default', 'checkout_index_index'], true, false],
            'sign in page on Hyperion' => [['default', 'customer_account_login'], true, false],
            'contact page on Hyperion' => [['default', 'contact_index_index'], true, false],
            'search results on Hyperion' => [['default', 'catalogsearch_result_index'], true, false],
            'home page on another theme' => [['default', 'cms_index_index', 'cms_page_view'], false, false],
            'category page on another theme' => [['default', 'catalog_category_view'], false, false],
        ];
    }

    /**
     * @param string[] $handles
     * @param bool $hyperion
     * @param bool $expected
     */
    #[DataProvider('pages')]
    public function testTheHandleIsAddedOnlyToSampleContentPagesOfHyperionStoreViews(
        array $handles,
        bool $hyperion,
        bool $expected
    ): void {
        $update = $this->createMock(ProcessorInterface::class);
        $update->method('getHandles')->willReturn($handles);
        $update->expects($expected ? self::once() : self::never())
            ->method('addHandle')
            ->with(AddSampleContentHandle::HANDLE)
            ->willReturnSelf();
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getUpdate')->willReturn($update);
        $themeScope = $this->createStub(ThemeScope::class);
        $themeScope->method('isHyperionActive')->willReturn($hyperion);

        (new AddSampleContentHandle($themeScope))->execute(new Observer(['layout' => $layout]));
    }

    public function testTheThemeIsNotAskedOnOtherPages(): void
    {
        $update = $this->createStub(ProcessorInterface::class);
        $update->method('getHandles')->willReturn(['default', 'catalog_product_view']);
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getUpdate')->willReturn($update);
        $themeScope = $this->createMock(ThemeScope::class);
        $themeScope->expects(self::never())->method('isHyperionActive');

        (new AddSampleContentHandle($themeScope))->execute(new Observer(['layout' => $layout]));
    }

    public function testAnEventWithoutALayoutIsIgnored(): void
    {
        $themeScope = $this->createMock(ThemeScope::class);
        $themeScope->expects(self::never())->method('isHyperionActive');

        (new AddSampleContentHandle($themeScope))->execute(new Observer(['full_action_name' => 'cms_index_index']));
    }

    public function testTheHandleLayoutLinksTheSheetOfTheModule(): void
    {
        $module = dirname(__DIR__, 3);
        $layout = simplexml_load_file($module . '/view/frontend/layout/' . AddSampleContentHandle::HANDLE . '.xml');
        self::assertNotFalse($layout);

        $sources = array_map('strval', $layout->xpath('/page/head/css/@src') ?: []);
        self::assertSame(['Magentofullstackdev_HyperionSampleData::css/sample-content.css'], $sources);
        self::assertFileExists($module . '/view/frontend/web/css/sample-content.css');
        self::assertSame([], $layout->xpath('/page/body') ?: [], 'the handle adds no block');
    }
}
