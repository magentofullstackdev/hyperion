<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Menu;

use Magento\Customer\Model\Context as CustomerContext;
use Magento\Framework\App\Cache\Type\Block as BlockCache;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionMegaMenu\Model\Cache\TreeCache;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\GroupResolver;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Renderer;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Source;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\TargetResolver;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Targets;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Tree;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\TreeBuilder;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\TreeLoader;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Menu\Source
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Cache\TreeCache
 */
class SourceTest extends TestCase
{
    private const DESKTOP = SourceInterface::DEVICE_DESKTOP;

    private DegradedResponse $degraded;

    protected function setUp(): void
    {
        $this->degraded = new DegradedResponse();
    }

    public function testACacheMissBuildsOnceAndStoresTheTreeInTheBlockCache(): void
    {
        $loader = $this->createMock(TreeLoader::class);
        $loader->expects(self::once())->method('load')->with(7, 1)->willReturn($this->rows());
        $saved = [];
        $loadedKey = null;
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::once())->method('load')->willReturnCallback(
            static function (string $key) use (&$loadedKey) {
                $loadedKey = $key;
                return false;
            }
        );
        $cache->expects(self::once())->method('save')->willReturnCallback(
            static function (string $data, string $key, array $tags, ?int $lifetime) use (&$saved): bool {
                $saved = ['key' => $key, 'tags' => $tags, 'lifetime' => $lifetime];
                return true;
            }
        );
        $source = $this->source($loader, $this->resolverAnswering($this->targets()), $cache);

        self::assertTrue($source->isApplicable(self::DESKTOP));
        self::assertSame('nodes:i1,i2', $source->getHtml(self::DESKTOP));
        self::assertSame($this->identities(), $source->getIdentities(self::DESKTOP), 'the page tags carry no bare CMS tag');

