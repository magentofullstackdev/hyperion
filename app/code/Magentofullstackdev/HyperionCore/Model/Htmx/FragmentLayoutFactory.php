<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Htmx;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\View\LayoutFactory;
use Magento\Framework\View\LayoutInterface;

/**
 * The layout of an htmx or ESI fragment: a NEW layout object that loads the
 * fragment handle (and the handles it names with `<update>`) and nothing else.
 *
 * A result page would also merge `default`, the page layout `default` declares
 * and the handle of the full action name, generate every block of the header
 * and the footer and dispatch the layout events, all for a fragment that renders
 * one block. The layout built here never touches the request's shared layout
 * either, so several fragments of one request (the header state) do not
 * accumulate their handles in one layout.
 *
 * Self-contained handles are loaded alone: `get('hyperion_checkout_minicart')`.
 * A handle that pulls a page handle (`<update handle="catalog_category_view"/>`)
 * references containers of the page layout and blocks of `default`; it loads
 * ROOT_HANDLE first, which declares the ones fragment blocks rely on.
 *
 * The layout is built once per handle set and request: rendering two blocks of
 * one handle builds it once. The page cache and depersonalization plugins act on
 * this layout as they do on a page layout, so a handle that renders session
 * data still needs its `cacheable="false"` block.
 *
 * Core's price renderer builds its own layout and takes the cacheability of the
 * request's shared layout, which a fragment request never loads and which
 * therefore counts as cacheable: a session-bound fragment must not render a
 * `Magento\Framework\Pricing\Render` price box (quote amounts are formatted by
 * the cart view models instead).
 *
 * @api
 * @since 0.9.0
 */
class FragmentLayoutFactory implements ResetAfterRequestInterface
{
    /**
     * Containers of the page layout and blocks of `default` that page handles
     * loaded into a fragment reference (layout/hyperion_fragment_root.xml).
     */
    public const ROOT_HANDLE = 'hyperion_fragment_root';

    /** @var array<string, LayoutInterface> layouts built for this request, by handle set */
    private array $layouts = [];

    /**
     * @param LayoutFactory $layoutFactory
     */
    public function __construct(
        private readonly LayoutFactory $layoutFactory
    ) {
    }

    /**
     * The generated layout of a fragment handle.
     *
     * @param string $handle the fragment handle
     * @param string[] $extraHandles handles loaded before it, e.g. [self::ROOT_HANDLE]
     * @return LayoutInterface
     */
    public function get(string $handle, array $extraHandles = []): LayoutInterface
    {
        $handles = array_values(array_unique(array_merge($extraHandles, [$handle])));
        $key = implode('|', $handles);
        if (!isset($this->layouts[$key])) {
            $layout = $this->layoutFactory->create();
            $layout->getUpdate()->load($handles);
            $layout->generateXml();
            $layout->generateElements();
            $this->layouts[$key] = $layout;
        }

        return $this->layouts[$key];
    }

    /**
     * Drops the layouts built for the request that ended.
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->layouts = [];
    }
}
