<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\ViewModel\GtagCheckout;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ImageRenderer;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The cart page payload is built by the real GoogleGtag over stubbed
 * configuration, so the JSON the template prints is asserted as a whole.
 */
class GtagCheckoutTest extends TestCase
{
    public function testTheCartPayloadDescribesTheQuoteLines(): void
    {
        $quote = $this->quote(
            id: 7,
            items: [$this->item('MH01-XS-Black', 'Chaz Kangeroo "Hoodie" & Co', 52.25, 2.0)],
            grandTotal: 109.5,
            coupon: 'H20'
        );

        $json = $this->viewModel($this->session($quote))->getViewCartJson();

        self::assertSame(
            [
                'currency' => 'EUR',
                'value' => 109.5,
                'items' => [
                    ['item_id' => 'MH01-XS-Black', 'item_name' => 'Chaz Kangeroo "Hoodie" & Co', 'price' => 52.25, 'quantity' => 2],
                ],
                'coupon' => 'H20',
            ],
            json_decode($json, true, 512, JSON_THROW_ON_ERROR)
        );
        self::assertStringNotContainsString('&', $json, 'an ampersand is hex encoded for an attribute');
    }

    public function testAnEmptyCartPrintsNoPayload(): void
    {
        self::assertSame('', $this->viewModel($this->session($this->quote(id: 7, items: [])))->getViewCartJson());
        self::assertSame('', $this->viewModel($this->session($this->quote(id: 0, items: [])))->getViewCartJson());
    }

    public function testAnalyticsOffPrintsNoPayloadAndLeavesTheSessionAlone(): void
    {
        $session = $this->createMock(CheckoutSession::class);
        $session->expects(self::never())->method('getQuote');

        self::assertSame('', $this->viewModel($session, enabled: false)->getViewCartJson());
    }

    public function testAThrowingSessionIsLoggedAndPrintsNoPayload(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willThrowException(new \RuntimeException('session storage gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')
            ->with(self::stringContains('getViewCartJson -- session storage gone'));

        self::assertSame('', $this->viewModel($session, logger: $logger)->getViewCartJson());
    }

    public function testTheCheckoutPayloadKeepsItsOwnLogName(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willThrowException(new \RuntimeException('session storage gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')
            ->with(self::stringContains('getBeginCheckoutJson -- session storage gone'));

        self::assertSame('', $this->viewModel($session, logger: $logger)->getBeginCheckoutJson());
    }

    private function viewModel(
        CheckoutSession $session,
        bool $enabled = true,
        ?LoggerInterface $logger = null
    ): GtagCheckout {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $enabled && $path === GoogleGtag::XML_PATH_GA4_ACTIVE
        );
        $config->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $path === GoogleGtag::XML_PATH_GA4_MEASUREMENT_ID ? 'G-TEST123' : null
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $summaryLogger = $this->createStub(LoggerInterface::class);
        $summary = new ProductSummary(
            $this->createStub(ImageRenderer::class),
            $this->createStub(PriceCurrencyInterface::class),
            $storeManager,
            $summaryLogger,
            $this->createStub(MapPriceGate::class)
        );
        $gtag = new GoogleGtag($config, $storeManager, $summary, $summaryLogger, $this->createStub(MapPriceGate::class));

        return new GtagCheckout($gtag, $session, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function session(Quote $quote): CheckoutSession
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);

        return $session;
    }

    /**
     * @param int $id
     * @param list<QuoteItem> $items
     * @param float $grandTotal
     * @param string|null $coupon
     * @return Quote
     */
    private function quote(int $id, array $items, float $grandTotal = 0.0, ?string $coupon = null): Quote
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn($id ?: null);
        $quote->method('getItemsCount')->willReturn(count($items));
        $quote->method('getAllVisibleItems')->willReturn($items);
        // Magic DataObject getters (grand_total, quote_currency_code, coupon_code) go through __call.
        $quote->method('__call')->willReturnCallback(static fn (string $name) => match ($name) {
            'getGrandTotal' => $grandTotal,
            'getQuoteCurrencyCode' => 'EUR',
            'getCouponCode' => $coupon,
            default => null,
        });

        return $quote;
    }

    private function item(string $sku, string $name, float $price, float $qty): QuoteItem
    {
        $item = $this->createStub(QuoteItem::class);
        $item->method('getSku')->willReturn($sku);
        $item->method('getName')->willReturn($name);
        $item->method('getPrice')->willReturn($price);
        $item->method('getQty')->willReturn($qty);

        return $item;
    }
}
