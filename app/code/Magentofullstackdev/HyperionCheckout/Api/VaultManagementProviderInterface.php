<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Api;

/**
 * Decides whether an entry of `Model\Payment\VaultManagementPool` shows on
 * the Stored Payment Methods page of the customer account, and what its
 * element receives as `options`.
 *
 * Named by the `provider` item of a pool entry (a class name string,
 * resolved when the page renders). An entry without a provider is available
 * whenever its payment method is active on the store view and gets its
 * static `options` only. A provider that throws drops its own entry for that
 * render; `SkipExtensionException` drops it without a log line. The page and
 * the other entries are never affected.
 *
 * @api
 * @since 0.9.0
 */
interface VaultManagementProviderInterface
{
    /**
     * Whether the entry shows for the signed-in customer of the current store view.
     *
     * @return bool
     */
    public function isAvailable(): bool;

    /**
     * Options merged over the entry's static `options`. JSON serializable;
     * printed into the page, so never a secret.
     *
     * @return array<string, mixed>
     */
    public function getOptions(): array;
}
