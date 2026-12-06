<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Gtm;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\Session\Storage;
use Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The session queue of analytics events whose answer was a redirect: order, cap, emptied by a
 * read, kept across the session id regeneration of a sign in, and never a failure of the action.
 *
 * The customer session double forwards to a real session storage of the `customer` namespace,
 * the object core binds to `$_SESSION` (`Storage::init()`).
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\Gtm\PendingEvents
 */
class PendingEventsTest extends TestCase
{
    /** @var array<string, mixed>|null */
    private ?array $sessionBackup = null;

    private Storage $storage;

    protected function setUp(): void
    {
        $this->sessionBackup = $_SESSION ?? null;
        $_SESSION = [];
        $this->storage = new Storage('customer');
        $this->storage->init($_SESSION);
    }

    protected function tearDown(): void
    {
        if ($this->sessionBackup === null) {
            unset($_SESSION);
        } else {
            $_SESSION = $this->sessionBackup;
        }
    }

    public function testNothingIsQueuedWhileNoGoogleTagRuns(): void
    {
        $session = $this->createMock(CustomerSession::class);
        $session->expects(self::never())->method('__call');
        $session->expects(self::never())->method('getData');

        (new PendingEvents($session, $this->gtag(false), $this->createStub(LoggerInterface::class)))
            ->push('login', ['method' => 'email']);
    }

    public function testEventsComeBackOldestFirstAndTheReadEmptiesTheQueue(): void
    {
        $queue = $this->queue();
        $queue->push('login', ['method' => 'email']);
        $queue->push('add_to_cart', ['value' => 3.0]);

        self::assertSame(
            [
                ['name' => 'login', 'payload' => ['method' => 'email']],
                ['name' => 'add_to_cart', 'payload' => ['value' => 3.0]],
            ],
            $queue->pull()
        );
        self::assertSame([], $queue->pull());
        self::assertArrayNotHasKey(PendingEvents::SESSION_KEY, $_SESSION['customer']);
    }

    public function testTheQueueKeepsTheNewestTenEntries(): void
    {
        $queue = $this->queue();
        for ($i = 1; $i <= 12; $i++) {
            $queue->push('event_' . $i, ['n' => $i]);
        }

        $pulled = $queue->pull();

        self::assertCount(PendingEvents::LIMIT, $pulled);
        self::assertSame('event_3', $pulled[0]['name']);
        self::assertSame('event_12', $pulled[9]['name']);
    }

    public function testReadingAnEmptyQueueDoesNotWriteTheSession(): void
    {
        $session = $this->createMock(CustomerSession::class);
        $session->expects(self::once())->method('getData')
            ->with(PendingEvents::SESSION_KEY, true)->willReturn(null);
        $session->expects(self::never())->method('__call');

        self::assertSame([], (new PendingEvents($session, $this->gtag(true), $this->createStub(LoggerInterface::class)))->pull());
    }

    public function testAnEntryPushedBeforeTheSignInIsPulledAfterTheSessionIdRegeneration(): void
    {
        $this->queue()->push('add_to_cart', ['value' => 52.0]);

        // SessionManager::regenerateId(): the data is copied before the old id is closed, the new
        // id starts with the copy and the storage is bound to it again; the next request reads
        // what the session handler stored.
        $oldSession = $_SESSION;
        $_SESSION = $oldSession;
        $this->storage->init($_SESSION);
        $stored = [];
        foreach ($_SESSION as $namespace => $data) {
            $stored[$namespace] = $data;
        }
        $_SESSION = [];
        $this->storage = new Storage('customer');
        $this->storage->init($stored);

        self::assertSame([['name' => 'add_to_cart', 'payload' => ['value' => 52.0]]], $this->queue()->pull());
    }

    public function testABrokenStoredValueIsLoggedAndDropped(): void
    {
        $this->storage->setData(PendingEvents::SESSION_KEY, 'not a queue');
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('string'));

        self::assertSame([], $this->queue($logger)->pull());
        self::assertNull($this->storage->getData(PendingEvents::SESSION_KEY));
    }

    public function testMalformedEntriesAreLoggedAndTheOthersKept(): void
    {
        $this->storage->setData(PendingEvents::SESSION_KEY, [
            ['name' => 'login', 'payload' => []],
            ['name' => 42, 'payload' => []],
            'garbage',
            ['name' => 'sign_up', 'payload' => 'x'],
        ]);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('3 malformed'));

        self::assertSame([['name' => 'login', 'payload' => []]], $this->queue($logger)->pull());
    }

    public function testAFailingSessionNeverBreaksTheAction(): void
    {
        $session = $this->createStub(CustomerSession::class);
        $session->method('getData')->willThrowException(new \RuntimeException('session storage down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::exactly(2))->method('error')->with(self::stringContains('session storage down'));
        $queue = new PendingEvents($session, $this->gtag(true), $logger);

        $queue->push('login', []);
        self::assertSame([], $queue->pull());
    }

    private function queue(?LoggerInterface $logger = null): PendingEvents
    {
        $storage = $this->storage;
        $session = $this->createStub(CustomerSession::class);
        $session->method('getData')->willReturnCallback(
            static fn (string $key = '', bool $clear = false) => $storage->getData($key, $clear)
        );
        $session->method('__call')->willReturnCallback(
            static function (string $method, array $args) use ($storage) {
                $result = $storage->$method(...$args);

                return $result === $storage ? null : $result;
            }
        );

        return new PendingEvents($session, $this->gtag(true), $logger ?? $this->createStub(LoggerInterface::class));
    }

    private function gtag(bool $enabled): GoogleGtag
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn($enabled);

        return $gtag;
    }
}
