<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Plugin\Framework\View\Page;

use Magento\Framework\UrlInterface;
use Magento\Framework\View\Page\Config as PageConfig;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheet;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetKindCache;
use Magentofullstackdev\HyperionSampleData\Model\MediaStylesheetLink;
use Psr\Log\LoggerInterface;

/**
 * Keeps the Luma sample data link to `pub/media/styles.css` out of the head
 * of the store views that run Hyperion or a child theme (HyperionCore
 * ThemeScope), whatever `design/head/includes` still holds: those store
 * views load the module's sample content sheet through layout
 * (Observer\AddSampleContentHandle), and the Luma sheet would break it.
 * Setup\RecurringData takes the link out of the configuration rows at the
 * next `setup:upgrade`; this filter covers the time in between, for example
 * a theme assigned after the last upgrade.
 *
 * The link is dropped only while the media file is a sample one or missing
 * (MediaStylesheetKindCache, which reads the content only when the file
 * changed): a stylesheet of the merchant kept under that name, or a file
 * that cannot be read, keeps its link. Every other include stays as it is.
 *
 * After `getIncludes()`, the method core's page renderer prints the includes
 * with. Magento_ThemeSampleData replaces the `{{MEDIA_URL}}` placeholder in
 * the same method, so the link is matched in both forms and the order of the
 * two plugins does not matter. Fails open: an error is logged and the value
 * is returned unchanged.
 */
class ConfigPlugin
{
    /**
     * @param ThemeScope $themeScope
     * @param MediaStylesheetKindCache $mediaStylesheet
     * @param MediaStylesheetLink $link
     * @param UrlInterface $url
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ThemeScope $themeScope,
        private readonly MediaStylesheetKindCache $mediaStylesheet,
        private readonly MediaStylesheetLink $link,
        private readonly UrlInterface $url,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Drop the media stylesheet link on a Hyperion store view while the file is a sample one.
     *
     * @param PageConfig $subject
     * @param mixed $result the head includes
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterGetIncludes(PageConfig $subject, mixed $result): mixed
    {
        if (!is_string($result) || stripos($result, MediaStylesheet::FILE) === false) {
            return $result;
        }
        try {
            $mediaBaseUrl = (string) $this->url->getBaseUrl(['_type' => UrlInterface::URL_TYPE_MEDIA]);
            $withoutLink = $this->link->remove($result, $mediaBaseUrl);
            if ($withoutLink === $result
                || !$this->themeScope->isHyperionActive()
                || !$this->mediaStylesheet->isSampleFile()
            ) {
                return $result;
            }

            return $withoutLink;
        } catch (\Throwable $e) {
            $this->logger->error(
                'HyperionSampleData: the head includes were printed as configured, the media stylesheet link'
                . ' was not checked: ' . $e->getMessage()
            );

            return $result;
        }
    }
}
