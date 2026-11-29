<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Breadcrumb;

use Magentofullstackdev\HyperionCore\Model\Breadcrumb\TrailCategories;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCore\Model\Breadcrumb\TrailCategories
 */
class TrailCategoriesTest extends TestCase
{
    public function testTheTrailKeepsDistinctPositiveIdsInOrder(): void
    {
        $trail = new TrailCategories();
        $trail->set([20, '21', 0, 20, -3, 23]);

        self::assertSame([20, 21, 23], $trail->get());
    }

    public function testASecondTrailReplacesTheFirst(): void
    {
        $trail = new TrailCategories();
        $trail->set([3, 4]);
        $trail->set([20]);

        self::assertSame([20], $trail->get());
    }

    public function testResetStateEmptiesTheTrail(): void
    {
        $trail = new TrailCategories();
        $trail->set([3, 4]);
        $trail->_resetState();

        self::assertSame([], $trail->get());
    }
}
