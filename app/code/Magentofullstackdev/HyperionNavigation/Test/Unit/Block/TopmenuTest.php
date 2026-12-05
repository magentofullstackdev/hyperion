<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Test\Unit\Block;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Data\Tree;
use Magento\Framework\Data\Tree\Node;
use Magento\Framework\Data\Tree\NodeFactory;
use Magento\Framework\Data\TreeFactory;
use Magento\Framework\Escaper;
use Magento\Framework\Event\ManagerInterface;
use Magento\Framework\Translate\InlineInterface;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\Element\Template\Context;
use Magento\Framework\View\LayoutInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Block\AssetManifest;
use Magentofullstackdev\HyperionCore\Block\EsiFragment;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionNavigation\Block\Topmenu;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourcePool;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The category navigation markup: the submenu toggle with the sprite chevron,
 * neutral root links, the configured depth and the drawer branches; the block
 * cache key, the identities it reports where it renders, and the fallback to
 * the category tree when a navigation source fails.
 *
 * @covers \Magentofullstackdev\HyperionNavigation\Block\Topmenu
 */
class TopmenuTest extends TestCase
{
    public function testANestedSubmenuToggleIsALabeledButtonHiddenFromTheDesktopBreakpoint(): void
    {
        self::assertSame(
            '<button type="button" class="lg:hidden p-3 text-muted hover:text-primary focus:outline-none'
            . ' focus:ring-2 focus:ring-primary rounded" aria-label="Toggle&#x20;submenu&#x20;for&#x20;Gear&#x20;&amp;&#x20;Bags"'
            . ' aria-expanded="false" data-hyperion-submenu-toggle>'
            . '<svg class="w-4 h-4 transition-transform" aria-hidden="true" focusable="false">'
            . '<use href="#hi-chevron-down"/></svg></button>',
            $this->toggle(['chevron-down'], null, 2)
        );
    }

    public function testARootSubmenuToggleCarriesTheRootMarkerAndShowsAtEveryWidth(): void
    {
        self::assertSame(
            '<button type="button" class="p-3 text-muted hover:text-primary focus:outline-none'
            . ' focus:ring-2 focus:ring-primary rounded" aria-label="Toggle&#x20;submenu&#x20;for&#x20;Gear&#x20;&amp;&#x20;Bags"'
            . ' aria-expanded="false" data-hyperion-submenu-toggle data-hyperion-root-toggle>'
            . '<svg class="w-4 h-4 transition-transform" aria-hidden="true" focusable="false">'
            . '<use href="#hi-chevron-down"/></svg></button>',
            $this->toggle(['chevron-down'], null, 1)
        );
    }

    public function testOnlyTheRootItemOfTheDesktopTreeGetsTheRootToggle(): void
    {
        $html = $this->renderItem($this->block(), $this->gearTree());

        self::assertSame(2, substr_count($html, 'data-hyperion-submenu-toggle'), 'Gear & Bags and Bags have children');
        self::assertSame(1, substr_count($html, 'data-hyperion-root-toggle'), 'only the root item');
        self::assertStringContainsString(
            '>Gear &amp; Bags</a><button type="button" class="p-3 ',
            $html,
            'the root button follows the root link'
        );
        self::assertStringContainsString(
            '>Bags</a><button type="button" class="lg:hidden p-3 ',
            $html,
            'the nested button keeps its markup'
        );
    }

    public function testARootItemWithoutChildrenPrintsNoToggle(): void
    {
        $leaf = new Node(['id' => 'category-node-9', 'name' => 'Sale', 'url' => 'https://store.test/sale.html'], 'id', new Tree());

        $html = $this->renderItem($this->block(), $leaf);

        self::assertStringNotContainsString('<button', $html);
    }

    public function testTheDrawerTreeHasNoRootToggle(): void
    {
        $html = $this->renderItem($this->block(['device' => 'mobile']), $this->gearTree());

        self::assertStringNotContainsString('data-hyperion-root-toggle', $html, 'a drawer row is its own disclosure button');
    }

