// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The `hyperion` CLI, run as a process against throwaway Magento roots, and
// the checks of `hyperion doctor` against trees that are healthy or broken in
// one place.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { withImport } from '../lib/add-component.js';
import { HYPERION_VERSION } from '../lib/cli.js';
import { unifiedDiff } from '../lib/diff.js';
import { diagnose } from '../lib/doctor.js';
import { kebab, pascal } from '../lib/names.js';
import { recordedHash, withHeader, withoutHeader } from '../lib/override.js';
import { listFiles, sha256 } from '../lib/project.js';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../hyperion.js');
const VIEW = 'Magento_Catalog::product/view.phtml';
const PARENT_TEMPLATE = '<?php\n/** @var \\Magento\\Framework\\Escaper $escaper */\n?>\n<div data-hyperion-product-view>\n    <p>Parent</p>\n</div>\n';

let root;

beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'hyperion-cli-')));
    write({ 'app/etc/config.php': '<?php\nreturn [];\n' });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(files, base = root) {
    for (const [file, content] of Object.entries(files)) {
        mkdirSync(dirname(join(base, file)), { recursive: true });
        writeFileSync(join(base, file), typeof content === 'string' ? content : JSON.stringify(content));
    }
}

const read = (file) => readFileSync(join(root, file), 'utf8');

function hyperion(...args) {
    const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8' });
    return { status, stdout, stderr };
}

const THEME = 'app/design/frontend/Acme/Test';
const VENDOR = 'vendor/magentofullstackdev';

/** An installed parent theme, whose built files exist and are deployed. */
function installParent() {
    const assets = ['entry.AAAAAAAA.js', 'entry.BBBBBBBB.css', 'htmx.CCCCCCCC.js', 'critical.DDDDDDDD.css', 'critical-product.EEEEEEEE.css'];
    write({
        [`${VENDOR}/theme-hyperion/composer.json`]: { version: HYPERION_VERSION },
        [`${VENDOR}/theme-hyperion/web/manifest.json`]: {
            'src/js/entry.js': { file: `assets/${assets[0]}`, css: [`assets/${assets[1]}`] },
            htmx: { file: `assets/${assets[2]}` },
            'src/css/source/critical.css': { file: `assets/${assets[3]}` },
            'src/css/critical/product.css': { file: `assets/${assets[4]}` },
        },
        [`${VENDOR}/theme-hyperion/Magento_Catalog/templates/product/view.phtml`]: PARENT_TEMPLATE,
        [`${VENDOR}/module-hyperion-core/registration.php`]: '<?php\n',
        [`${VENDOR}/module-hyperion-core/etc/varnish/default.vcl`]: '# hyperion-vcl-version: 7\nvcl 4.1;\n',
        [`${VENDOR}/module-hyperion-core/view/frontend/templates/head/scripts.phtml`]: '<p>Core</p>\n',
    });
    for (const asset of assets) {
        write({
            [`${VENDOR}/theme-hyperion/web/assets/${asset}`]: '/* built */',
            [`pub/static/frontend/Magentofullstackdev/hyperion/en_US/assets/${asset}`]: '/* built */',
        });
    }
}

/** What PHP reports for a production install with nothing to complain about. */
const HEALTHY = {
    env: { mode: 'production', httpCacheHosts: 1, consumers: [], sessionSave: 'redis', sessionConcurrency: 24 },
    config: {
        'dev/js/minify_files': '1',
        'dev/css/minify_files': '1',
        'dev/js/minify_exclude': ['/tiny_mce/', '/assets/[^/]+[.-][A-Za-z0-9_-]{8}\\.js$'],
        'dev/css/minify_exclude': ['/assets/[^/]+[.-][A-Za-z0-9_-]{8}\\.css$'],
        'system/full_page_cache/caching_application': '2',
        'hyperion_checkout/general/enabled': '1',
        'hyperion/security/trusted_proxies': '10.0.0.1',
        'multishipping/options/checkout_multiple': '0',
        'hyperion_image/general/enabled': '1',
        'hyperion_image/webp/enabled': '1',
    },
    locales: ['en_US'],
    imageBacklog: 0,
    designScripts: [],
};

