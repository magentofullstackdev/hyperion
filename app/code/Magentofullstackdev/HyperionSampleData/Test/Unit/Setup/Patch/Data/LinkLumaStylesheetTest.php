<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Setup\Patch\Data;

use Magentofullstackdev\HyperionSampleData\Model\LumaStylesheetLinker;
use Magentofullstackdev\HyperionSampleData\Setup\Patch\Data\LinkLumaStylesheet;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class LinkLumaStylesheetTest extends TestCase
{
    public function testTheRowsWrittenAreLogged(): void
    {
        $linker = $this->createStub(LumaStylesheetLinker::class);
        $linker->method('link')->willReturn(2);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('info')->with(self::stringContains('2 scope rows'));

        (new LinkLumaStylesheet($linker, $logger))->apply();
    }

    public function testAFailureIsLoggedAndDoesNotStopTheSetup(): void
    {
        $linker = $this->createStub(LumaStylesheetLinker::class);
        $linker->method('link')->willThrowException(new \RuntimeException('no table'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $patch = new LinkLumaStylesheet($linker, $logger);

        self::assertSame($patch, $patch->apply());
    }
}