    public function testALinkIsNamedByItsVisibleTextOnly(): void
    {
        $html = $this->renderItem($this->block([], 0), $this->gearTree());

        self::assertStringContainsString(
            '<a href="https://store.test/gear.html" class="flex-1 px-4 py-3 lg:py-2 text-secondary font-medium'
            . ' hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded">Gear &amp; Bags</a>',
            $html
        );
        self::assertStringContainsString('focus:ring-primary rounded whitespace-nowrap">Backpacks</a>', $html);
        self::assertSame(2, substr_count($html, 'aria-label='), 'only the two toggle buttons carry a label');
    }

    public function testCoreMenuMarkupIsNeverRenderedWhileTheTreeEventsStillRun(): void
    {
        $events = $this->createMock(ManagerInterface::class);
        $events->expects(self::exactly(2))->method('dispatch')->with(self::logicalOr(
            'page_block_html_topmenu_gethtml_before',
            'page_block_html_topmenu_gethtml_after'
        ));

        $block = $this->block([], 4, ['chevron-down'], null, [
            'eventManager' => $events,
            'nodeFactory' => $this->nodeFactoryWith($this->gearTree()),
            'treeFactory' => $this->treeFactory(),
        ]);

        self::assertSame('', $block->getHtml(), 'the populated tree is rendered by getMenuHtml() only');
    }

    public function testWithoutTheSymbolTheToggleKeepsItsButtonAndLogs(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('warning')
            ->with(self::stringContains('not in the sprite'), ['icon' => 'chevron-down']);

        $html = $this->toggle([], $logger);

        self::assertStringContainsString('data-hyperion-submenu-toggle></button>', $html);
    }

    public function testDesktopRootLinksAreNeutralTextThatTurnsPrimaryOnHover(): void
    {
        $html = $this->renderItem($this->block(), $this->gearTree());

        self::assertStringContainsString(
            '<a href="https://store.test/gear.html" class="flex-1 px-4 py-3 lg:py-2 text-secondary font-medium'
            . ' hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded"',
            $html
        );
        self::assertStringNotContainsString('hover:text-accent', $html);
        self::assertStringNotContainsString('data-hyperion-shop-all', $html, 'the desktop tree has no Shop all rows');
    }

    public function testTheTreeStopsAtTheConfiguredDepth(): void
    {
        $html = $this->renderItem($this->block([], 2), $this->gearTree());

        self::assertStringContainsString('>Bags</a>', $html);
        self::assertStringNotContainsString('Backpacks', $html, 'a third level is not rendered');
        self::assertSame(1, substr_count($html, 'data-hyperion-submenu-toggle'), 'Bags has no toggle any more');
    }

    public function testADepthOfZeroRendersEveryLevel(): void
    {
        $html = $this->renderItem($this->block([], 0), $this->gearTree());

        self::assertStringContainsString('>Backpacks</a>', $html);
        self::assertSame(2, substr_count($html, 'data-hyperion-submenu-toggle'));
    }

    public function testTheDepthComesFromTheConfigurationAndIsNeverNegative(): void
    {
        self::assertSame(3, $this->block([], 3)->getMaxDepth());
        self::assertSame(0, $this->block([], -2)->getMaxDepth(), 'a negative value means no limit');
    }

