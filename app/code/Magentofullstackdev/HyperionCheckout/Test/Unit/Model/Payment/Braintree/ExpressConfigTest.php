<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment\Braintree;

use Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A store is reachable by the gateway's servers only on HTTPS under a
 * public name or address.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree\ExpressConfig
 */
class ExpressConfigTest extends TestCase
{
    /**
     * @return array<string, array{0: string, 1: bool}>
     */
    public static function urlProvider(): array
    {
        return [
            'public name' => ['https://shop.example.com/', true],
            'public name with a port' => ['https://shop.example.com:8443/it/', true],
            'public address' => ['https://8.8.8.8/', true],
            'plain HTTP' => ['http://shop.example.com/', false],
            'local' => ['https://shop.local/', false],
            'test' => ['https://magento.test/', false],
            'localhost' => ['https://localhost/', false],
            'a name under localhost' => ['https://shop.localhost/', false],
            'internal' => ['https://shop.corp.internal/', false],
            'home network' => ['https://nas.home.arpa/', false],
            'no dot' => ['https://shop/', false],
            'private address' => ['https://10.10.0.4/', false],
            'private range' => ['https://172.16.0.1/', false],
            'loopback' => ['https://127.0.0.1/', false],
            'IPv6 loopback' => ['https://[::1]/', false],
            'IPv6 unique local' => ['https://[fd00::1]/', false],
            'not a URL' => ['shop', false],
        ];
    }

    #[DataProvider('urlProvider')]
    public function testOnlyAnHttpsStoreUnderAPublicHostIsPublic(string $url, bool $public): void
    {
        self::assertSame($public, ExpressConfig::isPublicUrl($url));
    }
}
