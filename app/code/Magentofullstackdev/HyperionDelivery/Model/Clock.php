<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model;

/**
 * The current instant, injected wherever the delivery calendar needs "now",
 * so tests fix the time.
 */
class Clock
{
    /**
     * The current instant in UTC.
     *
     * @return \DateTimeImmutable
     */
    public function now(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }
}
