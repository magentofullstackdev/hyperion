<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;

/**
 * Whether an email template is being processed in this request. A CMS
 * block an email includes (`{{block id="..."}}`) renders through the same
 * block class as on the storefront, and mail clients ignore `<picture>`
 * and `<source>`: the image rewrite stands down while this is true. A
 * depth counter, so an email processed inside another one keeps the state.
 */
class EmailRenderState implements ResetAfterRequestInterface
{
    private int $depth = 0;

    public function enter(): void
    {
        $this->depth++;
    }

    public function leave(): void
    {
        $this->depth = max(0, $this->depth - 1);
    }

    public function isRendering(): bool
    {
        return $this->depth > 0;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->depth = 0;
    }
}
