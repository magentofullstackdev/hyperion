<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Config\Backend;

use Magento\Framework\App\Config\Value;
use Magento\Framework\Exception\LocalizedException;
use Magentofullstackdev\HyperionDelivery\Model\Config;

/**
 * Accepts the longest courier note as a whole number from 1 to 500
 * (the size of the stored column).
 */
class NoteMaxLength extends Value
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
        if (!preg_match('/^\d+$/', $value) || (int) $value < 1 || (int) $value > Config::NOTE_MAX) {
            throw new LocalizedException(
                __('The maximum length of the courier note must be a number from 1 to %1.', Config::NOTE_MAX)
            );
        }
        $this->setValue((string) (int) $value);
        return parent::beforeSave();
    }
}
