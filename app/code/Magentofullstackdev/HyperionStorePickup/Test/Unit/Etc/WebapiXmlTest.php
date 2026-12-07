<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Etc;

use Magento\Framework\Config\Dom;
use Magento\InventoryInStorePickupApi\Api\GetPickupLocationsInterface;
use PHPUnit\Framework\TestCase;

/**
 * The module's etc/webapi.xml declares the POST route of core's pickup location
 * search, the one the checkout calls: identical to core's own declaration, so
 * the two merge where core has the route and the route exists where it does not.
 */
class WebapiXmlTest extends TestCase
{
    private const URL = '/V1/inventory/in-store-pickup/pickup-locations/';

    /**
     * The file next to this test, not the one of the installed package.
     *
     * @return string
     */
    private static function path(): string
    {
        return dirname(__DIR__, 3) . '/etc/webapi.xml';
    }

    /**
     * @return \DOMDocument
     */
    private function load(): \DOMDocument
    {
        $path = self::path();
        self::assertFileExists($path, 'The module must declare the pickup location search route.');
        $dom = new \DOMDocument();
        self::assertTrue($dom->load($path), 'etc/webapi.xml must be well formed XML.');
        return $dom;
    }

    public function testTheFileDeclaresTheSearchRouteForPost(): void
    {
        $routes = $this->load()->getElementsByTagName('route');
        self::assertSame(1, $routes->length);

        $route = $routes->item(0);
        self::assertInstanceOf(\DOMElement::class, $route);
        self::assertSame(self::URL, $route->getAttribute('url'));
        self::assertSame('POST', $route->getAttribute('method'));

        $services = $route->getElementsByTagName('service');
        self::assertSame(1, $services->length);
        $service = $services->item(0);
        self::assertInstanceOf(\DOMElement::class, $service);
        self::assertSame(GetPickupLocationsInterface::class, $service->getAttribute('class'));
        self::assertSame('execute', $service->getAttribute('method'));

        $resources = $route->getElementsByTagName('resource');
        self::assertSame(1, $resources->length);
        $resource = $resources->item(0);
        self::assertInstanceOf(\DOMElement::class, $resource);
        self::assertSame('anonymous', $resource->getAttribute('ref'));
    }

    public function testTheFileIsValidAgainstTheWebapiSchema(): void
    {
        // Core's validation: the schema redefines webapi_base.xsd through a URN,
        // which only the URN entity loader it installs can resolve.
        $errors = Dom::validateDomDocument($this->load(), 'urn:magento:module:Magento_Webapi:etc/webapi.xsd');
        self::assertSame([], array_map('strval', $errors));
    }
}
