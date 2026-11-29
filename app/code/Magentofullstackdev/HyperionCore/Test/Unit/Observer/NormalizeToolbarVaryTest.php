<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Observer;

use Magento\Framework\Event\Observer;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Magentofullstackdev\HyperionCore\Observer\NormalizeToolbarVary;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The answer is normalized right before it is sent; a failure never stops it.
 */
class NormalizeToolbarVaryTest extends TestCase
{
    public function testTheRememberedValuesAreNormalizedBeforeTheAnswerIsSent(): void
    {
        $remembered = $this->createMock(RememberedToolbar::class);
        $remembered->expects(self::once())->method('normalize');

        (new NormalizeToolbarVary($remembered, $this->createStub(LoggerInterface::class)))->execute(new Observer());
    }

    public function testAFailureIsLogged(): void
    {
        $remembered = $this->createStub(RememberedToolbar::class);
        $remembered->method('normalize')->willThrowException(new \RuntimeException('context broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('context broken'));

        (new NormalizeToolbarVary($remembered, $logger))->execute(new Observer());
    }
}
