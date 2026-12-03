<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\ExtensionOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionDelivery\Model\Config;

/**
 * Options of the `delivery-note` kit: `maxLength`, `label` (the store
 * view's label, empty for the kit's own translated default) and
 * `leaveSafe` (whether the checkbox is offered). Skips the entry while
 * the note is off.
 */
class NoteOptions implements ExtensionOptionsProviderInterface
{
    /**
     * @param Config $config
     */
    public function __construct(private readonly Config $config)
    {
    }

    /**
     * @inheritDoc
     */
    public function getOptions(CartInterface $quote): array
    {
        $storeId = (int) $quote->getStoreId();
        if (!$this->config->isNoteEnabled($storeId)) {
            throw new SkipExtensionException('The courier note is off.');
        }
        return [
            'maxLength' => $this->config->getNoteMaxLength($storeId),
            'label' => $this->config->getNoteLabel($storeId),
            'leaveSafe' => $this->config->isLeaveSafeEnabled($storeId),
        ];
    }
}
