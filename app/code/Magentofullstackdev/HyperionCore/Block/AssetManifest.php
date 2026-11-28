<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Block;

use Magento\Framework\Component\ComponentRegistrar;
use Magento\Framework\Component\ComponentRegistrarInterface;
use Magento\Framework\Exception\FileSystemException;
use Magento\Framework\Filesystem\Driver\File as FileDriver;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\Element\Template\Context;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\Store;
use Psr\Log\LoggerInterface;

/**
 * Reads the Vite manifest.json produced by the Centralized Frontend
 * Workspace at /frontend/packages/theme-default/, which writes its
 * output directly into the theme's source directory at
 * `app/design/frontend/Magentofullstackdev/hyperion/web/`. Magento's
 * `setup:static-content:deploy` then mirrors `web/` into
 * `pub/static/frontend/Magentofullstackdev/hyperion/`.
 *
 * The manifest is read from the theme **source** directory rather than
 * the deployed `pub/static/` path so that:
 *   * developer-mode pages render correctly without requiring a static
 *     deploy after every `npm run build`,
 *   * production reads still resolve through the same code path
 *     (`pub/static/...` is not consulted directly).
 *
 * Public asset URLs are still constructed via Magento's `getBaseUrl('static')`
 * so the user sees `/static/frontend/Magentofullstackdev/hyperion/...` as before.
 *
 * If the manifest is missing or malformed (e.g. the Vite build has not
 * been run yet) the block logs the error and returns an un-hashed
 * fallback URL so the page still loads -- at the cost of cache-busting.
 *
 * The manifest maps entry names to hashed filenames.
 */
class AssetManifest extends Template implements ArgumentInterface
{
    private const THEME_STATIC_PATH = 'frontend/Magentofullstackdev/hyperion';
    private const THEME_FULL_PATH = 'frontend/Magentofullstackdev/hyperion';
    private const MANIFEST_FILENAME = 'manifest.json';
    private const ASSETS_SUBDIR = 'assets';
    private const ICONS_KEY = 'icons';

    /** @var array<string, mixed>|null decoded manifest; values are entry arrays unless the file is malformed */
    private ?array $manifestCache = null;

    /** Whether getManifest() found no readable manifest (and logged it). */
    private bool $manifestFailed = false;

    /** @var array<string, string> inlined file content per manifest entry name, cached for the request */
    private array $fileContentCache = [];

    /** @var string[]|null icon names of the sprite, cached for the request */
    private ?array $iconSymbolsCache = null;

    /** @var array<string, string[]> modulepreload URLs per entry name, cached for the request */
    private array $staticImportCache = [];

    public function __construct(
        Context $context,
        private readonly ComponentRegistrarInterface $componentRegistrar,
        private readonly FileDriver $fileDriver,
        private readonly LoggerInterface $logger,
        array $data = []
    ) {
        parent::__construct($context, $data);
    }

    /**
     * Resolve an entry name (e.g. "entry", "hyperion-slider") or a manifest
     * key (e.g. "web/js/entry.js") to a cache-busted public URL.
     *
     * Falls back to /static/frontend/Magentofullstackdev/hyperion/assets/<name>.js when
     * the manifest is unavailable.
     *
     * @api
     * @since 0.9.0
     */
    public function getAssetUrl(string $entryName): string
    {
        $manifest = $this->getManifest();

        $entry = $this->lookupEntry($manifest, $entryName);
        if ($entry !== null && !empty($entry['file'])) {
            return $this->toPublicUrl((string) $entry['file']);
        }

        $this->logger->warning(
            'Hyperion asset manifest missing entry; serving un-hashed fallback.',
            ['entry' => $entryName]
        );

        return $this->toPublicUrl(self::ASSETS_SUBDIR . '/' . $this->normalizeFallbackName($entryName));
    }

