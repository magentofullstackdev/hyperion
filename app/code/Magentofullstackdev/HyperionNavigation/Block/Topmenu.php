<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Block;

use Magento\Cms\Model\Block as CmsBlock;
use Magento\Cms\Model\Page as CmsPage;
use Magento\Customer\Model\Context as CustomerContext;
use Magento\Customer\Model\Group as CustomerGroup;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Data\Tree\Node;
use Magento\Framework\Data\Tree\Node\Collection as NodeCollection;
use Magento\Framework\Data\Tree\NodeFactory;
use Magento\Framework\Data\TreeFactory;
use Magento\Theme\Block\Html\Topmenu as BaseTopmenu;
use Magento\Framework\View\Element\Template\Context;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionCore\Block\EsiFragment;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourceInterface;
use Magentofullstackdev\HyperionNavigation\Model\Menu\SourcePool;
use Psr\Log\LoggerInterface;

/**
 * The top navigation. Out of the box the category tree; a navigation
 * source (Model\Menu\SourcePool, the mega menu module) that applies to the
 * store and the device (`device` block argument: `desktop` by default,
 * `mobile` for the drawer tree) renders instead, with its own identities
 * and cache key parts.
 *
 * The category tree stops at `hyperion/navigation/max_depth` levels (0: no
 * limit). In the drawer tree (`mobile`) a category with children is a
 * disclosure button carrying its name, and its list starts with a
 * "Shop all <name>" link to the category itself.
 *
 * As the `inline` child of an edge fragment (HyperionCore\Block\EsiFragment)
 * the block reports its identities only when it is rendered in the page: in
 * ESI mode the menu is the fragment's own cache object, tagged by the fragment
 * controller, and the page carries none of its tags. A source that fails to
 * render falls back to the category tree and marks the answer degraded, so
 * the fallback is shown once and never stored. The same holds for a category
 * tree that fails and for a source that fails while the cache key is built.
 *
 * The block cache entry carries the bare `cms_b` / `cms_p` tags next to the
 * precise ones: a CMS block or page save cleans only the bare tag in the
 * application caches.
 *
 * A root item with children prints its submenu button at every width
 * (`data-hyperion-root-toggle`); a nested item's button is hidden from `lg`,
 * where its flyout opens on hover and focus.
 */
class Topmenu extends BaseTopmenu
{
    public const XML_PATH_MAX_DEPTH = 'hyperion/navigation/max_depth';

    private ?Node $menuCache = null;
    private ?SourceInterface $source = null;
    private bool $sourceResolved = false;

    /**
     * @param Context $context
     * @param NodeFactory $nodeFactory
     * @param TreeFactory $treeFactory
     * @param HttpContext $httpContext
     * @param LoggerInterface $logger
     * @param SourcePool $sourcePool
     * @param Icon $icon
     * @param DegradedResponse $degradedResponse
     * @param array $data
     */
    public function __construct(
        Context $context,
        NodeFactory $nodeFactory,
        TreeFactory $treeFactory,
        private readonly HttpContext $httpContext,
        private readonly LoggerInterface $logger,
        private readonly SourcePool $sourcePool,
        private readonly Icon $icon,
        private readonly DegradedResponse $degradedResponse,
        array $data = []
    ) {
        parent::__construct($context, $nodeFactory, $treeFactory, $data);
    }

    /**
     * `desktop` (default) or `mobile`: the drawer tree is a separate render.
     */
    public function getDevice(): string
    {
        return (string) $this->getData('device') === SourceInterface::DEVICE_MOBILE
            ? SourceInterface::DEVICE_MOBILE
            : SourceInterface::DEVICE_DESKTOP;
    }

    /**
     * The markup of the applicable navigation source, else the category tree (also when the
     * source fails: see getSourceHtml()).
     *
     * @param int $limit
     * @return string
     */
    public function getMenuHtml(int $limit = 0): string
    {
        $sourceHtml = $this->getSourceHtml();
        if ($sourceHtml !== null) {
            return $sourceHtml;
        }

        try {
            // Categories are injected into $this->getMenu() by the Magento core
            // plugin Magento\Catalog\Plugin\Block\Topmenu::beforeGetHtml, which
            // only runs when getHtml() is invoked via the Magento Interceptor --
            // NOT via parent::getHtml() which bypasses the plugin chain. We
            // dispatch on $this so the Interceptor routes through every
            // beforeGetHtml plugin (populating the tree) and every
            // page_block_html_topmenu_gethtml_{before,after} event used by
            // third-party extensions. Core's markup is never built (_getHtml()
            // returns nothing): the tree is rendered by renderMenuBar().
            $this->getHtml();

            $root = $this->getMenuTree();
            $children = $root->getChildren();

            if ($children->count() === 0) {
                return '';
            }

            return $this->renderMenuBar($children, $limit);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Topmenu: failed to render menu HTML: ' . $e->getMessage());
            $this->degradedResponse->mark();
            return '';
        }
    }

