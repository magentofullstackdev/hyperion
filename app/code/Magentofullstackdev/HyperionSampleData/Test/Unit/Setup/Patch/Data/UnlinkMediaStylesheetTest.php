<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Setup\Patch\Data;

use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetCleanup;
use Magentofullstackdev\HyperionSampleData\Setup\Patch\Data\UnlinkMediaStylesheet;
use PHPUnit\Framework\TestCase;

class UnlinkMediaStylesheetTest extends TestCase
{
    public function testThePatchRunsTheCleanupOnce(): void
    {
        $cleanup = $this->createMock(MediaStylesheetCleanup::class);
        $cleanup->expects(self::once())->method('run');

        $patch = new UnlinkMediaStylesheet($cleanup);

        self::assertSame($patch, $patch->apply());
        self::assertSame([], UnlinkMediaStylesheet::getDependencies());
        self::assertSame([], $patch->getAliases());
    }
}
