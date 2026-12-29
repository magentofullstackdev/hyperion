<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Http;

/**
 * The marketing and click tracking query parameters that never change what a
 * page renders.
 *
 * Varnish strips them from the URL before the cache lookup, so PHP code that
 * classifies query parameters must treat them the same way. The list mirrors
 * the alternation of the two regular expressions in `etc/varnish/default.vcl`
 * (same names, same order); a unit test reads that file and enforces it, so
 * a change goes into both places. It covers the default list of Magento 2.4.9
 * and of Mage-OS 4.1, except `ie` and `origin`, which name an input encoding
 * and an application parameter and are passed through.
 *
 * @internal
 */
class MarketingParameters
{
    /** Exact parameter names. */
    public const NAMES = ['gad_source', 'gad_campaignid', 'gbraid', 'wbraid', '_gl', '_ga', 'dclid', 'gclsrc',
        'srsltid', 'msclkid', 'gclid', 'ttclid', 'twclid', 'li_fat_id', 'igshid', 'epik', 'yclid', 'cx', '_kx',
        '_ke', 'cof', 'siteurl', 'zanpid', 'fbclid', '_branch_match_id', 'campid', 'ceneo_cid', 'clickId',
        'customid', 'dm_i', 'ef_id', 'pcrid', 'redirect_mongo_id', 'redirect_log_mongo_id', 's_kwcid',
        'sb_referer_host', 'ScCid', 'tduid'];

    /** Name prefixes, each followed by one or more lowercase letters (`utm_source`, `mc_cid`, `gdfms`). */
    public const PREFIXES = ['mc_', 'utm_', '_bta_', 'gdf', 'hsa_', 'mtm_', 'matomo_', 'pk_', 'piwik_', 'snrai_',
        'trk_'];

    /** Whole name patterns that are neither a fixed name nor a prefix (`mkwid`: `mk` plus three letters). */
    public const PATTERNS = ['mk[a-z]{3}'];

    /**
     * @param string $name query parameter name, compared case sensitively like the VCL does
     */
    public function isMarketing(string $name): bool
    {
        if (in_array($name, self::NAMES, true)) {
            return true;
        }
        foreach (self::PREFIXES as $prefix) {
            if (str_starts_with($name, $prefix) && preg_match('/^[a-z]+$/D', substr($name, strlen($prefix))) === 1) {
                return true;
            }
        }
        foreach (self::PATTERNS as $pattern) {
            if (preg_match('/^(?:' . $pattern . ')$/D', $name) === 1) {
                return true;
            }
        }

        return false;
    }
}