/** The report for the tree, by check id; `change` edits the facts of a healthy install. */
function checks(change = () => {}, target = {}) {
    const facts = structuredClone(HEALTHY);
    change(facts);
    const report = diagnose({ root, themes: existsSync(join(root, THEME)) ? [join(root, THEME)] : [], probe: () => facts, ...target });
    return Object.assign(Object.fromEntries(report.checks.map((check) => [check.id, check])), { report });
}

/** A child theme that was installed and built. */
function buildChild() {
    expect(hyperion('create', 'Acme/Test').status).toBe(0);
    write({ 'web/assets/entry.js': '', 'web/assets/entry.css': '' }, join(root, THEME));
}

describe('arguments', () => {
    test('help and version answer 0, no command prints the help and answers 1', () => {
        expect(hyperion('--version')).toMatchObject({ status: 0, stdout: `${HYPERION_VERSION}\n` });
        expect(hyperion('--help').status).toBe(0);
        expect(hyperion()).toMatchObject({ status: 1, stdout: expect.stringContaining('Usage:') });
    });

    test.each([
        [['nope'], 'unknown command "nope"'],
        [['toString'], 'unknown command "toString"'],
        [['create'], 'usage: hyperion create'],
        [['create', 'Acme'], 'must be "<Vendor>/<Theme>"'],
        [['create', 'Acme/../x'], 'must be "<Vendor>/<Theme>"'],
        [['create', 'Acme/1Theme'], 'is not a valid name'],
        [['create', 'Magentofullstackdev/hyperion'], 'is the parent theme itself'],
        [['create', 'Acme/Test', '--bogus'], 'unknown option "--bogus"'],
        [['create', 'Acme/Test', '--json'], '"create" has no option --json'],
        [['doctor', '--theme'], '--theme needs a value'],
        [['doctor', '--vcl', 'missing.vcl'], 'missing.vcl does not exist'],
        [['doctor', '--magento-root', 'app/etc'], 'is not a Magento root'],
        [['add'], 'unknown command "add"'],
        [['override', 'product/view.phtml'], 'is not a template id'],
        [['override', 'Magento_Catalog::../../../../app/etc/env.phtml'], 'is not a template id'],
        [['create-extension', 'AcmePay', '--type', 'payment'], 'is not a module name'],
        [['create-extension', 'Acme_Pay'], '--type must be one of payment, shipping, block'],
        [['create-extension', 'Checkout_Pay', '--type', 'payment'], 'belong to Hyperion'],
    ])('%j is refused', (args, message) => {
        const result = hyperion(...args);

        expect(result.status).toBe(1);
        expect(result.stderr).toContain(message);
        expect(result.stderr).not.toContain('    at ');
        expect(existsSync(join(root, 'app/design'))).toBe(false);
        expect(existsSync(join(root, 'app/code'))).toBe(false);
    });
});

