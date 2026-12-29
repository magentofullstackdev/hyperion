<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Model\Cache;

use Magento\Cms\Model\Block;
use Magento\Cms\Model\Page;
use Magento\Framework\App\Cache\Type\Block as BlockCache;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Serialize\SerializerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Tree;
use Psr\Log\LoggerInterface;

/**
 * Built menu trees in the `block_html` cache type, so that a cached menu
 * answers its emptiness, its identities and its markup without the item
 * query and the target collections.
 *
 * Key: group, store view, customer group, device, signed-in state and the
 * HTTP context vary string (currency and every other page cache variation).
 * Tags: the tree's identities plus the group tags, so the module's Flusher
 * (builder actions), a menu model save and core's own cleaning on a
 * product or category save (the precise `cat_p_<id>` / `cat_c_<id>` tags)
 * reach the entry. A CMS page or block save cleans only the bare `cms_p` /
 * `cms_b` tag in the application cache, so a tree that shows one carries
 * that bare tag as well (never in its identities: page tags stay precise).
 *
 * Nothing is stored while the request is degraded: a tree built after a
 * failure (a lost batch of targets, a block filter that printed a
 * fallback) is shown once and built again by the next request.
 *
 * @internal
 */
class TreeCache
{
    public const LIFETIME = 3600;

    private const KEY_PREFIX = 'HYPERION_MEGAMENU_TREE_';

    /**
     * Bare tags cleaned by `AbstractModel::cleanModelCache()` of an entity
     * whose identities are not its cache tags, by identity prefix.
     */
    private const BARE_TAGS = [
        Block::CACHE_TAG . '_' => Block::CACHE_TAG,
        Page::CACHE_TAG . '_' => Page::CACHE_TAG,
    ];

    public function __construct(
        private readonly BlockCache $cache,
        private readonly SerializerInterface $serializer,
        private readonly HttpContext $httpContext,
        private readonly DegradedResponse $degradedResponse,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The stored tree of the group for this context, or null (miss, unreadable entry, cache failure).
     */
    public function load(Group $group, int $storeId, int $customerGroupId, string $device, bool $loggedIn): ?Tree
    {
        $groupId = (int) $group->getId();
        try {
            $data = $this->cache->load($this->getKey($groupId, $storeId, $customerGroupId, $device, $loggedIn));
            if (!is_string($data) || $data === '') {
                return null;
            }
            $payload = $this->serializer->unserialize($data);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion mega menu: cached tree of group ' . $groupId . ' unreadable: ' . $e->getMessage());
            return null;
        }
        if (!is_array($payload)
            || ($payload['group'] ?? null) !== $groupId
            || !is_array($payload['nodes'] ?? null)
            || !is_array($payload['identities'] ?? null)
        ) {
            return null;
        }

        return new Tree($group, $payload['nodes'], array_values(array_map('strval', $payload['identities'])));
    }

    /**
     * Stores a built tree for this context, unless the request is degraded.
     */
    public function save(Tree $tree, int $storeId, int $customerGroupId, string $device, bool $loggedIn): void
    {
        if ($this->degradedResponse->isDegraded()) {
            return;
        }
        $groupId = (int) $tree->group->getId();
        try {
            $this->cache->save(
                (string) $this->serializer->serialize([
                    'group' => $groupId,
                    'nodes' => $tree->nodes,
                    'identities' => $tree->identities,
                ]),
                $this->getKey($groupId, $storeId, $customerGroupId, $device, $loggedIn),
                $this->getTags($tree),
                self::LIFETIME
            );
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion mega menu: tree of group ' . $groupId . ' not cached: ' . $e->getMessage());
        }
    }

    /**
     * The cache identifier of a tree for one context.
     */
    public function getKey(int $groupId, int $storeId, int $customerGroupId, string $device, bool $loggedIn): string
    {
        return self::KEY_PREFIX . hash('sha256', implode('|', [
            $groupId,
            $storeId,
            $customerGroupId,
            $device,
            $loggedIn ? '1' : '0',
            (string) $this->httpContext->getVaryString(),
        ]));
    }

    /**
     * The tags of a stored tree: its identities, the group tags and the bare CMS tags it needs.
     *
     * @return string[]
     */
    public function getTags(Tree $tree): array
    {
        $tags = array_merge($tree->identities, $tree->group->getIdentities(), [Group::CACHE_TAG]);
        foreach ($tree->identities as $identity) {
            foreach (self::BARE_TAGS as $prefix => $bare) {
                if (str_starts_with($identity, $prefix)) {
                    $tags[] = $bare;
                }
            }
        }

        return array_values(array_unique($tags));
    }
}
