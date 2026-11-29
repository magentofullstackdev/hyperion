<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use Magentofullstackdev\HyperionCatalog\ViewModel\WebsiteData;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalog\ViewModel\WebsiteData
 */
class WebsiteDataTest extends TestCase
{
    public function testTheSearchActionTargetsTheStoreSearchResults(): void
    {
        self::assertSame(
            [
                '@context' => 'https://schema.org',
                '@type' => 'WebSite',
                '@id' => 'https://shop.test/fr/#website',
                'url' => 'https://shop.test/fr/',
                'name' => 'Luma France',
                'potentialAction' => [
                    '@type' => 'SearchAction',
                    'target' => [
                        '@type' => 'EntryPoint',
                        'urlTemplate' => 'https://shop.test/fr/catalogsearch/result/?q={search_term_string}',
                    ],
                    'query-input' => 'required name=search_term_string',
                ],
            ],
            $this->viewModel('Luma France')->build()
        );
    }

    public function testEmptyStoreInformationFallsBackToTheStoreViewName(): void
    {
        self::assertSame('Main Website Store', $this->viewModel('', 'Main Website Store')->build()['name']);
    }

    public function testWithoutAnyNameTheWebsiteKeepsItsSearchAction(): void
    {
        $document = $this->viewModel('', '')->build();

        self::assertArrayNotHasKey('name', $document);
        self::assertSame('SearchAction', $document['potentialAction']['@type']);
    }

    public function testTheNameIsEscapedForTheScriptElement(): void
    {
        $json = $this->viewModel('Luma </script><!-- & Co')->getJson();

        self::assertStringNotContainsString('<', $json);
        self::assertStringContainsString('{search_term_string}', $json);
        self::assertSame('Luma </script><!-- & Co', json_decode($json, true)['name']);
    }

    public function testNothingIsPrintedWhenMageOsSeoOwnsTheStructuredData(): void
    {
        self::assertSame('', $this->viewModel('Luma', 'Default Store View', true)->getJson());
    }

    private function viewModel(string $name, string $frontendName = 'Default Store View', bool $seoModule = false): WebsiteData
    {
        $store = $this->createStub(Store::class);
        $store->method('getBaseUrl')->willReturn('https://shop.test/fr/');
        $store->method('getFrontendName')->willReturn($frontendName);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturnCallback(
            static fn (string $route): string => 'https://shop.test/fr/' . $route . '/'
        );
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path) => $path === 'general/store_information/name' ? $name : null
        );
        $scopeConfig->method('isSetFlag')->willReturn($seoModule);
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn($seoModule);

        return new WebsiteData(
            $storeManager,
            $urlBuilder,
            $scopeConfig,
            new JsonLd(
                $moduleManager,
                $scopeConfig,
                $this->createStub(UrlInterface::class),
                $this->createStub(LoggerInterface::class)
            ),
            $this->createStub(LoggerInterface::class)
        );
    }
}
