<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Gtm;

use Magento\Customer\Model\Session as CustomerSession;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use Psr\Log\LoggerInterface;

/**
 * Analytics events of a request whose answer cannot carry a record (a
 * redirect: the sign in, the registration, an add to cart answered with a
 * redirect to the cart), kept in the visitor's session until the next
 * header state answer (`Observer\Gtm\AppendPendingEvents`) delivers them.
 *
 * One key of the customer session, which exists for a guest too. Core keeps
 * the session data when it regenerates the session id at sign in
 * (`SessionManager::regenerateId()` restores `$_SESSION` into the new id), so
 * an entry pushed before the sign in is still there after it. At most
 * `LIMIT` entries, the oldest is dropped first.
 *
 * Neither method throws: analytics never breaks the action that records it.
 *
 * @api
 */
class PendingEvents
{
    /** @internal The session key that holds the records. */
    public const SESSION_KEY = 'hyperion_gtag_pending';

    /** @internal A tuning value: it may change in a minor release. */
    public const LIMIT = 10;

    /**
     * @param CustomerSession $session
     * @param GoogleGtag $gtag
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly CustomerSession $session,
        private readonly GoogleGtag $gtag,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Queue an event for the next header state answer; nothing while no Google tag runs.
     *
     * @param string $name
     * @param array<string, mixed> $payload
     * @return void
     */
    public function push(string $name, array $payload): void
    {
        try {
            if (!$this->gtag->isEnabled()) {
                return;
            }
            $queue = $this->entries($this->session->getData(self::SESSION_KEY));
            $queue[] = ['name' => $name, 'payload' => $payload];
            if (count($queue) > self::LIMIT) {
                $queue = array_slice($queue, -self::LIMIT);
            }
            // The session stores any key through its magic accessors (SessionManager::__call()).
            // @phpstan-ignore method.notFound
            $this->session->setData(self::SESSION_KEY, $queue);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PendingEvents: the event ' . $name . ' was not queued -- ' . $e->getMessage());
        }
    }

    /**
     * The queued events, oldest first, and an empty queue. The session is not written when it holds none.
     *
     * @internal
     * @return array<int, array{name: string, payload: array<string, mixed>}>
     */
    public function pull(): array
    {
        try {
            $stored = $this->session->getData(self::SESSION_KEY, true);

            return $stored === null ? [] : $this->entries($stored);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PendingEvents: the queued events are dropped -- ' . $e->getMessage());

            return [];
        }
    }

    /**
     * The well formed entries of a stored value; anything else is logged and left out.
     *
     * @param mixed $stored
     * @return array<int, array{name: string, payload: array<string, mixed>}>
     */
    private function entries(mixed $stored): array
    {
        if ($stored === null) {
            return [];
        }
        if (!is_array($stored)) {
            $this->logger->warning(sprintf(
                'Hyperion PendingEvents: the stored queue is a %s, it is dropped.',
                get_debug_type($stored)
            ));

            return [];
        }
        $entries = [];
        $broken = 0;
        foreach ($stored as $entry) {
            if (is_array($entry)
                && is_string($entry['name'] ?? null)
                && is_array($entry['payload'] ?? null)
            ) {
                $entries[] = ['name' => $entry['name'], 'payload' => $entry['payload']];
                continue;
            }
            $broken++;
        }
        if ($broken > 0) {
            $this->logger->warning(sprintf(
                'Hyperion PendingEvents: %d malformed entries of the stored queue are dropped.',
                $broken
            ));
        }

        return $entries;
    }
}
