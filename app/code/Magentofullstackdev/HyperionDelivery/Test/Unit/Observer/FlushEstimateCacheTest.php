<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Observer;

use Magento\Framework\App\Cache\TypeListInterface;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\Event\ManagerInterface;
use Magento\Framework\Event\Observer;
use Magentofullstackdev\HyperionDelivery\Observer\FlushEstimateCache;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class FlushEstimateCacheTest extends TestCase
{
    public function testASettingsSavePurgesTheTaggedPages(): void
    {
        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('clean')->with(['hyperion_delivery_estimate']);
        $types = $this->createMock(TypeListInterface::class);
        $types->expects(self::once())->method('cleanType')->with('block_html');
        $events = $this->createMock(ManagerInterface::class);
        $events->expects(self::once())->method('dispatch')->with(
            'clean_cache_by_tags',
            self::callback(static fn (array $data): bool => $data['object'] instanceof IdentityInterface
                && $data['object']->getIdentities() === ['hyperion_delivery_estimate'])
        );

        (new FlushEstimateCache($cache, $types, $events, $this->createStub(LoggerInterface::class)))->execute(new Observer());
    }

    public function testAFailedFlushIsLogged(): void
    {
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('clean')->willThrowException(new \RuntimeException('redis down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        (new FlushEstimateCache(
            $cache,
            $this->createStub(TypeListInterface::class),
            $this->createStub(ManagerInterface::class),
            $logger
        ))->execute(new Observer());
    }
}
