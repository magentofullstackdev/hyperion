<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\ViewModel\JsonLd;
use Psr\Log\LoggerInterface;

/**
 * The schema.org `WebSite` of the store view with a `SearchAction` on the
 * catalog search results, as JSON-LD, printed on the home page.
 *
 * The name is the store information name, the store view's frontend name
 * when that is empty. Store configuration only, part of the cached page.
 * Nothing when MageOS_Seo owns the structured data (JsonLd::isOwnedExternally()).
 *
 * @internal Builds a schema.org document, whose shape follows the search engines.
 */
class WebsiteData implements ArgumentInterface
{
    private const XML_PATH_STORE_NAME = 'general/store_information/name';

    /**
     * The placeholder search engines substitute in the URL template.
     */
    private const QUERY_PLACEHOLDER = '{search_term_string}';

    /**
     * @param StoreManagerInterface $storeManager
     * @param UrlInterface $urlBuilder
     * @param ScopeConfigInterface $scopeConfig
     * @param JsonLd $jsonLd
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $urlBuilder,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly JsonLd $jsonLd,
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
            $this->logger->error('Hyperion WebsiteData: ' . $e->getMessage());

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
        $name = trim((string) $this->scopeConfig->getValue(self::XML_PATH_STORE_NAME, ScopeInterface::SCOPE_STORE));
        if ($name === '') {
            $name = trim((string) $store->getFrontendName());
        }
        $baseUrl = (string) $store->getBaseUrl();
        $searchUrl = (string) $this->urlBuilder->getUrl('catalogsearch/result', ['_nosid' => true]);
        if ($baseUrl === '' || $searchUrl === '') {
            return [];
        }

        $document = [
            '@context' => 'https://schema.org',
            '@type' => 'WebSite',
            '@id' => $baseUrl . '#website',
            'url' => $baseUrl,
        ];
        if ($name !== '') {
            $document['name'] = $name;
        }
        $document['potentialAction'] = [
            '@type' => 'SearchAction',
            'target' => [
                '@type' => 'EntryPoint',
                'urlTemplate' => $searchUrl . (str_contains($searchUrl, '?') ? '&' : '?')
                    . 'q=' . self::QUERY_PLACEHOLDER,
            ],
            'query-input' => 'required name=search_term_string',
        ];

        return $document;
    }
}