    public function testADrawerBranchIsADisclosureButtonAndStartsWithShopAll(): void
    {
        $html = $this->renderItem($this->block(['device' => 'mobile']), $this->gearTree());

        self::assertStringContainsString(
            '<div class="flex items-center justify-between"><button type="button" class="flex-1 inline-flex items-center'
            . ' justify-between gap-2 min-h-11 px-4 py-3 text-start text-secondary font-medium hover:text-primary'
            . ' focus:outline-none focus:ring-2 focus:ring-primary rounded" aria-expanded="false"'
            . ' data-hyperion-submenu-toggle data-hyperion-branch-toggle><span>Gear &amp; Bags</span>'
            . '<svg class="w-4 h-4 shrink-0 transition-transform" aria-hidden="true" focusable="false">'
            . '<use href="#hi-chevron-down"/></svg></button></div>'
            . '<ul class="hidden ms-4 border-s border-subtle" data-hyperion-submenu>'
            . '<li><a href="https://store.test/gear.html" class="block px-4 py-3 text-secondary font-semibold'
            . ' hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded"'
            . ' data-hyperion-shop-all>Shop all Gear &amp; Bags</a></li>',
            $html
        );
        self::assertStringContainsString('data-hyperion-shop-all>Shop all Bags</a></li>', $html, 'nested branches repeat their name');
        self::assertStringContainsString('>Backpacks</a>', $html, 'a leaf stays a link');
        self::assertSame(2, substr_count($html, 'data-hyperion-shop-all'));
        self::assertStringNotContainsString('aria-label="Toggle', $html, 'the button is named by its visible text');
        self::assertStringNotContainsString('<a href="https://store.test/gear.html" class="flex-1', $html, 'the row is no link');
    }

    public function testTheCacheKeyHoldsTheVaryStringAndAsksTheSourceOnlyForItsKeyPart(): void
    {
        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getVaryString')->willReturn('5f1d0c');
        $source = $this->createMock(SourceInterface::class);
        $source->expects(self::once())->method('getCacheKeyInfo')->with('desktop')->willReturn(['megamenu_74']);
        $source->expects(self::never())->method('getHtml');
        $source->expects(self::never())->method('getIdentities');
        $pool = $this->createMock(SourcePool::class);
        $pool->expects(self::once())->method('resolve')->with('desktop')->willReturn($source);
        $pool->expects(self::never())->method('getIdentities');

        $key = $this->block([], 4, ['chevron-down'], null, [
            'httpContext' => $httpContext,
            'sourcePool' => $pool,
            'storeManager' => $this->storeManager(),
        ])->getCacheKeyInfo();

        self::assertContains('vary=5f1d0c', $key);
        self::assertContains('megamenu_74', $key);
        self::assertContains('device_desktop', $key);
    }

    public function testTheCacheKeyOfACustomerContextDiffersFromTheGuestKey(): void
    {
        $keys = [];
        foreach (['', 'a9c3e1'] as $vary) {
            $httpContext = $this->createStub(HttpContext::class);
            $httpContext->method('getVaryString')->willReturn($vary === '' ? null : $vary);
            $keys[] = $this->block([], 4, ['chevron-down'], null, [
                'httpContext' => $httpContext,
                'storeManager' => $this->storeManager(),
            ])->getCacheKeyInfo();
        }

        self::assertNotSame($keys[0], $keys[1]);
    }

    public function testUnderAnEdgeIncludeTheBlockReportsNoIdentities(): void
    {
        $pool = $this->createMock(SourcePool::class);
        $pool->expects(self::never())->method('getIdentities');
        $pool->expects(self::never())->method('resolve');

        $block = $this->block([], 4, ['chevron-down'], null, [
            'sourcePool' => $pool,
            'layout' => $this->layoutWithParent($this->esiParent(true)),
        ]);

        self::assertSame([], $block->getIdentities());
    }

    /**
     * @return array<string, array{string}>
     */
    public static function inlineParentProvider(): array
    {
        return [
            'no parent (the fragment layout)' => ['none'],
            'an edge fragment rendering its inline child' => ['inline'],
            'a parent that is no edge fragment' => ['plain'],
        ];
    }

