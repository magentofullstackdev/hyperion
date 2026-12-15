<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\View;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Escaper;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Asset\Repository as AssetRepository;
use Magento\Framework\View\Element\Template;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Payment\ExpressButtonPool;
use Magentofullstackdev\HyperionCheckout\Model\Payment\LogOnce;
use Magentofullstackdev\HyperionCheckout\ViewModel\ExpressButtons;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The express row at the top of the checkout prints nothing at all without
 * a button (the checkout markup stays as it is), and with buttons reserves
 * the height of the buttons its cap keeps.
 *
 * @coversNothing
 */
class ExpressSlotTemplateTest extends TestCase
{
    private const TEMPLATE = __DIR__ . '/../../../view/frontend/templates/express/slot.phtml';

    public function testTheTopOfTheCheckoutPrintsNothingWithoutAButton(): void
    {
        $onlyCart = ['a' => $this->item('vendor-a', 10, ['cart' => 'cart'])];

        self::assertSame('', $this->render('checkout-top', []));
        self::assertSame('', $this->render('checkout-top', $onlyCart));
    }

    public function testTheTopOfTheCheckoutPrintsNothingWhenItsCapIsZero(): void
    {
        self::assertSame('', $this->render('checkout-top', ['a' => $this->item('vendor-a', 10)], '0'));
    }

    public function testTheTopOfTheCheckoutReservesTheHeightOfOneButton(): void
    {
        $html = $this->render('checkout-top', ['a' => $this->item('vendor-a', 10)]);

        self::assertStringContainsString('placement="checkout-top"', $html);
        self::assertStringContainsString('style="min-height: 45px"', $html);
        self::assertSame(1, substr_count($html, 'data-hyperion-express-button='));
    }

    public function testTheCapKeepsTheFirstButtonsAndTheReservedHeightIsTheirSum(): void
    {
        $html = $this->render('checkout-top', [
            'd' => $this->item('vendor-d', 40),
            'a' => $this->item('vendor-a', 10),
            'c' => $this->item('vendor-c', 30, null, 104),
            'b' => $this->item('vendor-b', 20),
        ]);

        // The default cap of the top of the checkout is 3: a, b and c, 8px apart.
        self::assertStringContainsString('style="min-height: ' . (45 + 8 + 45 + 8 + 104) . 'px"', $html);
        preg_match_all('/data-hyperion-express-button="([a-z]+)"/', $html, $ids);
        self::assertSame(['a', 'b', 'c'], $ids[1]);
    }

    /**
     * @param array<string, string>|null $placements
     * @return array<string, mixed>
     */
    private function item(string $tag, int $sortOrder, ?array $placements = null, int $height = 45): array
    {
        return [
            'placements' => $placements ?? ['checkout-top' => 'checkout-top', 'cart' => 'cart'],
            'tag' => $tag,
            'module' => 'Vendor_Psp::js/express.js',
            'reserved_height' => $height,
            'sort_order' => $sortOrder,
        ];
    }

    /**
     * @param array<string, mixed> $buttons
     */
    private function render(string $placement, array $buttons, ?string $cap = null): string
    {
        $block = $this->createStub(Template::class);
        $block->method('getData')->willReturnCallback(
            static fn (string $key = ''): mixed => ['placement' => $placement, 'start_hidden' => false][$key] ?? null
        );
        $block->method('getBaseUrl')->willReturn('https://shop.test/');

        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([
            [ExpressButtons::class, $this->expressButtons($buttons, $cap)],
        ]);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);
        $escaper->method('escapeHtml')->willReturnCallback($escape);

        ob_start();
        try {
            (static function ($block, $escaper, $viewModels): void {
                include self::TEMPLATE;
            })($block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }
        return $html;
    }

    /**
     * The view model over a real pool, every button available, the visitor allowed to buy.
     *
     * @param array<string, mixed> $buttons
     */
    private function expressButtons(array $buttons, ?string $cap): ExpressButtons
    {
        $assets = $this->createStub(AssetRepository::class);
        $assets->method('getUrlWithParams')->willReturnCallback(
            static fn (string $id): string => 'https://shop.test/static/' . str_replace('::', '/', $id)
        );
        $store = $this->createStub(Store::class);
        $store->method('isCurrentlySecure')->willReturn(true);
        $store->method('getBaseUrl')->willReturnCallback(
            static fn (string $type): string => $type === UrlInterface::URL_TYPE_STATIC
                ? 'https://shop.test/static/'
                : 'https://shop.test/'
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturn(false);
        $log = new LogOnce($this->createStub(LoggerInterface::class), $cache);
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturn($cap);
        $purchase = $this->createStub(Purchase::class);
        $purchase->method('canPurchase')->willReturn(true);

        return new ExpressButtons(
            new ExpressButtonPool(
                new EntryRules($objectManager, $assets, $storeManager, $log),
                $log,
                $objectManager,
                $scopeConfig,
                $buttons
            ),
            $purchase,
            new Json(),
            $this->createStub(LoggerInterface::class)
        );
    }
}