    /**
     * Core's menu markup is never built: getHtml() runs for the plugins and events that populate
     * the tree, getMenuHtml() renders it.
     *
     * @param Node $menuTree
     * @param string $childrenWrapClass
     * @param int $limit
     * @param array $colBrakes
     * @return string
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    protected function _getHtml(Node $menuTree, $childrenWrapClass, $limit, array $colBrakes = []): string
    {
        return '';
    }

    /**
     * The block cache key: store, customer group, device, depth, the vary string of the HTTP
     * context (currency, login state, every other value the page cache varies on) and the key
     * part of the applicable source. The source is asked for its key part only, which never
     * builds its menu: the key is computed before the block cache is read. A source that fails
     * here leaves its part out of the key, logged, and the answer is marked degraded (the menu
     * rendered with this key is shown once and never stored).
     *
     * @return array
     */
    public function getCacheKeyInfo(): array
    {
        $storeId = 'default';
        try {
            $storeId = (string) $this->_storeManager->getStore()->getId();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Topmenu: failed to get store ID for cache key: ' . $e->getMessage());
        }

        $info = array_merge(
            parent::getCacheKeyInfo(),
            [
                'store_' . $storeId,
                'group_' . $this->getCustomerGroupId(),
                'device_' . $this->getDevice(),
                'depth_' . $this->getMaxDepth(),
                'vary=' . (string) $this->httpContext->getVaryString(),
            ]
        );
        try {
            $source = $this->getSource();
            if ($source !== null) {
                $info = array_merge($info, $source->getCacheKeyInfo($this->getDevice()));
            }
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Topmenu: the navigation source failed to give its cache key part: '
                . $e->getMessage());
            $this->degradedResponse->mark();
        }

