<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Cart;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;

/**
 * What the cart estimate request did, for the estimator it renders back:
 * whether a destination was submitted, and whether its figures are a
 * preview that was not saved (a quote address linked to an address book
 * entry, estimated for another destination). Request scoped.
 */
class EstimateRequest implements ResetAfterRequestInterface
{
    private bool $submitted = false;
    private bool $preview = false;

    /**
     * Records that this request submitted a destination.
     *
     * @return void
     */
    public function markSubmitted(): void
    {
        $this->submitted = true;
    }

    /**
     * Whether this request submitted a destination.
     *
     * @return bool
     */
    public function isSubmitted(): bool
    {
        return $this->submitted;
    }

    /**
     * Records that the rates and totals of this request are a preview, not saved.
     *
     * @return void
     */
    public function markPreview(): void
    {
        $this->preview = true;
    }

    /**
     * Whether the rates and totals of this request are a preview.
     *
     * @return bool
     */
    public function isPreview(): bool
    {
        return $this->preview;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->submitted = false;
        $this->preview = false;
    }
}
