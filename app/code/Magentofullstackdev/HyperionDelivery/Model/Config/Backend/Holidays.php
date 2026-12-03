<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Config\Backend;

use Magento\Framework\App\Config\Value;
use Magento\Framework\Exception\LocalizedException;
use Magentofullstackdev\HyperionDelivery\Model\Calendar;

/**
 * Accepts holiday lines `YYYY-MM-DD` (once) or `MM-DD` (every year), one
 * per line; blank lines are dropped.
 */
class Holidays extends Value
{
    /**
     * Validate and normalize the value before it is saved.
     *
     * @return $this
     * @throws LocalizedException
     */
    public function beforeSave()
    {
        $lines = preg_split('/\R/', (string) $this->getValue()) ?: [];
        $kept = [];
        foreach ($lines as $line) {
            $line = trim($line);
            if ($line === '') {
                continue;
            }
            if (!Calendar::isValidHolidayLine($line)) {
                throw new LocalizedException(
                    __('The holiday "%1" is not a date in the form YYYY-MM-DD or MM-DD.', $line)
                );
            }
            $kept[$line] = $line;
        }
        $this->setValue(implode("\n", $kept));
        return parent::beforeSave();
    }
}
