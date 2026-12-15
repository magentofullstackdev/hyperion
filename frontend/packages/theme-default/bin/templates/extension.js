// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * The files of `hyperion create-extension`. They use the public extension
 * contracts only: the pool item keys and the element members documented in
 * docs/extensions.md, nothing of the checkout's internals.
 */
import { DEPENDENCY_OVERRIDES, HYPERION_RANGE, NPM_OVERRIDES, ownPackage, toJson, toolRange } from '../lib/cli.js';
import { pascal } from '../lib/names.js';
import { blockFiles } from './extension-block.js';
import { paymentFiles } from './extension-payment.js';
import { shippingFiles } from './extension-shipping.js';

const TYPES = {
    payment: {
        files: paymentFiles,
        sequence: ['Magento_Payment', 'Magento_Quote', 'Magento_Checkout', 'Magentofullstackdev_HyperionCore', 'Magentofullstackdev_HyperionCheckout'],
        require: ['magento/module-payment', 'magento/module-quote'],
        hyperion: 'magentofullstackdev/module-hyperion-checkout',
    },
    shipping: {
        files: shippingFiles,
        sequence: ['Magento_Quote', 'Magento_Sales', 'Magento_Checkout', 'Magentofullstackdev_HyperionCore', 'Magentofullstackdev_HyperionCheckout'],
        require: ['magento/module-checkout', 'magento/module-quote', 'magento/module-sales'],
        hyperion: 'magentofullstackdev/module-hyperion-checkout',
    },
    block: {
        files: blockFiles,
        sequence: ['Magento_Catalog', 'Magentofullstackdev_HyperionCore'],
        require: ['magento/module-catalog'],
        hyperion: 'magentofullstackdev/module-hyperion-core',
    },
};

export const EXTENSION_TYPES = Object.keys(TYPES);

/**
 * @typedef {object} Extension
 * @property {string} vendor      Acme
 * @property {string} module      DemoPay
 * @property {string} moduleName  Acme_DemoPay
 * @property {string} type        payment, shipping or block
 * @property {string} tag         acme-demo-pay
 * @property {string} file        demo-pay
 * @property {string} code        acme_demo_pay
 * @property {string} namespace   Acme\DemoPay
 */

/** @param {Extension} extension */
export function extensionFiles(extension) {
    const { vendor, moduleName, type, tag, file, namespace } = extension;
    const { files, sequence, require, hyperion } = TYPES[type];
    const checkout = type !== 'block';
    const specific = files({ ...extension, className: pascal(tag) });

    return {
        'registration.php': `<?php
declare(strict_types=1);

use Magento\\Framework\\Component\\ComponentRegistrar;

ComponentRegistrar::register(ComponentRegistrar::MODULE, '${moduleName}', __DIR__);
`,

        'composer.json': toJson({
            name: `${vendor.toLowerCase()}/module-${file}`,
            description: `${moduleName}: a ${type} extension for the Hyperion storefront.`,
            type: 'magento2-module',
            license: 'proprietary',
            require: {
                php: '~8.3.0 || ~8.4.0 || ~8.5.0',
                'magento/framework': '^103.0.8',
                ...Object.fromEntries(require.map((name) => [name, '*'])),
                [hyperion]: HYPERION_RANGE,
            },
            autoload: { files: ['registration.php'], 'psr-4': { [`${namespace}\\`]: '' } },
        }),

        'etc/module.xml': `<?xml version="1.0"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:Module/etc/module.xsd">
    <module name="${moduleName}">
        <sequence>
${sequence.map((name) => `            <module name="${name}"/>`).join('\n')}
        </sequence>
    </module>
</config>
`,

        'package.json': toJson({
            name: `${vendor.toLowerCase()}-${file}`,
            version: '1.0.0',
            private: true,
            type: 'module',
            engines: { node: ownPackage.engines.node },
            scripts: { build: 'vite build', dev: 'vite build --watch', test: 'vitest run' },
            devDependencies: {
                ...(checkout ? { '@magentofullstackdev/hyperion-checkout': HYPERION_RANGE } : {}),
                'happy-dom': toolRange('happy-dom'),
                lit: toolRange('lit'),
                vite: toolRange('vite'),
                vitest: toolRange('vitest'),
            },
            overrides: NPM_OVERRIDES,
            pnpm: { overrides: DEPENDENCY_OVERRIDES, onlyBuiltDependencies: ['esbuild'] },
        }),

        'vite.config.js': `// Builds src/js/${file}.js, Lit included, into ONE module with a fixed name:
// view/frontend/web/js/hyperion/${file}.js, which Magento publishes and
// versions like any other static file of the module. Commit it: a store
// that installs the module never runs npm.
import { defineConfig } from 'vite';

export default defineConfig({
    publicDir: false,
    build: {
        outDir: 'view/frontend/web/js/hyperion',
        emptyOutDir: true,
        target: 'es2022',
        rollupOptions: {
            input: 'src/js/${file}.js',
            output: { format: 'es', entryFileNames: '${file}.js', inlineDynamicImports: true },
            preserveEntrySignatures: 'strict',
        },
    },
    test: {
        environment: 'happy-dom',
        include: ['src/**/*.test.js'],
    },
});
`,

        '.gitignore': 'node_modules/\n',

        'i18n/en_US.csv': specific.phrases.map((phrase) => `"${phrase}","${phrase}"\n`).join(''),

        'README.md': `# ${moduleName}

A ${type} extension for the Hyperion storefront, scaffolded by \`hyperion create-extension\`.
Contracts: https://github.com/magentofullstackdev/hyperion/blob/main/docs/extensions.md

## Change first

${specific.readme.map((line) => `- ${line}`).join('\n')}
- \`i18n/en_US.csv\`: every phrase a shopper can read; add a file per locale.

## Build and test

\`\`\`bash
npm install
npm test           # ${checkout ? 'the contract the checkout expects of the element' : 'the element'}
npm run build      # writes view/frontend/web/js/hyperion/${file}.js
\`\`\`

The module needs no rebuild of Hyperion. Then, from the Magento root:

\`\`\`bash
bin/magento module:enable ${moduleName}
bin/magento setup:upgrade
${specific.enable ? `${specific.enable}\n` : ''}bin/magento cache:flush
\`\`\`

In production mode also run \`setup:di:compile\` and \`setup:static-content:deploy\`.
`,
        ...specific.files,
    };
}
