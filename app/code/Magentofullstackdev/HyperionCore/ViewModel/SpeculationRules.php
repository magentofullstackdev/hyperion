<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Framework\View\Helper\SecureHtmlRenderer;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * The document speculation rules of the storefront (`<script type="speculationrules">`,
 * printed by `head/scripts.phtml`): same origin links are prefetched (and, behind its own
 * flag, prerendered) at `moderate` eagerness, that is on a hover of about 200 ms or on
 * pointerdown. Browsers without speculation rules ignore the script type.
 *
 * Excluded: every route that answers private or state changing pages (checkout, account,
 * wish list, compare, search, the store and currency switchers, the payment routes, the
 * Hyperion fragment routes), links that carry a form key, a store switch parameter or an
 * encoded return URL, and links the page marks as actions (`data-post`, `hx-get`, `hx-post`,
 * `rel="nofollow"`, `download`, a new window, `data-hyperion-no-prefetch`). A link with
 * `hx-get` fetches a fragment on click (filters, pager, sort), so a prefetch of its page
 * would be wasted.
 *
 * The route patterns are emitted for the base path of the current store (`/`, or
 * `/<store code>/` when store codes are in URLs) and for any one segment prefix (`/x/`),
 * which covers the links to the other store views. The JSON depends on the store
 * configuration and the store base path only, so it is safe in a cached page.
 *
 * @internal Builds the speculation rules document of the page head.
 */
class SpeculationRules implements ArgumentInterface
{
    public const XML_PATH_PREFETCH = 'hyperion/performance/speculation_prefetch';
    public const XML_PATH_PRERENDER = 'hyperion/performance/speculation_prerender';

    public const SCRIPT_TYPE = 'speculationrules';

    private const EAGERNESS = 'moderate';

    /**
     * Route prefixes, relative to a store base path.
     */
    private const EXCLUDED_ROUTES = [
        'checkout/*',
        'customer/*',
        'wishlist/*',
        'sales/*',
        'review/*',
        'newsletter/*',
        'sendfriend/*',
        'downloadable/*',
        'stores/store/*',
        'directory/currency/*',
        'catalog/product_compare/*',
        'catalogsearch/*',
        'hyperion/*',
        'paypal/*',
        'braintree/*',
        'multishipping/*',
        'rss/*',
    ];

    /**
     * Patterns that match anywhere in the path or the query of a same origin link. A `?`
     * escaped with a backslash starts the search component of a URL pattern string.
     */
    private const EXCLUDED_ANYWHERE = [
        '/*logout*',
        '/*/uenc/*',
        '/*\?*form_key=*',
        '/*\?*___store=*',
        '/*\?*___from_store=*',
    ];

    private const EXCLUDED_SELECTORS = '[data-post], [data-post-remove], [rel~=nofollow], [hx-get], [hx-post],'
        . ' [data-hyperion-no-prefetch], [download], [target=_blank]';

    /**
     * Characters with a meaning in a URL pattern string, escaped when they come from the base URL.
     */
    private const PATTERN_SPECIAL = ['\\', '*', '?', '+', ':', '(', ')', '{', '}'];

    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    public function isPrefetchEnabled(): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_PREFETCH, ScopeInterface::SCOPE_STORE);
    }

    public function isPrerenderEnabled(): bool
    {
        return $this->scopeConfig->isSetFlag(self::XML_PATH_PRERENDER, ScopeInterface::SCOPE_STORE);
    }

    /**
     * The `<script type="speculationrules">` element, or an empty string when there are no rules.
     *
     * The tag goes through the secure renderer like every inline script of the storefront: where
     * the Content Security Policy of the page forbids inline scripts, core's CSP processor adds
     * its nonce to the tag and to the `script-src` directive (it does so for any script with
     * content, whatever its type). The JSON is printed as is, never HTML escaped, so the text
     * stays byte-stable for a given configuration.
     *
     * @param SecureHtmlRenderer $secureRenderer
     * @return string
     */
    public function render(SecureHtmlRenderer $secureRenderer): string
    {
        $json = $this->getJson();
        if ($json === '') {
            return '';
        }

        return $secureRenderer->renderTag('script', ['type' => self::SCRIPT_TYPE], $json, false);
    }

    /**
     * The rules as JSON, or an empty string when both flags are off (or the rules cannot be
     * built): the template then prints no script. `<`, `>` and `&` are hex escaped, so the
     * text can never close the script element.
     */
    public function getJson(): string
    {
        try {
            $rules = $this->getRules();
            if ($rules === []) {
                return '';
            }

            return (string) json_encode(
                $rules,
                JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_THROW_ON_ERROR
            );
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion speculation rules: ' . $e->getMessage());

            return '';
        }
    }

    /**
     * @return array<string, list<array<string, mixed>>>
     */
    public function getRules(): array
    {
        $prefetch = $this->isPrefetchEnabled();
        $prerender = $this->isPrerenderEnabled();
        if (!$prefetch && !$prerender) {
            return [];
        }

        $rule = [
            'where' => [
                'and' => [
                    ['href_matches' => '/*'],
                    ['not' => ['href_matches' => $this->getExcludedPatterns()]],
                    ['not' => ['selector_matches' => self::EXCLUDED_SELECTORS]],
                ],
            ],
            'eagerness' => self::EAGERNESS,
        ];
        $rules = [];
        if ($prefetch) {
            $rules['prefetch'] = [$rule];
        }
        if ($prerender) {
            $rules['prerender'] = [$rule];
        }

        return $rules;
    }

    /**
     * @return list<string>
     */
    public function getExcludedPatterns(): array
    {
        $prefixes = array_values(array_unique([$this->getBasePathPattern(), '/*/']));
        $patterns = [];
        foreach ($prefixes as $prefix) {
            foreach (self::EXCLUDED_ROUTES as $route) {
                $patterns[] = $prefix . $route;
            }
        }

        return array_merge($patterns, self::EXCLUDED_ANYWHERE);
    }

    /**
     * The path of the store's link base URL with a leading and a trailing slash, its URL
     * pattern characters escaped (`/`, `/de/`, `/shop/index.php/`).
     */
    private function getBasePathPattern(): string
    {
        $store = $this->storeManager->getStore();
        $baseUrl = $store instanceof Store ? (string) $store->getBaseUrl(UrlInterface::URL_TYPE_LINK) : '';
        $path = trim((string) parse_url($baseUrl, PHP_URL_PATH), '/');
        if ($path === '') {
            return '/';
        }
        $escaped = str_replace(
            self::PATTERN_SPECIAL,
            array_map(static fn (string $char): string => '\\' . $char, self::PATTERN_SPECIAL),
            $path
        );

        return '/' . $escaped . '/';
    }
}