        return $info;
    }

    /**
     * The category identities of the core block plus those of every
     * navigation source (an inactive source still names the tags that
     * would activate it, so this cached menu is purged when it does).
     *
     * None while the parent edge fragment prints an `<esi:include>` instead
     * of this block: the page cache asks every block of the layout for its
     * identities, rendered or not, and the menu's tags belong to the
     * fragment's own cache object (a product or category save then purges
     * the fragment, not every page).
     *
     * @return string[]
     */
    public function getIdentities()
    {
        if ($this->isServedByEdgeInclude()) {
            return [];
        }

        return array_values(array_unique(array_merge(
            (array) parent::getIdentities(),
            $this->sourcePool->getIdentities($this->getDevice())
        )));
    }

    /**
     * The tags of the block cache entry: the identities, plus the bare `cms_b` / `cms_p` tag when
     * the menu holds a CMS block or page. A CMS model save cleans only its bare tag in the
     * application caches (its precise tags go to the page cache), so without it an edited block
     * would stay in the stored menu. The bare tags never reach the page tags (getIdentities()).
     *
     * @return string[]
     */
    protected function getCacheTags()
    {
        $tags = (array) parent::getCacheTags();
        foreach ([CmsBlock::CACHE_TAG, CmsPage::CACHE_TAG] as $bareTag) {
            foreach ($tags as $tag) {
                if (str_starts_with((string) $tag, $bareTag . '_')) {
                    $tags[] = $bareTag;
                    break;
                }
            }
        }

        return array_values(array_unique($tags));
    }

    /**
     * Number of category levels rendered, counted from the top level categories (0: every level).
     */
    public function getMaxDepth(): int
    {
        return max(0, (int) $this->_scopeConfig->getValue(self::XML_PATH_MAX_DEPTH, ScopeInterface::SCOPE_STORE));
    }

    /**
     * Whether the parent block is an edge fragment that prints an ESI include in place of this block.
     */
    private function isServedByEdgeInclude(): bool
    {
        try {
            $parent = $this->getParentBlock();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Topmenu: failed to read the parent block: ' . $e->getMessage());
            return false;
        }

        return $parent instanceof EsiFragment && $parent->supportsEsi();
    }

    /**
     * The markup of the applicable navigation source, or null for the category tree (no source
     * applies, or the source failed: the failure is logged and the answer marked degraded).
     */
    private function getSourceHtml(): ?string
    {
        try {
            $source = $this->getSource();

            return $source?->getHtml($this->getDevice());
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Topmenu: the navigation source failed, the category tree renders instead: '
                . $e->getMessage());
            $this->degradedResponse->mark();

            return null;
        }
    }

    private function getSource(): ?SourceInterface
    {
        if (!$this->sourceResolved) {
            $this->sourceResolved = true;
            $this->source = $this->sourcePool->resolve($this->getDevice());
        }

        return $this->source;
    }

    /**
     * The customer group from the HTTP context (cache-key state, the same
     * value the page cache varies on), never from the session: the
     * depersonalize plugins clear the session before a cached page renders.
     * A visitor without a context value is NOT LOGGED IN (group 0).
     */
    private function getCustomerGroupId(): int
    {
        $group = $this->httpContext->getValue(CustomerContext::CONTEXT_GROUP);

        return $group === null ? CustomerGroup::NOT_LOGGED_IN_ID : (int) $group;
    }

    /**
     * @return \Magento\Framework\Data\Tree\Node
     */
    private function getMenuTree(): Node
    {
        if ($this->menuCache === null) {
            $this->menuCache = $this->getMenu();
        }

        return $this->menuCache;
    }

    /**
     * Root list -- horizontal on md+, stacked column on mobile (when
     * hosted inside the hyperion-dropdown drawer). A plain list with
     * disclosure buttons (the APG disclosure navigation pattern): no ARIA
     * menu roles, which would promise an arrow key model the menu does
     * not have.
     */
    private function renderMenuBar(NodeCollection $children, int $limit): string
    {
        $html = '<ul class="flex flex-col lg:flex-row lg:items-center gap-0" data-hyperion-topmenu>';

        $counter = 0;
        foreach ($children as $child) {
            if ($limit > 0 && $counter >= $limit) {
                break;
            }

            $html .= $this->renderItem($child, 1);
            $counter++;
        }

        $html .= '</ul>';

        return $html;
    }

    /**
     * Recursively render a menu node at the given depth.
     * Depth 1 items sit in the horizontal root list on desktop; depth 2+ are
     * flyout panels (desktop) or nested accordion rows (mobile).
     */
    private function renderItem(Node $item, int $depth): string
    {
        $maxDepth = $this->getMaxDepth();
        $hasChildren = $item->hasChildren() && ($maxDepth === 0 || $depth < $maxDepth);
        $liClass = $this->liClass($depth, $hasChildren);
        $mobileBranch = $hasChildren && $this->getDevice() === SourceInterface::DEVICE_MOBILE;

        $html = '<li class="' . $liClass . '">';
        $html .= '<div class="' . $this->rowClass($depth) . '">';
        if ($mobileBranch) {
            $html .= $this->renderBranchToggle($item, $depth);
        } else {
            $html .= $this->renderLink($item, $depth);
            if ($hasChildren) {
                $html .= $this->renderToggleButton($item, $depth);
            }
        }

        $html .= '</div>';

        if ($hasChildren) {
            $html .= $this->renderSubMenu($item->getChildren(), $depth + 1, $mobileBranch ? $item : null);
        }

        $html .= '</li>';

        return $html;
    }

    /**
     * Render a submenu at the given depth (>= 2). Recurses via renderItem().
     * A drawer branch (`$parent` given) is indented behind a start border and
     * opens with the "Shop all" link of its parent.
     */
    private function renderSubMenu(NodeCollection $children, int $depth, ?Node $parent = null): string
    {
        if ($parent !== null) {
            $html = '<ul class="hidden ms-4 border-s border-subtle" data-hyperion-submenu>'
                . $this->renderShopAllItem($parent);
        } else {
            $html = '<ul class="' . $this->subMenuClass($depth) . '" data-hyperion-submenu>';
        }

        foreach ($children as $child) {
            $html .= $this->renderItem($child, $depth);
        }

        $html .= '</ul>';

        return $html;
    }

    /**
     * Tailwind classes for each <li>.
     *
     * Dropdown positioning + hover-reveal behavior is handled entirely by
     * _topmenu.css (which targets the `data-hyperion-topmenu` and
     * `data-hyperion-submenu` hooks) so the block emits only visual
     * styling tokens here.
     */
    private function liClass(int $depth, bool $hasChildren): string
    {
        if ($depth === 1) {
            return 'border-b border-subtle lg:border-0';
        }
        return '';
    }

    /**
     * Wrapper row that holds the link and its submenu button.
     */
    private function rowClass(int $depth): string
    {
        return 'flex items-center justify-between';
    }

    /**
     * Baseline submenu classes. The `hidden` modifier is flipped by the
     * mobile toggle handler in web/js/entry.js; desktop flyouts are driven
     * by :hover / :focus-within rules in _topmenu.css.
     */
    private function subMenuClass(int $depth): string
    {
        return 'hidden';
    }

    /**
     * Build the anchor. Depth 1 uses a bolder link; depth 2+ becomes a
     * hoverable flyout entry.
     */
    private function renderLink(Node $item, int $depth): string
    {
        $classes = $this->linkClass($depth);
        $url = $this->escapeUrl((string) $item->getData('url'));
        $name = $this->escapeHtml((string) $item->getName());

        // Plain navigation anchor -- no hx-* attributes. The previous
        // version emitted hx-get/hx-target="#page-main" which threw
        // htmx:targetError because Magento's main container has no such
        // id; rewriting category navigation as an HTMX swap is also
        // architecturally wrong (full PLPs need fresh layered nav,
        // toolbar, breadcrumbs -- all of which live OUTSIDE the grid).
        // Native links give the user the correct full-page navigation.
        // The link is named by its visible text (a category name is never translated).
        return sprintf(
            '<a href="%s" class="%s">%s</a>',
            $url,
            $classes,
            $name
        );
    }

    /**
     * Anchor classes per depth.
     */
    private function linkClass(int $depth): string
    {
        if ($depth === 1) {
            return 'flex-1 px-4 py-3 lg:py-2 text-secondary font-medium hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded';
        }

        return 'flex-1 block px-4 py-3 lg:py-2 text-secondary hover:text-primary hover:bg-surface focus:outline-none focus:ring-2 focus:ring-primary rounded whitespace-nowrap';
    }

    /**
     * The row of a drawer branch: the whole row is the disclosure button, named by
     * the visible category name (its state is `aria-expanded`), at least 44 px high.
     * The category link itself is the "Shop all" row of the list it opens.
     */
    private function renderBranchToggle(Node $item, int $depth): string
    {
        $class = $depth === 1
            ? 'flex-1 inline-flex items-center justify-between gap-2 min-h-11 px-4 py-3 text-start text-secondary font-medium hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded'
            : 'flex-1 inline-flex items-center justify-between gap-2 min-h-11 px-4 py-3 text-start text-secondary hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded';

        return sprintf(
            '<button type="button" class="%s" aria-expanded="false" data-hyperion-submenu-toggle data-hyperion-branch-toggle>'
            . '<span>%s</span>%s</button>',
            $class,
            $this->escapeHtml((string) $item->getName()),
            $this->icon->render('chevron-down', 'w-4 h-4 shrink-0 transition-transform')
        );
    }

    /**
     * First row of a drawer branch: the link to the parent category, named after it.
     */
    private function renderShopAllItem(Node $parent): string
    {
        return sprintf(
            '<li><a href="%s" class="block px-4 py-3 text-secondary font-semibold hover:text-primary'
            . ' focus:outline-none focus:ring-2 focus:ring-primary rounded" data-hyperion-shop-all>%s</a></li>',
            $this->escapeUrl((string) $parent->getData('url')),
            $this->escapeHtml((string) __('Shop all %1', (string) $parent->getName()))
        );
    }

    /**
     * The disclosure button of a submenu, after the item's link. A root item's button
     * (`data-hyperion-root-toggle`) shows at every width: on the desktop bar it opens the
     * flyout or panel from the keyboard and by click. A nested item's button is hidden from
     * lg, where its flyout opens on hover and focus (_topmenu.css).
     */
    private function renderToggleButton(Node $item, int $depth): string
    {
        $ariaLabel = $this->escapeHtmlAttr((string) __('Toggle submenu for %1', (string) $item->getName()));
        $chevron = $this->icon->render('chevron-down', 'w-4 h-4 transition-transform');

        if ($depth === 1) {
            return sprintf(
                '<button type="button" class="p-3 text-muted hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded"'
                . ' aria-label="%s" aria-expanded="false" data-hyperion-submenu-toggle data-hyperion-root-toggle>%s</button>',
                $ariaLabel,
                $chevron
            );
        }

        return sprintf(
            '<button type="button" class="lg:hidden p-3 text-muted hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary rounded"'
            . ' aria-label="%s" aria-expanded="false" data-hyperion-submenu-toggle>%s</button>',
            $ariaLabel,
            $chevron
        );
    }
}
