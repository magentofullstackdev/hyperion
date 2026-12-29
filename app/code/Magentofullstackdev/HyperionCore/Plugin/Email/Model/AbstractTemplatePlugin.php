<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Email\Model;

use Magento\Email\Model\AbstractTemplate;
use Magento\Email\Model\Template\Filter;
use Magento\Framework\View\Design\ThemeInterface;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magentofullstackdev\HyperionCore\Model\Email\DocumentSemantics;
use Psr\Log\LoggerInterface;

/**
 * Gives an HTML email rendered for a Hyperion store its document language and
 * the presentation role of its layout tables (Model\Email\DocumentSemantics).
 *
 * `getProcessedTemplate()` is the method every email body passes through:
 * transactional emails (the transport builder calls `processTemplate()`, which
 * calls it), the admin preview of an email or newsletter template, and the
 * newsletter queue. Its result is the whole document: the header and footer
 * are included by a directive and the CSS is already inlined. Included
 * templates (`isChildTemplate()`, the header and footer themselves) are left
 * to the email that includes them, so a document is changed once.
 *
 * The theme and the locale are the ones the email was rendered with: the
 * template hands them to its filter as design parameters while the recipient
 * store is emulated (its design theme, a scheduled design change included,
 * and its locale), whatever the area of the request that sends the email
 * (storefront, admin, cron, web API). The area of the request plays no part:
 * store emulation does not change it, so ThemeScope, which answers for the
 * frontend area only, cannot tell an email sent from the admin or from cron.
 *
 * An email of a store whose theme chain holds none of the `enabledThemes`
 * (Luma, another theme, the admin theme of an admin user email), a plain text
 * email and an email without design parameters are returned unchanged. A
 * failure is logged and leaves the email unchanged.
 *
 * @internal The class is not public; its `enabledThemes` argument is (see the constructor).
 */
class AbstractTemplatePlugin
{
    /**
     * @api
     * @param DocumentSemantics $semantics
     * @param LoggerInterface $logger
     * @param array<string|int, string> $enabledThemes theme paths (`Vendor/theme`) whose emails are changed
     */
    public function __construct(
        private readonly DocumentSemantics $semantics,
        private readonly LoggerInterface $logger,
        private readonly array $enabledThemes = [ThemeScope::HYPERION_THEME]
    ) {
    }

    /**
     * @param AbstractTemplate $subject
     * @param mixed $result
     * @return mixed
     */
    public function afterGetProcessedTemplate(AbstractTemplate $subject, $result)
    {
        if (!is_string($result) || $result === '') {
            return $result;
        }

        try {
            if ($subject->isPlain() || $subject->isChildTemplate()) {
                return $result;
            }
            $design = $this->renderedDesign($subject);
            $theme = $design['themeModel'] ?? null;
            if (!$theme instanceof ThemeInterface || !$this->isEnabledTheme($theme)) {
                return $result;
            }
            $locale = $design['locale'] ?? '';

            return $this->semantics->apply($result, $this->languageOf(is_string($locale) ? $locale : ''));
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion email document semantics: the email is sent unchanged: ' . $e->getMessage());
            return $result;
        }
    }

    /**
     * Language subtag of a locale (`it_IT` gives `it`, `zh_Hans_CN` gives `zh`), the rule
     * core applies to the `lang` of a storefront page; empty when it is not a language subtag.
     *
     * @param string $locale
     * @return string
     */
    private function languageOf(string $locale): string
    {
        $language = strstr($locale, '_', true);
        if ($language === false) {
            $language = $locale;
        }

        return preg_match('/^[A-Za-z]{2,8}$/', $language) === 1 ? strtolower($language) : '';
    }

    /**
     * Design parameters the template set on its filter while it rendered.
     *
     * @param AbstractTemplate $subject
     * @return array<string, mixed>
     */
    private function renderedDesign(AbstractTemplate $subject): array
    {
        $filter = $subject->getTemplateFilter();
        if (!$filter instanceof Filter) {
            return [];
        }

        return $filter->getDesignParams();
    }

    /**
     * @param ThemeInterface $theme
     * @return bool
     */
    private function isEnabledTheme(ThemeInterface $theme): bool
    {
        $themePaths = array_values($this->enabledThemes);
        if ($themePaths === []) {
            return false;
        }
        foreach ($theme->getInheritedThemes() as $inherited) {
            if (in_array((string) $inherited->getThemePath(), $themePaths, true)) {
                return true;
            }
        }

        return false;
    }
}
