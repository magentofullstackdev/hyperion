<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Test\Unit\Plugin\Api;

use Magento\Framework\GraphQl\Exception\GraphQlAuthorizationException;
use Magentofullstackdev\HyperionCatalogMode\Model\ApiRestriction;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Api\AddProductsToCartPlugin;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Api\BraintreeExpressPlugin;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Api\CartItemSavePlugin;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Api\PaymentInformationPlugin;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Api\PlaceOrderPlugin;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Api\QuoteSubmitPlugin;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Api\AddProductsToCartPlugin
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Api\BraintreeExpressPlugin
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Api\CartItemSavePlugin
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Api\PaymentInformationPlugin
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Api\PlaceOrderPlugin
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Api\QuoteSubmitPlugin
 */
class QuoteGuardPluginsTest extends TestCase
{
    private const MODULE_ETC = __DIR__ . '/../../../../etc';

    /**
     * Plugin class, its method, the arguments the intercepted method passes after the subject.
     *
     * @return array<string, array{class-string, string, array<int, mixed>}>
     */
    public static function pluginProvider(): array
    {
        return [
            'cart item save' => [CartItemSavePlugin::class, 'beforeSave', [new \stdClass()]],
            'place order' => [PlaceOrderPlugin::class, 'beforePlaceOrder', ['5', null]],
            'payment and order' => [
                PaymentInformationPlugin::class,
                'beforeSavePaymentInformationAndPlaceOrder',
                ['masked', 'guest@example.com', new \stdClass(), null],
            ],
            'graphql cart add' => [AddProductsToCartPlugin::class, 'beforeExecute', ['masked', []]],
            'graphql reorder' => [AddProductsToCartPlugin::class, 'beforeExecute', ['000000001', '1']],
            'quote submit' => [QuoteSubmitPlugin::class, 'beforeSubmit', [new \stdClass(), []]],
            'PayPal one click cart and line items' => [
                BraintreeExpressPlugin::class,
                'beforeExecute',
                ['braintree_paypal', '[{"name":"product","value":"1"}]'],
            ],
        ];
    }

    /**
     * @param class-string $class
     * @param string $method
     * @param array<int, mixed> $arguments
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('pluginProvider')]
    public function testAnAllowedUserProceeds(string $class, string $method, array $arguments): void
    {
        $restriction = $this->createMock(ApiRestriction::class);
        $restriction->expects(self::once())->method('assertCanPurchase');

        (new $class($restriction))->$method(new \stdClass(), ...$arguments);
    }

    /**
     * @param class-string $class
     * @param string $method
     * @param array<int, mixed> $arguments
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('pluginProvider')]
    public function testARestrictedUserIsRefused(string $class, string $method, array $arguments): void
    {
        $restriction = $this->createMock(ApiRestriction::class);
        $restriction->expects(self::once())->method('assertCanPurchase')
            ->willThrowException(new GraphQlAuthorizationException(__('Please log in to purchase items.')));

        $this->expectException(GraphQlAuthorizationException::class);
        (new $class($restriction))->$method(new \stdClass(), ...$arguments);
    }

    /**
     * @return array<string, array{string, array<string, class-string>}>
     */
    public static function areaProvider(): array
    {
        $common = [
            'Magento\Quote\Api\CartItemRepositoryInterface' => CartItemSavePlugin::class,
            'Magento\Quote\Api\GuestCartItemRepositoryInterface' => CartItemSavePlugin::class,
            'Magento\Quote\Api\CartManagementInterface' => PlaceOrderPlugin::class,
            'Magento\Quote\Api\GuestCartManagementInterface' => PlaceOrderPlugin::class,
            'Magento\Checkout\Api\PaymentInformationManagementInterface' => PaymentInformationPlugin::class,
            'Magento\Checkout\Api\GuestPaymentInformationManagementInterface' => PaymentInformationPlugin::class,
            'Magento\Quote\Model\QuoteManagement' => QuoteSubmitPlugin::class,
        ];

        return [
            'REST' => ['webapi_rest', $common + [
                'PayPal\Braintree\Api\PayPalOneClickInterface' => BraintreeExpressPlugin::class,
                'PayPal\Braintree\Api\GetLineItemsAndAmountBreakDownInterface' => BraintreeExpressPlugin::class,
            ]],
            'GraphQL' => ['graphql', $common + [
                'Magento\Quote\Model\Cart\AddProductsToCart' => AddProductsToCartPlugin::class,
                'Magento\QuoteGraphQl\Model\Cart\AddProductsToCart' => AddProductsToCartPlugin::class,
                'Magento\Sales\Model\Reorder\Reorder' => AddProductsToCartPlugin::class,
            ]],
        ];
    }

    /**
     * @param string $area
     * @param array<string, class-string> $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('areaProvider')]
    public function testEachApiAreaWiresExactlyTheseTargets(string $area, array $expected): void
    {
        $wired = $this->pluginsOf(self::MODULE_ETC . '/' . $area . '/di.xml');
        ksort($expected);
        ksort($wired);

        self::assertSame($expected, $wired);
    }

    /**
     * A class inherits the plugins of its interface by name: `QuoteManagement` keeps the one of
     * `CartManagementInterface` only when its own has another name.
     */
    public function testTheSubmitPluginDoesNotReplaceThePlaceOrderPlugin(): void
    {
        foreach (['webapi_rest', 'graphql'] as $area) {
            $config = simplexml_load_file(self::MODULE_ETC . '/' . $area . '/di.xml');
            self::assertNotFalse($config, $area);
            $name = static fn (string $type): string
                => (string) ($config->xpath('/config/type[@name="' . $type . '"]/plugin/@name')[0] ?? '');

            self::assertNotSame('', $name('Magento\Quote\Model\QuoteManagement'), $area);
            self::assertNotSame(
                $name('Magento\Quote\Api\CartManagementInterface'),
                $name('Magento\Quote\Model\QuoteManagement'),
                $area
            );
        }
    }

    /**
     * The storefront keeps its route guard and its order observer: no API guard runs there.
     */
    public function testNoApiGuardIsDeclaredForTheStorefrontOrGlobally(): void
    {
        foreach (['/frontend/di.xml', '/di.xml'] as $file) {
            if (!is_file(self::MODULE_ETC . $file)) {
                continue;
            }
            foreach ($this->pluginsOf(self::MODULE_ETC . $file) as $plugin) {
                self::assertStringNotContainsString('\Plugin\Api\\', $plugin, $file);
            }
        }
    }

    /**
     * @param string $file
     * @return array<string, string> target type => plugin class
     */
    private function pluginsOf(string $file): array
    {
        $config = simplexml_load_file($file);
        self::assertNotFalse($config, $file);
        $types = $config->xpath('/config/type[plugin]');
        self::assertIsArray($types, $file);
        $plugins = [];
        foreach ($types as $type) {
            foreach ($type->plugin as $plugin) {
                $plugins[(string) $type['name']] = (string) $plugin['type'];
            }
        }

        return $plugins;
    }
}
