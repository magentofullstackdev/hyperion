// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Vite configuration for @magentofullstackdev/hyperion-theme.
 *
 * Builds TS/Lit/CSS source from `./src/` into the matching Magento
 * Composer package inside this repo at
 * `../../../app/design/frontend/Magentofullstackdev/hyperion/web/`
 * (`packageDir/../../..` is the hyperion-repo root). The compiled assets
 * are committed so Composer consumers never need Node. Magento's
 * `setup:static-content:deploy` then mirrors `web/` into
 * `pub/static/frontend/Magentofullstackdev/hyperion/`.
 *
 *   • Has ONE script input, the entry: every component and page library is
 *     a dynamic import of its chunk loader (src/js/entry.js), so the
 *     modules the entry imports statically live in the entry chunk itself.
 *     Rollup gives each dynamically imported module its own chunk, except
 *     the modules of `CHUNK_GROUPS`, which share one chunk per group.
 *   • Writes a manifest.json consumed by Hyperion\Core\Block\AssetManifest.
 *   • Produces ES-module output for native <script type="module">
 *     loading.
 *   • Emits HTMX as a standalone, cache-busted, NON-module asset copied
 *     from the `htmx.org` npm package, never from a CDN, never bundled
 *     into the entry chunk.
 *   • Emits the icon sprite built from `src/icons/*.svg` as one hashed
 *     asset, listed in manifest.json under the key `icons`.
 *   • Writes web/THIRD_PARTY_LICENSES.txt (full license text of every
 *     bundled library, htmx included) through ../../build/third-party-licenses.ts.
 *   • Writes web/BUILD_INFO.json (package, version and toolchain of the
 *     build) through ../../build/build-info.ts.
 */
