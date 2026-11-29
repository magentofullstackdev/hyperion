<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Block\Breadcrumb;

use Magento\Catalog\Model\Category;
use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\Element\Context;
use Magentofullstackdev\HyperionCore\Model\Breadcrumb\TrailCategories;

/**
 * Cache tags of the categories the product page breadcrumbs name, so that
 * renaming or disabling one of them purges the page. Prints nothing and has
 * no block cache.
 *
 * The breadcrumbs block itself carries no identities, and the page cache
 * collects tags only from blocks implementing IdentityInterface, after the
 * output; the trail is known by then (TrailCategories is filled when the
 * layout is generated).
 *
 * @internal
 */
class TrailIdentities extends AbstractBlock implements IdentityInterface
{
    /**
     * @param Context $context
     * @param TrailCategories $trailCategories
     * @param array<string, mixed> $data
     */
    public function __construct(
        Context $context,
        private readonly TrailCategories $trailCategories,
        array $data = []
    ) {
        parent::__construct($context, $data);
    }

    /**
     * One `cat_c_<id>` per category of the trail; empty without a trail.
     *
     * @return string[]
     */
    public function getIdentities(): array
    {
        return array_map(
            static fn(int $id): string => Category::CACHE_TAG . '_' . $id,
            $this->trailCategories->get()
        );
    }

    /**
     * The block has no markup.
     *
     * @return string
     */
    protected function _toHtml(): string
    {
        return '';
    }
}
