<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Filesystem;
use Magento\Framework\Filesystem\Directory\ReadInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Information as StoreInformation;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use Magentofullstackdev\HyperionCatalog\ViewModel\OrganizationData;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalog\ViewModel\OrganizationData
 */
class OrganizationDataTest extends TestCase
{
    public function testEmptyStoreInformationPrintsNothing(): void
    {
        self::assertSame('', $this->viewModel([])->getJson());
    }

    public function testTheStoreNameAloneGivesAnOrganizationWithItsUrl(): void
    {
        self::assertSame(
            [
                '@context' => 'https://schema.org',
                '@type' => 'Organization',
                '@id' => 'https://shop.test/de/#organization',
                'name' => 'Luma Deutschland',
                'url' => 'https://shop.test/de/',
            ],
            $this->viewModel(['name' => 'Luma Deutschland'])->build()
        );
    }

    public function testEachStoreViewPrintsItsOwnName(): void
    {
        self::assertSame('Luma France', $this->viewModel(['name' => 'Luma France'])->build()['name']);
        self::assertSame('Luma Italia', $this->viewModel(['name' => 'Luma Italia'])->build()['name']);
    }

    public function testTelephoneAddressAndLogoAreAddedWhenSet(): void
    {
        $document = $this->viewModel(
            [
                'name' => 'Luma',
                'phone' => '+49 30 1234',
                'street_line1' => 'Unter den Linden 1',
                'street_line2' => 'Hof 2',
                'city' => 'Berlin',
                'postcode' => '10117',
                'region_id' => '82',
                'region' => 'Berlin',
                'country_id' => 'de',
            ],
            'stores/1/logo.png',
            true
        )->build();

        self::assertSame('https://shop.test/media/logo/stores/1/logo.png', $document['logo']);
        self::assertSame('+49 30 1234', $document['telephone']);
        self::assertSame(
            [
                '@type' => 'PostalAddress',
                'streetAddress' => 'Unter den Linden 1, Hof 2',
                'addressLocality' => 'Berlin',
                'addressRegion' => 'Berlin',
                'postalCode' => '10117',
                'addressCountry' => 'DE',
            ],
            $document['address']
        );
    }

    public function testALogoWhoseFileIsMissingIsLeftOut(): void
    {
        self::assertArrayNotHasKey('logo', $this->viewModel(['name' => 'Luma'], 'stores/1/gone.png', false)->build());
    }

    public function testACountryAloneIsNoAddress(): void
    {
        self::assertArrayNotHasKey('address', $this->viewModel(['name' => 'Luma', 'country_id' => 'US'])->build());
    }

    public function testTheNameIsEscapedForTheScriptElement(): void
    {
        $json = $this->viewModel(['name' => 'Luma </script><!-- & Co'])->getJson();

        self::assertStringNotContainsString('<', $json);
        self::assertSame('Luma </script><!-- & Co', json_decode($json, true)['name']);
    }

    public function testNothingIsPrintedWhenMageOsSeoOwnsTheStructuredData(): void
    {
        self::assertSame('', $this->viewModel(['name' => 'Luma'], '', false, true)->getJson());
    }

    /**
     * @param array<string, string> $info general/store_information values
     * @param string $logo design/header/logo_src
     * @param bool $logoExists
     * @param bool $seoModule
     */
    private function viewModel(array $info, string $logo = '', bool $logoExists = false, bool $seoModule = false): OrganizationData
    {
        $store = $this->createStub(Store::class);
        $store->method('getBaseUrl')->willReturnCallback(
            static fn (string $type = 'link'): string => $type === 'media' ? 'https://shop.test/media/' : 'https://shop.test/de/'
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $information = $this->createStub(StoreInformation::class);
        $information->method('getStoreInformationObject')->willReturn(new DataObject($info));
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path) => $path === 'design/header/logo_src' ? $logo : null
        );
        $scopeConfig->method('isSetFlag')->willReturn($seoModule);
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn($seoModule);
        $media = $this->createStub(ReadInterface::class);
        $media->method('isFile')->willReturn($logoExists);
        $filesystem = $this->createStub(Filesystem::class);
        $filesystem->method('getDirectoryRead')->willReturn($media);

        return new OrganizationData(
            $storeManager,
            $information,
            $scopeConfig,
            new JsonLd(
                $moduleManager,
                $scopeConfig,
                $this->createStub(UrlInterface::class),
                $this->createStub(LoggerInterface::class)
            ),
            $filesystem,
            $this->createStub(LoggerInterface::class)
        );
    }
}