describe('create', () => {
    test('writes the whole theme', () => {
        expect(hyperion('create', 'Acme/Test').status).toBe(0);
        expect(listFiles(join(root, THEME))).toEqual([
            '.gitignore',
            '.vscode/settings.json',
            'Magento_Theme/layout/default.xml',
            'Magento_Theme/templates/html/theme-assets.phtml',
            'README.md',
            'composer.json',
            'i18n/en_US.csv',
            'jsconfig.json',
            'package.json',
            'pnpm-workspace.yaml',
            'postcss.config.js',
            'registration.php',
            'src/css/entry.css',
            'src/js/entry.js',
            'tailwind.config.js',
            'theme.xml',
            'vite.config.js',
        ]);
    });

    test('asks for this version or later, stable releases of the 1.x line included', () => {
        hyperion('create', 'Acme/Test');
        const npm = JSON.parse(read(`${THEME}/package.json`));
        const composer = JSON.parse(read(`${THEME}/composer.json`));
        const range = `>=${HYPERION_VERSION} <2`;

        expect(npm.dependencies).toMatchObject({ '@magentofullstackdev/hyperion-shared': range, '@magentofullstackdev/hyperion-theme': range });
        expect(npm.engines).toEqual({ node: '>=22.0.0' });
        // npm 10 cannot resolve Vitest next to a Vite of its own choice.
        expect(npm.overrides.vite).toBe('$vite');
        expect(composer).toMatchObject({ type: 'magento2-theme', require: { 'magentofullstackdev/theme-hyperion': range } });
    });

    test.each([
        ['a theme', () => hyperion('create', 'Acme/Test'), THEME],
        ['an extension', () => hyperion('create-extension', 'Acme_DemoPart', '--type', 'payment'), 'app/code/Acme/DemoPart'],
    ])('%s tells every pnpm to run the install script of esbuild and to keep the pinned versions', (_name, scaffold, directory) => {
        expect(scaffold().status).toBe(0);
        const npm = JSON.parse(read(`${directory}/package.json`));
        const workspace = read(`${directory}/pnpm-workspace.yaml`);
        const pinned = Object.entries(npm.pnpm.overrides);

        // pnpm 10 before 10.26 reads the manifest, a later one the workspace file.
        expect(npm.pnpm.onlyBuiltDependencies).toEqual(['esbuild']);
        expect(workspace).toContain('\nallowBuilds:\n  esbuild: true\n');
        expect(pinned.length).toBeGreaterThan(3);
        expect(workspace.split('\noverrides:\n')[1]).toBe(pinned.map(([name, range]) => `  '${name}': '${range}'\n`).join(''));
        // The first pnpm 10 releases refuse a workspace file without packages, pnpm 12 a setting it does not know.
        expect([...workspace.matchAll(/^(\w+):/gm)].map(([, key]) => key)).toEqual(['packages', 'allowBuilds', 'overrides']);
        expect(workspace).toContain("\npackages:\n  - '.'\n");
    });

    test('the stylesheet link reaches the mini-cart, the editor knows the elements of the parent', () => {
        hyperion('create', 'Acme/Test');
        const settings = JSON.parse(read(`${THEME}/.vscode/settings.json`));

        expect(read(`${THEME}/Magento_Theme/templates/html/theme-assets.phtml`)).toMatch(/<link [^\n]+ data-hyperion-theme-css>/);
        expect(settings['html.customData']).toEqual(['./node_modules/@magentofullstackdev/hyperion-theme/vscode.html-custom-data.json']);
        expect(settings['files.associations']).toEqual({ '*.phtml': 'php' });
    });

    test('lists every color token of the parent inside a comment', () => {
        hyperion('create', 'Acme/Test');
        const css = read(`${THEME}/src/css/entry.css`);
        const tokens = readFileSync(join(dirname(CLI), '../../shared/src/tokens/colors.css'), 'utf8').match(/^\s*--[\w-]+(?=:)/gm).map((name) => name.trim());

        expect(tokens.length).toBeGreaterThan(40);
        expect(tokens.filter((name) => !css.includes(`    ${name}: `))).toEqual([]);
        expect(css.replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('@tailwind components;\n@tailwind utilities;');
    });

    test('keeps an existing directory unless forced', () => {
        hyperion('create', 'Acme/Test');
        write({ [`${THEME}/theme.xml`]: 'mine' });

        expect(hyperion('create', 'Acme/Test')).toMatchObject({ status: 1, stderr: expect.stringContaining('use --force') });
        expect(read(`${THEME}/theme.xml`)).toBe('mine');
        expect(hyperion('create', 'Acme/Test', '--force').status).toBe(0);
        expect(read(`${THEME}/theme.xml`)).toContain('<parent>Magentofullstackdev/hyperion</parent>');
    });
});

describe('add component', () => {
    beforeEach(() => hyperion('create', 'Acme/Test'));

    test('writes the class, the registration and the test, and imports it once', () => {
        const result = hyperion('add', 'component', 'size-note');
        hyperion('add', 'component', 'size-note', '--force');

        expect(result.status).toBe(0);
        expect(result.stdout).toContain('<acme-size-note label="');
        expect(read(`${THEME}/src/js/components/size-note.js`)).toContain('export class AcmeSizeNote extends HyperionLightElement');
        expect(read(`${THEME}/src/js/components/register-size-note.js`)).toContain("window.hyperion.define('acme-size-note', AcmeSizeNote)");
        expect(existsSync(join(root, THEME, 'src/js/components/size-note.test.js'))).toBe(true);
        expect(read(`${THEME}/src/js/entry.js`).split("import './components/register-size-note.js';")).toHaveLength(2);
    });

    test('--shadow renders into a shadow root', () => {
        hyperion('add', 'component', 'size-note', '--shadow');

        expect(read(`${THEME}/src/js/components/size-note.js`)).toMatch(/extends LitElement[\s\S]+static styles/);
    });

    test.each(['hyperion-note', 'hyperion', 'SizeNote', 'size_note', '-note', 'size--note'])('refuses the name %s', (name) => {
        expect(hyperion('add', 'component', name).status).toBe(1);
        expect(existsSync(join(root, THEME, 'src/js/components'))).toBe(false);
    });

    test('keeps a component that exists, and asks which theme when there are two', () => {
        hyperion('add', 'component', 'size-note');
        expect(hyperion('add', 'component', 'size-note')).toMatchObject({ status: 1, stderr: expect.stringContaining('already exists') });

        hyperion('create', 'Acme/Other');
        expect(hyperion('add', 'component', 'fit-note').stderr).toContain('--theme <Vendor/Theme>: Acme/Other, Acme/Test');
        expect(hyperion('add', 'component', 'fit-note', '--theme', 'Acme/Other').status).toBe(0);
    });

    test('the import follows the last top level import', () => {
        expect(withImport("import a from 'a';\nimport {\n    b,\n} from 'b';\nrun();\n", './c.js')).toBe("import a from 'a';\nimport {\n    b,\n} from 'b';\nimport './c.js';\nrun();\n");
        expect(withImport("import 'a';", './c.js')).toBe("import 'a';\nimport './c.js';\n");
        expect(withImport('run();\n', './c.js')).toBe("import './c.js';\nrun();\n");
    });
});

describe('override and diff', () => {
    beforeEach(() => {
        installParent();
        hyperion('create', 'Acme/Test');
    });

    test('the copy records the version and the hash of the parent', () => {
        expect(hyperion('override', VIEW).status).toBe(0);
        const copy = read(`${THEME}/Magento_Catalog/templates/product/view.phtml`);

        expect(copy).toContain(`@hyperion-parent-version ${HYPERION_VERSION}`);
        expect(recordedHash(copy)).toBe(sha256(PARENT_TEMPLATE));
        expect(withoutHeader(copy)).toBe(PARENT_TEMPLATE);
        expect(hyperion('diff', VIEW)).toMatchObject({ status: 0, stdout: `${VIEW}: no difference from the parent.\n` });
    });

    test('a template of a module is found too, an unknown one is refused', () => {
        expect(hyperion('override', 'Magentofullstackdev_HyperionCore::head/scripts.phtml').status).toBe(0);
        expect(read(`${THEME}/Magentofullstackdev_HyperionCore/templates/head/scripts.phtml`)).toContain('<p>Core</p>');
        expect(hyperion('override', 'Magento_Catalog::nope.phtml').stderr).toContain('ships Magento_Catalog::nope.phtml');
    });

    test('an edited copy is kept unless forced, and diff shows the edit', () => {
        hyperion('override', VIEW);
        const file = `${THEME}/Magento_Catalog/templates/product/view.phtml`;
        write({ [file]: read(file).replace('Parent', 'Child') });

        expect(hyperion('override', VIEW).status).toBe(1);
        expect(read(file)).toContain('Child');
        expect(hyperion('diff', VIEW).stdout).toContain('@@ -2,5 +2,5 @@\n /** @var \\Magento\\Framework\\Escaper $escaper */\n ?>\n <div data-hyperion-product-view>\n-    <p>Parent</p>\n+    <p>Child</p>\n </div>\n');
        hyperion('override', VIEW, '--force');
        expect(read(file)).toContain('Parent');
    });

    test('diff says when the parent changed after the copy', () => {
        hyperion('override', VIEW);
        write({ [`${VENDOR}/theme-hyperion/Magento_Catalog/templates/product/view.phtml`]: `${PARENT_TEMPLATE}<p>New</p>\n` });

        expect(hyperion('diff', VIEW)).toMatchObject({ stderr: expect.stringContaining('changed since'), stdout: expect.stringContaining('-<p>New</p>') });
    });

    test.each([
        ['<?php\necho 1;\n'],
        ['<div></div>\n'],
        ['<?php declare(strict_types=1); ?>\n<p></p>'],
    ])('the header can be taken off again: %j', (content) => {
        const copy = withHeader(content, { id: VIEW, version: '1.0.0' });

        expect(copy).not.toBe(content);
        expect(withoutHeader(copy)).toBe(content);
    });

    test('the diff equals the unified format', () => {
        const before = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);
        const after = before.toSpliced(1, 1, 'two').toSpliced(15, 0, 'extra');

        expect(unifiedDiff(`${before.join('\n')}\n`, after.join('\n'), { from: 'a', to: 'b' })).toBe([
            '--- a', '+++ b',
            '@@ -1,5 +1,5 @@', ' line 1', '-line 2', '+two', ' line 3', ' line 4', ' line 5',
            '@@ -13,8 +13,9 @@', ' line 13', ' line 14', ' line 15', '+extra', ' line 16', ' line 17', ' line 18', ' line 19', '-line 20', '+line 20', '\\ No newline at end of file', '',
        ].join('\n'));
        expect(unifiedDiff('', 'a\n', { from: 'a', to: 'b' })).toBe('--- a\n+++ b\n@@ -0,0 +1 @@\n+a\n');
    });
});

