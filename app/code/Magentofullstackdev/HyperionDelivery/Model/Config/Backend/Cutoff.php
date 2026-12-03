<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Config\Backend;

use Magento\Framework\App\Config\Value;
use Magento\Framework\Exception\LocalizedException;
use Magentofullstackdev\HyperionDelivery\Model\Config;

/**
 * Accepts the order cutoff only as a 24-hour `HH:MM` time.
 */
class Cutoff extends Value
{
    /**
     * Validate and normalize the value before it is saved.
     *
     * @return $this
     * @throws LocalizedException
     */
    public function beforeSave()
    {
        $value = trim((string) $this->getValue());
        if (preg_match('/^(\d):(\d{2})$/', $value, $m)) {
            $value = '0' . $m[1] . ':' . $m[2];
        }
        if (!Config::isValidCutoff($value)) {
            throw new LocalizedException(
                __('The order cutoff must be a time in the form HH:MM, for example 14:00.')
            );
        }
        $this->setValue($value);
        return parent::beforeSave();
    }
}
