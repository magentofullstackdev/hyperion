<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Test\Unit\Block;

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
 * The mobile submenu toggle of the category navigation: a labeled button
 * whose chevron comes from the icon sprite.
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

    /**
     * @param string[] $symbols
     */
    private function toggle(array $symbols, ?LoggerInterface $iconLogger = null): string
    {
        $escaper = $this->escaper();
        $manifest = $this->createStub(AssetManifest::class);
        $manifest->method('getIconSymbols')->willReturn($symbols);
        $icon = new Icon($manifest, $escaper, $iconLogger ?? $this->createStub(LoggerInterface::class));

        $block = new Topmenu(
            $this->templateContext($escaper),
            $this->createStub(\Magento\Framework\Data\Tree\NodeFactory::class),
            $this->createStub(\Magento\Framework\Data\TreeFactory::class),
            $this->createStub(\Magento\Framework\App\Http\Context::class),
            $this->createStub(LoggerInterface::class),
            $this->createStub(\Magentofullstackdev\HyperionNavigation\Model\Menu\SourcePool::class),
            $icon
        );
        $item = new Node(['id' => 'category-node-4', 'name' => 'Gear & Bags'], 'id', $this->createStub(Tree::class));

        return (string) (new \ReflectionMethod(Topmenu::class, 'renderToggleButton'))->invoke($block, $item, 0);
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
     * The block context with a stub for every constructor argument except the escaper.
     */
    private function templateContext(Escaper $escaper): Context
    {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $type = $parameter->getType();
            if ($parameter->getName() === 'escaper') {
                $arguments['escaper'] = $escaper;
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