    #[DataProvider('inlineParentProvider')]
    public function testARenderedMenuReportsTheIdentitiesOfItsSources(string $parent): void
    {
        $pool = $this->createMock(SourcePool::class);
        $pool->expects(self::once())->method('getIdentities')->with('mobile')
            ->willReturn(['hyperion_megamenu', 'cat_c_3']);
        $parentBlock = match ($parent) {
            'inline' => $this->esiParent(false),
            'plain' => $this->createStub(Template::class),
            default => false,
        };

        $block = $this->block(['device' => 'mobile'], 4, ['chevron-down'], null, [
            'sourcePool' => $pool,
            'layout' => $this->layoutWithParent($parentBlock),
        ]);

        self::assertSame(['hyperion_megamenu', 'cat_c_3'], $block->getIdentities());
    }

    public function testAFailingSourceRendersTheCategoryTreeAndMarksTheResponseDegraded(): void
    {
        $source = $this->createStub(SourceInterface::class);
        $source->method('getHtml')->willThrowException(new \RuntimeException('tree unavailable'));
        $pool = $this->createStub(SourcePool::class);
        $pool->method('resolve')->willReturn($source);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('tree unavailable'));
        $degraded = new DegradedResponse();

        $html = $this->block([], 4, ['chevron-down'], null, [
            'sourcePool' => $pool,
            'logger' => $logger,
            'degradedResponse' => $degraded,
            'nodeFactory' => $this->nodeFactoryWith($this->gearTree()),
            'treeFactory' => $this->treeFactory(),
        ])->getMenuHtml();

