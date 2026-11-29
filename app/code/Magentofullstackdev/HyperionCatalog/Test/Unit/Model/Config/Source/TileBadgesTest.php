<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Model\Config\Source;

use Magentofullstackdev\HyperionCatalog\Model\Config\Source\TileBadges;
use PHPUnit\Framework\TestCase;

/**
 * The badge options of the admin multiselect are the kinds the tile badges
 * view model reads, as strings, in the order the tile shows them.
 */
class TileBadgesTest extends TestCase
{
    public function testTheOptionsAreTheBadgeKindsAsStrings(): void
    {
        $options = (new TileBadges())->toOptionArray();

        self::assertSame(['new', 'sale', 'low_stock'], array_column($options, 'value'));
        self::assertSame(['New', 'On sale', 'Low stock'], array_map(
            static fn (array $option): string => (string) $option['label'],
            $options
        ));
    }
}
