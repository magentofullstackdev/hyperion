<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Model\Stock;

use Magento\Catalog\Model\Product;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Store\Api\Data\WebsiteInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Model\Stock\SalableQuantity;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * MSI's salable quantity and stock settings by name, behind the module
 * manager: null when MSI is off or a service fails, the stock id resolved
 * once per request, each SKU read once.
 */
class SalableQuantityTest extends TestCase
{
    private const RESOLVER = 'Magento\InventorySalesApi\Api\StockResolverInterface';
    private const SALABLE_QTY = 'Magento\InventorySalesApi\Api\GetProductSalableQtyInterface';
    private const CONFIGURATION = 'Magento\InventoryConfigurationApi\Api\GetStockItemConfigurationInterface';

    /** @var array<string, bool> */
    private array $modules = [
        'Magento_InventorySalesApi' => true,
        'Magento_InventorySales' => true,
        'Magento_InventoryConfigurationApi' => true,
        'Magento_InventoryConfiguration' => true,
    ];

    /** @var array<string, object> service per interface name */
    private array $services = [];

    protected function setUp(): void
    {
        if (!interface_exists(self::SALABLE_QTY) || !interface_exists(self::CONFIGURATION)) {
            self::markTestSkipped('Multi-Source Inventory is not installed');
        }
    }

    public function testUnderMsiTheSalableQuantityOfTheWebsiteStockIsReturnedAsItIs(): void
    {
        $resolver = $this->resolver(2);
        $salable = $this->createMock(self::SALABLE_QTY);
        $salable->expects(self::exactly(2))->method('execute')->willReturnCallback(
            static fn (string $sku, int $stockId): float => $stockId === 2 ? ($sku === 'MH02-M-Red' ? 1.0 : -7.0) : 99.0
        );
        $this->services = [self::RESOLVER => $resolver, self::SALABLE_QTY => $salable];
        $model = $this->model();

        self::assertSame(1.0, $model->get($this->product('MH02-M-Red')));
        self::assertSame(-7.0, $model->get($this->product('24-UG06')), 'not clamped');
        self::assertSame(1.0, $model->get($this->product('MH02-M-Red')), 'read once per SKU');
    }

    public function testTheStockIdIsResolvedOncePerRequestForManyProducts(): void
    {
        $resolver = $this->createMock(self::RESOLVER);
        $resolver->expects(self::exactly(2))->method('execute')->with('website', 'base')->willReturn($this->stock(1));
        $salable = $this->createStub(self::SALABLE_QTY);
        $salable->method('execute')->willReturn(5.0);
        $this->services = [self::RESOLVER => $resolver, self::SALABLE_QTY => $salable];
        $model = $this->model();

        for ($i = 1; $i <= 30; $i++) {
            $model->get($this->product('CHILD-' . $i));
        }
        $model->_resetState();
        $model->get($this->product('CHILD-1'));
    }

    public function testWithoutMsiNothingIsResolvedAndTheAnswerIsNull(): void
    {
        $this->modules['Magento_InventorySalesApi'] = false;
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('get');
        $model = $this->model($objectManager);

        self::assertNull($model->get($this->product('24-MB01')));
        self::assertNull($model->getSettings($this->product('24-MB01')));
    }

    public function testAServiceThatThrowsGivesNullOnceAndIsLogged(): void
    {
        $salable = $this->createMock(self::SALABLE_QTY);
        $salable->expects(self::once())->method('execute')
            ->willThrowException(new \InvalidArgumentException('Product type is not supported'));
        $this->services = [self::RESOLVER => $this->resolver(1), self::SALABLE_QTY => $salable];
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('Product type is not supported'));
        $model = $this->model(null, $logger);

        self::assertNull($model->get($this->product('MH02')));
        self::assertNull($model->get($this->product('MH02')));
    }

    public function testAWebsiteWithoutStockGivesNull(): void
    {
        $resolver = $this->createMock(self::RESOLVER);
        $resolver->expects(self::once())->method('execute')->willThrowException(new \RuntimeException('No linked stock found'));
        $this->services = [self::RESOLVER => $resolver, self::SALABLE_QTY => $this->createStub(self::SALABLE_QTY)];
        $model = $this->model();

        self::assertNull($model->get($this->product('A')));
        self::assertNull($model->get($this->product('B')));
    }

    public function testTheSettingsComeFromTheStockItemConfiguration(): void
    {
        $configuration = $this->createStub(\Magento\InventoryConfigurationApi\Api\Data\StockItemConfigurationInterface::class);
        $configuration->method('isManageStock')->willReturn(true);
        $configuration->method('getBackorders')->willReturn(2);
        $configuration->method('getMinQty')->willReturn(-10.0);
        $service = $this->createMock(self::CONFIGURATION);
        $service->expects(self::once())->method('execute')->with('24-UG06', 3)->willReturn($configuration);
        $this->services = [self::RESOLVER => $this->resolver(3), self::CONFIGURATION => $service];
        $model = $this->model();

        $expected = ['manage_stock' => true, 'backorders' => 2, 'min_qty' => -10.0];
        self::assertSame($expected, $model->getSettings($this->product('24-UG06')));
        self::assertSame($expected, $model->getSettings($this->product('24-UG06')));
    }

    public function testSettingsAreNullWhenTheInventoryConfigurationIsOff(): void
    {
        $this->modules['Magento_InventoryConfiguration'] = false;
        $this->services = [self::RESOLVER => $this->resolver(1)];

        self::assertNull($this->model()->getSettings($this->product('24-MB01')));
    }

    public function testAProductWithoutSkuIsNotLookedUp(): void
    {
        $objectManager = $this->createMock(ObjectManagerInterface::class);
        $objectManager->expects(self::never())->method('get');

        self::assertNull($this->model($objectManager)->get($this->product('')));
    }

    private function model(?ObjectManagerInterface $objectManager = null, ?LoggerInterface $logger = null): SalableQuantity
    {
        $modules = $this->createStub(ModuleManager::class);
        $modules->method('isEnabled')->willReturnCallback(fn (string $name): bool => $this->modules[$name] ?? false);
        if ($objectManager === null) {
            $objectManager = $this->createStub(ObjectManagerInterface::class);
            $objectManager->method('get')->willReturnCallback(fn (string $type): object => $this->services[$type]);
        }
        $website = $this->createStub(WebsiteInterface::class);
        $website->method('getCode')->willReturn('base');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getWebsite')->willReturn($website);

        return new SalableQuantity($modules, $objectManager, $storeManager, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function resolver(int $stockId): object
    {
        $resolver = $this->createStub(self::RESOLVER);
        $resolver->method('execute')->willReturn($this->stock($stockId));

        return $resolver;
    }

    private function stock(int $stockId): object
    {
        $stock = $this->createStub(\Magento\InventoryApi\Api\Data\StockInterface::class);
        $stock->method('getStockId')->willReturn($stockId);

        return $stock;
    }

    private function product(string $sku): Product
    {
        $product = $this->createStub(Product::class);
        $product->method('getSku')->willReturn($sku);

        return $product;
    }
}
