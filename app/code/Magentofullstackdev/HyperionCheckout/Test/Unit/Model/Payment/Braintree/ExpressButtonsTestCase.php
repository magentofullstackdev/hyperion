<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment\Braintree;

use Magento\Catalog\Model\Product;
use Magento\Customer\Model\Context as CustomerContext;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Locale\ResolverInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\Pricing\Amount\AmountInterface;
use Magento\Framework\Pricing\Price\PriceInterface;
use Magento\Framework\Pricing\PriceInfo\Base as PriceInfo;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig;
use PHPUnit\Framework\TestCase;

/**
 * Shared configuration of the Braintree express button tests: a store
 * view whose settings are an array, read only through the scope config.
 */
abstract class ExpressButtonsTestCase extends TestCase
{
    /** Credentials that must never reach the options. */
    protected const SECRETS = ['sandbox-merchant-7788', 'sandbox-public-key', 'sandbox-private-key'];

    /** @var array<string, mixed> */
    protected array $settings = [];

    /** @var string[] */
    protected array $disabledModules = [];

    protected bool $signedIn = false;

    protected string $baseUrl = 'https://shop.example.com/';

    /** @var string[] configuration paths the providers read */
    protected array $read = [];

    /** Each test product gets its own id: the providers keep the answer per product. */
    private int $productId = 0;

    protected function setUp(): void
    {
        $this->settings = [
            'payment/braintree/environment' => 'sandbox',
            'payment/braintree/sandbox_merchant_id' => self::SECRETS[0],
            'payment/braintree/sandbox_public_key' => self::SECRETS[1],
            'payment/braintree/sandbox_private_key' => self::SECRETS[2],
            'paypal/general/merchant_country' => 'US',
            'general/country/default' => 'IT',
            'general/store_information/name' => 'Luma Store',
            'checkout/options/guest_checkout' => '1',
            'tax/calculation/price_includes_tax' => '0',
        ];
        $this->disabledModules = [];
        $this->signedIn = false;
        $this->baseUrl = 'https://shop.example.com/';
        $this->read = [];
    }

    /**
     * @return ExpressConfig
     */
    protected function expressConfig(): ExpressConfig
    {
        $modules = $this->createStub(ModuleManager::class);
        $modules->method('isEnabled')->willReturnCallback(
            fn (string $name): bool => !in_array($name, $this->disabledModules, true)
        );

        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(function (string $path) {
            $this->read[] = $path;
            return $this->settings[$path] ?? null;
        });
        $scopeConfig->method('isSetFlag')->willReturnCallback(function (string $path): bool {
            $this->read[] = $path;
            return !empty($this->settings[$path]);
        });

        $store = $this->createStub(Store::class);
        $store->method('getBaseCurrencyCode')->willReturn('USD');
        $store->method('getCode')->willReturn('default');
        $store->method('getBaseUrl')->willReturnCallback(fn (): string => $this->baseUrl);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        $url = $this->createStub(UrlInterface::class);
        $url->method('getUrl')->willReturnCallback(
            fn (string $route): string => 'https://shop.example.com/' . $route . '/'
        );
        $url->method('getBaseUrl')->willReturn('https://shop.example.com/');

        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getValue')->willReturnCallback(
            fn (string $name) => $name === CustomerContext::CONTEXT_AUTH ? $this->signedIn : null
        );

        $locale = $this->createStub(ResolverInterface::class);
        $locale->method('getLocale')->willReturn('en_US');

        return new ExpressConfig($modules, $scopeConfig, $storeManager, $url, $httpContext, $locale);
    }

    /**
     * A simple product of the given kind.
     *
     * @param bool $saleable
     * @param float $price
     * @param bool $virtual
     * @return Product
     */
    protected function product(bool $saleable = true, float $price = 42.0, bool $virtual = false): Product
    {
        $amount = $this->createStub(AmountInterface::class);
        $amount->method('getValue')->willReturn($price);
        $final = $this->createStub(PriceInterface::class);
        $final->method('getAmount')->willReturn($amount);
        $priceInfo = $this->createStub(PriceInfo::class);
        $priceInfo->method('getPrice')->willReturn($final);

        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn(++$this->productId);
        $product->method('getTypeId')->willReturn($virtual ? 'virtual' : 'simple');
        $product->method('isSaleable')->willReturn($saleable);
        $product->method('isVirtual')->willReturn($virtual);
        $product->method('getPriceInfo')->willReturn($priceInfo);
        return $product;
    }

    /**
     * Every key of an options tree, nested ones included.
     *
     * @param array<mixed> $options
     * @return string[]
     */
    protected static function keysOf(array $options): array
    {
        $keys = [];
        foreach ($options as $key => $value) {
            $keys[] = (string) $key;
            if (is_array($value)) {
                $keys = array_merge($keys, self::keysOf($value));
            }
        }
        return $keys;
    }

    /**
     * The options carry no client token, nonce, session or customer value and no credential.
     *
     * @param array<string, mixed> $options
     * @return void
     */
    protected function assertNothingPrivate(array $options): void
    {
        self::assertNotSame([], $options);
        foreach (self::keysOf($options) as $key) {
            self::assertDoesNotMatchRegularExpression(
                '/token|nonce|session|customer|email|street|quote|cart_?id|telephone|key/i',
                $key,
                $key
            );
        }
        $json = (string) json_encode($options);
        foreach (self::SECRETS as $secret) {
            self::assertStringNotContainsString($secret, $json);
        }
        foreach ($this->read as $path) {
            self::assertStringNotContainsString('token', $path);
        }
    }
}
