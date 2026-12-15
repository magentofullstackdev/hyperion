// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** The files of `hyperion create`. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { DEPENDENCY_OVERRIDES, HYPERION_RANGE, NPM_OVERRIDES, PARENT_THEME, ownPackage, toJson, toolRange } from '../lib/cli.js';

/** A vendor or theme name as part of a package name. */
const slug = (value) => value.toLowerCase().replace(/_+/g, '-');

/** Every color token the shared package declares, one declaration per line. */
function colorTokens() {
    const file = createRequire(import.meta.url).resolve('@magentofullstackdev/hyperion-shared/tokens/colors.css');
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return [...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => `    ${name}: ${value};`).join('\n');
}

/** @param {{vendor: string, theme: string}} name */
export function themeFiles({ vendor, theme }) {
    const code = `${vendor}_${theme}`;
    const path = `${vendor}/${theme}`;
    const blockName = `${slug(vendor)}.${slug(theme)}.assets`;

    return {
        'registration.php': `<?php
// Theme registration for Magento's component registrar.
use Magento\\Framework\\Component\\ComponentRegistrar;

ComponentRegistrar::register(
    ComponentRegistrar::THEME,
    'frontend/${path}',
    __DIR__
);
`,

        'theme.xml': `<?xml version="1.0"?>
<theme xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
       xsi:noNamespaceSchemaLocation="urn:magento:framework:Config/etc/theme.xsd">
    <title>${theme} by ${vendor}</title>
    <parent>${PARENT_THEME}</parent>
    <!--
        The picture of the theme in the admin: save one as media/preview.jpg,
        then uncomment. Magento fails on a preview image that is not there.
    <media>
        <preview_image>media/preview.jpg</preview_image>
    </media>
    -->
</theme>
`,

        'composer.json': toJson({
            name: `${slug(vendor)}/theme-${slug(theme)}`,
            description: `Magento 2 child theme of ${PARENT_THEME}`,
            type: 'magento2-theme',
            license: 'proprietary',
            require: {
                'magentofullstackdev/theme-hyperion': HYPERION_RANGE,
            },
            autoload: { files: ['registration.php'] },
        }),

        'package.json': toJson({
            name: `${slug(vendor)}-${slug(theme)}`,
            version: '1.0.0',
            private: true,
            description: `Magento 2 child theme of ${PARENT_THEME} (${code})`,
            type: 'module',
            engines: { node: ownPackage.engines.node },
            scripts: {
                build: 'vite build',
                dev: 'vite build --watch',
                test: 'vitest run --passWithNoTests',
            },
            dependencies: {
                '@magentofullstackdev/hyperion-shared': HYPERION_RANGE,
                '@magentofullstackdev/hyperion-theme': HYPERION_RANGE,
                // Declared here, not only inherited through the theme package:
                // pnpm's strict node_modules does not hoist it, so a component
                // importing from 'lit' would fail to resolve under pnpm.
                lit: toolRange('lit'),
            },
            devDependencies: Object.fromEntries(
                ['@tailwindcss/typography', 'autoprefixer', 'happy-dom', 'postcss', 'tailwindcss', 'vite', 'vitest']
                    .map((name) => [name, toolRange(name)]),
            ),
            overrides: NPM_OVERRIDES,
            pnpm: {
                overrides: DEPENDENCY_OVERRIDES,
                // pnpm 10 runs no dependency lifecycle script unless it is
                // allowlisted and prints "Ignored build scripts: esbuild"
                // otherwise. esbuild's postinstall only places its native
                // binary (Vite needs it); nothing else is enabled.
                onlyBuiltDependencies: ['esbuild'],
            },
        }),

        'jsconfig.json': toJson({
            compilerOptions: {
                target: 'ES2022',
                module: 'ESNext',
                moduleResolution: 'Bundler',
                checkJs: false,
            },
            include: ['src', '*.config.js'],
        }),

        '.gitignore': `node_modules/

# web/assets/ is the build output. Keep it in git when the servers that deploy
# the theme have no Node; ignore it when your pipeline runs "npm run build".
# /web/assets/
`,

        '.vscode/settings.json': toJson({
            'html.customData': ['./node_modules/@magentofullstackdev/hyperion-theme/vscode.html-custom-data.json'],
            'files.associations': { '*.phtml': 'php' },
            'emmet.includeLanguages': { php: 'html' },
        }),

        'i18n/en_US.csv': `"Example phrase of ${path}","Example phrase of ${path}"
`,

        'tailwind.config.js': `// Tailwind configuration for ${path}.
//
// The Hyperion preset supplies the semantic color tokens (bg-primary,
// text-muted, border-subtle, ...) so classes in your templates resolve
// exactly like in the parent theme. Only THIS theme's files are scanned:
// utilities used by parent templates are already served by the parent's
// stylesheet, this build adds only what your overrides need. Every module
// directory counts (Magento_*, Magentofullstackdev_Hyperion*, MageOS_*).
import hyperionPreset from '@magentofullstackdev/hyperion-shared/tailwind/preset';

/** @type {import('tailwindcss').Config} */
export default {
    presets: [hyperionPreset],
    content: [
        './*/templates/**/*.phtml',
        './*/layout/**/*.xml',
        './src/**/*.{js,ts}',
        '!./src/**/*.test.*',
    ],
};
`,

        'postcss.config.js': `// Vite runs Tailwind through PostCSS; keep this file next to vite.config.js.
export default {
    plugins: {
        tailwindcss: {},
        autoprefixer: {},
    },
};
`,

        'vite.config.js': `// Vite configuration for ${path}.
//
// Builds src/js/entry.js (which imports src/css/entry.css) into web/assets/.
// The two entry files keep FIXED names (entry.js, entry.css): the layout
// template Magento_Theme/templates/html/theme-assets.phtml links them through
// $block->getViewFileUrl(), and Magento's static-content signing
// (/static/version<ts>/...) already cache-busts everything under web/.
//
// Every other file the build splits off (a chunk behind a dynamic import(),
// its stylesheet, a font or image) gets a hashed name, <name>.<hash>.js.
// Keep that shape: the entry imports its chunks by file name, and Hyperion
// excludes hashed files under an assets/ directory from Magento's JS / CSS
// minification, which would otherwise publish them as <name>.min.js and
// break those imports. The entry files may be minified by Magento:
// getViewFileUrl() then links entry.min.js / entry.min.css by itself.
//
// The parent theme's bundle (components, HTMX, base stylesheet) is loaded
// by Magentofullstackdev/hyperion itself; this build only carries your
// additions on top of it.
import { defineConfig } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const themeDir = dirname(fileURLToPath(import.meta.url));

// The stylesheet of the entry is the one asset the layout links by name.
const isEntryStylesheet = (asset) => (asset.names ?? [asset.name]).includes('entry.css');

export default defineConfig({
    root: themeDir,
    publicDir: false,
    base: './',
    build: {
        outDir: resolve(themeDir, 'web/assets'),
        emptyOutDir: true,
        manifest: false,
        sourcemap: true,
        // One stylesheet per entry or chunk, named after it (web/assets/entry.css).
        cssCodeSplit: true,
        rollupOptions: {
            input: {
                entry: resolve(themeDir, 'src/js/entry.js'),
            },
            output: {
                format: 'es',
                entryFileNames: '[name].js',
                chunkFileNames: '[name].[hash].js',
                assetFileNames: (asset) => (isEntryStylesheet(asset) ? '[name][extname]' : '[name].[hash][extname]'),
            },
        },
    },
    // Read by "npm test" (Vitest). The Hyperion packages are published as
    // source, so the test runner has to transform them.
    test: {
        environment: 'happy-dom',
        include: ['src/**/*.test.js'],
        server: { deps: { inline: [/@magentofullstackdev/] } },
    },
});
`,

        'src/js/entry.js': `// ${path} -- theme entry.
//
// The parent theme already registers every <hyperion-*> component and HTMX.
// Import your own Lit components or plain modules here. To reuse the
// Hyperion base class for light-DOM components:
//
//   import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';
//
// To replace a parent component, subclass its class module and register the
// subclass under the parent's tag; the parent's chunk is then never loaded.
// Two exceptions: the confirm dialog is part of the parent entry (it can be
// replaced, its code is downloaded anyway, and it cannot be removed because
// \`hx-confirm\` needs it), and a chunk that defines two elements (tabs and
// tab, accordion and accordion item) is skipped only when both are claimed.
// \`hyperionDefine(tag, null)\` removes a component. This works
// because the script tag of this entry carries \`data-hyperion-claims\`
// (Magento_Theme/templates/html/theme-assets.phtml).
//
//   import { HyperionGallery } from '@magentofullstackdev/hyperion-theme/components/gallery';
//   class MyGallery extends HyperionGallery {}
//   hyperionDefine('hyperion-gallery', MyGallery);
//
import '../css/entry.css';

// Registers through the parent's \`hyperion.define()\`, or queues the definition
// when this bundle runs before the parent's entry.
function hyperionDefine(tag, cls) {
    if (window.hyperion?.define) window.hyperion.define(tag, cls);
    else (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]);
}
`,

        'src/css/entry.css': `/* ${path} -- theme stylesheet.
 *
 * Tailwind base styles (preflight) come from the parent theme; only the
 * components and utilities layers are generated here, for the classes used
 * in this theme's own templates and scripts. Add custom rules below.
 */
@tailwind components;
@tailwind utilities;

/*
 * Colors. Every token of @magentofullstackdev/hyperion-shared/tokens/colors.css
 * with the parent's value, as red green blue channels: move the ones you
 * change out of this comment.
 *
:root {
${colorTokens()}
}
 */

/*
 * Fonts. Put the files into src/fonts/, the build copies them to web/assets/.
 *
@font-face {
    font-family: 'Your Font';
    src: url('../fonts/your-font.woff2') format('woff2');
    font-weight: 400 700;
    font-display: swap;
}
:root {
    --font-family-base: 'Your Font', system-ui, sans-serif;
}
 */
`,

        'Magento_Theme/layout/default.xml': `<?xml version="1.0"?>
<!--
    Loads this theme's built assets (web/assets/entry.css + entry.js) right
    after the parent's head scripts block on every page.
-->
<page xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
      xsi:noNamespaceSchemaLocation="urn:magento:framework:View/Layout/etc/page_configuration.xsd">
    <body>
        <referenceContainer name="after.body.start">
            <block class="Magento\\Framework\\View\\Element\\Template"
                   name="${blockName}"
                   template="Magento_Theme::html/theme-assets.phtml"
                   after="hyperion.head.scripts"/>
        </referenceContainer>
    </body>
</page>
`,

        'Magento_Theme/templates/html/theme-assets.phtml': `<?php
/**
 * ${path} -- links the Vite build output. Paths resolve through the
 * current theme's static directory, so Magento's static signing and
 * setup:static-content:deploy handle cache busting and materialization.
 *
 * \`data-hyperion-claims\` tells the parent's entry that this entry may
 * replace parent components through \`hyperion.define()\`: the parent then
 * registers its confirm dialog and requests its component chunks once this
 * script has run. Remove the attribute when the theme replaces nothing, and
 * the parent's components start without waiting for this script.
 *
 * \`data-hyperion-theme-css\` brings this stylesheet into the mini-cart drawer,
 * which renders into a shadow root the page's styles do not reach.
 *
 * @var \\Magento\\Framework\\View\\Element\\Template $block
 * @var \\Magento\\Framework\\Escaper $escaper
 */
?>
<link rel="stylesheet" href="<?= $escaper->escapeUrl($block->getViewFileUrl('assets/entry.css')) ?>" media="all" data-hyperion-theme-css>
<script type="module" data-hyperion-claims src="<?= $escaper->escapeUrl($block->getViewFileUrl('assets/entry.js')) ?>"></script>
`,

        'README.md': `# ${path}

Magento 2 child theme of \`${PARENT_THEME}\`, scaffolded by \`hyperion create\`.

## Build

\`\`\`bash
cd app/design/frontend/${path}
npm install
npm run build      # or: npm run dev (rebuild on change)
npm test           # the tests next to your components
\`\`\`

Then, from the Magento root:

\`\`\`bash
bin/magento setup:upgrade
bin/magento cache:flush
\`\`\`

Assign the theme in Content > Design > Configuration. In production mode run
\`bin/magento setup:static-content:deploy\` after every build.

## Where things go

- \`<Module_Name>/templates/**\`: template overrides (same paths as the parent theme, \`Magento_*\` and \`Magentofullstackdev_Hyperion*\` alike).
- \`src/css/entry.css\`, \`src/js/entry.js\`: your styles and scripts, built to \`web/assets/\`.
- \`tailwind.config.js\`: scans this theme only; the Hyperion preset provides the semantic tokens.
- \`i18n/<locale>.csv\`: translations of your own phrases, or your wording of the parent's.
- \`media/preview.jpg\`: the picture of the theme in the admin; add the file, then uncomment it in \`theme.xml\`.

## Tools

Run them in this directory, once \`npm install\` is done:

\`\`\`bash
npx hyperion add component size-note                     # a Lit component with its test
npx hyperion override Magento_Catalog::product/view.phtml  # copy a parent template
npx hyperion diff Magento_Catalog::product/view.phtml      # compare it after an update
npx hyperion doctor                                      # check the install and this theme
\`\`\`
`,
    };
}
