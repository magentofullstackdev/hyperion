<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend;

use Magento\Framework\App\Config\Value;
use Magento\Framework\Exception\LocalizedException;

/**
 * `hyperion/gtm/script_origin`: the origin the container script is loaded
 * from (a server-side tagging domain), as `https://<host>` and nothing else:
 * no port, path, query, fragment or user info. A trailing slash is dropped,
 * the scheme and the host are lowercased; an empty value is stored as empty
 * and read as `DEFAULT_ORIGIN`.
 *
 * `normalize()` is also the check of the read side (`ViewModel\GoogleGtag`):
 * the value reaches an HTML attribute and the Content Security Policy, so a
 * stored value that does not pass it is never used.
 */
class ScriptOrigin extends Value
{
    public const DEFAULT_ORIGIN = 'https://www.googletagmanager.com';

    private const FORBIDDEN_PARTS = ['port', 'user', 'pass', 'query', 'fragment'];

    /**
     * `https://<host>` for a valid origin, `''` for an empty value, null otherwise.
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
        if (preg_match('/[\s\x00-\x1f\x7f\\\\]/', $value) === 1) {
            return null;
        }
        $parts = parse_url($value);
        if (!is_array($parts)
            || strtolower((string) ($parts['scheme'] ?? '')) !== 'https'
            || (string) ($parts['host'] ?? '') === ''
        ) {
            return null;
        }
        foreach (self::FORBIDDEN_PARTS as $part) {
            if (array_key_exists($part, $parts)) {
                return null;
            }
        }
        $path = (string) ($parts['path'] ?? '');
        if ($path !== '' && $path !== '/') {
            return null;
        }
        $host = strtolower((string) $parts['host']);
        if (filter_var($host, FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME) === false) {
            return null;
        }

        return 'https://' . $host;
    }

    /**
     * Validate and normalize the value before it is saved.
     *
     * @return $this
     * @throws LocalizedException
     */
    public function beforeSave()
    {
        $value = self::normalize((string) $this->getValue());
        if ($value === null) {
            throw new LocalizedException(
                __('The Google Tag Manager script origin must be an https address with a host name only, for example https://gtm.example.com, without a port, path, query or fragment.')
            );
        }
        $this->setValue($value);

        return parent::beforeSave();
    }
}
