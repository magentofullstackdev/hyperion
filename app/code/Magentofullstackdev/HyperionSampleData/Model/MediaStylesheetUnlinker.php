<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

use Magento\Framework\App\Area;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\View\Design\Theme\ThemeProviderInterface;
use Magento\Framework\View\DesignInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * Takes the `<link>` to `{{MEDIA_URL}}styles.css` (the Luma sample data
 * stylesheet, see MediaStylesheet) out of `design/head/includes` for the
 * store views that run Hyperion (or a child theme of it): they load the
 * module's own sample content sheet through layout, on the pages that show
 * sample content. Other includes stay as they are, and so does the link of
 * a store view on another theme.
 *
 * A row is rewritten in place when every store view it covers runs
 * Hyperion: a store view row for its own store view, a website row for the
 * store views of the website, the default row for all of them. A row shared
 * with a store view on another theme is left as it is, and the value
 * without the link is written at the scope of each Hyperion store view that
 * inherits from it. A store view whose theme cannot be resolved counts as
 * not Hyperion. A second run writes nothing.
 *
 * The link is the one MediaStylesheetLink matches. The rows hold it until
 * this runs (MediaStylesheetCleanup, at `setup:upgrade`); until then
 * Plugin\Framework\View\Page\ConfigPlugin keeps it out of the pages of the
 * Hyperion store views.
 */
class MediaStylesheetUnlinker
{
    public const PATH = 'design/head/includes';

    /**
     * @param ResourceConnection $resource
     * @param WriterInterface $configWriter
     * @param StoreManagerInterface $storeManager
     * @param DesignInterface $design
     * @param ThemeProviderInterface $themeProvider
     * @param LoggerInterface $logger
     * @param MediaStylesheetLink $link
     */
    public function __construct(
        private readonly ResourceConnection $resource,
        private readonly WriterInterface $configWriter,
        private readonly StoreManagerInterface $storeManager,
        private readonly DesignInterface $design,
        private readonly ThemeProviderInterface $themeProvider,
        private readonly LoggerInterface $logger,
        private readonly MediaStylesheetLink $link
    ) {
    }

    /**
     * Removes the link for the Hyperion store views.
     *
     * @return int the number of configuration rows written
     */
    public function unlink(): int
    {
        $rows = $this->configRows();
        // Website id by store view id, and whether the store view runs Hyperion.
        $websiteOf = [];
        $isHyperion = [];
        foreach ($this->storeManager->getStores() as $store) {
            $storeId = (int) $store->getId();
            $websiteOf[$storeId] = (int) $store->getWebsiteId();
            $isHyperion[$storeId] = $this->runsHyperion($storeId);
        }
        if (!in_array(true, $isHyperion, true)) {
            return 0;
        }

        $written = 0;
        $shared = [];
        foreach ($rows as $key => $row) {
            if (!$row['has_link']) {
                continue;
            }
            $covered = match ($row['scope']) {
                ScopeConfigInterface::SCOPE_TYPE_DEFAULT => array_keys($websiteOf),
                ScopeInterface::SCOPE_WEBSITES => array_keys($websiteOf, $row['scope_id'], true),
                ScopeInterface::SCOPE_STORES => isset($websiteOf[$row['scope_id']]) ? [$row['scope_id']] : [],
                default => [],
            };
            $hyperion = array_filter($covered, static fn (int $storeId): bool => $isHyperion[$storeId]);
            if ($covered !== [] && count($hyperion) === count($covered)) {
                $this->configWriter->save(self::PATH, $row['unlinked'], $row['scope'], $row['scope_id']);
                $written++;
                continue;
            }
            $shared[$key] = true;
        }

        foreach ($websiteOf as $storeId => $websiteId) {
            if (!$isHyperion[$storeId] || isset($rows[ScopeInterface::SCOPE_STORES . ':' . $storeId])) {
                continue;
            }
            $inherited = $this->inheritedKey($rows, $websiteId);
            if (isset($shared[$inherited])) {
                $this->configWriter->save(
                    self::PATH,
                    $rows[$inherited]['unlinked'],
                    ScopeInterface::SCOPE_STORES,
                    $storeId
                );
                $written++;
            }
        }

        return $written;
    }

