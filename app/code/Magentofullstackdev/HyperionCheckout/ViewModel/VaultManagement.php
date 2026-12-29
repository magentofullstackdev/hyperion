<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\ViewModel;

use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Payment\Api\PaymentMethodListInterface;
use Magento\Payment\Model\CcConfig;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Payment\VaultManagementPool;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use Psr\Log\LoggerInterface;

/**
 * The "add a payment method" entries of the Stored Payment Methods page
 * (`Model\Payment\VaultManagementPool`), for `Magento_Vault::cards_list.phtml`.
 *
 * An entry shows only when the visitor may buy (the purchase rules, catalog
 * mode included) and its `method` is in the active payment method list of
 * the store view (`PaymentMethodListInterface::getActiveList()`, the list the
 * checkout's payment renderers are matched against). Every failure is logged
 * and answers no entry: the page never breaks.
 *
 * @internal Serves the data of `<hyperion-vault-add>`.
 */
class VaultManagement implements ArgumentInterface
{
    /**
     * @param VaultManagementPool $pool
     * @param Purchase $purchase
     * @param PaymentMethodListInterface $paymentMethodList
     * @param StoreManagerInterface $storeManager
     * @param Json $json
     * @param LoggerInterface $logger
     * @param CcConfig $cardConfig
     */
    public function __construct(
        private readonly VaultManagementPool $pool,
        private readonly Purchase $purchase,
        private readonly PaymentMethodListInterface $paymentMethodList,
        private readonly StoreManagerInterface $storeManager,
        private readonly Json $json,
        private readonly LoggerInterface $logger,
        private readonly CcConfig $cardConfig
    ) {
    }

    /**
     * The entries the page prints, in sort order; empty when there is none to show.
     *
     * @return array<int, array<string, mixed>>
     */
    public function getEntries(): array
    {
        try {
            if (!$this->purchase->canPurchase()) {
                return [];
            }
            $storeId = (int) $this->storeManager->getStore()->getId();
            $active = [];
            foreach ($this->paymentMethodList->getActiveList($storeId) as $method) {
                $active[] = (string) $method->getCode();
            }
            return $active === [] ? [] : $this->pool->getEntries($active);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion vault management: the entries cannot be built', ['exception' => $e]);
            return [];
        }
    }

    /**
     * The name of the card type of a stored card ("Visa"), which its logo
     * stands for; empty when the token does not say or the store has no name
     * for it.
     *
     * @param string|null $tokenDetails the details of the token, as stored (JSON)
     * @return string
     */
    public function getCardTypeName(?string $tokenDetails): string
    {
        try {
            $details = $this->json->unserialize((string) $tokenDetails ?: '{}');
            $type = is_array($details) && is_string($details['type'] ?? null) ? $details['type'] : '';

            return $type === '' ? '' : (string) __((string) ($this->cardConfig->getCcAvailableTypes()[$type] ?? ''));
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion vault management: the card type cannot be read', ['exception' => $e]);
            return '';
        }
    }

    /**
     * An entry as the JSON of its element's `data-hyperion-vault` attribute;
     * empty `options` and `phrases` travel as objects.
     *
     * @param array<string, mixed> $entry
     * @return string
     */
    public function getEntryJson(array $entry): string
    {
        foreach (['options', 'phrases'] as $key) {
            if (($entry[$key] ?? []) === []) {
                $entry[$key] = new \stdClass();
            }
        }
        try {
            return (string) $this->json->serialize($entry);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion vault management: an entry cannot be serialized', [
                'entry' => $entry['id'] ?? '',
                'exception' => $e,
            ]);
            return '';
        }
    }

    /**
     * The store's base URL, the root the element's storefront requests are built on.
     *
     * @return string
     */
    public function getBaseUrl(): string
    {
        try {
            $store = $this->storeManager->getStore();
            return $store instanceof Store ? (string) $store->getBaseUrl(UrlInterface::URL_TYPE_LINK, true) : '';
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion vault management: no base URL', ['exception' => $e]);
            return '';
        }
    }
}
