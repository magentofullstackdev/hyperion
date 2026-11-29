<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleData\Model;

use Magento\Framework\App\Area;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\App\Filesystem\DirectoryList;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\Filesystem;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\View\Design\Theme\ThemeProviderInterface;
use Magento\Framework\View\DesignInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Psr\Log\LoggerInterface;

/**
 * Puts the `<link>` to `{{MEDIA_URL}}styles.css` back into
 * `design/head/includes` for the store views that run Hyperion (or a child
 * theme of it), so the sample content stylesheet `LumaStylesheetReplacer`
 * writes into that file reaches their pages. The Luma sample data writes the
 * link itself; earlier versions of this module removed it from the Hyperion
 * store views, and this class adds it again where it is missing. Other
 * includes stay as they are.
 *
 * Nothing is written unless `pub/media/styles.css` carries the marker of the
 * module's sheet (a stylesheet of the merchant is never linked) and
 * `Magento_ThemeSampleData` is enabled (its plugin on the page configuration
 * turns `{{MEDIA_URL}}` into the media URL). A row is rewritten in place
 * when every store view it covers runs Hyperion: a store view row for its
 * own store view, a website row for the store views of the website, the
 * default row for all of them. A row shared with a store view on another
 * theme is left as it is, and the linked value is written at the scope of
 * each Hyperion store view that inherits from it. A store view whose theme
 * cannot be resolved counts as not Hyperion.
 */
class LumaStylesheetLinker
{
    public const PATH = 'design/head/includes';
    /** The link exactly as the Luma sample data writes it, so its installer recognizes it. */
    public const LINK = '<link  rel="stylesheet" type="text/css"  media="all" href="{{MEDIA_URL}}styles.css" />';
    public const THEME_SAMPLE_DATA = 'Magento_ThemeSampleData';
    private const LINK_PATTERN = '/<link\b[^>]*\{\{MEDIA_URL\}\}styles\.css[^>]*>/i';

    public function __construct(
        private readonly ResourceConnection $resource,
        private readonly WriterInterface $configWriter,
        private readonly StoreManagerInterface $storeManager,
        private readonly DesignInterface $design,
        private readonly ThemeProviderInterface $themeProvider,
        private readonly Filesystem $filesystem,
        private readonly ModuleManager $moduleManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @return int the number of configuration rows written
     */
    public function link(): int
    {
        if (!$this->moduleManager->isEnabled(self::THEME_SAMPLE_DATA) || !$this->mediaFileIsTheSampleSheet()) {
            return 0;
        }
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
            if ($row['has_link']) {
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
                $this->configWriter->save(self::PATH, $row['linked'], $row['scope'], $row['scope_id']);
                $written++;
                continue;
            }
            $shared[$key] = true;
        }

        foreach ($websiteOf as $storeId => $websiteId) {
            if (!$isHyperion[$storeId] || isset($rows[ScopeInterface::SCOPE_STORES . ':' . $storeId])) {
                continue;
            }
            // The row the store view inherits its value from: its website's, else the default one.
            $websiteKey = ScopeInterface::SCOPE_WEBSITES . ':' . $websiteId;
            $inherited = isset($rows[$websiteKey]) ? $websiteKey : ScopeConfigInterface::SCOPE_TYPE_DEFAULT . ':0';
            if (isset($shared[$inherited])) {
                $this->configWriter->save(self::PATH, $rows[$inherited]['linked'], ScopeInterface::SCOPE_STORES, $storeId);
                $written++;
            }
        }

        return $written;
    }

    /**
     * Whether pub/media/styles.css is the sheet LumaStylesheetReplacer writes.
     */
    private function mediaFileIsTheSampleSheet(): bool
    {
        $media = $this->filesystem->getDirectoryRead(DirectoryList::MEDIA);
        if (!$media->isFile(LumaStylesheetReplacer::MEDIA_FILE)) {
            return false;
        }

        return str_contains((string) $media->readFile(LumaStylesheetReplacer::MEDIA_FILE), LumaStylesheetReplacer::MARKER);
    }

    /**
     * Every configuration row of the path, keyed by "scope:id", with the value the row has with the link. The
     * default row is always present: a store without one inherits an empty value.
     *
     * @return array<string, array{scope: string, scope_id: int, linked: string, has_link: bool}>
     */
    private function configRows(): array
    {
        $connection = $this->resource->getConnection();
        $select = $connection->select()
            ->from($this->resource->getTableName('core_config_data'), ['scope', 'scope_id', 'value'])
            ->where('path = ?', self::PATH);
        $values = [ScopeConfigInterface::SCOPE_TYPE_DEFAULT . ':0' => [ScopeConfigInterface::SCOPE_TYPE_DEFAULT, 0, '']];
        foreach ($connection->fetchAll($select) as $row) {
            $scope = (string) $row['scope'];
            $scopeId = (int) $row['scope_id'];
            $values[$scope . ':' . $scopeId] = [$scope, $scopeId, (string) ($row['value'] ?? '')];
        }
        $rows = [];
        foreach ($values as $key => [$scope, $scopeId, $value]) {
            $value = trim($value);
            $rows[$key] = [
                'scope' => $scope,
                'scope_id' => $scopeId,
                'linked' => $value === '' ? self::LINK : $value . "\n" . self::LINK,
                'has_link' => preg_match(self::LINK_PATTERN, $value) === 1,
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
            $configured = (string) $this->design->getConfigurationDesignTheme(Area::AREA_FRONTEND, ['store' => $storeId]);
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