    /**
     * Read a critical CSS file off disk so head/scripts.phtml can inline
     * it inside a `<style>` tag. Without a type this is the `critical`
     * entry (tokens and reset, the pages that link the theme stylesheet
     * synchronously); with a type it is `critical-<type>`, the sheet that
     * paints the fold of that page type on its own (built from
     * frontend/packages/theme-default/src/css/critical/). Cached per
     * request and per entry, so a head rendered twice reads once.
     *
     * Returns an empty string when the manifest has no such entry or the
     * file can't be read: the caller skips the inline `<style>` (a noop
     * `<style></style>` is still a parse cost) and, for a typed page,
     * falls back to the synchronous stylesheet link.
     *
     * @api
     * @since 0.9.0
     */
    public function getCriticalCss(string $type = ''): string
    {
        $entryName = $type === '' ? 'critical' : 'critical-' . $type;

        return $this->readEntryFile($entryName, 'critical CSS', $type !== '');
    }

    /**
     * Read the file of a manifest entry off disk so a template can print it
     * inline, e.g. `icons`, the SVG sprite the build emits and validates.
     * Same read path and per request cache as the critical sheets.
     *
     * Returns an empty string, with one log line, when the manifest, the
     * entry or the file is missing.
     *
     * @api
     * @since 0.9.0
     */
    public function getInlineAsset(string $entryName): string
    {
        return $this->readEntryFile($entryName, 'inline asset', true);
    }

    /**
     * The icon names the sprite holds (`icons.symbols` of the manifest);
     * the element id of each symbol in the sprite is `hi-<name>`.
     *
     * @return string[] names in manifest order, empty when absent or malformed
     *
     * @api
     * @since 0.9.0
     */
    public function getIconSymbols(): array
    {
        if ($this->iconSymbolsCache !== null) {
            return $this->iconSymbolsCache;
        }

        $icons = $this->getManifest()[self::ICONS_KEY] ?? null;
        $symbols = is_array($icons) ? ($icons['symbols'] ?? null) : null;
        if (!is_array($symbols)) {
            return $this->iconSymbolsCache = [];
        }

        return $this->iconSymbolsCache = array_values(array_unique(array_filter(
            $symbols,
            static fn ($symbol): bool => is_string($symbol) && $symbol !== ''
        )));
    }

    /**
     * Public URLs of the chunks an entry imports statically (the entry's
     * `imports` list, each item a manifest key whose `file` is the chunk),
     * for one `<link rel="modulepreload">` each next to the entry's own.
     * Direct imports only, in manifest order, without duplicates and
     * without the entry itself; a key the manifest does not hold is skipped
     * and logged.
     *
     * @return string[] public URLs, empty array when none or manifest missing
     *
     * @api
     * @since 0.9.0
     */
    public function getStaticImportUrls(string $entryName): array
    {
        if (isset($this->staticImportCache[$entryName])) {
            return $this->staticImportCache[$entryName];
        }

        $manifest = $this->getManifest();
        $entry = $this->lookupEntry($manifest, $entryName);
        if ($entry === null || empty($entry['imports']) || !is_array($entry['imports'])) {
            return $this->staticImportCache[$entryName] = [];
        }

        $ownFile = (string) ($entry['file'] ?? '');
        $files = [];
        foreach ($entry['imports'] as $key) {
            if (!is_string($key)) {
                continue;
            }
            $chunk = $manifest[$key] ?? null;
            if (!is_array($chunk) || empty($chunk['file']) || !is_string($chunk['file'])) {
                $this->logger->warning(
                    'Hyperion asset manifest import missing; no preload for it.',
                    ['entry' => $entryName, 'import' => $key]
                );
                continue;
            }
            if ($chunk['file'] !== $ownFile) {
                $files[$chunk['file']] = true;
            }
        }

        return $this->staticImportCache[$entryName] = array_map(
            fn (string $relative): string => $this->toPublicUrl($relative),
            array_keys($files)
        );
    }

