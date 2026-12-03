<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;
use Magentofullstackdev\HyperionCheckout\ViewModel\FreeShippingProgress;

/**
 * The amount the free shipping progress compares with its threshold
 * (`hyperion/cart/free_shipping_basis`).
 */
class FreeShippingBasis implements OptionSourceInterface
{
    /**
     * @inheritdoc
     *
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => FreeShippingProgress::BASIS_AUTO, 'label' => __('Automatic')],
            ['value' => FreeShippingProgress::BASIS_EXCL, 'label' => __('Subtotal after discounts')],
            ['value' => FreeShippingProgress::BASIS_INCL, 'label' => __('Subtotal after discounts, tax included')],
        ];
    }
}
