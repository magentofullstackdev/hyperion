<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSamplePsp\Model\Hyperion;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\PaymentMethodOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionSamplePsp\Model\Config;

/**
 * Tells apart the wallets that one renderer entry serves by its pattern:
 * their configured titles are all the same. Alpha has a title, a description
 * and a logo, beta no logo, gamma is withheld, as a gateway does with a
 * wallet it does not offer for the quote.
 */
class WalletOptions implements PaymentMethodOptionsProviderInterface
{
    /**
     * @inheritDoc
     */
    public function getMethodOptions(CartInterface $quote, string $methodCode): array
    {
        return match ($methodCode) {
            Config::WALLET_ALPHA => [
                'title' => (string) __('Sample Wallet Alpha'),
                'description' => (string) __('Pay with the alpha wallet of the sample provider.'),
                'logo' => 'Magentofullstackdev_HyperionSamplePsp::images/wallet-alpha.svg',
            ],
            Config::WALLET_BETA => [
                'title' => (string) __('Sample Wallet Beta'),
                'description' => (string) __('Pay with the beta wallet of the sample provider.'),
            ],
            Config::WALLET_GAMMA => throw new SkipExtensionException('The gamma wallet is never offered.'),
            default => [],
        };
    }
}
