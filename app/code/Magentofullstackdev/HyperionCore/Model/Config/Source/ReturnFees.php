<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;

/**
 * Who pays for a return, as the merchant return policy of the product
 * structured data states it. The empty choice means "not stated": a list
 * written as static options in `system.xml` cannot carry it, because an
 * option without a value breaks the configuration form.
 */
class ReturnFees implements OptionSourceInterface
{
    public const FREE = 'free';
    public const CUSTOMER = 'customer';

    /**
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => '', 'label' => __('-- Please Select --')],
            ['value' => self::FREE, 'label' => __('Free return')],
            ['value' => self::CUSTOMER, 'label' => __('Paid by the customer')],
        ];
    }
}