        self::assertSame($loadedKey, $saved['key']);
        self::assertSame(TreeCache::LIFETIME, $saved['lifetime']);
        self::assertSame(3600, $saved['lifetime']);
        $tags = $saved['tags'];
        sort($tags);
        self::assertSame(
            ['cat_c_20', 'cms_b', 'cms_b_9', 'cms_p', 'cms_p_4', 'hyperion_megamenu', 'hyperion_megamenu_g_7'],
            $tags,
            'the identities, the group tags, and the bare CMS tags that a CMS page or block save cleans in the application cache'
        );
    }

    public function testACacheHitAnswersApplicabilityKeyIdentitiesAndMarkupWithoutABuild(): void
    {
        $stored = $this->storedPayload($this->rows(), $this->targets());
        $loader = $this->createMock(TreeLoader::class);
        $loader->expects(self::never())->method('load');
        $resolver = $this->createMock(TargetResolver::class);
        $resolver->expects(self::never())->method('resolve');
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::once())->method('load')->with($stored['key'])->willReturn($stored['data']);
        $cache->expects(self::never())->method('save');
        $source = $this->source($loader, $resolver, $cache);

        self::assertTrue($source->isApplicable(self::DESKTOP));
        self::assertSame(['megamenu_7', 'auth_0'], $source->getCacheKeyInfo(self::DESKTOP));
        self::assertSame($this->identities(), $source->getIdentities(self::DESKTOP));
        self::assertSame('nodes:i1,i2', $source->getHtml(self::DESKTOP));
    }

    public function testAnEmptyGroupIsNotApplicableAndItsEmptinessComesFromTheCache(): void
    {
        $stored = $this->storedPayload([], new Targets());
        $loader = $this->createMock(TreeLoader::class);
        $loader->expects(self::never())->method('load');
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::once())->method('load')->willReturn($stored['data']);
        $source = $this->source($loader, $this->createStub(TargetResolver::class), $cache);

        self::assertFalse($source->isApplicable(self::DESKTOP), 'the category tree renders instead');
        self::assertSame(['hyperion_megamenu', 'hyperion_megamenu_g_7'], $source->getIdentities(self::DESKTOP));
    }

    public function testTheKeyPartsNeedNeitherATreeNorTheCache(): void
    {
        $loader = $this->createMock(TreeLoader::class);
        $loader->expects(self::never())->method('load');
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::never())->method('load');
        $source = $this->source($loader, $this->createStub(TargetResolver::class), $cache, ['auth' => true, 'group' => 1]);

        self::assertSame(['megamenu_7', 'auth_1'], $source->getCacheKeyInfo(self::DESKTOP));
    }

    public function testNothingIsStoredWhileTheResponseIsDegraded(): void
    {
        $this->degraded->mark();
        $loader = $this->createStub(TreeLoader::class);
        $loader->method('load')->willReturn($this->rows());
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::once())->method('load')->willReturn(false);
        $cache->expects(self::never())->method('save');
        $source = $this->source($loader, $this->resolverAnswering($this->targets()), $cache);

        self::assertTrue($source->isApplicable(self::DESKTOP), 'the visitor still gets the menu');
    }

    public function testAFailedBuildIsNotStoredAndFallsBackToTheCategoryTree(): void
    {
        $loader = $this->createStub(TreeLoader::class);
        $loader->method('load')->willThrowException(new \RuntimeException('db down'));
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::once())->method('load')->willReturn(false);
        $cache->expects(self::never())->method('save');
        $source = $this->source($loader, $this->createStub(TargetResolver::class), $cache);

        self::assertFalse($source->isApplicable(self::DESKTOP));
        self::assertTrue($this->degraded->isDegraded());
    }

    public function testAnUnreadableEntryIsRebuiltAndStoredAgain(): void
    {
        $loader = $this->createMock(TreeLoader::class);
        $loader->expects(self::once())->method('load')->willReturn($this->rows());
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::once())->method('load')->willReturn('{"group":3,"nodes":[]}');
        $cache->expects(self::once())->method('save')->willReturn(true);
        $source = $this->source($loader, $this->resolverAnswering($this->targets()), $cache);

        self::assertTrue($source->isApplicable(self::DESKTOP), 'an entry of another group is not trusted');
    }

    public function testWithoutAGroupNothingIsReadAndTheGroupTagStays(): void
    {
        $cache = $this->createMock(BlockCache::class);
        $cache->expects(self::never())->method('load');
        $source = $this->source(
            $this->createStub(TreeLoader::class),
            $this->createStub(TargetResolver::class),
            $cache,
            ['group_found' => false]
        );

        self::assertFalse($source->isApplicable(self::DESKTOP));
        self::assertSame([], $source->getCacheKeyInfo(self::DESKTOP));
        self::assertSame(['hyperion_megamenu'], $source->getIdentities(self::DESKTOP), 'the first group saved purges the category menus');
    }

    public function testTheEntryKeyFollowsStoreCustomerGroupDeviceSignInAndVaryString(): void
    {
        $base = ['store' => 1, 'group' => 0, 'auth' => false, 'vary' => 'abc'];
        $keys = [
            'base' => $this->loadKey($base, self::DESKTOP),
            'same' => $this->loadKey($base, self::DESKTOP),
            'store' => $this->loadKey(['store' => 2] + $base, self::DESKTOP),
            'customer group' => $this->loadKey(['group' => 1] + $base, self::DESKTOP),
            'sign in' => $this->loadKey(['auth' => true] + $base, self::DESKTOP),
            'vary string' => $this->loadKey(['vary' => 'def'] + $base, self::DESKTOP),
            'device' => $this->loadKey($base, SourceInterface::DEVICE_MOBILE),
        ];

        self::assertSame($keys['base'], $keys['same']);
        unset($keys['same']);
        self::assertCount(6, array_unique($keys), 'every context value is part of the key');
    }

    /**
     * @param array<string, mixed> $context
     */
    private function loadKey(array $context, string $device): string
    {
        $key = '';
        $cache = $this->createStub(BlockCache::class);
        $cache->method('load')->willReturnCallback(static function (string $id) use (&$key) {
            $key = $id;
            return false;
        });
        $loader = $this->createStub(TreeLoader::class);
        $loader->method('load')->willReturn([]);
        $this->source($loader, $this->resolverAnswering(new Targets()), $cache, $context)->isApplicable($device);

        return $key;
    }

    /**
     * What a first request stores for the rows and targets.
     *
     * @param array<int, array<string, mixed>> $rows
     * @return array{key: string, data: string}
     */
    private function storedPayload(array $rows, Targets $targets): array
    {
        $stored = ['key' => '', 'data' => ''];
        $loader = $this->createStub(TreeLoader::class);
        $loader->method('load')->willReturn($rows);
        $cache = $this->createStub(BlockCache::class);
        $cache->method('load')->willReturn(false);
        $cache->method('save')->willReturnCallback(static function (string $data, string $key) use (&$stored): bool {
            $stored = ['key' => $key, 'data' => $data];
            return true;
        });
        $this->source($loader, $this->resolverAnswering($targets), $cache)->isApplicable(self::DESKTOP);
        self::assertNotSame('', $stored['data'], 'the first request stores the tree');

        return $stored;
    }

    private function resolverAnswering(Targets $targets): TargetResolver
    {
        $resolver = $this->createStub(TargetResolver::class);
        $resolver->method('resolve')->willReturn($targets);

        return $resolver;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function rows(): array
    {
        $row = [
            'group_id' => 7, 'parent_id' => 0, 'level' => 0, 'url_target' => '_self', 'dropdown_width' => 0,
            'is_container' => 1, 'custom_class' => '', 'nofollow' => 0, 'customer_group_ids' => null, 'store_ids' => null,
            'children_depth' => 0, 'title' => '', 'badge_text' => null, 'badge_color' => null, 'is_active' => 1, 'position' => 1,
        ];

        return [
            1 => ['item_id' => 1, 'item_type' => 'category', 'item_target_value' => '20'] + $row,
            2 => ['item_id' => 2, 'item_type' => 'cms_block', 'item_target_value' => 'promo', 'title' => 'Promo'] + $row,
        ];
    }

    private function targets(): Targets
    {
        return new Targets(
            [20 => ['id' => 20, 'name' => 'Women', 'url' => '/women.html', 'level' => 2, 'parent_id' => 2, 'children' => []]],
            [],
            [],
            ['promo' => '<p>Promo</p>'],
            ['cat_c_20', 'cms_b_9', 'cms_p_4']
        );
    }

    /**
     * @return string[]
     */
    private function identities(): array
    {
        return ['hyperion_megamenu', 'hyperion_megamenu_g_7', 'cat_c_20', 'cms_b_9', 'cms_p_4'];
    }

    /**
     * @param array<string, mixed> $context store, group, auth, vary, group_found
     */
    private function source(TreeLoader $loader, TargetResolver $resolver, BlockCache $cache, array $context = []): Source
    {
        $context += ['store' => 1, 'group' => 0, 'auth' => false, 'vary' => 'abc', 'group_found' => true];
        $group = $this->createStub(Group::class);
        $group->method('getId')->willReturn(7);
        $group->method('getIdentities')->willReturn(['hyperion_megamenu', 'hyperion_megamenu_g_7']);
        $groupResolver = $this->createStub(GroupResolver::class);
        $groupResolver->method('resolve')->willReturn($context['group_found'] ? $group : null);

        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn($context['store']);
        $store->method('getWebsiteId')->willReturn(1);
        $store->method('getBaseUrl')->willReturn('https://shop.test/');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getValue')->willReturnMap([
            [CustomerContext::CONTEXT_GROUP, $context['group'] === 0 ? null : (string) $context['group']],
            [CustomerContext::CONTEXT_AUTH, $context['auth']],
        ]);
        $httpContext->method('getVaryString')->willReturn($context['vary']);

        $logger = $this->createStub(LoggerInterface::class);
        $url = $this->createStub(UrlInterface::class);
        $builder = new TreeBuilder($loader, $resolver, $url, $storeManager, $logger, $this->degraded);
        $renderer = $this->createStub(Renderer::class);
        $renderer->method('render')->willReturnCallback(
            static fn (Tree $tree): string => 'nodes:' . implode(',', array_column($tree->nodes, 'id'))
        );
        $treeCache = new TreeCache($cache, new Json(), $httpContext, $this->degraded, $logger);

        return new Source($groupResolver, $builder, $renderer, $storeManager, $httpContext, $treeCache, $logger);
    }
}
