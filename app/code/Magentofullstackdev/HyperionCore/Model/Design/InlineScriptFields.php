<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Design;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * Finds the design configuration fields that put a script on every page.
 *
 * Two fields of Content > Design > Configuration accept free markup that core
 * prints on every storefront page: "Scripts and Style Sheets" (in the head)
 * and "Miscellaneous HTML" (before the end of the body). Their value is read
 * as each store view gets it, inheritance included, and a field is reported
 * when it holds a script start tag. The value itself is never returned or
 * logged. Every store view is judged, whatever its theme.
 *
 * @internal
 */
class InlineScriptFields
{
    public const PATH_HEAD_INCLUDES = 'design/head/includes';
    public const PATH_ABSOLUTE_FOOTER = 'design/footer/absolute_footer';

    private const PATHS = [self::PATH_HEAD_INCLUDES, self::PATH_ABSOLUTE_FOOTER];

    /**
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Field and store view pairs that hold a script; empty when the configuration cannot be read.
     *
     * @return list<array{path: string, store: string, store_id: int}>
     */
    public function getPairs(): array
    {
        $pairs = [];
        try {
            foreach ($this->storeManager->getStores(false) as $store) {
                $storeId = (int)$store->getId();
                foreach (self::PATHS as $path) {
                    $value = $this->scopeConfig->getValue($path, ScopeInterface::SCOPE_STORE, $storeId);
                    if (is_string($value) && stripos($value, '<script') !== false) {
                        $pairs[] = ['path' => $path, 'store' => (string)$store->getName(), 'store_id' => $storeId];
                    }
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion: the design configuration cannot be checked for scripts: ' . $e->getMessage()
            );
            return [];
        }
        return $pairs;
    }
}