describe('create-extension', () => {
    // The vocabulary of docs/extensions.md: an unknown key of a pool item is
    // ignored with a notice, an unknown context method does not exist.
    const ITEM_KEYS = {
        payment: ['method', 'type', 'tag', 'module', 'api_version', 'owns_place_order', 'sort_order', 'options_provider', 'phrases'],
        shipping: ['match', 'slot', 'tag', 'module', 'api_version', 'required', 'sort_order', 'options', 'value_provider', 'phrases'],
    };
    const CONTEXT_METHODS = ['rest', 'storefront', 't', 'formatPrice', 'snapshot', 'subscribe'];
    const EVENTS = /^hyperion-(?:payment:(?:ready|valid|invalid|busy|error|request-place-order)|shipping:(?:data|valid|invalid|address-override|rates-refresh))$/;

    test.each(['payment', 'shipping'])('a %s extension speaks the contract only', (type) => {
        expect(hyperion('create-extension', 'Acme_DemoPart', '--type', type).status).toBe(0);
        const base = 'app/code/Acme/DemoPart';
        const di = read(`${base}/etc/frontend/di.xml`);
        const element = read(`${base}/src/js/demo-part.js`);

        expect([...di.matchAll(/^ {20}<item name="(\w+)"/gm)].map(([, key]) => key)).toEqual(ITEM_KEYS[type]);
        expect(di).toContain('<item name="acme_demo_part" xsi:type="array">');
        expect(di).toContain('Acme_DemoPart::js/hyperion/demo-part.js');
        expect(read(`${base}/etc/module.xml`)).toMatch(/Magentofullstackdev_HyperionCore"\/>\s+<module name="Magentofullstackdev_HyperionCheckout/);

        expect(element).toContain("static hyperionApi = '1';");
        expect([...element.matchAll(/context\??\.(\w+)/g)].map(([, name]) => name).filter((name) => !CONTEXT_METHODS.includes(name))).toEqual([]);
        expect([...element.matchAll(/emit\('([^']+)'/g)].map(([, name]) => name).filter((name) => !EVENTS.test(name))).toEqual([]);
        expect(element).toContain('validate() {');
        expect(read(`${base}/src/js/demo-part.test.js`)).toContain(type === 'payment' ? 'runPaymentRendererContract({' : 'runShippingExtensionContract({');
    });

    test('every phrase the element translates is declared and in the catalog', () => {
        for (const type of ['payment', 'shipping']) {
            hyperion('create-extension', 'Acme_DemoPart', '--type', type, '--force');
            const phrases = [...read('app/code/Acme/DemoPart/src/js/demo-part.js').matchAll(/#t\('([^']+)'/g)].map(([, phrase]) => phrase);

            expect(phrases.length).toBeGreaterThan(1);
            for (const phrase of phrases) {
                expect(read('app/code/Acme/DemoPart/etc/frontend/di.xml')).toContain(`translate="true">${phrase}<`);
                expect(read('app/code/Acme/DemoPart/i18n/en_US.csv')).toContain(`"${phrase}","${phrase}"`);
            }
        }
    });

    test('a block extension needs no checkout and stays cacheable', () => {
        hyperion('create-extension', 'Acme_Returns', '--type', 'block');
        const layout = read('app/code/Acme/Returns/view/frontend/layout/catalog_product_view.xml').replace(/<!--[\s\S]*?-->/g, '');

        expect(layout).toContain('<referenceContainer name="hyperion.product.info.extra">');
        expect(layout).not.toContain('cacheable');
        expect(read('app/code/Acme/Returns/etc/module.xml')).not.toContain('HyperionCheckout');
        expect(read('app/code/Acme/Returns/package.json')).not.toContain('hyperion-checkout');
    });

    test('names are split into words', () => {
        expect([kebab('DemoPay'), kebab('SEOTools'), kebab('My_Theme'), kebab('Pay2Go')]).toEqual(['demo-pay', 'seo-tools', 'my-theme', 'pay2-go']);
        expect(pascal('acme-demo-pay')).toBe('AcmeDemoPay');
    });
});

describe('doctor', () => {
    test('a healthy install with a built child theme has nothing to report', () => {
        installParent();
        buildChild();
        hyperion('override', VIEW);
        write({ 'web/assets/entry.js': '', 'web/assets/entry.css': '' }, join(root, THEME));
        write({ 'pub/media/catalog/product/cache/abc/a.jpg': '', 'pub/media/catalog/product/cache/abc/a.jpg.webp': '' });
        const { report } = checks(undefined, { vcl: join(root, VENDOR, 'module-hyperion-core/etc/varnish/default.vcl') });

        expect(report.checks.filter(({ status, id }) => status !== 'ok' && id !== 'critical-fold' && id !== 'contract-attributes')).toEqual([]);
        expect(report.errors).toBe(0);
    });

    test('--json prints every check of the install and of its child themes', () => {
        installParent();
        buildChild();
        const result = hyperion('doctor', '--json');
        const report = JSON.parse(result.stdout);

        expect(result.status).toBe(0);
        expect(report).toMatchObject({ version: HYPERION_VERSION, root, themes: [join(root, THEME)], errors: 0 });
        expect(report.checks.map(({ id }) => id)).toEqual([
            'node', 'parent-present', 'manifest', 'static-deployed', 'minify', 'caching-application', 'http-cache-hosts', 'vcl-version',
            'checkout-flag', 'consumers', 'image-companions', 'trusted-proxies', 'multishipping', 'session-concurrency', 'design-scripts',
            'child-theme-xml', 'version-drift', 'child-build', 'stale-overrides', 'critical-fold', 'contract-attributes', 'physical-utilities',
        ]);
        expect(report.checks.every(({ status, message }) => ['ok', 'warning', 'error', 'skipped'].includes(status) && message)).toBe(true);
    });

    test('a missing manifest is an error and the exit code is 1', () => {
        installParent();
        rmSync(join(root, VENDOR, 'theme-hyperion/web/manifest.json'));
        const result = hyperion('doctor', '--json');

        expect(result.status).toBe(1);
        expect(JSON.parse(result.stdout).checks.find(({ id }) => id === 'manifest')).toMatchObject({ status: 'error', remedy: expect.any(String) });
        expect(hyperion('doctor')).toMatchObject({ status: 1, stdout: expect.stringContaining('ERROR   manifest:') });
    });

    test('a missing parent theme is an error', () => {
        expect(checks()['parent-present'].status).toBe('error');
    });

    test('a file the manifest names must exist, in the package and where it is deployed', () => {
        installParent();
        rmSync(join(root, 'pub/static/frontend/Magentofullstackdev/hyperion/en_US/assets/entry.AAAAAAAA.js'));
        expect(checks()['static-deployed']).toMatchObject({ status: 'error', message: expect.stringContaining('Magentofullstackdev/hyperion/en_US') });
        expect(checks((facts) => { facts.env.mode = 'developer'; })['static-deployed'].status).toBe('ok');

        rmSync(join(root, VENDOR, 'theme-hyperion/web/assets/htmx.CCCCCCCC.js'));
        expect(checks().manifest).toMatchObject({ status: 'error', message: expect.stringContaining('assets/htmx.CCCCCCCC.js') });
    });

    test.each([
        ['minify', 'error', (facts) => { facts.config['dev/js/minify_exclude'] = ['/tiny_mce/']; }],
        ['caching-application', 'warning', (facts) => { facts.config['system/full_page_cache/caching_application'] = '1'; }],
        ['http-cache-hosts', 'warning', (facts) => { facts.env.httpCacheHosts = 0; }],
        ['checkout-flag', 'warning', (facts) => { facts.config['hyperion_checkout/general/enabled'] = '0'; }],
        ['consumers', 'warning', (facts) => { facts.env.consumers = ['async.operations.all']; }],
        ['consumers', 'warning', (facts) => { facts.imageBacklog = 10000; }],
        ['trusted-proxies', 'warning', (facts) => { facts.config['hyperion/security/trusted_proxies'] = ''; }],
        ['multishipping', 'warning', (facts) => { facts.config['multishipping/options/checkout_multiple'] = '1'; }],
        ['session-concurrency', 'warning', (facts) => { facts.env.sessionConcurrency = 6; }],
        ['session-concurrency', 'warning', (facts) => { facts.env.sessionSave = 'valkey'; facts.env.sessionConcurrency = null; }],
        ['design-scripts', 'warning', (facts) => { facts.designScripts = [{ path: 'design/head/includes', stores: ['default', 'it_it'] }]; }],
    ])('%s answers %s', (id, status, change) => {
        installParent();
        expect(checks()[id].status).toBe('ok');
        expect(checks(change)[id]).toMatchObject({ status, remedy: expect.any(String) });
    });

    test('a script pasted into a design configuration field is named with its field and store views, never with its content', () => {
        installParent();
        const found = checks((facts) => {
            facts.designScripts = [
                { path: 'design/head/includes', stores: ['default'] },
                { path: 'design/footer/absolute_footer', stores: ['default', 'it_it'] },
            ];
        })['design-scripts'];

        expect(found.status).toBe('warning');
        expect(found.message).toContain('Scripts and Style Sheets (default)');
        expect(found.message).toContain('Miscellaneous HTML (default, it_it)');
        expect(found.remedy).toContain('docs/third-party-scripts.md');
        expect(checks((facts) => { facts.designScripts = null; })['design-scripts']).toMatchObject({ status: 'skipped', message: expect.stringContaining('unknown') });
    });

    test('what PHP cannot read is skipped, never guessed', () => {
        installParent();
        const result = checks((facts) => { facts.env = null; facts.config = null; facts.locales = null; facts.imageBacklog = null; facts.designScripts = null; });

        for (const id of ['minify', 'caching-application', 'http-cache-hosts', 'checkout-flag', 'consumers', 'trusted-proxies', 'multishipping', 'session-concurrency', 'design-scripts']) {
            expect(result[id], id).toMatchObject({ status: 'skipped', message: expect.stringContaining('unknown') });
        }
        expect(result.report.errors).toBe(0);
    });

    test('nothing secret of env.php reaches the output', () => {
        installParent();
        write({ 'app/etc/env.php': "<?php\nreturn ['MAGE_MODE' => 'production', 'db' => ['connection' => ['default' => ['password' => 'not-a-real-password']]], 'session' => ['save' => 'redis', 'redis' => ['password' => 'not-a-real-password', 'max_concurrency' => '6']]];\n" });
        const { stdout, stderr } = hyperion('doctor', '--json');

        expect(stdout + stderr).not.toContain('not-a-real-password');
    });

    test('a deployed VCL is compared by its revision', () => {
        installParent();
        write({ 'old.vcl': '# hyperion-vcl-version: 6\n', 'stock.vcl': 'vcl 4.1;\n' });

        expect(checks()['vcl-version'].status).toBe('skipped');
        expect(checks(undefined, { vcl: join(root, 'old.vcl') })['vcl-version']).toMatchObject({ status: 'warning', message: expect.stringContaining('version 6') });
        expect(checks(undefined, { vcl: join(root, 'stock.vcl') })['vcl-version'].status).toBe('warning');
    });

    test('images without companions are reported below one half', () => {
        installParent();
        const cache = 'pub/media/catalog/product/cache/abc';
        write({ [`${cache}/a.jpg`]: '', [`${cache}/a.jpg.webp`]: '', [`${cache}/b.png`]: '' });
        expect(checks()['image-companions'].status).toBe('ok');
        write({ [`${cache}/c.jpg`]: '' });
        expect(checks()['image-companions']).toMatchObject({ status: 'warning', message: expect.stringContaining('1 of 3') });
        expect(checks((facts) => { facts.config['hyperion_image/webp/enabled'] = '0'; })['image-companions'].status).toBe('ok');
    });

    describe('child theme', () => {
        const VIEW_FILE = `${THEME}/Magento_Catalog/templates/product/view.phtml`;

        beforeEach(() => {
            installParent();
            buildChild();
        });

        test('an override whose parent changed is stale', () => {
            hyperion('override', VIEW);
            expect(checks()['stale-overrides'].status).toBe('ok');
            write({ [`${VENDOR}/theme-hyperion/Magento_Catalog/templates/product/view.phtml`]: `${PARENT_TEMPLATE}<p>New</p>\n` });
            expect(checks()['stale-overrides']).toMatchObject({ status: 'warning', message: expect.stringContaining(VIEW) });

            const result = hyperion('doctor', '--json');
            expect(result.status).toBe(0);
            expect(JSON.parse(result.stdout).checks.find(({ id }) => id === 'stale-overrides')).toMatchObject({ status: 'warning', theme: 'Acme/Test' });
        });

        test('an override of a fold template without its attributes gets both warnings', () => {
            write({ [VIEW_FILE]: '<div data-hyperion-atc-label></div>\n' });
            const result = checks();

            expect(result['critical-fold']).toMatchObject({ status: 'warning', remedy: expect.stringContaining('critical_css_type') });
            expect(result['contract-attributes']).toMatchObject({ status: 'warning', message: expect.stringContaining('data-hyperion-atc,') });

            write({ [`${THEME}/Magento_Catalog/layout/catalog_product_view.xml`]: '<argument name="critical_css_type" xsi:type="string"/>' });
            expect(checks()['critical-fold'].status).toBe('ok');
        });

        test('a source newer than the build is reported, a test is not', () => {
            expect(checks()['child-build'].status).toBe('ok');
            const later = new Date(Date.now() + 60000);
            write({ [`${THEME}/src/js/a.test.js`]: '' });
            utimesSync(join(root, THEME, 'src/js/a.test.js'), later, later);
            expect(checks()['child-build'].status).toBe('ok');
            utimesSync(join(root, THEME, 'src/js/entry.js'), later, later);
            expect(checks()['child-build']).toMatchObject({ status: 'warning', message: expect.stringContaining('src/js/entry.js') });
        });

        test('installed npm packages of another version drift', () => {
            expect(checks()['version-drift'].status).toBe('ok');
            write({ [`${THEME}/node_modules/@magentofullstackdev/hyperion-theme/package.json`]: { version: '0.1.0' } });
            expect(checks()['version-drift']).toMatchObject({ status: 'warning', message: expect.stringContaining('hyperion-theme 0.1.0') });
        });

        test('another parent is an error', () => {
            write({ [`${THEME}/theme.xml`]: '<theme><!-- <parent>Magentofullstackdev/hyperion</parent> --><parent>Magento/luma</parent></theme>' });
            expect(checks()['child-theme-xml']).toMatchObject({ status: 'error', message: expect.stringContaining('Magento/luma') });
            expect(hyperion('doctor', '--theme', 'Acme/Test').status).toBe(1);
        });

        test('a comment inside a tag name does not make a parent', () => {
            write({ [`${THEME}/theme.xml`]: '<theme><par<!-- x -->ent>Magentofullstackdev/hyperion</parent></theme>' });
            expect(checks()['child-theme-xml'].status).toBe('error');
        });

        test('left and right utilities count only next to a right to left store', () => {
            write({ [`${THEME}/Magento_Theme/templates/a.phtml`]: '<p class="md:ml-4 ms-2 text-left max-left-4"></p>' });
            expect(checks()['physical-utilities'].status).toBe('ok');
            const { message, status } = checks((facts) => { facts.locales.push('ar_SA'); })['physical-utilities'];

            expect(status).toBe('warning');
            expect(message).toContain('md:ml-4 in');
            expect(message).toContain('text-left in');
            expect(message).not.toContain('max-left');
        });
    });
});
