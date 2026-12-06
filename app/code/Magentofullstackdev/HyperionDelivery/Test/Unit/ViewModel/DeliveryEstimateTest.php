<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\ViewModel;

use Magento\Catalog\Model\Product;
use Magento\Framework\Registry;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\ViewModel\Stock;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;
use Magentofullstackdev\HyperionDelivery\Model\Clock;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\ViewModel\DeliveryEstimate;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class DeliveryEstimateTest extends TestCase
{
    public function testTheSettingOffPrintsNothing(): void
    {
        self::assertNull($this->viewModel(enabled: false)->getConfig($this->product()));
    }

    public function testAVirtualProductPrintsNothing(): void
    {
        self::assertNull($this->viewModel()->getConfig($this->product(type: 'virtual', virtual: true)));
        self::assertNull($this->viewModel()->getConfig($this->product(type: 'downloadable', virtual: true)));
    }

    public function testAProductThatCannotBeBoughtPrintsNothing(): void
    {
        self::assertNull($this->viewModel()->getConfig($this->product(saleable: false)));
        self::assertNull($this->viewModel(state: 'out_of_stock')->getConfig($this->product()));
    }

    public function testThePayloadCarriesTheStoreRulesAndTheHolidayWindow(): void
    {
        $payload = $this->viewModel()->getConfig($this->product());

        self::assertSame([
            'v' => 1,
            'tz' => 'Europe/Rome',
            'cutoff' => '14:00',
            'handling' => 1,
            'dispatch' => [1, 2, 3, 4, 5],
            'deliver' => [1, 2, 3, 4, 5, 6],
            // 400 days from 3 December 2026 end on 6 January 2028; 1 December 2026 is past.
            'holidays' => ['2026-12-25', '2027-01-01', '2027-12-25', '2028-01-01'],
            'min' => 1,
            'max' => 2,
            'backorderExtra' => 0,
            'state' => 'in_stock',
            'countdown' => true,
            'locale' => 'it-IT',
        ], $payload);
    }

    public function testALowStockCountsAsInStock(): void
    {
        self::assertSame('in_stock', $this->viewModel(state: 'low')->getConfig($this->product())['state'] ?? null);
    }

    public function testTheProductAttributeReplacesTheHandlingDays(): void
    {
        self::assertSame(4, $this->viewModel()->getConfig($this->product(handling: '4'))['handling'] ?? null);
        self::assertSame(0, $this->viewModel()->getConfig($this->product(handling: '0'))['handling'] ?? null);
        self::assertSame(1, $this->viewModel()->getConfig($this->product(handling: ''))['handling'] ?? null);
    }

    public function testABackorderAddsTheExtraHandlingDays(): void
    {
        $viewModel = $this->viewModel(state: 'backorder', backorderExtra: 3);
        $payload = $viewModel->getConfig($this->product(handling: '2'));

        self::assertSame(
            ['backorder', 5, 3],
            [$payload['state'] ?? null, $payload['handling'] ?? null, $payload['backorderExtra'] ?? null]
        );
        self::assertSame('Delivery in 4 to 5 working days after dispatch', $viewModel->getStaticSentence((array) $payload));
    }

    /**
     * A product printed in stock (the parent of a configurable product) still
     * names the extra days, so the browser can add them for a variant on back
     * order; its own handling days stay without them.
     *
     * @param string $state
     * @param string $payloadState
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('statesWithoutBackorder')]
    public function testThePayloadNamesTheBackorderExtraDaysInEveryState(string $state, string $payloadState): void
    {
        $payload = $this->viewModel(state: $state, date: '2027-02-01', backorderExtra: 3)
            ->getConfig($this->product(handling: '2'));

        self::assertSame(
            [$payloadState, 2, 3],
            [$payload['state'] ?? null, $payload['handling'] ?? null, $payload['backorderExtra'] ?? null]
        );
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function statesWithoutBackorder(): array
    {
        return [
            'in stock' => ['in_stock', 'in_stock'],
            'low stock' => ['low', 'in_stock'],
            'preorder' => ['preorder', 'preorder'],
        ];
    }

    public function testAPreorderStartsFromItsDate(): void
    {
        $payload = $this->viewModel(state: 'preorder', date: '2027-02-01 00:00:00')->getConfig($this->product());

        self::assertSame(['preorder', '2027-02-01'], [$payload['state'] ?? null, $payload['from'] ?? null]);
    }

    public function testAFailureIsLoggedAndPrintsNothing(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $stock = $this->createStub(Stock::class);
        $stock->method('getAvailability')->willThrowException(new \RuntimeException('stock index gone'));

        self::assertNull($this->viewModel(stock: $stock, logger: $logger)->getConfig($this->product()));
    }

    public function testTheStaticSentenceNamesNoDate(): void
    {
        $viewModel = $this->viewModel();

        self::assertSame('Delivery in 1 to 2 working days after dispatch', $viewModel->getStaticSentence(['min' => 1, 'max' => 2]));
    }

    /**
     * One day reads in the singular, any other single number in the plural.
     *
     * @param int $days
     * @param string $sentence
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('singleNumberSentences')]
    public function testASingleNumberOfDaysHasItsOwnSentence(int $days, string $sentence): void
    {
        self::assertSame($sentence, $this->viewModel()->getStaticSentence(['min' => $days, 'max' => $days]));
    }

    /**
     * @return array<string, array{0: int, 1: string}>
     */
    public static function singleNumberSentences(): array
    {
        return [
            'one day' => [1, 'Delivery in 1 working day after dispatch'],
            'two days' => [2, 'Delivery in 2 working days after dispatch'],
        ];
    }

    public function testABackorderOfOneDayStillAddsItsExtraDays(): void
    {
        self::assertSame(
            'Delivery in 4 working days after dispatch',
            $this->viewModel(backorderExtra: 3)->getStaticSentence(['min' => 1, 'max' => 1, 'state' => 'backorder'])
        );
    }

    public function testThePhrasesKeepTheirPlaceholders(): void
    {
        $phrases = $this->viewModel()->getPhrases();

        self::assertSame(['single', 'range', 'laterSingle', 'laterRange', 'hm', 'm'], array_keys($phrases));
        self::assertSame('Order within %1 for delivery between %2 and %3', $phrases['range']);
    }

    public function testTheCurrentProductComesFromTheRegistry(): void
    {
        $product = $this->product();
        $registry = $this->createStub(Registry::class);
        $registry->method('registry')->willReturn($product);

        self::assertSame($product, $this->viewModel(registry: $registry)->getCurrentProduct());
    }

    private function viewModel(
        bool $enabled = true,
        string $state = 'in_stock',
        ?string $date = null,
        int $backorderExtra = 0,
        ?Stock $stock = null,
        ?LoggerInterface $logger = null,
        ?Registry $registry = null
    ): DeliveryEstimate {
        $config = $this->createStub(Config::class);
        $config->method('isEstimateEnabled')->willReturn($enabled);
        $config->method('isCountdownShown')->willReturn(true);
        $config->method('getBackorderExtraDays')->willReturn($backorderExtra);
        $config->method('getLocale')->willReturn('it_IT');
        $config->method('getTimezone')->willReturn('Europe/Rome');
        $config->method('getCutoff')->willReturn('14:00');
        $config->method('getHandlingDays')->willReturn(1);
        $config->method('getDispatchWeekdays')->willReturn([1, 2, 3, 4, 5]);
        $config->method('getDeliveryWeekdays')->willReturn([1, 2, 3, 4, 5, 6]);
        $config->method('getHolidayLines')->willReturn(['12-25', '01-01', '2026-12-01']);
        $config->method('getTransitDays')->willReturn([1, 2]);
        $clock = $this->createStub(Clock::class);
        $clock->method('now')->willReturn(new \DateTimeImmutable('2026-12-03T09:30:00Z'));
        if ($stock === null) {
            $stock = $this->createStub(Stock::class);
            $stock->method('getAvailability')->willReturn(['state' => $state, 'qty_left' => 5.0, 'date' => $date]);
        }
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return new DeliveryEstimate(
            $config,
            new Calendar($config),
            $clock,
            $stock,
            $storeManager,
            $registry ?? $this->createStub(Registry::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function product(string $type = 'simple', bool $virtual = false, bool $saleable = true, ?string $handling = null): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getTypeId')->willReturn($type);
        $product->method('getIsVirtual')->willReturn($virtual);
        $product->method('isSaleable')->willReturn($saleable);
        $product->method('getId')->willReturn(10);
        $product->method('getData')->willReturnCallback(
            static fn ($key = '') => $key === DeliveryEstimate::HANDLING_DAYS_ATTRIBUTE ? $handling : null
        );
        return $product;
    }
}