    /**
     * Resolve the CSS URLs associated with a given JS entry (Vite emits
     * `"css": ["assets/entry.abc.css"]` alongside JS entries).
     *
     * @return string[] public URLs, empty array when none or manifest missing
     *
     * @api
     * @since 0.9.0
     */
    public function getEntryCssUrls(string $entryName): array
    {
        $manifest = $this->getManifest();
        $entry = $this->lookupEntry($manifest, $entryName);
        if ($entry === null || empty($entry['css']) || !is_array($entry['css'])) {
            return [];
        }

        return array_map(
            fn (string $relative): string => $this->toPublicUrl($relative),
            array_values(array_filter($entry['css'], 'is_string'))
        );
    }

    /**
     * Parse and cache the Vite manifest.
     *
     * @return array<string, mixed>
     */
    public function getManifest(): array
    {
        if ($this->manifestCache !== null) {
            return $this->manifestCache;
        }

        try {
            // Theme source: <theme>/web/manifest.json -- the Vite workspace
            // writes here directly so developer-mode pages don't need a
            // Magento static deploy after each rebuild. Resolved through
            // ComponentRegistrar so the lookup works whether the theme is
            // installed under app/design/ or vendor/.
            $themePath = $this->componentRegistrar->getPath(
                ComponentRegistrar::THEME,
                self::THEME_FULL_PATH
            );
            if ($themePath === null) {
                $this->logger->warning('Hyperion theme is not registered.', ['theme' => self::THEME_FULL_PATH]);
                $this->manifestFailed = true;
                return $this->manifestCache = [];
            }
            $absoluteManifest = $themePath . '/web/' . self::MANIFEST_FILENAME;
            if (!$this->fileDriver->isExists($absoluteManifest)) {
                $this->logger->warning('Hyperion Vite manifest not found.', ['path' => $absoluteManifest]);
                $this->manifestFailed = true;
                return $this->manifestCache = [];
            }
            $contents = $this->fileDriver->fileGetContents($absoluteManifest);
            $decoded = json_decode($contents, true);
            if (!is_array($decoded)) {
                $this->logger->error('Hyperion Vite manifest is malformed (non-JSON-object).');
                $this->manifestFailed = true;
                return $this->manifestCache = [];
            }
            return $this->manifestCache = $decoded;
        } catch (FileSystemException $e) {
            $this->logger->error('Hyperion Vite manifest read failed: ' . $e->getMessage());
            $this->manifestFailed = true;
            return $this->manifestCache = [];
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Vite manifest parse failed: ' . $e->getMessage());
            $this->manifestFailed = true;
            return $this->manifestCache = [];
        }
    }

    /**
     * The content of a manifest entry's file under the theme `web/`
     * directory, cached per request and entry (a miss is cached too).
     *
     * @param string $entryName manifest key or short name
     * @param string $label what the entry is, for the log line
     * @param bool $warnOnMissingEntry whether an entry the manifest lacks is logged
     */
    private function readEntryFile(string $entryName, string $label, bool $warnOnMissingEntry): string
    {
        if (isset($this->fileContentCache[$entryName])) {
            return $this->fileContentCache[$entryName];
        }

        $manifest = $this->getManifest();
        $entry = $this->lookupEntry($manifest, $entryName);
        if ($entry === null || empty($entry['file'])) {
            // An unreadable manifest has already been logged by getManifest().
            if ($warnOnMissingEntry && !$this->manifestFailed) {
                $this->logger->warning(
                    sprintf('Hyperion %s entry missing from the manifest.', $label),
                    ['entry' => $entryName]
                );
            }
            return $this->fileContentCache[$entryName] = '';
        }

        $themePath = $this->componentRegistrar->getPath(
            ComponentRegistrar::THEME,
            self::THEME_FULL_PATH
        );
        if ($themePath === null) {
            $this->logger->warning('Hyperion theme is not registered.', ['theme' => self::THEME_FULL_PATH]);
            return $this->fileContentCache[$entryName] = '';
        }

        $absolute = $themePath . '/web/' . ltrim((string) $entry['file'], '/');
        try {
            if (!$this->fileDriver->isExists($absolute)) {
                $this->logger->warning(sprintf('Hyperion %s missing on disk.', $label), ['path' => $absolute]);
                return $this->fileContentCache[$entryName] = '';
            }
            return $this->fileContentCache[$entryName] = (string) $this->fileDriver->fileGetContents($absolute);
        } catch (FileSystemException $e) {
            $this->logger->warning(
                sprintf('Hyperion %s read failed.', $label),
                ['path' => $absolute, 'error' => $e->getMessage()]
            );
            return $this->fileContentCache[$entryName] = '';
        }
    }

