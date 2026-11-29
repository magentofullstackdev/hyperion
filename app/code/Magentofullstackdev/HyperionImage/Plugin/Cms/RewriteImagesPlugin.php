<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Plugin\Cms;

use Magento\Cms\Block\Page;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\State;
use Magento\Framework\View\Element\AbstractBlock;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magentofullstackdev\HyperionImage\Model\EmailRenderState;
use Magentofullstackdev\HyperionImage\Model\PriorityHintState;
use Magentofullstackdev\HyperionImage\Service\HtmlImageRewriter;
use Psr\Log\LoggerInterface;
use Throwable;

/**
 * After-plugin that rewrites `<img>` tags inside CMS-block and
 * CMS-page output to `<picture>` wrappers with WebP/AVIF sources.
 *
 * Targets these block types via `etc/frontend/di.xml`:
 * - `Magento\Cms\Block\Block` -- static blocks rendered via layout XML.
 * - `Magento\Cms\Block\Widget\Block` -- static blocks dropped through the
 *   admin Widget UI.
 * - `Magento\Cms\Block\Page` -- full CMS pages.
 *
 * One image per request gets `fetchpriority="high"`, and only on a CMS page
 * route (home, CMS page, the no-route page): the first image, in render
 * order, of the page's main content, that is the output of the CMS page block
 * itself or of a CMS block / widget block placed under the `content`
 * container (a container renders its children in layout order, so the first
 * one to render is the top one). A block in the header, the footer, a sidebar,
 * or one with no layout name never takes it. The hint is applied here, after
 * the block cache of core's `toHtml()`, so the CMS block's own cache never
 * holds it and it is decided again on every render. A parent block with a
 * cache of its own would store the hinted markup: no such block holds a CMS
 * block under `content` on the CMS page routes.
 *
 * The rewrite runs only for a storefront rendered by a Hyperion theme
 * (`ThemeScope::isHyperionActive()`): a store view on another theme keeps
 * core markup. It stands down while an email is processed (the email
 * template plugin, or an emulated area such as an email sent from the
 * admin): mail clients ignore `<picture>`.
 *
 * The rewrite runs against the FULL toHtml() output, not against
 * raw `getContent()`, so any directive substitutions
 * (`{{media url=...}}`, `{{store direct_url=...}}`) have already
 * resolved to absolute URLs by the time we see them.
 */
class RewriteImagesPlugin
{
    /**
     * Full action names of the CMS page routes.
     */
    private const CMS_PAGE_ROUTES = ['cms_index_index', 'cms_page_view', 'cms_noroute_index'];

    private const MAIN_CONTENT_CONTAINER = 'content';

    /**
     * Upper bound of the layout ancestors walked (a guard against a broken structure).
     */
    private const MAX_DEPTH = 64;

    public function __construct(
        private readonly HtmlImageRewriter $rewriter,
        private readonly ThemeScope $themeScope,
        private readonly State $appState,
        private readonly EmailRenderState $emailRenderState,
        private readonly PriorityHintState $priorityHint,
        private readonly RequestInterface $request,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param AbstractBlock $subject
     * @param string $result
     * @return string
     */
    public function afterToHtml(AbstractBlock $subject, string $result): string
    {
        if ($result === ''
            || $this->emailRenderState->isRendering()
            || $this->appState->isAreaCodeEmulated()
            || !$this->themeScope->isHyperionActive()
        ) {
            return $result;
        }

        $hint = !$this->priorityHint->isGiven()
            && stripos($result, '<img') !== false
            && $this->isCmsPageRoute()
            && $this->isMainContent($subject);
        $html = $this->rewriter->rewrite($result, $hint);
        if ($hint) {
            $this->priorityHint->markGiven();
        }

        return $html;
    }

    private function isCmsPageRoute(): bool
    {
        return $this->request instanceof HttpRequest
            && in_array(strtolower((string) $this->request->getFullActionName()), self::CMS_PAGE_ROUTES, true);
    }

    /**
     * True for the CMS page block, and for a block whose layout ancestors
     * include the main content container.
     */
    private function isMainContent(AbstractBlock $subject): bool
    {
        if ($subject instanceof Page) {
            return true;
        }
        $name = (string) $subject->getNameInLayout();
        if ($name === '') {
            return false;
        }
        try {
            $layout = $subject->getLayout();
            for ($depth = 0; $depth < self::MAX_DEPTH; $depth++) {
                $parent = $layout->getParentName($name);
                if (!is_string($parent) || $parent === '') {
                    return false;
                }
                if ($parent === self::MAIN_CONTENT_CONTAINER) {
                    return true;
                }
                $name = $parent;
            }
        } catch (Throwable $e) {
            $this->logger->warning(
                'HyperionImage: cannot read the layout position of ' . $name . ': ' . $e->getMessage()
            );
        }

        return false;
    }
}