import { defineConfig } from 'vite';
import { resolve, dirname, basename, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { globSync } from 'glob';
import { thirdPartyLicensesPlugin } from '../../build/third-party-licenses';
import { buildInfoPlugin } from '../../build/build-info';
import { hyperionCustomElementsPlugin } from '../../build/cem/plugin';

const packageDir = dirname(fileURLToPath(import.meta.url));
// frontend/packages/theme-default/ -> hyperion-repo root is three levels up.
const repoRoot = resolve(packageDir, '../../..');
const themeSourceDir = resolve(repoRoot, 'app/design/frontend/Magentofullstackdev/hyperion');
const outDir = resolve(themeSourceDir, 'web');

const input = {
    entry: resolve(packageDir, 'src/js/entry.js'),
    // Inline critical CSS, read off disk by head/scripts.phtml through
    // `AssetManifest::getCriticalCss()` and printed inside
    // <style data-hyperion-critical>. `critical` is the tokens and reset
    // sheet of the pages that link the theme stylesheet synchronously;
    // `critical-<type>` paints the fold of one page type on its own, so
    // that type loads the theme stylesheet without blocking
    // (src/css/critical/tailwind.ts explains the extraction).
    critical: resolve(packageDir, 'src/css/source/critical.css'),
    'critical-cms': resolve(packageDir, 'src/css/critical/cms.css'),
    'critical-category': resolve(packageDir, 'src/css/critical/category.css'),
    'critical-product': resolve(packageDir, 'src/css/critical/product.css'),
};

/**
 * Modules that share one chunk, by path relative to this package. Each group
 * is a set of modules that the same pages load together, so one request
 * replaces several. A module of no group gets the chunk Rollup gives it: its
 * own when one dynamic import reaches it, a shared one when several do.
 *
 *   header       the drawers, the toast and the page messages with the
 *                libraries they share; every page loads them once the theme
 *                stylesheet applied. `page-lifecycle.js` stays out: the entry
 *                imports it before that moment, and it would upgrade the
 *                header elements before their styles.
 *   lists        the wish list / compare toggles and the browser lists.
 *   express      the express checkout slot and the PayPal buttons it loads.
 *   product-bar  the sticky add bar and the quantity steppers.
 *
 * The chunks a shopper's first intent loads (`ON_INTENT` in entry.js) are in
 * no group: they stay as small as their own code. The mini-cart stays alone
 * too, so that a child theme that replaces it does not download it.
 */
export const CHUNK_GROUPS: Record<string, string[]> = {
    header: [
        'src/js/components/hyperion-dropdown.js',
        'src/js/components/dropdown.js',
        'src/js/components/hyperion-notification.js',
        'src/js/components/notification.js',
        'src/js/components/hyperion-messages.js',
        'src/js/components/messages.js',
        'src/js/lib/focus-trap.js',
        'src/js/lib/scroll-lock.js',
        'src/js/lib/motion-styles.js',
        'src/js/lib/reduced-motion.js',
        'src/js/lib/mega-hover.js',
        'src/js/lib/header-scroll.js',
        '../shared/src/lit/HyperionLightElement.ts',
        '../shared/src/html/sanitize.ts',
    ],
    lists: [
        'src/js/components/hyperion-list-toggle.js',
        'src/js/components/list-toggle.js',
        'src/js/lib/list-state.js',
        'src/js/lib/product-history.js',
    ],
    express: [
        'src/js/components/hyperion-express-slot.js',
        'src/js/components/express-slot.js',
        'src/js/lib/paypal-sdk.js',
        'src/js/lib/express-context.js',
        'src/js/components/hyperion-paypal-buttons.js',
        'src/js/components/paypal-buttons.js',
    ],
    'product-bar': [
        'src/js/lib/sticky-atc.js',
        'src/js/lib/qty-stepper.js',
    ],
};

const chunkGroupOf = new Map(
    Object.entries(CHUNK_GROUPS).flatMap(([group, files]) => files.map((file) => [resolve(packageDir, file), group]))
);

/** The group of a module id, undefined for a module of no group. */
export function chunkGroup(id: string): string | undefined {
    return chunkGroupOf.get(id.split('?')[0]);
}

interface ModuleGraph {
    getModuleInfo: (id: string) => { importedIds: readonly string[] } | null;
}

/**
 * `output.manualChunks`: the groups above, plus the static imports of the
 * entry, which stay in the entry chunk. Rollup adds to a group every module
 * that a member imports and no other rule places, so without the second rule
 * Lit and the preload helper would move into `header` and `express`, and the
 * entry would import those chunks at load (the header elements would then
 * upgrade before the theme stylesheet applied). A group member that the
 * entry imports statically fails the build for the same reason.
 */
export function createManualChunks(entryId: string) {
    let entryGraph: Set<string> | null = null;
    return (id: string, { getModuleInfo }: ModuleGraph): string | undefined => {
        if (!entryGraph) {
            entryGraph = new Set();
            const pending = [entryId];
            while (pending.length) {
                const next = pending.pop() as string;
                if (entryGraph.has(next)) continue;
                entryGraph.add(next);
                pending.push(...(getModuleInfo(next)?.importedIds ?? []));
            }
            const imported = [...entryGraph].filter((module) => chunkGroup(module));
            if (imported.length) {
                throw new Error(`the entry imports a module of a chunk group statically: ${imported.join(', ')}`);
            }
        }
        return chunkGroup(id) ?? (entryGraph.has(id) ? 'entry' : undefined);
    };
}

/**
 * Emit the raw UMD build of `htmx.org` as a standalone, cache-busted
 * asset (`assets/htmx-<hash>.js`) and patch it into the Vite manifest
 * under the key `htmx` so AssetManifest can resolve it by short name.
 * The file is deliberately NOT bundled as an ES module: HTMX is UMD
 * and assigns `window.htmx` from a plain `<script src>` tag, which is
 * how default.xml loads it.
 */
function hyperionHtmxAssetPlugin() {
    const require = createRequire(import.meta.url);
    const htmxPkg = require('htmx.org/package.json');
    const htmxSource = require.resolve('htmx.org/dist/htmx.min.js');
    let emittedFileName = '';

    return {
        name: 'hyperion-htmx-asset',
        apply: 'build' as const,
        generateBundle() {
            const source = readFileSync(htmxSource);
            // @ts-expect-error - rollup plugin context typed at build time
            const referenceId = this.emitFile({
                type: 'asset',
                name: 'htmx.js',
                source,
            });
            // @ts-expect-error - rollup plugin context typed at build time
            emittedFileName = this.getFileName(referenceId);
        },
        writeBundle() {
            // Vite's manifest plugin has finished writing manifest.json by
            // the time writeBundle runs. Patch our htmx entry into it so
            // the PHP AssetManifest block can look it up by short name.
            const manifestPath = resolve(outDir, 'manifest.json');
            if (!existsSync(manifestPath) || !emittedFileName) return;
            const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
            manifest.htmx = {
                file: emittedFileName,
                name: 'htmx',
                src: 'node_modules/htmx.org/dist/htmx.min.js',
                version: htmxPkg.version,
            };
            writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
        },
    };
}

/**
 * Keep a manifest key per module that a dynamic import loads, also inside a
 * group. Vite keys a chunk that holds several such modules by its file name
 * (`_header.<hash>.js`); this plugin adds the source path of each of them
 * (`src/js/components/hyperion-dropdown.js`) as a second key of the same
 * chunk, so a tool that looks a component up by its source still finds the
 * file the browser requests.
 */
function hyperionGroupedEntriesPlugin() {
    const sources = new Map<string, string[]>();

    return {
        name: 'hyperion-grouped-entries',
        apply: 'build' as const,
        // @ts-expect-error - rollup plugin context and bundle typed at build time
        generateBundle(_options, bundle) {
            sources.clear();
            for (const chunk of Object.values(bundle) as Array<{ type: string; name: string; fileName: string; moduleIds: string[] }>) {
                if (chunk.type !== 'chunk' || !(chunk.name in CHUNK_GROUPS)) continue;
                const loaded = chunk.moduleIds.filter((id) => {
                    // @ts-expect-error - rollup plugin context typed at build time
                    const info = this.getModuleInfo(id);
                    return (info?.dynamicImporters?.length ?? 0) > 0;
                });
                sources.set(chunk.fileName, loaded.map((id) => relative(packageDir, id).split(sep).join('/')));
            }
        },
        writeBundle() {
            const manifestPath = resolve(outDir, 'manifest.json');
            if (!existsSync(manifestPath) || !sources.size) return;
            const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
            for (const [fileName, srcs] of sources) {
                const chunk = Object.values(manifest).find((entry) => (entry as { file?: string }).file === fileName);
                if (!chunk) continue;
                for (const src of srcs) {
                    if (!manifest[src]) manifest[src] = { ...(chunk as object), src, isDynamicEntry: true };
                }
            }
            writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
        },
    };
}

/** An icon name, also the file name under `src/icons/` and the `hi-<name>` symbol id. */
export const ICON_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Attributes of an icon's root `<svg>` that move to its `<symbol>`. */
const ICON_ROOT_ATTRIBUTES = new Set([
    'viewBox', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
    'stroke-miterlimit', 'fill-rule', 'clip-rule',
]);

/** Elements an icon may draw with: shapes and groups, nothing that loads, runs or styles. */
const ICON_ELEMENTS = new Set(['path', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'rect', 'g']);

export interface IconSource {
    name: string;
    source: string;
}

export interface IconSprite {
    svg: string;
    symbols: string[];
}

function parseAttributes(text: string, where: string): Array<[string, string]> {
    const attributes: Array<[string, string]> = [];
    const pattern = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let rest = text;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text)) !== null) {
        attributes.push([match[1], match[2] ?? match[3] ?? '']);
        rest = rest.replace(match[0], '');
    }
    if (rest.replace(/\//g, '').trim() !== '') {
        throw new Error(`${where}: unparsable attributes "${rest.trim()}"`);
    }
    return attributes;
}

