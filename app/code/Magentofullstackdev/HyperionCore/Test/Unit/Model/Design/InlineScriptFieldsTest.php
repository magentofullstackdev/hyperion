<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Design;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Design\InlineScriptFields;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Which design configuration fields hold a script, per store view.
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\Design\InlineScriptFields
 */
class InlineScriptFieldsTest extends TestCase
{
    public function testAScriptInTheHeadFieldOfOneStoreViewIsReportedWithTheFieldAndTheStoreView(): void
    {
        $pairs = $this->read([
            2 => [InlineScriptFields::PATH_HEAD_INCLUDES => '<script src="https://a.example/t.js"></script>'],
        ]);

        self::assertSame(
            [['path' => InlineScriptFields::PATH_HEAD_INCLUDES, 'store' => 'Italiano', 'store_id' => 2]],
            $pairs
        );
    }

    public function testEachFieldAndStoreViewIsReportedOnItsOwn(): void
    {
        $pairs = $this->read([
            1 => [
                InlineScriptFields::PATH_HEAD_INCLUDES => '<script>a()</script>',
                InlineScriptFields::PATH_ABSOLUTE_FOOTER => '<div></div><script>b()</script>',
            ],
            2 => [InlineScriptFields::PATH_ABSOLUTE_FOOTER => '<script>b()</script>'],
        ]);

        self::assertSame(
            [
                ['path' => InlineScriptFields::PATH_HEAD_INCLUDES, 'store' => 'Default', 'store_id' => 1],
                ['path' => InlineScriptFields::PATH_ABSOLUTE_FOOTER, 'store' => 'Default', 'store_id' => 1],
                ['path' => InlineScriptFields::PATH_ABSOLUTE_FOOTER, 'store' => 'Italiano', 'store_id' => 2],
            ],
            $pairs
        );
    }

    public function testAScriptTagInMixedCaseIsReported(): void
    {
        self::assertCount(1, $this->read([1 => [InlineScriptFields::PATH_ABSOLUTE_FOOTER => '<SCRIPT>a()</SCRIPT>']]));
        self::assertCount(1, $this->read([1 => [InlineScriptFields::PATH_ABSOLUTE_FOOTER => '<Script>a()</Script>']]));
    }

    #[DataProvider('markupWithoutScript')]
    public function testMarkupWithoutAScriptIsNotReported(?string $value): void
    {
        self::assertSame([], $this->read([1 => [InlineScriptFields::PATH_HEAD_INCLUDES => $value]]));
    }

    /**
     * @return array<string, array{0: string|null}>
     */
    public static function markupWithoutScript(): array
    {
        return [
            'no value' => [null],
            'empty value' => [''],
            'stylesheet link' => ['<link rel="stylesheet" href="https://a.example/script.css">'],
            'plain text' => ['Scripts are described in the script manual'],
        ];
    }

    public function testAReadFailureReportsNothingAndIsLogged(): void
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willThrowException(new \RuntimeException('no configuration'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('no configuration'));

        $fields = new InlineScriptFields($scopeConfig, $this->storeManager(), $logger);

        self::assertSame([], $fields->getPairs());
    }

    /**
     * @param array<int, array<string, string|null>> $values store id => path => effective value
     * @return list<array{path: string, store: string, store_id: int}>
     */
    private function read(array $values): array
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn(string $path, string $scope, int $storeId): ?string => $scope === ScopeInterface::SCOPE_STORE
                ? $values[$storeId][$path] ?? null
                : null
        );
        $fields = new InlineScriptFields(
            $scopeConfig,
            $this->storeManager(),
            $this->createStub(LoggerInterface::class)
        );

        return $fields->getPairs();
    }

    private function storeManager(): StoreManagerInterface
    {
        $stores = [];
        foreach ([1 => 'Default', 2 => 'Italiano'] as $id => $name) {
            $store = $this->createStub(Store::class);
            $store->method('getId')->willReturn((string)$id);
            $store->method('getName')->willReturn($name);
            $stores[$id] = $store;
        }
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStores')->willReturn($stores);

        return $storeManager;
    }
}
