<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * schema.org JSON-LD shared by the storefront: the safe encoding every
 * `<script type="application/ld+json">` of Hyperion uses, the rule that
 * decides whether Hyperion prints structured data at all, and the
 * `BreadcrumbList` of any page that shows breadcrumbs.
 *
 * One source per page: MageOS_Seo prints its own structured data
 * (Organization, WebSite, BreadcrumbList, Product) when its option is on;
 * Hyperion then prints none. The module is referenced by name only.
 */
class JsonLd implements ArgumentInterface
{
    /**
     * `<`, `>`, `&`, `'` and `"` become `<` and so on: a document can
     * never close its `<script>` element or open a comment.
     */
    public const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
        | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE;

    private const SEO_MODULE = 'MageOS_Seo';
    private const XML_PATH_SEO_MODULE_STRUCTURED_DATA = 'mageos_seo_general/structured_data/enabled';

    /**
     * @param ModuleManager $moduleManager
     * @param ScopeConfigInterface $scopeConfig
     * @param UrlInterface $urlBuilder
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly UrlInterface $urlBuilder,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Encode a document for a `<script type="application/ld+json">` element
     * (an empty string when it cannot be encoded).
     *
     * @param array<string, mixed> $document
     * @return string
     */
    public static function encode(array $document): string
    {
        $json = json_encode($document, self::JSON_FLAGS | JSON_PARTIAL_OUTPUT_ON_ERROR);

        return $json === false ? '' : $json;
    }

    /**
     * Whether another module prints the structured data of the current store.
     *
     * @return bool
     */
    public function isOwnedExternally(): bool
    {
        return $this->moduleManager->isEnabled(self::SEO_MODULE)
            && $this->scopeConfig->isSetFlag(self::XML_PATH_SEO_MODULE_STRUCTURED_DATA, ScopeInterface::SCOPE_STORE);
    }

    /**
     * The encoded `BreadcrumbList` of the crumbs a breadcrumbs block renders,
     * or an empty string (fewer than two usable crumbs, or another module
     * owns the structured data).
     *
     * @api
     * @param array<int|string, mixed> $crumbs The block's crumbs (`label`, `link`)
     * @return string
     */
    public function getBreadcrumbJson(array $crumbs): string
    {
        try {
            if ($this->isOwnedExternally()) {
                return '';
            }
            $list = $this->buildBreadcrumbList($crumbs, (string) $this->urlBuilder->getCurrentUrl());

            return $list === [] ? '' : self::encode($list);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion JsonLd: breadcrumb list failed -- ' . $e->getMessage());

            return '';
        }
    }

    /**
     * Positions from 1 in the order of the trail. Every crumb but the last
     * needs its link (a crumb without one is left out); the last one is the
     * current page, its URL the current URL without query string or fragment.
     *
     * @param array<int|string, mixed> $crumbs
     * @param string $currentUrl
     * @return array<string, mixed>
     */
    public function buildBreadcrumbList(array $crumbs, string $currentUrl): array
    {
        $crumbs = array_values(array_filter($crumbs, 'is_array'));
        $lastIndex = count($crumbs) - 1;
        $pageUrl = (string) preg_replace('/[?#].*$/s', '', $currentUrl);

        $elements = [];
        foreach ($crumbs as $index => $crumb) {
            $name = trim((string) ($crumb['label'] ?? ''));
            $link = $index === $lastIndex ? $pageUrl : trim((string) ($crumb['link'] ?? ''));
            if ($name === '' || $link === '') {
                continue;
            }
            $elements[] = [
                '@type' => 'ListItem',
                'position' => count($elements) + 1,
                'name' => $name,
                'item' => $link,
            ];
        }
        if (count($elements) < 2) {
            return [];
        }

        return [
            '@context' => 'https://schema.org',
            '@type' => 'BreadcrumbList',
            'itemListElement' => $elements,
        ];
    }
}
