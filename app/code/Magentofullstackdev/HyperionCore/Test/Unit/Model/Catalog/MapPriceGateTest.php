<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Catalog;

use Magento\Catalog\Model\Product;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate
 */
class MapPriceGateTest extends TestCase
{
    /**
     * @return array<string, array{bool, bool, bool}>
     */
    public static function msrpStateProvider(): array
    {
        return [
            'MAP applies and the price is below the MSRP' => [true, true, true],
            'MAP applies, the price is not below the MSRP' => [true, false, false],
            'MAP does not apply' => [false, true, false],
        ];
    }

    #[DataProvider('msrpStateProvider')]
    public function testThePriceIsHiddenOnlyWhenTheMsrpHidesIt(bool $canApply, bool $lessThanMsrp, bool $expected): void
    {
        $helper = new class ($canApply, $lessThanMsrp) {
            public function __construct(private readonly bool $canApply, private readonly bool $lessThanMsrp)
            {
            }

            public function canApplyMsrp(Product $product): bool
            {
                return $this->canApply;
            }

            public function isMinimalPriceLessMsrp(Product $product): bool
            {
                return $this->lessThanMsrp;
            }
        };

        self::assertSame($expected, $this->gate(true, $helper)->isPriceHidden($this->createStub(Product::class)));
    }

    public function testNoPriceIsHiddenWithoutTheMsrpModule(): void
    {
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('get');
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn(false);
        $gate = new MapPriceGate($moduleManager, $objectManager, $this->createStub(LoggerInterface::class));

        self::assertFalse($gate->isPriceHidden($this->createStub(Product::class)));
    }

    public function testAFailingHelperHidesThePriceAndIsLogged(): void
    {
        $helper = new class {
            public function canApplyMsrp(Product $product): bool
            {
                throw new \RuntimeException('msrp config unreadable');
            }
        };
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('msrp config unreadable'));

        self::assertTrue($this->gate(true, $helper, $logger)->isPriceHidden($this->createStub(Product::class)));
    }

    private function gate(bool $moduleEnabled, object $helper, ?LoggerInterface $logger = null): MapPriceGate
    {
        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturn($moduleEnabled);
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturn($helper);

        return new MapPriceGate($moduleManager, $objectManager, $logger ?? $this->createStub(LoggerInterface::class));
    }
}