function checkAttribute(name: string, value: string, where: string): void {
    const lower = name.toLowerCase();
    // Values are written back between double quotes: a quote, an angle
    // bracket or an ampersand could open further attributes or markup.
    if (/["<>&]/.test(value)) {
        throw new Error(`${where}: the value of ${name} may not hold a quote, an angle bracket or an ampersand`);
    }
    if (lower === 'id') throw new Error(`${where}: an id attribute is not allowed (symbol ids are generated)`);
    if (lower === 'style' || lower === 'class') throw new Error(`${where}: a ${lower} attribute is not allowed`);
    if (lower.startsWith('on')) throw new Error(`${where}: an event handler attribute (${name}) is not allowed`);
    if (lower === 'href' || lower.endsWith(':href') || /url\s*\(/i.test(value)) {
        throw new Error(`${where}: an external reference (${name}) is not allowed`);
    }
}

/**
 * Validate one icon file and turn it into a `<symbol id="hi-<name>">`.
 *
 * The file has ONE root `<svg>` with a `viewBox`; its paint attributes
 * (`fill`, `stroke`, `stroke-width`, line caps and joins) move to the symbol,
 * because the `<svg>` that references a symbol passes on only what it sets
 * itself. Children are shapes and groups without ids, styles, classes, event
 * handlers or references; anything else fails the build.
 */
export function iconToSymbol(icon: IconSource): string {
    const where = `src/icons/${icon.name}.svg`;
    if (!ICON_NAME_PATTERN.test(icon.name)) {
        throw new Error(`${where}: the name must be lower-case letters, digits and hyphens`);
    }
    const text = icon.source
        .replace(/^﻿/, '')
        .replace(/<\?xml[\s\S]*?\?>/, '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .trim();
    if (/<!/.test(text)) throw new Error(`${where}: a DOCTYPE, entity or CDATA section is not allowed`);
    if (/<script\b/i.test(text)) throw new Error(`${where}: a script element is not allowed`);
    const root = /^<svg\b([^>]*)>([\s\S]*)<\/svg>$/.exec(text);
    if (!root) throw new Error(`${where}: the file must hold a single root <svg> element`);

    let viewBox = '';
    const symbolAttributes: string[] = [];
    for (const [name, value] of parseAttributes(root[1], where)) {
        if (name === 'xmlns') continue;
        checkAttribute(name, value, where);
        if (!ICON_ROOT_ATTRIBUTES.has(name)) throw new Error(`${where}: the root attribute ${name} is not allowed`);
        if (name === 'viewBox') viewBox = value;
        else symbolAttributes.push(`${name}="${value}"`);
    }
    if (!/^-?[\d.]+(?:[\s,]+-?[\d.]+){3}$/.test(viewBox.trim())) {
        throw new Error(`${where}: the root <svg> needs a viewBox (a symbol without one does not scale)`);
    }

    const body = root[2];
    const tags = body.match(/<[^>]*>/g) ?? [];
    for (const tag of tags) {
        const element = /^<\/?\s*([A-Za-z][\w:-]*)/.exec(tag);
        if (!element) throw new Error(`${where}: unexpected markup ${tag}`);
        const name = element[1];
        if (name.toLowerCase() === 'svg') throw new Error(`${where}: the file must hold a single root <svg> element`);
        if (!ICON_ELEMENTS.has(name)) throw new Error(`${where}: the element <${name}> is not allowed`);
        if (tag.startsWith('</')) continue;
        const attributeText = tag.slice(1 + name.length, -1);
        for (const [attribute, value] of parseAttributes(attributeText, where)) {
            checkAttribute(attribute, value, where);
        }
    }
    if (body.replace(/<[^>]*>/g, '').trim() !== '') throw new Error(`${where}: text content is not allowed`);

    const markup = tags
        .map((tag) => tag.replace(/\s+/g, ' ').replace(/\s*(\/?)>$/, '$1>'))
        .join('');
    const attributes = [`id="hi-${icon.name}"`, `viewBox="${viewBox.trim()}"`, ...symbolAttributes].join(' ');
    return `<symbol ${attributes}>${markup}</symbol>`;
}

/**
 * Build the sprite: one hidden `<svg>` with a symbol per icon, sorted by name
 * so the content, and therefore the hashed file name, does not depend on the
 * order the file system lists the directory in.
 */
export function buildIconSprite(icons: IconSource[]): IconSprite {
    const sorted = [...icons].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].name === sorted[i - 1].name) throw new Error(`src/icons/${sorted[i].name}.svg: duplicate icon name`);
    }
    const symbols = sorted.map((icon) => iconToSymbol(icon));
    return {
        // `hidden` plus a zero size: the sprite takes no room even where a
        // reset gives every svg `display: block`.
        svg: '<svg xmlns="http://www.w3.org/2000/svg" hidden aria-hidden="true" width="0" height="0">'
            + symbols.join('') + '</svg>',
        symbols: sorted.map((icon) => icon.name),
    };
}

