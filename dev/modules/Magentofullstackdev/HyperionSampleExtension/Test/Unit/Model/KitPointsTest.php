<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Model;

use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;
use PHPUnit\Framework\TestCase;

class KitPointsTest extends TestCase
{
    private const IDS = ['HK-101', 'HK-102', 'HK-103', 'HK-104', 'HK-105'];

    public function testAnswersTheFivePointsInTheEndpointShape(): void
    {
        $answer = (new KitPoints())->search('');

        self::assertSame(5, $answer['total']);
        self::assertSame(self::IDS, array_column($answer['points'], 'id'));
        foreach ($answer['points'] as $point) {
            self::assertIsString($point['name']);
            self::assertIsArray($point['address']['street']);
            self::assertNotSame([], $point['address']['street']);
            self::assertSame('Austin', $point['address']['city']);
            self::assertSame('US', $point['address']['country_id']);
            self::assertSame('Texas', $point['address']['region']);
            self::assertSame(57, $point['address']['region_id']);
            self::assertIsFloat($point['lat']);
            self::assertIsFloat($point['lng']);
            self::assertIsBool($point['available']);
        }
    }

    public function testOnePointCannotBeChosen(): void
    {
        $points = new KitPoints();
        $unavailable = array_values(array_filter(
            $points->search('')['points'],
            static fn (array $point): bool => $point['available'] === false
        ));

        self::assertSame(['HK-103'], array_column($unavailable, 'id'));
        self::assertSame('This locker is full.', $unavailable[0]['unavailable_note']);
        self::assertFalse($points->isSelectable('HK-103'));
        self::assertTrue($points->isSelectable('HK-101'));
        self::assertFalse($points->isSelectable('HK-999'));
        self::assertFalse($points->isSelectable(''));
    }

    public function testOnePointHasStructuredOpeningHours(): void
    {
        $point = (new KitPoints())->get('HK-102');

        self::assertNotNull($point);
        self::assertCount(7, $point['opening_hours']);
        self::assertSame(['day' => 1, 'open' => '09:00', 'close' => '18:00'], $point['opening_hours'][0]);
        self::assertSame(['day' => 7, 'closed' => true], $point['opening_hours'][6]);
    }

    public function testOnePointNameIsMarkupKeptAsWritten(): void
    {
        $point = (new KitPoints())->get('HK-104');

        self::assertNotNull($point);
        self::assertSame(KitPoints::HOSTILE_NAME, $point['name']);
        self::assertStringContainsString('<img src="x" onerror="window.__sampleHostilePoint=1">', $point['name']);
    }

    /**
     * The kit copies a chosen point's name and address into the shipping
     * address, which the web API refuses when a string holds a script
     * element: every string of every point must pass that check, or the
     * point could be chosen and never saved.
     */
    public function testEveryPointPassesTheWebApiValueCheck(): void
    {
        foreach ((new KitPoints())->search('')['points'] as $point) {
            array_walk_recursive($point, static function ($value) use ($point): void {
                if (is_string($value)) {
                    self::assertTrue(self::passesWebApiValueCheck($value), $point['id'] . ': ' . $value);
                }
            });
        }
        self::assertTrue(self::passesWebApiValueCheck(KitPoints::HOSTILE_NAME));
        self::assertFalse(self::passesWebApiValueCheck('<script>window.x=1</script>'));
    }

    /**
     * The expression of `Magento\Framework\Webapi\ServiceInputProcessor::validateParamsValue()`,
     * applied to every string a web API request sets on a data object
     * ("%field_name" does not contains valid value).
     *
     * @param string $value
     * @return bool
     */
    private static function passesWebApiValueCheck(string $value): bool
    {
        return preg_match('/<script\b[^>]*>(.*?)<\/script>/is', $value) === 0;
    }

    /**
     * @return array<string, array{string, string[]}>
     */
    public static function searches(): array
    {
        return [
            'a street word' => ['lamar', ['HK-102']],
            'a postcode' => ['78704', ['HK-103', 'HK-104', 'HK-105']],
            'the city' => ['Austin', self::IDS],
            'a postcode no point has' => ['49628', self::IDS],
            'a term of the hostile name' => ['riverside', ['HK-104']],
        ];
    }

    /**
     * @param string $query
     * @param string[] $ids
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('searches')]
    public function testSearchesByTermAndFallsBackToEveryPoint(string $query, array $ids): void
    {
        $answer = (new KitPoints())->search($query);

        self::assertSame($ids, array_column($answer['points'], 'id'));
        self::assertSame(count($ids), $answer['total']);
    }

    public function testFiltersByTypeAndCountry(): void
    {
        $points = new KitPoints();

        self::assertSame(['HK-102', 'HK-105'], array_column($points->search('', 'US', 'shop')['points'], 'id'));
        self::assertSame(['HK-102', 'HK-105'], array_column($points->search('', 'us', 'shop')['points'], 'id'));
        self::assertSame(['points' => [], 'total' => 0], $points->search('Austin', 'IT'));
    }

    public function testCutsTheListAtTheLimitAndCountsEveryMatch(): void
    {
        $points = new KitPoints();

        $two = $points->search('', '', '', 2);
        self::assertSame(['HK-101', 'HK-102'], array_column($two['points'], 'id'));
        self::assertSame(5, $two['total']);
        self::assertCount(1, $points->search('', '', '', 0)['points']);
        self::assertCount(5, $points->search('', '', '', 500)['points']);
    }

    public function testStatePointUsesTheComponentKeys(): void
    {
        $points = new KitPoints();
        $point = $points->get('HK-102');
        self::assertNotNull($point);

        $state = $points->statePoint($point);

        self::assertSame('HK-102', $state['id']);
        self::assertSame($point['opening_hours'], $state['openingHours']);
        self::assertArrayNotHasKey('opening_hours', $state);
        self::assertSame(['1000 N Lamar Blvd'], $state['address']['street']);

        $full = $points->get('HK-103');
        self::assertNotNull($full);
        self::assertSame('This locker is full.', $points->statePoint($full)['unavailableNote']);
    }

    public function testSummaryLinesFollowTheKitsAddressLine(): void
    {
        $points = new KitPoints();
        $point = $points->get('HK-101');
        self::assertNotNull($point);

        self::assertSame(
            ['Congress Avenue Parcel Locker', '200 Congress Ave, 78701 Austin'],
            $points->summaryLines($point)
        );
    }

    public function testUnknownIdIsNull(): void
    {
        self::assertNull((new KitPoints())->get('HL-001'));
    }
}
