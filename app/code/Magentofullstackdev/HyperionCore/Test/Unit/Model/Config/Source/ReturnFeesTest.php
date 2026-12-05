<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Config\Source;

use Magentofullstackdev\HyperionCore\Model\Config\Source\ReturnFees;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCore\Model\Config\Source\ReturnFees
 */
class ReturnFeesTest extends TestCase
{
    public function testTheListStartsWithTheEmptyChoiceAndEveryOptionHasAValueKey(): void
    {
        $options = (new ReturnFees())->toOptionArray();

        self::assertSame(['', 'free', 'customer'], array_column($options, 'value'));
        foreach ($options as $option) {
            self::assertArrayHasKey('value', $option);
            self::assertNotSame('', (string) $option['label']);
        }
    }
}
