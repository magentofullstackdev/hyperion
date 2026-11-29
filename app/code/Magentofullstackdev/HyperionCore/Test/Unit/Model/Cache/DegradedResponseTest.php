<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Cache;

use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse
 */
class DegradedResponseTest extends TestCase
{
    public function testAMarkedRequestIsDegradedUntilTheStateIsReset(): void
    {
        $flag = new DegradedResponse();
        self::assertFalse($flag->isDegraded());

        $flag->mark();
        self::assertTrue($flag->isDegraded());

        $flag->_resetState();
        self::assertFalse($flag->isDegraded());
    }
}
