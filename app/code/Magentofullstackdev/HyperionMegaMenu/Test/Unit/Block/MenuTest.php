<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Block;

use Magento\Framework\App\Cache\StateInterface;
use Magento\Framework\App\CacheInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\Element\Template\Context;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionMegaMenu\Block\Menu;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\GroupResolver;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Renderer;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Source;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Tree;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The block cache entry of a menu placed by widget or layout: a CMS block or page save
 * cleans only the bare `cms_b` / `cms_p` tag, so the entry carries it next to the precise
 * identities, while the identities sent to the page cache stay precise.
 *
 * @covers \Magentofullstackdev\HyperionMegaMenu\Block\Menu
 */
class MenuTest extends TestCase
{
    /**
     * @return array<string, array{0: string[], 1: string[]}>
     */
    public static function treeIdentities(): array
    {
        return [
            'a CMS block and a CMS page' => [
                ['hyperion_megamenu', 'hyperion_megamenu_g_7', 'cat_c_20', 'cms_b_3', 'cms_b_promo', 'cms_p_5'],
                ['block_html', 'hyperion_megamenu', 'hyperion_megamenu_g_7', 'cat_c_20', 'cms_b_3', 'cms_b_promo', 'cms_p_5', 'cms_b', 'cms_p'],
            ],
            'a CMS page only' => [
                ['hyperion_megamenu', 'hyperion_megamenu_g_7', 'cms_p_5', 'cms_p_6'],
                ['block_html', 'hyperion_megamenu', 'hyperion_megamenu_g_7', 'cms_p_5', 'cms_p_6', 'cms_p'],
            ],
            'no CMS content' => [
                ['hyperion_megamenu', 'hyperion_megamenu_g_7', 'cat_c_20', 'cat_p_9'],
                ['block_html', 'hyperion_megamenu', 'hyperion_megamenu_g_7', 'cat_c_20', 'cat_p_9'],
            ],
            'tags that only share a prefix' => [
                ['hyperion_megamenu', 'cms_block_x', 'cms_page_y'],
                ['block_html', 'hyperion_megamenu', 'cms_block_x', 'cms_page_y'],
            ],
        ];
    }

    /**
     * @param string[] $identities
     * @param string[] $expectedTags
     */
    #[DataProvider('treeIdentities')]
    public function testTheStoredEntryCarriesTheBareCmsTagsOfItsCmsIdentities(array $identities, array $expectedTags): void
    {
        $saved = null;
        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('save')->willReturnCallback(
            static function (string $data, string $key, array $tags, $lifetime) use (&$saved): bool {
                $saved = ['data' => $data, 'tags' => $tags, 'lifetime' => $lifetime];
                return true;
            }
        );
        $block = $this->block($identities, $cache);

        (new \ReflectionMethod(AbstractBlock::class, '_saveCache'))->invoke($block, '<nav>menu</nav>');

        self::assertSame(['data' => '<nav>menu</nav>', 'tags' => $expectedTags, 'lifetime' => 3600], $saved);
        self::assertSame($identities, $block->getIdentities(), 'the page cache gets the precise identities only');
    }

    public function testAMenuThatDoesNotResolveIsTaggedWithTheModuleTagOnly(): void
    {
        $saved = null;
        $cache = $this->createMock(CacheInterface::class);
        $cache->expects(self::once())->method('save')->willReturnCallback(
            static function (string $data, string $key, array $tags) use (&$saved): bool {
                $saved = $tags;
                return true;
            }
        );
        $block = $this->block(null, $cache);

        (new \ReflectionMethod(AbstractBlock::class, '_saveCache'))->invoke($block, '');

        self::assertSame(['block_html', 'hyperion_megamenu'], $saved);
        self::assertSame(['hyperion_megamenu'], $block->getIdentities());
    }

    /**
     * A widget block for the group `main` whose tree carries the given identities (null: no such group).
     *
     * @param string[]|null $identities
     */
    private function block(?array $identities, CacheInterface $cache): Menu
    {
        $store = $this->createStub(Store::class);
        $store->method('getWebsiteId')->willReturn(1);
        $store->method('getId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $cacheState = $this->createStub(StateInterface::class);
        $cacheState->method('isEnabled')->willReturn(true);

        $group = $this->createStub(Group::class);
        $groupResolver = $this->createStub(GroupResolver::class);
        $groupResolver->method('getByIdentifier')->willReturn($identities === null ? null : $group);
        $source = $this->createStub(Source::class);
        $source->method('getTreeForGroup')->willReturn(new Tree($group, [], $identities ?? []));

        return new Menu(
            $this->context(['cache' => $cache, 'cacheState' => $cacheState, 'storeManager' => $storeManager]),
            $groupResolver,
            $source,
            $this->createStub(Renderer::class),
            $this->createStub(HttpContext::class),
            $this->createStub(LoggerInterface::class),
            ['group_identifier' => 'main', 'cache_key' => 'hyperion_menu_test']
        );
    }

    /**
     * The block context with the given collaborators and a stub for every other argument.
     *
     * @param array<string, object> $dependencies
     */
    private function context(array $dependencies): Context
    {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $name = $parameter->getName();
            $type = $parameter->getType();
            if (isset($dependencies[$name])) {
                $arguments[$name] = $dependencies[$name];
            } elseif ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$name] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$name] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No stub for the context argument $%s.', $name));
            }
        }

        return new Context(...$arguments);
    }
}
