<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionMegaMenu\Test\Unit\Model\Menu;

use Magento\Framework\Escaper;
use Magento\Framework\Translate\InlineInterface;
use Magentofullstackdev\HyperionCore\Block\AssetManifest;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionMegaMenu\Model\Group;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Renderer;
use Magentofullstackdev\HyperionMegaMenu\Model\Menu\Tree;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionMegaMenu\Model\Menu\Renderer
 */
class RendererTest extends TestCase
{
    public function testDesktopMegaPanelColumnsBadgesAndEscaping(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_DESKTOP);

        self::assertStringContainsString('<ul class="flex flex-col lg:flex-row lg:items-center gap-0" data-hyperion-topmenu data-hyperion-megamenu="main_navigation">', $html);
        self::assertStringContainsString('data-hyperion-mega-item', $html);
        self::assertStringContainsString('<div class="hidden" data-hyperion-submenu data-hyperion-mega-panel><div class="container mx-auto px-4 py-6 grid grid-cols-12 gap-6">', $html);
        self::assertStringContainsString('<div class="col-span-3 min-w-0" data-hyperion-mega-column>', $html);
        self::assertStringContainsString('<div class="col-span-6 min-w-0" data-hyperion-mega-column data-hyperion-mega-block><p>Promo</p></div>', $html);
        self::assertStringContainsString('data-hyperion-badge>SALE</span>', $html);
        self::assertStringContainsString('bg-error text-on-error', $html);
        self::assertStringContainsString('Tops &amp; &lt;b&gt;', $html, 'titles are escaped');
        self::assertStringContainsString('target="_blank" rel="noopener nofollow"', $html);
        self::assertStringContainsString('<span class="flex-1 inline-flex items-center gap-1.5 px-4 py-3 lg:py-2 text-secondary font-medium hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded" data-hyperion-menu-label>Account</span>', $html);
        self::assertStringContainsString('<ul class="hidden" data-hyperion-submenu><li class="">', $html, 'a simple dropdown is a flyout');
        self::assertStringContainsString('class="border-b border-subtle lg:border-0 promo-root"', $html, 'custom classes are added');
        self::assertStringNotContainsString('<script', $html);
    }

    public function testListGroupsNeverOpenMegaPanels(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_H_LIST), SourceInterface::DEVICE_DESKTOP);

        self::assertStringNotContainsString('data-hyperion-mega-panel', $html);
        self::assertStringContainsString('<li class="px-4 py-2" data-hyperion-mega-block><p>Promo</p></li>', $html, 'a block inside a flyout prints its content');
    }

    public function testMobileAccordionNestsEveryLevelBehindToggles(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_MOBILE);

        self::assertStringContainsString('<ul class="flex flex-col gap-0" data-hyperion-topmenu', $html);
        self::assertStringNotContainsString('data-hyperion-mega-panel', $html);
        self::assertStringContainsString('<ul class="hidden ps-4" data-hyperion-submenu>', $html);
        self::assertSame(3, substr_count($html, 'data-hyperion-submenu-toggle'), 'Women, Tops and Account have children');
        self::assertStringContainsString('data-hyperion-badge>SALE</span>', $html);
    }

    public function testTheSubmenuToggleUsesTheChevronOfTheSprite(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_MOBILE);

        self::assertStringContainsString(
            ' aria-expanded="false" data-hyperion-submenu-toggle>'
            . '<svg class="w-4 h-4 transition-transform" aria-hidden="true" focusable="false">'
            . '<use href="#hi-chevron-down"/></svg></button>',
            $html
        );
        self::assertSame(3, substr_count($html, '<use href="#hi-chevron-down"/>'));
        self::assertStringNotContainsString('<path', $html, 'no inline drawing is left');
    }

    public function testARootItemWithChildrenPrintsTheRootToggleAfterItsLink(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_H_LIST), SourceInterface::DEVICE_DESKTOP);

        self::assertStringContainsString(
            'rounded">Women</a><button type="button" class="p-3 text-muted hover:text-primary focus:outline-none'
            . ' focus:ring-2 focus:ring-primary rounded" aria-label="Toggle&#x20;submenu&#x20;for&#x20;Women"'
            . ' aria-expanded="false" data-hyperion-submenu-toggle data-hyperion-root-toggle>'
            . '<svg class="w-4 h-4 transition-transform" aria-hidden="true" focusable="false">'
            . '<use href="#hi-chevron-down"/></svg></button></div>',
            $html
        );
        self::assertStringContainsString(
            'data-hyperion-menu-label>Account</span><button type="button" class="p-3 ',
            $html,
            'a root container without a link gets the same button'
        );
        self::assertSame(2, substr_count($html, 'data-hyperion-root-toggle'), 'Women and Account');
    }

    public function testANestedItemKeepsItsToggleHiddenFromTheDesktopBreakpoint(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_H_LIST), SourceInterface::DEVICE_DESKTOP);

        self::assertStringContainsString(
            '>Tops &amp; &lt;b&gt;</a><button type="button" class="lg:hidden p-3 text-muted hover:text-primary'
            . ' focus:outline-none focus:ring-2 focus:ring-primary rounded"'
            . ' aria-label="Toggle&#x20;submenu&#x20;for&#x20;Tops&#x20;&amp;&#x20;&lt;b&gt;"'
            . ' aria-expanded="false" data-hyperion-submenu-toggle><svg',
            $html
        );
        self::assertSame(1, substr_count($html, 'lg:hidden'), 'only the nested button');
        self::assertSame(3, substr_count($html, 'data-hyperion-submenu-toggle'));
    }

    public function testAMegaPanelRootGetsTheRootToggle(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_DESKTOP);

        self::assertStringContainsString(
            'rounded">Women</a><button type="button" class="p-3 text-muted',
            $html
        );
        self::assertStringContainsString('data-hyperion-submenu-toggle data-hyperion-root-toggle><svg', $html);
        self::assertStringNotContainsString('lg:hidden', $html, 'the panel columns carry no button');
    }

    public function testARootItemWithoutChildrenPrintsNoToggle(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_H_LIST), SourceInterface::DEVICE_DESKTOP);

        self::assertStringContainsString('>Men<span', $html);
        self::assertMatchesRegularExpression('#>Men<span[^>]*data-hyperion-badge>SALE</span></a></div></li>#', $html);
        self::assertMatchesRegularExpression('#>Docs <span class="sr-only">[^<]*</span></a></div></li>#', $html);
    }

    public function testTheDrawerAccordionMarksOnlyItsRootToggles(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_MOBILE);

        self::assertSame(2, substr_count($html, 'data-hyperion-root-toggle'), 'Women and Account');
        self::assertSame(1, substr_count($html, 'class="lg:hidden p-3'), 'Tops keeps its button');
        self::assertStringContainsString(
            '>Tops &amp; &lt;b&gt;</a><button type="button" class="lg:hidden p-3',
            $html
        );
    }

    public function testRootLinksAreNeutralTextThatTurnsPrimaryOnHover(): void
    {
        $desktop = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_DESKTOP);
        $mobile = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_MOBILE);

        self::assertStringContainsString(
            '<a href="/women.html" class="flex-1 inline-flex items-center gap-1.5 px-4 py-3 lg:py-2 text-secondary'
            . ' font-medium hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded">Women</a>',
            $desktop
        );
        self::assertStringContainsString(
            '<a href="/women.html" class="flex-1 inline-flex items-center gap-1.5 px-4 py-3 text-secondary'
            . ' font-medium hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded">Women</a>',
            $mobile
        );
        self::assertStringNotContainsString('hover:text-accent', $desktop . $mobile);
    }

    public function testBlockImagesLoadLazilyUnlessTheyChooseALoadingMode(): void
    {
        $html = $this->renderer()->render(
            $this->tree(Group::TYPE_MEGA_HORIZONTAL, '<p><img src="/media/a.jpg" alt="Sale"><IMG loading="eager" src="/media/b.jpg"></p>'),
            SourceInterface::DEVICE_DESKTOP
        );

        self::assertStringContainsString(
            'data-hyperion-mega-column data-hyperion-mega-block><p><img loading="lazy" src="/media/a.jpg" alt="Sale">'
            . '<IMG loading="eager" src="/media/b.jpg"></p></div>',
            $html
        );
    }

    public function testABlockInsideAFlyoutKeepsTheBlockMarker(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_H_LIST, '<img src="/media/a.jpg" alt="">'), SourceInterface::DEVICE_DESKTOP);

        self::assertStringContainsString('<li class="px-4 py-2" data-hyperion-mega-block><img loading="lazy" src="/media/a.jpg" alt=""></li>', $html);
    }

    public function testADrawerBranchWithALinkOpensWithShopAll(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_MOBILE);

        self::assertStringContainsString(
            '<ul class="hidden ps-4" data-hyperion-submenu><li><a href="/women.html" class="block px-4 py-3 text-secondary'
            . ' font-semibold hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded"'
            . ' data-hyperion-shop-all>Shop all Women</a></li>',
            $html
        );
        self::assertStringContainsString(
            'data-hyperion-shop-all>Shop all Tops &amp; &lt;b&gt;</a></li>',
            $html,
            'the title the tree carries (the store view value when one is set) is escaped'
        );
        self::assertSame(2, substr_count($html, 'data-hyperion-shop-all'), 'Women and Tops; not the leaves, not Account');
        self::assertStringNotContainsString('Shop all Account', $html, 'a container without a link gets no row');
        self::assertStringNotContainsString('Shop all Jackets', $html, 'a leaf gets no row');
        self::assertStringContainsString('<a href="/women.html" class="flex-1 inline-flex', $html, 'the parent row keeps its link');
    }

    public function testShopAllKeepsTheTargetAndRelOfItsItem(): void
    {
        $group = $this->createStub(Group::class);
        $group->method('getMenuType')->willReturn(Group::TYPE_H_LIST);
        $group->method('getIdentifier')->willReturn('main_navigation');
        $base = [
            'target' => '', 'type' => 'custom', 'link_target' => '_self', 'nofollow' => false, 'class' => '',
            'badge' => null, 'width' => 0, 'container' => true, 'html' => '', 'level' => 0, 'children_depth' => 0,
        ];
        $child = ['id' => 'c2', 'title' => 'Guides', 'url' => 'https://example.com/docs/guides', 'children' => []] + $base;
        $docs = ['id' => 'c1', 'title' => 'Docs', 'url' => 'https://example.com/docs', 'link_target' => '_blank',
            'nofollow' => true, 'children' => [$child]] + $base;

        $html = $this->renderer()->render(new Tree($group, [$docs], []), SourceInterface::DEVICE_MOBILE);

        self::assertStringContainsString(
            'focus:ring-primary rounded" target="_blank" rel="noopener nofollow" data-hyperion-shop-all>Shop all Docs <span class="sr-only">(opens in a new tab)</span></a>',
            $html
        );
    }

    public function testOnlyTheLinkThatOpensANewTabSaysSo(): void
    {
        foreach ([SourceInterface::DEVICE_DESKTOP, SourceInterface::DEVICE_MOBILE] as $device) {
            $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), $device);

            self::assertStringContainsString('>Docs <span class="sr-only">(opens in a new tab)</span></a>', $html);
            self::assertSame(1, substr_count($html, '(opens in a new tab)'));
        }
    }

    public function testDesktopPanelsHaveNoShopAllRow(): void
    {
        $html = $this->renderer()->render($this->tree(Group::TYPE_MEGA_HORIZONTAL), SourceInterface::DEVICE_DESKTOP);

        self::assertStringNotContainsString('data-hyperion-shop-all', $html);
    }

    public function testAnEmptyTreeRendersNothing(): void
    {
        $group = $this->createStub(Group::class);
        self::assertSame('', $this->renderer()->render(new Tree($group, [], []), SourceInterface::DEVICE_DESKTOP));
    }

    private function renderer(): Renderer
    {
        // escapeHtmlAttr() needs the Laminas escaper the framework otherwise resolves through the object manager.
        $escaper = new Escaper();
        $property = new \ReflectionProperty(Escaper::class, 'escaper');
        $property->setValue($escaper, new \Laminas\Escaper\Escaper());
        $inline = $this->createStub(InlineInterface::class);
        $inline->method('isAllowed')->willReturn(false);
        $property = new \ReflectionProperty(Escaper::class, 'translateInline');
        $property->setValue($escaper, $inline);

        $manifest = $this->createStub(AssetManifest::class);
        $manifest->method('getIconSymbols')->willReturn(['chevron-down']);

        return new Renderer($escaper, new Icon($manifest, $escaper, $this->createStub(LoggerInterface::class)));
    }

    private function tree(string $type, string $blockHtml = '<p>Promo</p>'): Tree
    {
        $group = $this->createStub(Group::class);
        $group->method('getMenuType')->willReturn($type);
        $group->method('getIdentifier')->willReturn('main_navigation');
        $node = static fn (string $id, string $title, ?string $url, array $extra = []): array => array_merge([
            'id' => $id, 'title' => $title, 'url' => $url, 'target' => '', 'type' => 'custom', 'link_target' => '_self',
            'nofollow' => false, 'class' => '', 'badge' => null, 'width' => 0, 'container' => true, 'html' => '',
            'level' => 0, 'children_depth' => 0, 'children' => [],
        ], $extra);
        $women = $node('i1', 'Women', '/women.html', ['width' => 12, 'class' => 'promo-root', 'children' => [
            $node('i2', 'Tops & <b>', '/tops.html', ['width' => 3, 'level' => 1, 'children' => [$node('i3', 'Jackets', '/jackets.html', ['level' => 2])]]),
            $node('i4', 'Promo', null, ['type' => 'cms_block', 'width' => 6, 'html' => $blockHtml, 'level' => 1]),
        ]]);
        $men = $node('i5', 'Men', '/men.html', ['badge' => ['text' => 'SALE', 'color' => 'danger']]);
        $docs = $node('i6', 'Docs', 'https://example.com/docs', ['link_target' => '_blank', 'nofollow' => true]);
        $account = $node('i7', 'Account', null, ['type' => 'empty', 'children' => [$node('i8', 'Sign In', '/customer/account/login/', ['level' => 1])]]);

        return new Tree($group, [$women, $men, $docs, $account], ['hyperion_megamenu']);
    }
}
