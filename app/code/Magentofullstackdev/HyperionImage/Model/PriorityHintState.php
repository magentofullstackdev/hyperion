<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;

/**
 * Whether the `fetchpriority="high"` hint of this request was spent: the
 * first main content output of a CMS page that holds an image takes it (or
 * keeps the priority its own image declares), every later output renders
 * without it. Reset after each request.
 */
class PriorityHintState implements ResetAfterRequestInterface
{
    private bool $given = false;

    /**
     * True once an output of this request took the hint.
     */
    public function isGiven(): bool
    {
        return $this->given;
    }

    /**
     * Record that the hint of this request was spent.
     */
    public function markGiven(): void
    {
        $this->given = true;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->given = false;
    }
}