    /**
     * @param array<string, mixed> $manifest
     * @return array<string, mixed>|null
     */
    private function lookupEntry(array $manifest, string $entryName): ?array
    {
        // Direct key match (e.g. "web/js/entry.js").
        if (isset($manifest[$entryName]) && is_array($manifest[$entryName])) {
            return $manifest[$entryName];
        }
        // Short name match -- Vite's `name` property, e.g. "entry" or "hyperion-slider".
        foreach ($manifest as $candidate) {
            if (is_array($candidate) && ($candidate['name'] ?? null) === $entryName) {
                return $candidate;
            }
        }
        // Normalized filename match -- "hyperion-slider.js" maps to source ".../hyperion-slider.js".
        $needle = '/' . ltrim($entryName, '/');
        foreach ($manifest as $sourcePath => $candidate) {
            if (is_array($candidate) && str_ends_with('/' . $sourcePath, $needle)) {
                return $candidate;
            }
        }
        // Filename-stem match -- "critical" matches source "src/css/source/critical.css".
        // Vite doesn't add a `name` field to CSS-only entries, so the short-name lookup
        // above misses them; this fallback makes them addressable by their file stem.
        foreach ($manifest as $sourcePath => $candidate) {
            if (is_array($candidate) && pathinfo((string) $sourcePath, PATHINFO_FILENAME) === $entryName) {
                return $candidate;
            }
        }
        // Output-stem match -- "critical-category" matches the file "assets/critical-category.<hash>.css"
        // of the input `critical-category` (src/css/critical/category.css): a CSS-only input is
        // keyed by its source path and named after the input only in the emitted file.
        foreach ($manifest as $candidate) {
            if (is_array($candidate) && str_starts_with(basename((string) ($candidate['file'] ?? '')), $entryName . '.')) {
                return $candidate;
            }
        }
        return null;
    }

    private function toPublicUrl(string $relative): string
    {
        $relative = ltrim($relative, '/');
        // Magento's static-content deploy materializes theme assets at
        // `pub/static/frontend/<vendor>/<theme>/<locale>/...`. The
        // workspace's Vite build writes its source into `web/`, and the
        // deploy mirrors `web/` into the locale subdir. Include the
        // locale segment in the public URL so nginx's `try_files`
        // succeeds against the deployed copy without needing a
        // static.php round-trip.
        $store = $this->_storeManager->getStore();
        $locale = (string) $this->_scopeConfig->getValue(
            'general/locale/code',
            ScopeInterface::SCOPE_STORE,
            $store->getCode()
        );
        if ($locale === '') {
            // Defensive fallback -- unlikely on a configured Magento store.
            $locale = 'en_US';
        }
        $baseUrl = $store instanceof Store
            ? $store->getBaseUrl(UrlInterface::URL_TYPE_STATIC)
            : $this->_urlBuilder->getBaseUrl(['_type' => UrlInterface::URL_TYPE_STATIC]);
        return $baseUrl . self::THEME_STATIC_PATH . '/' . $locale . '/' . $relative;
    }

    private function normalizeFallbackName(string $entryName): string
    {
        $base = basename($entryName);
        if (!str_contains($base, '.')) {
            $base .= '.js';
        }
        return $base;
    }
}
