<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Observer;

use Magento\Framework\App\Cache\TypeListInterface;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Cache\Type\Block as BlockCache;
use Magento\Framework\Event\ManagerInterface as EventManager;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magentofullstackdev\HyperionDelivery\Block\Product\DeliveryEstimate;
use Magentofullstackdev\HyperionDelivery\Model\Cache\Identities;
use Psr\Log\LoggerInterface;

/**
 * A save of the delivery settings purges the product pages that print the
 * estimate: the tag is cleaned in the application cache and dispatched as
 * `clean_cache_by_tags`, where core's observers clean the built-in page
 * cache and purge Varnish by tag. The product view block of the theme is
 * block cached without this tag, so the block cache type is cleaned too
 * (otherwise a purged page would be rebuilt from the old block). Never
 * throws: a failed flush is logged and the pages expire with their lifetime.
 */
class FlushEstimateCache implements ObserverInterface
{
    /**
     * @param CacheInterface $cache
     * @param TypeListInterface $cacheTypeList
     * @param EventManager $eventManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly CacheInterface $cache,
        private readonly TypeListInterface $cacheTypeList,
        private readonly EventManager $eventManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Flush.
     *
     * @param Observer $observer
     * @return void
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function execute(Observer $observer)
    {
        try {
            $this->cache->clean([DeliveryEstimate::CACHE_TAG]);
            $this->cacheTypeList->cleanType(BlockCache::TYPE_IDENTIFIER);
            $this->eventManager->dispatch(
                'clean_cache_by_tags',
                ['object' => new Identities([DeliveryEstimate::CACHE_TAG])]
            );
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion delivery: the delivery estimate cache flush failed', [
                'exception' => $e,
            ]);
        }
    }
}
