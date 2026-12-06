<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Observer\Gtm;

use Magento\Framework\DataObject;
use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Magentofullstackdev\HyperionCore\Observer\Gtm\AppendPendingEvents;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The header state answer carries the analytics events queued by redirect answers.
 *
 * @covers \Magentofullstackdev\HyperionCore\Observer\Gtm\AppendPendingEvents
 */
class AppendPendingEventsTest extends TestCase
{
    private const RECORDS = [
        ['name' => 'login', 'payload' => ['method' => 'email']],
        ['name' => 'add_to_cart', 'payload' => ['value' => 3.0]],
    ];

    public function testQueuedEventsAreAppendedToTheTransport(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('pull')->willReturn(self::RECORDS);
        $records = $this->createMock(EventRecord::class);
        $records->expects(self::once())->method('renderOutOfBand')->with(self::RECORDS)
            ->willReturn('<div id="hyperion-gtag-events" hx-swap-oob="beforeend">records</div>');
        $transport = new DataObject(['additional_html' => '<div id="other"></div>']);

        $this->observer($pending, $records)->execute($this->event($transport));

        self::assertSame(
            '<div id="other"></div><div id="hyperion-gtag-events" hx-swap-oob="beforeend">records</div>',
            $transport->getData('additional_html')
        );
    }

    public function testAnEmptyQueueLeavesTheTransportAlone(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('pull')->willReturn([]);
        $records = $this->createMock(EventRecord::class);
        $records->expects(self::never())->method('renderOutOfBand');
        $transport = new DataObject(['additional_html' => '']);

        $this->observer($pending, $records)->execute($this->event($transport));

        self::assertSame('', $transport->getData('additional_html'));
    }

    public function testWhileNoGoogleTagRunsTheQueueIsEmptiedWithoutMarkup(): void
    {
        $pending = $this->createMock(PendingEvents::class);
        $pending->expects(self::once())->method('pull')->willReturn(self::RECORDS);
        $records = $this->createMock(EventRecord::class);
        $records->expects(self::never())->method('renderOutOfBand');
        $transport = new DataObject(['additional_html' => '']);

        $this->observer($pending, $records, null, false)->execute($this->event($transport));

        self::assertSame('', $transport->getData('additional_html'));
    }

    public function testAFailingQueueIsLoggedAndTheAnswerKeepsItsMarkup(): void
    {
        $pending = $this->createStub(PendingEvents::class);
        $pending->method('pull')->willThrowException(new \RuntimeException('session storage down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('session storage down'));
        $transport = new DataObject(['additional_html' => '<div id="other"></div>']);

        $this->observer($pending, $this->createStub(EventRecord::class), $logger)->execute($this->event($transport));

        self::assertSame('<div id="other"></div>', $transport->getData('additional_html'));
    }

    private function observer(
        PendingEvents $pending,
        EventRecord $records,
        ?LoggerInterface $logger = null,
        bool $enabled = true
    ): AppendPendingEvents {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn($enabled);

        return new AppendPendingEvents($pending, $records, $gtag, $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function event(DataObject $transport): Observer
    {
        return new Observer(['event' => new Event(['transport' => $transport, 'fragments' => []])]);
    }
}
