<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Test\Unit\Plugin;

use Magento\Framework\DataObject;
use Magento\InventoryInStorePickup\Model\SearchRequest\Area\SearchTerm\PostcodeParser;
use Magentofullstackdev\HyperionStorePickup\Plugin\SearchCountriesWithoutPostcodePattern;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionStorePickup\Plugin\SearchCountriesWithoutPostcodePattern
 */
class SearchCountriesWithoutPostcodePatternTest extends TestCase
{
    public function testATermInACountryWithoutAPatternIsNoPostcode(): void
    {
        $data = new DataObject(['country' => 'AE']);
        $this->plugin()->aroundExecute(
            $this->createStub(PostcodeParser::class),
            static fn () => throw new \InvalidArgumentException('Provided countryId does not exist.'),
            'Dubai:AE',
            $data
        );

        self::assertSame(['country' => 'AE', 'postcode' => ''], $data->getData());
    }

    public function testThePostcodeCoreFoundIsKept(): void
    {
        $data = new DataObject(['country' => 'US']);
        $this->plugin()->aroundExecute(
            $this->createStub(PostcodeParser::class),
            static fn (string $term, DataObject $target) => $target->setData('postcode', strtok($term, ':')),
            '10001:US',
            $data
        );

        self::assertSame(['country' => 'US', 'postcode' => '10001'], $data->getData());
    }

    public function testAnotherFailureIsNotHidden(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->plugin()->aroundExecute(
            $this->createStub(PostcodeParser::class),
            static fn () => throw new \RuntimeException('no connection'),
            'Dubai:AE',
            new DataObject(['country' => 'AE'])
        );
    }

    public function testTheShippedConfigurationPutsThePluginOnTheParserOfTheSearchRoute(): void
    {
        $di = simplexml_load_string((string) file_get_contents(dirname(__DIR__, 3) . '/etc/webapi_rest/di.xml'));
        self::assertNotFalse($di);
        $plugins = $di->xpath('type[@name="' . PostcodeParser::class . '"]/plugin/@type') ?: [];

        self::assertSame([SearchCountriesWithoutPostcodePattern::class], array_map('strval', $plugins));
    }

    private function plugin(): SearchCountriesWithoutPostcodePattern
    {
        return new SearchCountriesWithoutPostcodePattern($this->createStub(LoggerInterface::class));
    }
}
