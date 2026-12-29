<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\Filesystem;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\Information as StoreInformation;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use Psr\Log\LoggerInterface;

/**
 * The schema.org `Organization` of the store view as JSON-LD, printed once
 * per page.
 *
 * Built from Stores > Configuration > General > Store Information
 * (`general/store_information/*`): no document without a store name; the
 * telephone and the postal address only when they are set. The logo is the
 * header logo uploaded in the design configuration. Store configuration only,
 * so the output is part of every cached page.
 *
 * Nothing when MageOS_Seo owns the structured data (JsonLd::isOwnedExternally()).
 *
 * @internal Builds a schema.org document, whose shape follows the search engines.
 */
class OrganizationData implements ArgumentInterface
{
    private const XML_PATH_LOGO = 'design/header/logo_src';

    /**
     * @param StoreManagerInterface $storeManager
     * @param StoreInformation $storeInformation
     * @param ScopeConfigInterface $scopeConfig
     * @param JsonLd $jsonLd
     * @param Filesystem $filesystem
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly StoreManagerInterface $storeManager,
        private readonly StoreInformation $storeInformation,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly JsonLd $jsonLd,
        private readonly Filesystem $filesystem,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The encoded document, or an empty string.
     *
     * @return string
     */
    public function getJson(): string
    {
        try {
            if ($this->jsonLd->isOwnedExternally()) {
                return '';
            }
            $document = $this->build();

            return $document === [] ? '' : JsonLd::encode($document);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion OrganizationData: ' . $e->getMessage());

            return '';
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function build(): array
    {
        $store = $this->storeManager->getStore();
        if (!$store instanceof Store) {
            return [];
        }
        $info = $this->storeInformation->getStoreInformationObject($store);
        $name = trim((string) $info->getData('name'));
        if ($name === '') {
            return [];
        }
        $baseUrl = (string) $store->getBaseUrl();
        $document = [
            '@context' => 'https://schema.org',
            '@type' => 'Organization',
            '@id' => $baseUrl . '#organization',
            'name' => $name,
            'url' => $baseUrl,
        ];
        $logo = $this->logoUrl($store);
        if ($logo !== '') {
            $document['logo'] = $logo;
        }
        $phone = trim((string) $info->getData('phone'));
        if ($phone !== '') {
            $document['telephone'] = $phone;
        }
        $address = $this->address($info->getData());
        if ($address !== []) {
            $document['address'] = $address;
        }

        return $document;
    }

    /**
     * @param array<string, mixed> $info
     * @return array<string, string>
     */
    private function address(array $info): array
    {
        $street = implode(', ', array_filter([
            trim((string) ($info['street_line1'] ?? '')),
            trim((string) ($info['street_line2'] ?? '')),
        ]));
        $regionId = trim((string) ($info['region_id'] ?? ''));
        // A store without a region list stores the region as text in the region field.
        $region = trim((string) ($info['region'] ?? '')) ?: (is_numeric($regionId) ? '' : $regionId);
        $fields = array_filter([
            'streetAddress' => $street,
            'addressLocality' => trim((string) ($info['city'] ?? '')),
            'addressRegion' => $region,
            'postalCode' => trim((string) ($info['postcode'] ?? '')),
            'addressCountry' => strtoupper(trim((string) ($info['country_id'] ?? ''))),
        ], static fn (string $value): bool => $value !== '');
        if ($fields === [] || array_keys($fields) === ['addressCountry']) {
            return [];
        }

        return ['@type' => 'PostalAddress'] + $fields;
    }

    /**
     * The header logo of the design configuration when its file exists.
     *
     * @param Store $store
     * @return string
     */
    private function logoUrl(Store $store): string
    {
        $file = trim((string) $this->scopeConfig->getValue(self::XML_PATH_LOGO, ScopeInterface::SCOPE_STORE));
        if ($file === '' || str_contains($file, '..')) {
            return '';
        }
        $path = 'logo/' . ltrim($file, '/');
        if (!$this->filesystem->getDirectoryRead(DirectoryList::MEDIA)->isFile($path)) {
            return '';
        }

        return (string) $store->getBaseUrl(UrlInterface::URL_TYPE_MEDIA) . $path;
    }
}