/** Read every `*.svg` of a directory (not recursive) as an icon source. */
export function readIconSources(dir: string): IconSource[] {
    return globSync('*.svg', { cwd: dir }).map((file) => ({
        name: basename(file, '.svg'),
        source: readFileSync(resolve(dir, file), 'utf8'),
    }));
}

/**
 * Emit the icon sprite built from `src/icons/*.svg` as `assets/icons.<hash>.svg`
 * and patch it into manifest.json under the key `icons` (file, name and the
 * symbol names). AssetManifest reads the file and the theme prints it once,
 * as the first child of <body> (Magento_Theme::html/icons.phtml); templates
 * reference a symbol with `<use href="#hi-<name>">` through
 * HyperionCore\ViewModel\Icon. A file that breaks the rules of
 * `iconToSymbol()` fails the build.
 */
function hyperionIconSpritePlugin(dir = resolve(packageDir, 'src/icons')) {
    let emittedFileName = '';
    let symbols: string[] = [];

    return {
        name: 'hyperion-icon-sprite',
        apply: 'build' as const,
        generateBundle() {
            const sprite = buildIconSprite(readIconSources(dir));
            symbols = sprite.symbols;
            // @ts-expect-error - rollup plugin context typed at build time
            const referenceId = this.emitFile({ type: 'asset', name: 'icons.svg', source: sprite.svg });
            // @ts-expect-error - rollup plugin context typed at build time
            emittedFileName = this.getFileName(referenceId);
        },
        writeBundle() {
            const manifestPath = resolve(outDir, 'manifest.json');
            if (!existsSync(manifestPath) || !emittedFileName) return;
            const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
            manifest.icons = { file: emittedFileName, name: 'icons', symbols };
            writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
        },
    };
}

