<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Config;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magentofullstackdev\HyperionCore\Model\Security\ClientAddress;
use Magentofullstackdev\HyperionCore\Model\Security\RateLimiter;
use Magentofullstackdev\HyperionCore\Model\Security\TooManyRequests;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\RateLimitPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The points endpoint of the kit has a request budget of its own: the route
 * and the group registered in etc/frontend/di.xml and the default limit of
 * etc/config.xml, run through the limiter of HyperionCore.
 */
class PointsRateLimitTest extends TestCase
{
    private const ETC = __DIR__ . '/../../../etc';
    /** Route id, controller and action of Controller\Kit\Points. */
    private const ACTION = 'hyperionsample_kit_points';

    public function testAClientThatSpentItsBudgetIsRefused(): void
    {
        $routes = $this->diItems(RateLimitPlugin::class, 'routes');
        self::assertArrayHasKey(self::ACTION, $routes, 'The endpoint is mapped to no rate limit group');
        $groups = $this->diItems(RateLimiter::class, 'groups');
        self::assertArrayHasKey($routes[self::ACTION], $groups, 'The group has no configuration path');
        $limit = $this->defaultValue($groups[$routes[self::ACTION]]);
        self::assertGreaterThan(0, $limit, 'The configuration path has no default');

        $refusal = $this->createStub(Raw::class);
        $plugin = $this->plugin($routes, $groups, $limit, $refusal);
        $action = $this->createStub(ActionInterface::class);
        for ($request = 1; $request <= $limit; $request++) {
            self::assertSame('points', $plugin->aroundExecute($action, static fn (): string => 'points'));
        }
        self::assertSame($refusal, $plugin->aroundExecute($action, static fn (): string => 'points'));
    }

    /**
     * @param array<string, string> $routes
     * @param array<string, string> $groups
     */
    private function plugin(array $routes, array $groups, int $limit, Raw $refusal): RateLimitPlugin
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturn(true);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $path === $groups[$routes[self::ACTION]] ? (string) $limit : null
        );
        // One counter whatever the key: the ten second slice of the key must not turn during the test.
        $count = false;
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturnCallback(static function () use (&$count) {
            return $count;
        });
        $cache->method('save')->willReturnCallback(static function (string $value) use (&$count): bool {
            $count = $value;
            return true;
        });
        $client = $this->createStub(ClientAddress::class);
        $client->method('get')->willReturn('203.0.113.7');
        $request = $this->createStub(HttpRequest::class);
        $request->method('getFullActionName')->willReturn(self::ACTION);
        $tooMany = $this->createStub(TooManyRequests::class);
        $tooMany->method('create')->willReturn($refusal);

        return new RateLimitPlugin(
            new RateLimiter($cache, $scopeConfig, $client, $groups),
            $tooMany,
            $request,
            $this->createStub(LoggerInterface::class),
            $routes
        );
    }

    /**
     * The items of an array argument in etc/frontend/di.xml.
     *
     * @return array<string, string>
     */
    private function diItems(string $type, string $argument): array
    {
        $items = [];
        $query = '//type[@name="' . $type . '"]/arguments/argument[@name="' . $argument . '"]/item';
        foreach ($this->xml('frontend/di.xml')->xpath($query) ?: [] as $item) {
            $items[(string) $item['name']] = trim((string) $item);
        }
        return $items;
    }

    private function defaultValue(string $path): int
    {
        $nodes = $this->xml('config.xml')->xpath('/config/default/' . $path) ?: [];
        return isset($nodes[0]) ? (int) $nodes[0] : 0;
    }

    private function xml(string $file): \SimpleXMLElement
    {
        $xml = simplexml_load_file(self::ETC . '/' . $file);
        self::assertInstanceOf(\SimpleXMLElement::class, $xml);
        return $xml;
    }
}
