// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * What a consumer of the npm packages does, from the packed tarballs and
 * outside the workspace: scaffold a child theme, add a component, test and
 * build it; scaffold a payment extension, test and build it; bundle every
 * subpath the packages export and load the payment modules; let
 * `hyperion doctor` check the result.
 *
 * Usage: node build/consumer-smoke.mjs <directory of the packed tarballs>
 *   (pnpm -r exec pnpm pack --pack-destination <directory>)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [tarballs] = process.argv.slice(2);
if (!tarballs) {
    process.stderr.write('Usage: node build/consumer-smoke.mjs <directory of the packed tarballs>\n');
    process.exit(2);
}

const step = (title) => process.stdout.write(`\n== ${title}\n`);
const assert = (condition, message) => {
    if (!condition) throw new Error(message);
};
const tarball = (name) => {
    const found = readdirSync(tarballs).filter((file) => file.startsWith(`magentofullstackdev-hyperion-${name}-`) && file.endsWith('.tgz'));
    assert(found.length === 1, `expected one tarball of hyperion-${name} in ${tarballs}, found ${found.length}`);
    return resolve(tarballs, found[0]);
};
const run = (cwd, command, ...args) => execFileSync(command, args, { cwd, stdio: 'inherit' });
const install = (cwd, ...packages) => run(cwd, 'npm', 'install', '--no-audit', '--no-fund', '--loglevel=error', ...packages);

