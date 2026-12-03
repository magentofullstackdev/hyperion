<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;

/**
 * Adds the `hyperion_sample_content` handle, whose layout puts the sample
 * content stylesheet (`view/frontend/web/css/sample-content.css`) in the
 * page head, to the pages that show the Luma sample content: every page
 * that carries `cms_page_view` (core adds it to the CMS pages, the home
 * page and the 404 page) and the category pages (`catalog_category_view`).
 * Product, cart, checkout, account and sign in pages never load the sheet.
 *
 * Only on a store view that runs the Hyperion theme or a child of it
 * (HyperionCore ThemeScope): a module layout file would apply to every
 * theme, and the sheet is built on the Hyperion tokens.
 *
 * Observes `layout_load_before`, which the layout builder dispatches right
 * before it loads the handles: by then the actions have added their page
 * handles, and the CMS page helper has applied a page's custom theme.
 */
class AddSampleContentHandle implements ObserverInterface
{
    public const HANDLE = 'hyperion_sample_content';

    /** Handles of the pages that render the sample content. */
    public const PAGE_HANDLES = ['cms_page_view', 'catalog_category_view'];

    /**
     * @param ThemeScope $themeScope
     */
    public function __construct(private readonly ThemeScope $themeScope)
    {
    }

    /**
     * Add the handle when a sample content page of a Hyperion store view is about to load its layout.
     *
     * @param Observer $observer
     * @return void
     */
    public function execute(Observer $observer): void
    {
        $layout = $observer->getData('layout');
        if (!$layout instanceof LayoutInterface) {
            return;
        }
        $update = $layout->getUpdate();
        if (array_intersect(self::PAGE_HANDLES, $update->getHandles()) === []) {
            return;
        }
        if (!$this->themeScope->isHyperionActive()) {
            return;
        }

        $update->addHandle(self::HANDLE);
    }
}
