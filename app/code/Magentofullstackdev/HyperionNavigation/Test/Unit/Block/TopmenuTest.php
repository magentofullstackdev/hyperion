<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Test\Unit\Block;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Data\Tree;
use Magento\Framework\Data\Tree\Node;
use Magento\Framework\Escaper;
use Magento\Framework\Translate\InlineInterface;
use Magento\Framework\View\Element\Template\Context;
use Magentofullstackdev\HyperionCore\Block\AssetManifest;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionNavigation\Block\Topmenu;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The category navigation markup: the submenu toggle with the sprite chevron,
 * neutral root links, the configured depth and the drawer branches.
 *
 * @covers \Magentofullstackdev\HyperionNavigation\Block\Topmenu
 */
class TopmenuTest extends TestCase
{
    public function testTheSubmenuToggleIsALabeledButtonWithTheSpriteChevron(): void
    {
        self::assertSame(
            '<button type="button" class="lg:hidden p-3 text-muted hover:text-primary focus:outline-none'
            . ' focus:ring-2 focus:ring-primary rounded" aria-label="Toggle&#x20;submenu&#x20;for&#x20;Gear&#x20;&amp;&#x20;Bags"'
            . ' aria-expanded="false" data-hyperion-submenu-toggle>'
            . '<svg class="w-4 h-4 transition-transform" aria-hidden="true" focusable="false">'
            . '<use href="#hi-chevron-down"/></svg></button>',
            $this->toggle(['chevron-down'])
        );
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

    /**
     * @param string[] $symbols
     */
    private function toggle(array $symbols, ?LoggerInterface $iconLogger = null): string
    {
        $block = $this->block([], 4, $symbols, $iconLogger);
        $item = new Node(['id' => 'category-node-4', 'name' => 'Gear & Bags'], 'id', $this->createStub(Tree::class));

        return (string) (new \ReflectionMethod(Topmenu::class, 'renderToggleButton'))->invoke($block, $item, 0);
    }

    /**
     * @param array<string, mixed> $data
     * @param string[] $symbols
     */
    private function block(
        array $data = [],
        int $maxDepth = 4,
        array $symbols = ['chevron-down'],
        ?LoggerInterface $iconLogger = null
    ): Topmenu {
        $escaper = $this->escaper();
        $manifest = $this->createStub(AssetManifest::class);
        $manifest->method('getIconSymbols')->willReturn($symbols);
        $icon = new Icon($manifest, $escaper, $iconLogger ?? $this->createStub(LoggerInterface::class));
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $path === Topmenu::XML_PATH_MAX_DEPTH ? (string) $maxDepth : null
        );

        return new Topmenu(
            $this->templateContext($escaper, $scopeConfig),
            $this->createStub(\Magento\Framework\Data\Tree\NodeFactory::class),
            $this->createStub(\Magento\Framework\Data\TreeFactory::class),
            $this->createStub(\Magento\Framework\App\Http\Context::class),
            $this->createStub(LoggerInterface::class),
            $this->createStub(\Magentofullstackdev\HyperionNavigation\Model\Menu\SourcePool::class),
            $icon,
            $data
        );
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
     * The block context with a stub for every constructor argument except the escaper (and the
     * configuration when one is given).
     */
    private function templateContext(Escaper $escaper, ?ScopeConfigInterface $scopeConfig = null): Context
    {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $type = $parameter->getType();
            if ($parameter->getName() === 'escaper') {
                $arguments['escaper'] = $escaper;
            } elseif ($parameter->getName() === 'scopeConfig' && $scopeConfig !== null) {
                $arguments['scopeConfig'] = $scopeConfig;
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
