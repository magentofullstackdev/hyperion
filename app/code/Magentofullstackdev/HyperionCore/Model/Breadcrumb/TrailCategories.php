<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Breadcrumb;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;

/**
 * The category ids of the breadcrumb trail built for this request.
 *
 * Filled by Observer\PopulateBreadcrumbs when the layout is generated and
 * read by Block\Breadcrumb\TrailIdentities when the page cache collects the
 * block identities after the output. Shared instance: it lives for the request.
 *
 * @internal
 */
class TrailCategories implements ResetAfterRequestInterface
{
    /** @var int[] */
    private array $ids = [];

    /**
     * Replace the trail of the request.
     *
     * @param int[] $ids
     * @return void
     */
    public function set(array $ids): void
    {
        $this->ids = array_values(array_unique(array_filter(
            array_map('intval', $ids),
            static fn(int $id): bool => $id > 0
        )));
    }

    /**
     * The category ids of the trail, in trail order; empty without a trail.
     *
     * @return int[]
     */
    public function get(): array
    {
        return $this->ids;
    }

    /**
     * A new request starts without a trail.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->ids = [];
    }
}
