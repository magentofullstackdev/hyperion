<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Test\Unit\Model;

use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheet;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetCleanup;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetUnlinker;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class MediaStylesheetCleanupTest extends TestCase
{
    public function testTheLinkIsRemovedBeforeTheFileIsGivenBack(): void
    {
        $calls = [];
        $stylesheet = $this->createMock(MediaStylesheet::class);
        $stylesheet->method('isSampleFile')->willReturn(true);
        $stylesheet->expects(self::once())->method('neutralize')->with(false)
            ->willReturnCallback(function () use (&$calls): bool {
                $calls[] = 'neutralize';
                return true;
            });
        $unlinker = $this->createMock(MediaStylesheetUnlinker::class);
        $unlinker->expects(self::once())->method('unlink')->willReturnCallback(function () use (&$calls): int {
            $calls[] = 'unlink';
            return 2;
        });
        $unlinker->method('isLinkedAnywhere')->willReturn(false);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(2))->method('info');
        $logger->expects(self::never())->method('error');

        (new MediaStylesheetCleanup($stylesheet, $unlinker, $logger))->run();

        self::assertSame(['unlink', 'neutralize'], $calls);
    }

    public function testTheFileStaysWhileAStoreViewOnAnotherThemeStillLinksIt(): void
    {
        $stylesheet = $this->createMock(MediaStylesheet::class);
        $stylesheet->method('isSampleFile')->willReturn(true);
        $stylesheet->expects(self::once())->method('neutralize')->with(true)->willReturn(false);
        $unlinker = $this->createStub(MediaStylesheetUnlinker::class);
        $unlinker->method('unlink')->willReturn(0);
        $unlinker->method('isLinkedAnywhere')->willReturn(true);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::never())->method('info');

        (new MediaStylesheetCleanup($stylesheet, $unlinker, $logger))->run();
    }

    public function testAStylesheetOfTheMerchantAndItsLinksAreLeftAlone(): void
    {
        $stylesheet = $this->createMock(MediaStylesheet::class);
        $stylesheet->method('isSampleFile')->willReturn(false);
        $stylesheet->expects(self::never())->method('neutralize');
        $unlinker = $this->createMock(MediaStylesheetUnlinker::class);
        $unlinker->expects(self::never())->method('unlink');
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('info')->with(self::stringContains('left as they are'));

        (new MediaStylesheetCleanup($stylesheet, $unlinker, $logger))->run();
    }

    public function testAFailureIsLoggedAndDoesNotStopTheSetup(): void
    {
        $stylesheet = $this->createStub(MediaStylesheet::class);
        $stylesheet->method('isSampleFile')->willReturn(true);
        $unlinker = $this->createStub(MediaStylesheetUnlinker::class);
        $unlinker->method('unlink')->willThrowException(new \RuntimeException('no table'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('no table'));

        (new MediaStylesheetCleanup($stylesheet, $unlinker, $logger))->run();
    }
}
