<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\PageCache;

use Magento\Framework\App\PageCache\Kernel;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\PageCache\KernelPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The built-in page cache stores an answer only after its vary is normalized.
 */
class KernelPluginTest extends TestCase
{
    public function testTheRememberedValuesAreNormalizedBeforeTheAnswerIsStored(): void
    {
        $remembered = $this->createMock(RememberedToolbar::class);
        $remembered->expects(self::once())->method('normalize');

        $result = (new KernelPlugin($remembered, $this->createStub(LoggerInterface::class)))
            ->beforeProcess($this->createStub(Kernel::class), $this->createStub(HttpResponse::class));

        self::assertNull($result, 'the arguments are left as they are');
    }

    public function testAFailureIsLoggedAndTheAnswerIsStillStored(): void
    {
        $remembered = $this->createStub(RememberedToolbar::class);
        $remembered->method('normalize')->willThrowException(new \RuntimeException('context broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('context broken'));

        self::assertNull((new KernelPlugin($remembered, $logger))
            ->beforeProcess($this->createStub(Kernel::class), $this->createStub(HttpResponse::class)));
    }
}
