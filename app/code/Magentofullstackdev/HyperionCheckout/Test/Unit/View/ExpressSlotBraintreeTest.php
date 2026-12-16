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
use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\GooglePayExpressButton;
use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\PaypalExpressButton;
use Magentofullstackdev\HyperionCheckout\Model\Payment\ExpressButtonPool;
use Magentofullstackdev\HyperionCheckout\Model\Payment\LogOnce;
use Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment\Braintree\ExpressButtonsTestCase;
use Magentofullstackdev\HyperionCheckout\ViewModel\ExpressButtons;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use Psr\Log\LoggerInterface;

/**
 * The top of the checkout with the Braintree entries exactly as the module
 * declares them: nothing at all while no Braintree button is configured, the
 * height of the configured buttons otherwise.
 *
 * @coversNothing
 */
class ExpressSlotBraintreeTest extends ExpressButtonsTestCase
{
    private const TEMPLATE = __DIR__ . '/../../../view/frontend/templates/express/slot.phtml';
    private const DI = __DIR__ . '/../../../etc/frontend/di.xml';
    private const ENTRIES = ['braintree_paypal_express', 'braintree_googlepay_express'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->settings += [
            'payment/braintree_paypal/active' => '0',
            'payment/braintree_paypal/display_on_shopping_cart' => '1',
            'payment/braintree_googlepay/active' => '0',
        ];
    }

    public function testTheEntriesAreDeclaredForEveryPlacementWithTheirBuiltinElement(): void
    {
        $entries = $this->entries();

        self::assertSame(self::ENTRIES, array_keys($entries));
        foreach ($entries as $name => $entry) {
            self::assertSame(ExpressButtonPool::PLACEMENTS, array_values($entry['placements']), $name);
            self::assertTrue($entry['internal'], $name);
            self::assertSame($entry['tag'], $entry['builtin'], $name);
            self::assertContains($entry['builtin'], EntryRules::BUILTINS[EntryRules::POOL_EXPRESS], $name);
        }
    }

    public function testTheTopOfTheCheckoutPrintsNothingWhileNoBraintreeButtonIsConfigured(): void
    {
        $this->settings['payment/braintree_paypal/active'] = '1';
        $this->settings['payment/braintree_googlepay/active'] = '1';
        // Both methods active, neither shown at the top of the checkout.
        self::assertSame('', $this->render('checkout-top'));
    }

    public function testTheTopOfTheCheckoutPrintsNothingWithoutTheGateway(): void
    {
        $this->settings['payment/braintree_paypal/active'] = '1';
        $this->settings['payment/braintree_paypal/button_location_checkout_type_paypal_show'] = '1';
        $this->disabledModules = ['PayPal_Braintree'];

        self::assertSame('', $this->render('checkout-top'));
    }

    public function testTheTopOfTheCheckoutReservesTheHeightOfTheConfiguredButtons(): void
    {
        $this->settings['payment/braintree_googlepay/active'] = '1';
        $this->settings['payment/braintree_googlepay/display_on_shipping'] = '1';
        $html = $this->render('checkout-top');

        self::assertStringContainsString('style="min-height: 45px"', $html);
        preg_match_all('/data-hyperion-express-button="([a-z_]+)"/', $html, $ids);
        self::assertSame(['braintree_googlepay_express'], $ids[1]);

        $this->settings['payment/braintree_paypal/active'] = '1';
        $this->settings['payment/braintree_paypal/button_location_checkout_type_paypal_show'] = '1';
        $this->settings['payment/braintree_paypal_paylater/active'] = '1';
        $this->settings['payment/braintree_paypal/button_location_checkout_type_paylater_show'] = '1';
        $html = $this->render('checkout-top');

        // PayPal and Pay Later (45 + 8 + 45), the express slot gap, then Google Pay.
        self::assertStringContainsString('style="min-height: ' . (98 + 8 + 45) . 'px"', $html);
        preg_match_all('/data-hyperion-express-button="([a-z_]+)"/', $html, $ids);
        self::assertSame(self::ENTRIES, $ids[1]);
        self::assertStringContainsString('style="min-height: 98px"', $html);
    }

    /**
     * The two entries of `etc/frontend/di.xml`, as the object manager reads them.
     *
     * @return array<string, array<string, mixed>>
     */
    private function entries(): array
    {
        $dom = new \DOMDocument();
        // phpcs:ignore Magento2.Functions.DiscouragedFunction
        self::assertTrue($dom->loadXML((string) file_get_contents(self::DI)));
        $xpath = new \DOMXPath($dom);
        $entries = [];
        foreach (self::ENTRIES as $name) {
            $node = $xpath->query(
                '//type[@name="' . ExpressButtonPool::class . '"]//argument[@name="buttons"]/item[@name="' . $name . '"]'
            )->item(0);
            self::assertInstanceOf(\DOMElement::class, $node, $name);
            $entries[$name] = $this->value($node);
        }
        return $entries;
    }

    /**
     * @param \DOMElement $node
     * @return mixed
     */
    private function value(\DOMElement $node): mixed
    {
        $type = $node->getAttributeNS('http://www.w3.org/2001/XMLSchema-instance', 'type');
        if ($type === 'array') {
            $items = [];
            foreach ($node->childNodes as $child) {
                if ($child instanceof \DOMElement && $child->tagName === 'item') {
                    $items[$child->getAttribute('name')] = $this->value($child);
                }
            }
            return $items;
        }
        $text = trim($node->textContent);
        return match ($type) {
            'boolean' => $text === 'true',
            'number' => (int) $text,
            default => $text,
        };
    }

    /**
     * @param string $placement
     * @return string
     */
    private function render(string $placement): string
    {
        $block = $this->createStub(Template::class);
        $block->method('getData')->willReturnCallback(
            static fn (string $key = ''): mixed => ['placement' => $placement, 'start_hidden' => false][$key] ?? null
        );
        $block->method('getBaseUrl')->willReturn('https://shop.example.com/');

        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([
            [ExpressButtons::class, $this->expressButtons()],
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
     * The view model over a real pool holding the declared entries and the real providers.
     *
     * @return ExpressButtons
     */
    private function expressButtons(): ExpressButtons
    {
        $config = $this->expressConfig();
        $logger = $this->createStub(LoggerInterface::class);
        $providers = [
            PaypalExpressButton::class => new PaypalExpressButton($config, $logger),
            GooglePayExpressButton::class => new GooglePayExpressButton($config, $logger),
        ];
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturnCallback(
            static fn (string $class): object => $providers[$class] ?? throw new \LogicException($class)
        );

        $assets = $this->createStub(AssetRepository::class);
        $store = $this->createStub(Store::class);
        $store->method('isCurrentlySecure')->willReturn(true);
        $store->method('getBaseUrl')->willReturnCallback(
            static fn (string $type = UrlInterface::URL_TYPE_LINK): string => $type === UrlInterface::URL_TYPE_STATIC
                ? 'https://shop.example.com/static/'
                : 'https://shop.example.com/'
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturn(false);
        $log = new LogOnce($logger, $cache);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturn(null);
        $purchase = $this->createStub(Purchase::class);
        $purchase->method('canPurchase')->willReturn(true);

        return new ExpressButtons(
            new ExpressButtonPool(
                new EntryRules($objectManager, $assets, $storeManager, $log),
                $log,
                $objectManager,
                $scopeConfig,
                $this->entries()
            ),
            $purchase,
            new Json(),
            $logger
        );
    }
}
