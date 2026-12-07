<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Model\Carrier;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Pricing\PriceCurrencyInterface;
use Magento\Quote\Model\Quote\Address\RateRequest;
use Magento\Quote\Model\Quote\Address\RateResult\ErrorFactory;
use Magento\Quote\Model\Quote\Address\RateResult\Method;
use Magento\Quote\Model\Quote\Address\RateResult\MethodFactory;
use Magento\Shipping\Model\Rate\Result;
use Magento\Shipping\Model\Rate\ResultFactory;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionSampleExtension\Model\Carrier\Locker;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class LockerTest extends TestCase
{
    private const CARRIER_CONFIG = [
        'carriers/hyperionlocker/title' => 'Sample Lockers',
        'carriers/hyperionlocker/name' => 'Pickup locker',
        'carriers/hyperionlocker/price' => '4.00',
        'carriers/hyperionlocker/kit_name' => 'Pickup point',
        'carriers/hyperionlocker/kit_price' => '4.50',
    ];

    public function testOffersOnlyTheLockerMethodWhileTheKitIsOff(): void
    {
        $rates = $this->rates(true, true, false);

        self::assertIsArray($rates);
        self::assertSame([['hyperionlocker', 'locker', 'Sample Lockers', 'Pickup locker', 4.0]], $rates);
    }

    public function testOffersTheKitMethodNextToTheLockerMethod(): void
    {
        $rates = $this->rates(true, true, true);

        self::assertSame([
            ['hyperionlocker', 'locker', 'Sample Lockers', 'Pickup locker', 4.0],
            ['hyperionlocker', 'locker_kit', 'Sample Lockers', 'Pickup point', 4.5],
        ], $rates);
    }

    /**
     * @return array<string, array{bool, bool}>
     */
    public static function offSwitches(): array
    {
        return [
            'module off' => [false, true],
            'carrier off' => [true, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('offSwitches')]
    public function testOffersNothingWhileTheModuleOrTheCarrierIsOff(bool $module, bool $carrier): void
    {
        self::assertFalse($this->rates($module, $carrier, true));
    }

    public function testListsBothMethodsAsAllowed(): void
    {
        self::assertSame(
            ['locker' => 'Pickup locker', 'locker_kit' => 'Pickup point'],
            $this->carrier(true, true, true)->getAllowedMethods()
        );
    }

    /**
     * The rates the carrier collects as [carrier, method, carrier title, method title, price], or false.
     *
     * @param bool $module
     * @param bool $carrier
     * @param bool $kit
     * @return array<int, array{string, string, string, string, float}>|false
     */
    private function rates(bool $module, bool $carrier, bool $kit): array|false
    {
        $result = $this->carrier($module, $carrier, $kit)->collectRates(new RateRequest(['store_id' => 1]));
        if ($result === false) {
            return false;
        }
        self::assertInstanceOf(Result::class, $result);

        return array_map(static fn (Method $rate): array => [
            (string) $rate->getData('carrier'),
            (string) $rate->getData('method'),
            (string) $rate->getData('carrier_title'),
            (string) $rate->getData('method_title'),
            (float) $rate->getData('price'),
        ], $result->getAllRates());
    }

    /**
     * @param bool $module
     * @param bool $carrier
     * @param bool $kit
     * @return Locker
     */
    private function carrier(bool $module, bool $carrier, bool $kit): Locker
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $path === 'carriers/hyperionlocker/active' && $carrier
        );
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => self::CARRIER_CONFIG[$path] ?? null
        );
        $config = $this->createStub(Config::class);
        $config->method('isEnabled')->willReturn($module);
        $config->method('isLockerKitEnabled')->willReturn($module && $kit);

        $resultFactory = $this->createStub(ResultFactory::class);
        $resultFactory->method('create')->willReturnCallback(
            fn (): Result => new Result($this->createStub(StoreManagerInterface::class))
        );
        $priceCurrency = $this->createStub(PriceCurrencyInterface::class);
        $priceCurrency->method('round')->willReturnArgument(0);
        $methodFactory = $this->createStub(MethodFactory::class);
        $methodFactory->method('create')->willReturnCallback(static fn (): Method => new Method($priceCurrency));

        return new Locker(
            $scopeConfig,
            $this->createStub(ErrorFactory::class),
            $this->createStub(LoggerInterface::class),
            $resultFactory,
            $methodFactory,
            $config
        );
    }
}
