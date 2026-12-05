<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Menu;

use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\GroupResolver;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Group\Collection;
use Magentofullstackdev\HyperionMegaMenu\Model\ResourceModel\Group\CollectionFactory;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Menu\GroupResolver
 */
class GroupResolverTest extends TestCase
{
    private DegradedResponse $degraded;

    protected function setUp(): void
    {
        $this->degraded = new DegradedResponse();
    }

    public function testGroupsThatFailToLoadAreLoggedAndMarkTheResponseDegraded(): void
    {
        $factory = $this->createMock(CollectionFactory::class);
        $factory->expects(self::once())->method('create')->willThrowException(new \RuntimeException('db down'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('db down'));
        $resolver = $this->resolver($factory, $logger);

        self::assertNull($resolver->resolveForWebsite(1, SourceInterface::DEVICE_DESKTOP));
        self::assertNull($resolver->getByIdentifier('main', 1), 'the failure is not retried within the request');
        self::assertTrue($this->degraded->isDegraded(), 'the category tree printed instead is not stored');
    }

    public function testLoadedGroupsLeaveTheResponseUndegraded(): void
    {
        $group = $this->createStub(Group::class);
        $group->method('appliesToWebsite')->willReturn(true);
        $group->method('appliesToDevice')->willReturn(true);
        $group->method('getIdentifier')->willReturn('main');
        $collection = $this->createStub(Collection::class);
        $collection->method('addFieldToFilter')->willReturnSelf();
        $collection->method('setOrder')->willReturnSelf();
        $collection->method('getItems')->willReturn([$group]);
        $factory = $this->createStub(CollectionFactory::class);
        $factory->method('create')->willReturn($collection);

        $resolver = $this->resolver($factory, $this->createStub(LoggerInterface::class));

        self::assertSame($group, $resolver->resolveForWebsite(1, SourceInterface::DEVICE_DESKTOP));
        self::assertSame($group, $resolver->getByIdentifier('main', 1));
        self::assertFalse($this->degraded->isDegraded());
    }

    public function testAnInstallWithoutActiveGroupsIsNotDegraded(): void
    {
        $collection = $this->createStub(Collection::class);
        $collection->method('addFieldToFilter')->willReturnSelf();
        $collection->method('setOrder')->willReturnSelf();
        $collection->method('getItems')->willReturn([]);
        $factory = $this->createStub(CollectionFactory::class);
        $factory->method('create')->willReturn($collection);

        $resolver = $this->resolver($factory, $this->createStub(LoggerInterface::class));

        self::assertNull($resolver->resolveForWebsite(1, SourceInterface::DEVICE_MOBILE));
        self::assertFalse($this->degraded->isDegraded(), 'no group is a valid answer, the category tree may be stored');
    }

    private function resolver(CollectionFactory $factory, LoggerInterface $logger): GroupResolver
    {
        return new GroupResolver(
            $factory,
            $this->createStub(StoreManagerInterface::class),
            $logger,
            $this->degraded
        );
    }
}
