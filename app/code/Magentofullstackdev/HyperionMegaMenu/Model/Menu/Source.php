<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\Menu;

use Magento\Customer\Model\Context as CustomerContext;
use Magento\Customer\Model\Group as CustomerGroup;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionMegaMenu\Model\Cache\TreeCache;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use Psr\Log\LoggerInterface;

/**
 * The mega menu as a navigation source: applies when an active group
 * matches the website and the device AND has items to show.
 *
 * The cache key parts depend on the resolved group only. Emptiness,
 * identities and markup come from the built tree, read from the block
 * cache (`TreeCache`, at most one read per group and device and request);
 * only a miss builds it, once, and stores it. The customer group and the
 * login state come from the HTTP context (page cache key state), never
 * from the session.
 */
class Source implements SourceInterface, ResetAfterRequestInterface
{
    /** @var array<string, Tree> by group id and device */
    private array $trees = [];

    public function __construct(
        private readonly GroupResolver $groupResolver,
        private readonly TreeBuilder $treeBuilder,
        private readonly Renderer $renderer,
        private readonly StoreManagerInterface $storeManager,
        private readonly HttpContext $httpContext,
        private readonly TreeCache $treeCache,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function isApplicable(string $device): bool
    {
        $tree = $this->getTree($device);

        return $tree !== null && !$tree->isEmpty();
    }

    /**
     * @inheritDoc
     */
    public function getHtml(string $device): string
    {
        $tree = $this->getTree($device);

        return $tree === null ? '' : $this->renderer->render($tree, $device);
    }

    /**
     * @inheritDoc
     */
    public function getIdentities(string $device): array
    {
        $tree = $this->getTree($device);

        // Without a group the menu still depends on the groups: saving the
        // first one must purge the category menus cached meanwhile.
        return $tree === null ? [Group::CACHE_TAG] : $tree->identities;
    }

    /**
     * @inheritDoc
     */
    public function getCacheKeyInfo(string $device): array
    {
        $group = $this->groupResolver->resolve($device);

        return $group === null ? [] : ['megamenu_' . (int) $group->getId(), 'auth_' . ($this->isLoggedIn() ? '1' : '0')];
    }

    /**
     * The tree of a group for the current store and visitor context (also the widget / block path):
     * read from the block cache, built and stored on a miss.
     */
    public function getTreeForGroup(Group $group, string $device): Tree
    {
        $memo = (int) $group->getId() . ':' . $device;
        if (isset($this->trees[$memo])) {
            return $this->trees[$memo];
        }
        $storeId = $this->getStoreId();
        $customerGroupId = $this->getCustomerGroupId();
        $loggedIn = $this->isLoggedIn();
        $tree = $this->treeCache->load($group, $storeId, $customerGroupId, $device, $loggedIn);
        if ($tree === null) {
            $tree = $this->treeBuilder->build($group, $storeId, $customerGroupId, $device, $loggedIn);
            $this->treeCache->save($tree, $storeId, $customerGroupId, $device, $loggedIn);
        }

        return $this->trees[$memo] = $tree;
    }

    /**
     * A new request resolves and reads its trees again (application servers keep the instance).
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->trees = [];
    }

    private function getTree(string $device): ?Tree
    {
        $group = $this->groupResolver->resolve($device);

        return $group === null ? null : $this->getTreeForGroup($group, $device);
    }

    private function getStoreId(): int
    {
        try {
            return (int) $this->storeManager->getStore()->getId();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion mega menu: no current store: ' . $e->getMessage());
            return 0;
        }
    }

    private function getCustomerGroupId(): int
    {
        return (int) $this->httpContext->getValue(CustomerContext::CONTEXT_GROUP) ?: CustomerGroup::NOT_LOGGED_IN_ID;
    }

    private function isLoggedIn(): bool
    {
        return (bool) $this->httpContext->getValue(CustomerContext::CONTEXT_AUTH);
    }
}