/** Every importable subpath of an installed package: `exports` with its patterns expanded, types-only entries left out. */
function subpaths(directory) {
    const { name, exports } = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
    return Object.entries(exports).flatMap(([subpath, target]) => {
        const file = typeof target === 'string' ? target : target.default ?? target.import;
        if (!file) {
            assert(existsSync(join(directory, target.types)), `${name}: ${subpath} names ${target.types}, which is not in the package`);
            return [];
        }
        if (!file.includes('*')) {
            assert(existsSync(join(directory, file)), `${name}: ${subpath} names ${file}, which is not in the package`);
            return [join(name, subpath)];
        }
        const [before, after] = file.split('*');
        const matches = readdirSync(join(directory, before), { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => relative(join(directory, before), join(entry.parentPath, entry.name)))
            .filter((path) => path.endsWith(after) && !path.includes('__tests__'))
            .map((path) => path.slice(0, path.length - after.length));
        assert(matches.length, `${name}: nothing in the package matches ${subpath}`);
        return matches.map((match) => join(name, subpath.replaceAll('*', () => match)));
    });
}

const root = mkdtempSync(join(tmpdir(), 'hyperion-consumer-'));
try {
    // A Magento root as far as the CLI looks at one, with the Hyperion sources in app/.
    for (const directory of ['app/design/frontend', 'app/code']) {
        mkdirSync(join(root, directory), { recursive: true });
        symlinkSync(join(REPO, directory, 'Magentofullstackdev'), join(root, directory, 'Magentofullstackdev'));
    }
    mkdirSync(join(root, 'app/etc'));

    step('Install the CLI from its tarball');
    const tool = join(root, 'tool');
    mkdirSync(tool);
    install(tool, tarball('shared'), tarball('theme'));
    const hyperion = (...args) => run(root, join(tool, 'node_modules/.bin/hyperion'), ...args);

    step('Child theme');
    hyperion('create', 'Acme/Test');
    hyperion('add', 'component', 'size-note');
    hyperion('override', 'Magento_Catalog::product/view.phtml');
    const theme = join(root, 'app/design/frontend/Acme/Test');
    install(theme, tarball('shared'), tarball('theme'));
    run(theme, 'npm', 'test');
    run(theme, 'npm', 'run', 'build');
    for (const file of ['entry.js', 'entry.css']) assert(existsSync(join(theme, 'web/assets', file)), `the theme build wrote no web/assets/${file}`);
    for (const file of ['custom-elements.json', 'vscode.html-custom-data.json']) {
        assert(existsSync(join(theme, 'node_modules/@magentofullstackdev/hyperion-theme', file)), `the theme package ships no ${file}`);
    }

    step('Payment extension');
    hyperion('create-extension', 'Acme_DemoPay', '--type', 'payment');
    const extension = join(root, 'app/code/Acme/DemoPay');
    install(extension, '--save-dev', tarball('shared'), tarball('checkout'));
    run(extension, 'npm', 'test');
    run(extension, 'npm', 'run', 'build');
    assert(existsSync(join(extension, 'view/frontend/web/js/hyperion/demo-pay.js')), 'the extension build wrote no demo-pay.js');

    step('Exported subpaths');
    for (const [directory, name] of [[theme, 'shared'], [theme, 'theme'], [extension, 'checkout']]) {
        const all = subpaths(join(directory, 'node_modules/@magentofullstackdev', `hyperion-${name}`));
        const scripts = all.filter((path) => !/\.(?:css|json|html|md)$/.test(path));
        const { build } = createRequire(join(directory, 'package.json'))('esbuild');
        const css = { name: 'css', setup: ({ onLoad }) => onLoad({ filter: /\.css$/ }, () => ({ contents: '', loader: 'js' })) };
        await build({
            stdin: { contents: scripts.map((path) => `import ${JSON.stringify(path)};`).join('\n'), resolveDir: directory },
            bundle: true,
            write: false,
            format: 'esm',
            platform: name === 'checkout' ? 'browser' : 'neutral',
            mainFields: ['module', 'main'],
            external: ['node:*', 'tailwindcss', 'tailwindcss/*', '@tailwindcss/*'],
            plugins: [css],
            logLevel: 'error',
            outdir: 'unused',
        });
        process.stdout.write(`hyperion-${name}: ${all.length} subpaths, ${scripts.length} bundled\n`);
    }

    // Bundled is not loaded: a payment extension imports these at run time, from the package.
    step('Payment modules of hyperion-shared');
    const payments = subpaths(join(extension, 'node_modules/@magentofullstackdev/hyperion-shared')).filter((path) => path.includes('/payments/'));
    assert(payments.some((path) => path.endsWith('/payments/braintree/client')), 'the package exports no payments/braintree/client');
    const bundle = join(extension, 'payments-smoke.mjs');
    await createRequire(join(extension, 'package.json'))('esbuild').build({
        stdin: { contents: payments.map((path, i) => `export * as m${i} from ${JSON.stringify(path)};`).join('\n'), resolveDir: extension },
        bundle: true,
        format: 'esm',
        platform: 'browser',
        logLevel: 'error',
        outfile: bundle,
    });
    const loaded = Object.values(await import(pathToFileURL(bundle).href));
    assert(loaded.length === payments.length, `${loaded.length} of ${payments.length} payment modules loaded`);
    const names = loaded.flatMap((module) => Object.keys(module));
    assert(names.length > 0, 'the payment modules export nothing');
    process.stdout.write(`${payments.length} modules loaded: ${names.join(', ')}\n`);

    step('hyperion doctor');
    const report = JSON.parse(execFileSync(join(tool, 'node_modules/.bin/hyperion'), ['doctor', '--json'], { cwd: root, encoding: 'utf8' }));
    const status = Object.fromEntries(report.checks.map((check) => [check.id, check.status]));
    for (const id of ['node', 'parent-present', 'manifest', 'child-theme-xml', 'version-drift', 'child-build', 'stale-overrides', 'contract-attributes']) {
        assert(status[id] === 'ok', `doctor answers "${status[id]}" for ${id}: ${report.checks.find((check) => check.id === id).message}`);
    }
    process.stdout.write(`${report.checks.length} checks, ${report.errors} errors, ${report.warnings} warnings\n`);
} finally {
    rmSync(root, { recursive: true, force: true });
}