/**
 * Copy the transactional email stylesheets to `web/css/email.css` and
 * `web/css/email-inline.css`, WITHOUT a hash: Magento's email header asks
 * for exactly those two asset paths (`{{css file="css/email.css"}}`,
 * `{{inlinecss file="css/email-inline.css"}}`) and, because the theme has
 * no parent, nothing else provides them. They are emitted by the build on
 * purpose: `emptyOutDir` wipes `web/` on every build, so a file placed
 * there by hand does not survive.
 */
function hyperionEmailCssPlugin() {
    return {
        name: 'hyperion-email-css',
        apply: 'build' as const,
        generateBundle() {
            for (const file of ['email.css', 'email-inline.css']) {
                // @ts-expect-error - rollup plugin context typed at build time
                this.emitFile({
                    type: 'asset',
                    fileName: `css/${file}`,
                    source: readFileSync(resolve(packageDir, 'src/css/email', file)),
                });
            }
        },
    };
}

export default defineConfig({
    root: packageDir,
    publicDir: false,
    // `./` makes every dynamic import / CSS-asset reference inside the
    // built bundle resolve **relative to the loading script's URL**.
    // Magento serves theme assets under per-locale subdirectories
    // (`/static/frontend/Magentofullstackdev/hyperion/<locale>/assets/...`), and a
    // fixed absolute base would hard-code one locale into the bundle.
    // Relative resolution lets the same bundle serve every locale: an
    // import inside `/static/.../en_US/assets/entry-<hash>.js` resolves
    // `./photoswipe-<hash>.css` to `/static/.../en_US/assets/photoswipe-<hash>.css`,
    // and `/it_IT/assets/entry-<hash>.js` resolves the same import to
    // `/static/.../it_IT/assets/...` automatically.
    base: './',
    plugins: [
        hyperionHtmxAssetPlugin(),
        hyperionIconSpritePlugin(),
        hyperionEmailCssPlugin(),
        hyperionGroupedEntriesPlugin(),
        // web/custom-elements.json: the Custom Elements Manifest of the
        // components, unhashed and outside manifest.json.
        hyperionCustomElementsPlugin({ packageDir }),
        // web/THIRD_PARTY_LICENSES.txt: the full license text of every bundled
        // library, for Composer consumers who never see the npm packages. The
        // htmx UMD copy is not in the module graph and the `lit` facade leaves
        // no code in a chunk (pure re-exports), so both are listed by name.
        thirdPartyLicensesPlugin({
            file: resolve(outDir, 'THIRD_PARTY_LICENSES.txt'),
            bundle: 'theme',
            extraPackages: ['htmx.org', 'lit'],
            resolveFrom: import.meta.url,
        }),
        // web/BUILD_INFO.json, next to manifest.json.
        buildInfoPlugin({
            file: resolve(outDir, 'BUILD_INFO.json'),
            packageDir,
            workspaceDir: resolve(packageDir, '../..'),
        }),
    ],
    build: {
        outDir,
        emptyOutDir: true,
        manifest: 'manifest.json',
        cssCodeSplit: true,
        sourcemap: true,
        rollupOptions: {
            input,
            output: {
                format: 'es',
                entryFileNames: 'assets/[name].[hash].js',
                chunkFileNames: 'assets/[name].[hash].js',
                assetFileNames: 'assets/[name].[hash][extname]',
                manualChunks: createManualChunks(input.entry),
            },
        },
    },
    server: {
        // No `host` and no `cors`: the dev server answers on localhost only and
        // to local origins only (Vite's defaults). It runs with the developer's
        // own rights, so nobody else on the network and no other site may ask it.
        port: 5173,
        strictPort: true,
        origin: 'http://localhost:5173',
        hmr: {
            host: 'hyperion.local',
            protocol: 'wss',
            clientPort: 5173,
        },
    },
});