        self::assertStringContainsString('data-hyperion-topmenu', $html, 'the category tree renders instead');
        self::assertStringContainsString('>Gear &amp; Bags</a>', $html);
        self::assertTrue($degraded->isDegraded(), 'the answer must not be stored');
    }

    public function testAWorkingSourceRendersItsMarkupAndLeavesTheResponseStorable(): void
    {
        $source = $this->createStub(SourceInterface::class);
        $source->method('getHtml')->willReturn('<ul data-hyperion-topmenu data-hyperion-megamenu="main"></ul>');
        $pool = $this->createStub(SourcePool::class);
        $pool->method('resolve')->willReturn($source);
        $degraded = new DegradedResponse();

        $html = $this->block([], 4, ['chevron-down'], null, [
            'sourcePool' => $pool,
            'degradedResponse' => $degraded,
        ])->getMenuHtml();

        self::assertSame('<ul data-hyperion-topmenu data-hyperion-megamenu="main"></ul>', $html);
        self::assertFalse($degraded->isDegraded());
    }

    /**
     * @return array<string, array{bool}>
     */
    public static function failingSourceKeyProvider(): array
    {
        return [
            'the source fails to give its key part' => [false],
            'the source fails to resolve' => [true],
        ];
    }

    #[DataProvider('failingSourceKeyProvider')]
    public function testASourceThatFailsWhileTheKeyIsBuiltLeavesTheKeyWithoutItsPartAndMarksTheResponseDegraded(
        bool $resolveFails
    ): void {
        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getVaryString')->willReturn('5f1d0c');
        $source = $this->createStub(SourceInterface::class);
        $source->method('getCacheKeyInfo')->willThrowException(new \RuntimeException('groups unavailable'));
        $pool = $this->createStub(SourcePool::class);
        if ($resolveFails) {
            $pool->method('resolve')->willThrowException(new \RuntimeException('groups unavailable'));
        } else {
            $pool->method('resolve')->willReturn($source);
        }
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('groups unavailable'));
        $degraded = new DegradedResponse();

        $key = $this->block([], 4, ['chevron-down'], null, [
            'httpContext' => $httpContext,
            'sourcePool' => $pool,
            'logger' => $logger,
            'degradedResponse' => $degraded,
            'storeManager' => $this->storeManager(),
        ])->getCacheKeyInfo();

        self::assertContains('vary=5f1d0c', $key);
        self::assertContains('device_desktop', $key);
        self::assertTrue($degraded->isDegraded(), 'the menu rendered with this key must not be stored');
    }

    public function testAFailingCategoryTreeRendersNothingAndMarksTheResponseDegraded(): void
    {
        $nodeFactory = $this->createStub(NodeFactory::class);
        $nodeFactory->method('create')->willThrowException(new \RuntimeException('category tree unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('category tree unavailable'));
        $degraded = new DegradedResponse();

        $html = $this->block([], 4, ['chevron-down'], null, [
            'nodeFactory' => $nodeFactory,
            'logger' => $logger,
            'degradedResponse' => $degraded,
        ])->getMenuHtml();

        self::assertSame('', $html);
        self::assertTrue($degraded->isDegraded(), 'an empty menu must not be stored');
    }

    /**
     * @return array<string, array{string[], string[]}>
     */
    public static function cmsIdentityProvider(): array
    {
        return [
            'a CMS block and a CMS page in the menu' => [
                ['hyperion_megamenu', 'cat_c_3', 'cms_b_12', 'cms_b_14', 'cms_p_4'],
                ['cms_b', 'cms_p'],
            ],
            'only a CMS block' => [['hyperion_megamenu', 'cms_b_12'], ['cms_b']],
            'no CMS content' => [['hyperion_megamenu', 'cat_c_3'], []],
        ];
    }

    /**
     * @param string[] $identities
     * @param string[] $bareTags
     */
    #[DataProvider('cmsIdentityProvider')]
    public function testTheBlockCacheEntryCarriesTheBareCmsTagsAModelSaveCleans(array $identities, array $bareTags): void
    {
        $pool = $this->createStub(SourcePool::class);
        $pool->method('getIdentities')->willReturn($identities);
        $block = $this->block([], 4, ['chevron-down'], null, ['sourcePool' => $pool]);

        $tags = (array) (new \ReflectionMethod(Topmenu::class, 'getCacheTags'))->invoke($block);

        self::assertContains('block_html', $tags);
        foreach ($identities as $identity) {
            self::assertContains($identity, $tags);
        }
        foreach (['cms_b', 'cms_p'] as $bare) {
            if (in_array($bare, $bareTags, true)) {
                self::assertContains($bare, $tags);
            } else {
                self::assertNotContains($bare, $tags);
            }
        }
        self::assertSame(count($tags), count(array_unique($tags)), 'every tag once');
        self::assertSame($identities, $block->getIdentities(), 'the page tags never carry the bare CMS tags');
    }

    private function storeManager(): StoreManagerInterface
    {
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(1);
        $store->method('getCode')->willReturn('en_us');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return $storeManager;
    }

    private function esiParent(bool $supportsEsi): EsiFragment
    {
        $parent = $this->createStub(EsiFragment::class);
        $parent->method('supportsEsi')->willReturn($supportsEsi);

        return $parent;
    }

    /**
     * A layout in which the block's parent is the given block (false: no parent).
     */
    private function layoutWithParent(EsiFragment|Template|false $parent): LayoutInterface
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getParentName')->willReturn($parent === false ? false : 'hyperion.topmenu');
        $layout->method('getBlock')->willReturn($parent);

        return $layout;
    }

    /**
     * The root node of the category tree, holding the given top level item.
     */
    private function nodeFactoryWith(Node $item): NodeFactory
    {
        $root = new Node([], 'root', new Tree());
        $root->addChild($item);
        $factory = $this->createStub(NodeFactory::class);
        $factory->method('create')->willReturn($root);

        return $factory;
    }

    private function treeFactory(): TreeFactory
    {
        $factory = $this->createStub(TreeFactory::class);
        $factory->method('create')->willReturn(new Tree());

        return $factory;
    }

    /**
     * @param string[] $symbols
     */
    private function toggle(array $symbols, ?LoggerInterface $iconLogger = null, int $depth = 2): string
    {
        $block = $this->block([], 4, $symbols, $iconLogger);
        $item = new Node(['id' => 'category-node-4', 'name' => 'Gear & Bags'], 'id', $this->createStub(Tree::class));

        return (string) (new \ReflectionMethod(Topmenu::class, 'renderToggleButton'))->invoke($block, $item, $depth);
    }

    /**
     * @param array<string, mixed> $data
     * @param string[] $symbols
     * @param array<string, object> $dependencies constructor arguments of the block or of its context, by name
     */
    private function block(
        array $data = [],
        int $maxDepth = 4,
        array $symbols = ['chevron-down'],
        ?LoggerInterface $iconLogger = null,
        array $dependencies = []
    ): Topmenu {
        $escaper = $this->escaper();
        $manifest = $this->createStub(AssetManifest::class);
        $manifest->method('getIconSymbols')->willReturn($symbols);
        $icon = new Icon($manifest, $escaper, $iconLogger ?? $this->createStub(LoggerInterface::class));
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $path === Topmenu::XML_PATH_MAX_DEPTH ? (string) $maxDepth : null
        );

        $own = array_merge(
            [
                'context' => $this->templateContext($escaper, $scopeConfig, $dependencies),
                'icon' => $icon,
                'degradedResponse' => new DegradedResponse(),
                'data' => $data,
            ],
            $dependencies
        );
        $arguments = [];
        foreach ((new \ReflectionClass(Topmenu::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $name = $parameter->getName();
            $type = $parameter->getType();
            if (array_key_exists($name, $own)) {
                $arguments[$name] = $own[$name];
            } elseif ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$name] = $this->createStub($class);
            } else {
                self::fail(sprintf('No argument for the block parameter $%s.', $name));
            }
        }

        return new Topmenu(...$arguments);
    }

    /**
     * Gear & Bags > Bags > Backpacks: three levels.
     */
    private function gearTree(): Node
    {
        $tree = new Tree();
        $gear = new Node(['id' => 'category-node-3', 'name' => 'Gear & Bags', 'url' => 'https://store.test/gear.html'], 'id', $tree);
        $bags = new Node(['id' => 'category-node-4', 'name' => 'Bags', 'url' => 'https://store.test/gear/bags.html'], 'id', $tree);
        $backpacks = new Node(
            ['id' => 'category-node-5', 'name' => 'Backpacks', 'url' => 'https://store.test/gear/bags/backpacks.html'],
            'id',
            $tree
        );
        $bags->addChild($backpacks);
        $gear->addChild($bags);

        return $gear;
    }

    private function renderItem(Topmenu $block, Node $item): string
    {
        return (string) (new \ReflectionMethod(Topmenu::class, 'renderItem'))->invoke($block, $item, 1);
    }

    /** A real escaper with the collaborators the framework otherwise resolves through the object manager. */
    private function escaper(): Escaper
    {
        $escaper = new Escaper();
        (new \ReflectionProperty(Escaper::class, 'escaper'))->setValue($escaper, new \Laminas\Escaper\Escaper());
        $inline = $this->createStub(InlineInterface::class);
        $inline->method('isAllowed')->willReturn(false);
        (new \ReflectionProperty(Escaper::class, 'translateInline'))->setValue($escaper, $inline);

        return $escaper;
    }

    /**
     * The block context with a stub for every constructor argument except the escaper, the
     * configuration when one is given and the dependencies named by the test.
     *
     * @param array<string, object> $dependencies
     */
    private function templateContext(
        Escaper $escaper,
        ?ScopeConfigInterface $scopeConfig = null,
        array $dependencies = []
    ): Context {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $type = $parameter->getType();
            if ($parameter->getName() === 'escaper') {
                $arguments['escaper'] = $escaper;
            } elseif ($parameter->getName() === 'scopeConfig' && $scopeConfig !== null) {
                $arguments['scopeConfig'] = $scopeConfig;
            } elseif (isset($dependencies[$parameter->getName()])) {
                $arguments[$parameter->getName()] = $dependencies[$parameter->getName()];
            } elseif ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$parameter->getName()] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$parameter->getName()] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No stub for the context argument $%s.', $parameter->getName()));
            }
        }

        return new Context(...$arguments);
    }
}
