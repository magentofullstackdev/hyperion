<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Config\Source;

use Magento\Framework\Data\OptionSourceInterface;

/**
 * Google Consent Mode v2 while the cookie restriction mode is on: `basic`
 * loads nothing from Google before the visitor allows cookies, `advanced`
 * loads the script with every consent signal denied, `off` sends no consent
 * signal. Read by `ViewModel\GoogleGtag::getConsentMode()`. The labels are
 * phrases of their own: the bare words `Off` and `Advanced` belong to the
 * platform's catalogs, whose translations a language pack decides.
 */
class GtmConsentMode implements OptionSourceInterface
{
    public const OFF = 'off';
    public const BASIC = 'basic';
    public const ADVANCED = 'advanced';

    public const VALUES = [self::OFF, self::BASIC, self::ADVANCED];

    /**
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase}>
     */
    public function toOptionArray(): array
    {
        return [
            ['value' => self::OFF, 'label' => __('Off (no consent signal)')],
            ['value' => self::BASIC, 'label' => __('Basic (nothing loads before consent)')],
            ['value' => self::ADVANCED, 'label' => __('Advanced (loads with consent denied)')],
        ];
    }
}
