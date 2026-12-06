<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel\Catalog;

use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Type\AbstractType;
use Magento\Framework\Pricing\Amount\AmountInterface;
use Magento\Framework\Pricing\Price\PriceInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Framework\Pricing\PriceInfo\Base as PriceInfo;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The client side record of a product: the display currency price of its price info,
 * formatted without a second conversion, the storage scope of the store and currency,
 * and whether a plain Add to Cart POST is enough.
 *
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary
 */
class ProductSummaryTest extends TestCase
{
    public function testTheRecordCarriesThePriceOfThePriceInfoAndTheStorageScope(): void
    {
        $currency = $this->createMock(PriceCurrencyInterface::class);
        $currency->expects(self::once())->method('format')->with(34.0, false)->willReturn('34,00 €');

        $record = $this->summary($currency)->fromProduct($this->product(33.999, false, true));

        self::assertSame([
            'id' => 42,
            'sku' => 'MJ01',
            'name' => 'Beaumont Summit Kit',
            'url' => 'https://shop.test/beaumont-summit-kit.html',
            'image' => 'https://shop.test/media/mj01.jpg',
            'price' => 34.0,
            'price_formatted' => '34,00 €',
            'currency' => 'EUR',
            'scope' => 'fr_fr-EUR',
            'saleable' => true,
            'buy_from_list' => true,
        ], $record);
    }

    public function testAProductWhosePageHidesItsPriceHasNoPriceInItsRecord(): void
    {
        $currency = $this->createMock(PriceCurrencyInterface::class);
        $currency->expects(self::never())->method('format');

        $record = $this->summary($currency, null, true)->fromProduct($this->product(33.999, false, true));

        self::assertArrayNotHasKey('price', $record);
        self::assertArrayNotHasKey('price_formatted', $record);
        self::assertSame(42, $record['id']);
        self::assertSame('fr_fr-EUR', $record['scope']);
        self::assertTrue($record['saleable']);
    }

    public function testAProductThatNeedsOptionsCannotBeBoughtFromAList(): void
    {
        $record = $this->summary($this->createStub(PriceCurrencyInterface::class))->fromProduct($this->product(10.0, true, true));

        self::assertFalse($record['buy_from_list']);
    }

    public function testAPriceInfoFailureFallsBackToTheFinalPriceOfTheProduct(): void
    {
        $product = $this->product(0.0, false, true, new \RuntimeException('price index missing'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('price index missing'));

        self::assertSame(19.99, $this->summary($this->createStub(PriceCurrencyInterface::class), $logger)->getFinalPrice($product));
    }

    public function testTheJsonIsSafeInsideAnHtmlAttributeOrAScriptBlock(): void
    {
        $json = $this->summary($this->createStub(PriceCurrencyInterface::class))
            ->toJson(['name' => '</script><b>Tee & Co</b>', 'url' => 'https://shop.test/a/b.html']);

        self::assertStringNotContainsString('<', $json);
        self::assertStringNotContainsString('&', $json);
        self::assertStringContainsString('https://shop.test/a/b.html', $json);
        self::assertSame('</script><b>Tee & Co</b>', json_decode($json, true)['name']);
    }

    public function testAnInvalidUtf8ByteIsReplacedAndNothingIsLogged(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method(self::anything());

        $json = $this->summary($this->createStub(PriceCurrencyInterface::class), $logger)
            ->toJson(['name' => "Caf\xC3 Tee"]);

        self::assertNotSame('', $json);
        self::assertSame("Caf\u{FFFD} Tee", json_decode($json, true)['name']);
    }

    public function testDataJsonCannotHoldGivesAnEmptyStringAndOneWarningWithoutTheData(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::logicalAnd(
            self::stringContains('Inf and NaN cannot be JSON encoded'),
            self::logicalNot(self::stringContains('Beaumont'))
        ));

        self::assertSame(
            '',
            $this->summary($this->createStub(PriceCurrencyInterface::class), $logger)
                ->toJson(['name' => 'Beaumont Summit Kit', 'price' => INF])
        );
    }

    private function summary(
        PriceCurrencyInterface $currency,
        ?LoggerInterface $logger = null,
        bool $priceHidden = false
    ): ProductSummary {
        $store = $this->createStub(Store::class);
        $store->method('getCode')->willReturn('fr_fr');
        $store->method('getCurrentCurrencyCode')->willReturn('EUR');
        $stores = $this->createStub(StoreManagerInterface::class);
        $stores->method('getStore')->willReturn($store);
        $images = $this->createStub(ImageRenderer::class);
        $images->method('getUrl')->willReturn('https://shop.test/media/mj01.jpg');

        $mapPriceGate = $this->createStub(MapPriceGate::class);
        $mapPriceGate->method('isPriceHidden')->willReturn($priceHidden);

        return new ProductSummary(
            $images,
            $currency,
            $stores,
            $logger ?? $this->createStub(LoggerInterface::class),
            $mapPriceGate
        );
    }

    /**
     * @return Product&\PHPUnit\Framework\MockObject\Stub
     */
    private function product(float $finalPrice, bool $needsOptions, bool $listable, ?\Throwable $priceFailure = null): Product
    {
        $amount = $this->createStub(AmountInterface::class);
        $amount->method('getValue')->willReturn($finalPrice);
        $price = $this->createStub(PriceInterface::class);
        $price->method('getAmount')->willReturn($amount);
        $priceInfo = $this->createStub(PriceInfo::class);
        $priceInfo->method('getPrice')->willReturn($price);
        $type = $this->createStub(AbstractType::class);
        $type->method('isPossibleBuyFromList')->willReturn($listable);

        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn('42');
        $product->method('getSku')->willReturn('MJ01');
        $product->method('getName')->willReturn('Beaumont Summit Kit');
        $product->method('getProductUrl')->willReturn('https://shop.test/beaumont-summit-kit.html');
        if ($priceFailure !== null) {
            $product->method('getPriceInfo')->willThrowException($priceFailure);
        } else {
            $product->method('getPriceInfo')->willReturn($priceInfo);
        }
        $product->method('getFinalPrice')->willReturn(19.99);
        $product->method('isSaleable')->willReturn(true);
        $product->method('canConfigure')->willReturn($needsOptions);
        $product->method('getTypeInstance')->willReturn($type);

        return $product;
    }
}