    /**
     * Whether at least one store view, on any theme, still gets the link from the configuration it inherits.
     *
     * @return bool
     */
    public function isLinkedAnywhere(): bool
    {
        $rows = $this->configRows();
        foreach ($this->storeManager->getStores() as $store) {
            $storeKey = ScopeInterface::SCOPE_STORES . ':' . (int) $store->getId();
            $key = isset($rows[$storeKey]) ? $storeKey : $this->inheritedKey($rows, (int) $store->getWebsiteId());
            if ($rows[$key]['has_link']) {
                return true;
            }
        }

        return false;
    }

    /**
     * The row a store view without a row of its own inherits from: its website's, else the default one.
     *
     * @param array $rows rows by "scope:id", as configRows() returns them
     * @param int $websiteId
     * @return string
     */
    private function inheritedKey(array $rows, int $websiteId): string
    {
        $websiteKey = ScopeInterface::SCOPE_WEBSITES . ':' . $websiteId;

        return isset($rows[$websiteKey]) ? $websiteKey : ScopeConfigInterface::SCOPE_TYPE_DEFAULT . ':0';
    }

    /**
     * Every configuration row of the path, keyed by "scope:id", with the value the row has without the link.
     *
     * The default row is always present: a store without one inherits an empty value.
     *
     * @return array<string, array{scope: string, scope_id: int, unlinked: string, has_link: bool}>
     */
    private function configRows(): array
    {
        $connection = $this->resource->getConnection();
        $select = $connection->select()
            ->from($this->resource->getTableName('core_config_data'), ['scope', 'scope_id', 'value'])
            ->where('path = ?', self::PATH);
        $default = ScopeConfigInterface::SCOPE_TYPE_DEFAULT;
        $values = [$default . ':0' => [$default, 0, '']];
        foreach ($connection->fetchAll($select) as $row) {
            $scope = (string) $row['scope'];
            $scopeId = (int) $row['scope_id'];
            $values[$scope . ':' . $scopeId] = [$scope, $scopeId, (string) ($row['value'] ?? '')];
        }
        $rows = [];
        foreach ($values as $key => [$scope, $scopeId, $value]) {
            $unlinked = $this->link->remove($value);
            $rows[$key] = [
                'scope' => $scope,
                'scope_id' => $scopeId,
                'unlinked' => trim($unlinked),
                'has_link' => $unlinked !== $value,
            ];
        }

        return $rows;
    }

    /**
     * Whether the store view's theme is Hyperion or inherits from it.
     *
     * @param int $storeId
     * @return bool
     */
    private function runsHyperion(int $storeId): bool
    {
        try {
            $configured = (string) $this->design->getConfigurationDesignTheme(
                Area::AREA_FRONTEND,
                ['store' => $storeId]
            );
            if ($configured === '') {
                return false;
            }
            $theme = is_numeric($configured)
                ? $this->themeProvider->getThemeById((int) $configured)
                : $this->themeProvider->getThemeByFullPath(Area::AREA_FRONTEND . '/' . $configured);
            // A theme chain is a handful of levels; the bound guards against a corrupt parent loop.
            for ($depth = 0; $theme !== null && $depth < 10; $depth++) {
                if ((string) $theme->getThemePath() === WidgetThemeRebinder::TARGET_THEME_PATH) {
                    return true;
                }
                $theme = $theme->getParentTheme();
            }
        } catch (\Throwable $e) {
            $this->logger->warning(sprintf(
                'HyperionSampleData: theme of store view %d not resolved (%s), its %s is left as it is.',
                $storeId,
                $e->getMessage(),
                self::PATH
            ));
        }

        return false;
    }
}
