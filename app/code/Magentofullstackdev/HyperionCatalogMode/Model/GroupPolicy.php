<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Model;

use Magento\Framework\Phrase;

/**
 * The catalog mode rule for a known customer group, and the sentence that explains a refusal.
 *
 * It reads configuration only, never a session, so every area can use it: the storefront
 * (`Restriction`, where the group comes from the HTTP context or the session), the order
 * submission observer (the group of the quote) and the web API (`ApiRestriction`, the group
 * of the API user).
 */
class GroupPolicy
{
    /**
     * @param Config $config
     */
    public function __construct(
        private readonly Config $config
    ) {
    }

    /**
     * True when catalog mode is on and the group is not one of the allowed customer groups.
     *
     * @param int $groupId
     * @return bool
     */
    public function isRestricted(int $groupId): bool
    {
        if (!$this->config->isEnabled()) {
            return false;
        }

        return !in_array($groupId, $this->config->getAllowedGroupIds(), true);
    }

    /**
     * The refusal sentence: a signed-in customer is told the account may not buy, anyone else to log in.
     *
     * @param bool $isCustomer
     * @return Phrase
     */
    public function getMessage(bool $isCustomer): Phrase
    {
        return $isCustomer
            ? __('Your account is not allowed to purchase items.')
            : __('Please log in to purchase items.');
    }
}
