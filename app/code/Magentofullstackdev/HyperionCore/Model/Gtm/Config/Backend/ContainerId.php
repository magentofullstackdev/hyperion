<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend;

use Magento\Framework\App\Config\Value;
use Magento\Framework\Exception\LocalizedException;

/**
 * `hyperion/gtm/container_id`: empty, or a Google Tag Manager web container
 * id (`GTM-` followed by at least four uppercase letters or digits).
 *
 * `normalize()` is also the check of the read side (`ViewModel\GoogleGtag`),
 * which never trusts a stored value: a value written around the admin form
 * (`config:set`, `env.php`) passes the same test.
 */
class ContainerId extends Value
{
    public const PATTERN = '/^GTM-[A-Z0-9]{4,}$/D';

    /**
     * The trimmed id, `''` for an empty value, null when the value is not a container id.
     *
     * @param string $value
     * @return string|null
     */
    public static function normalize(string $value): ?string
    {
        $value = trim($value);
        if ($value === '') {
            return '';
        }

        return preg_match(self::PATTERN, $value) === 1 ? $value : null;
    }

    /**
     * Validate and trim the value before it is saved.
     *
     * @return $this
     * @throws LocalizedException
     */
    public function beforeSave()
    {
        $value = self::normalize((string) $this->getValue());
        if ($value === null) {
            throw new LocalizedException(
                __('The Google Tag Manager container ID must be GTM- followed by at least four uppercase letters or digits, for example GTM-AB12CD3.')
            );
        }
        $this->setValue($value);

        return parent::beforeSave();
    }
}
