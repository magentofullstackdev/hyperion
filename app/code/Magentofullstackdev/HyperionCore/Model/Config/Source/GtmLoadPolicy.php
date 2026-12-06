<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;

/**
 * When the Google tag or the Tag Manager container script is requested:
 * on the visitor's first interaction, when the browser is idle, or with the
 * page. Read by `ViewModel\GoogleGtag::getLoadPolicy()`.
 */
class GtmLoadPolicy implements OptionSourceInterface
{
    public const INTERACTION = 'interaction';
    public const IDLE = 'idle';
    public const IMMEDIATE = 'immediate';

    public const VALUES = [self::INTERACTION, self::IDLE, self::IMMEDIATE];

    /**
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => self::INTERACTION, 'label' => __('On the first interaction')],
            ['value' => self::IDLE, 'label' => __('When the browser is idle')],
            ['value' => self::IMMEDIATE, 'label' => __('With the page')],
        ];
    }
}
