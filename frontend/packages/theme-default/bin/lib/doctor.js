// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * `hyperion doctor`: checks an install and its child themes without changing
 * anything. A check answers ok, warning, error or skipped (what it needs
 * could not be read); the exit code is 1 only when one answers error.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HYPERION_VERSION, PACKAGE_ROOT, PARENT_THEME, fail, ownPackage } from './cli.js';
import { recordedHash } from './override.js';
import { childThemes, findParentTemplate, hyperionModuleDir, listFiles, namedTheme, parentThemeDir, parentVersion, readJson, readText, resolveMagentoRoot, sha256, themeParent, themeTemplates } from './project.js';

const PROBE = join(dirname(fileURLToPath(import.meta.url)), 'probe.php');
const CONTRACT = join(PACKAGE_ROOT, 'src/js/lib/contract.json');

const IMAGE_TOPIC = 'hyperion.image.convert';
const BACKLOG_LIMIT = 10000;
const IMAGE_SAMPLE = 50;
const MIN_SESSION_CONCURRENCY = 12;
const VARNISH = '2';
const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ur']);

/** The manifest keys a page cannot render without, the critical sheets apart. */
const MANIFEST_KEYS = { entry: 'src/js/entry.js', htmx: 'htmx', 'the critical sheet': 'src/css/source/critical.css' };

/** Margins, paddings, offsets, borders, corners and alignment written with a side instead of start / end. */
const PHYSICAL_UTILITY = new RegExp(
    '(?<![\\w-])(?:[\\w-]+:)*!?-?(?:'
        + '(?:m|p|scroll-m|scroll-p)[lr]-(?:\\d[\\w.]*|px|auto|\\[[^\\]\\s]+\\])'
        + '|(?:left|right)-(?:\\d[\\w./]*|px|auto|full|\\[[^\\]\\s]+\\])'
        + '|(?:text|float|clear)-(?:left|right)'
        + '|border-[lr](?:-\\d)?'
        + '|rounded-(?:l|r|tl|tr|bl|br)(?:-\\w+)?'
        + ')(?![\\w-])',
    'g',
);

const ok = (message) => ({ status: 'ok', message });
const skipped = (message) => ({ status: 'skipped', message });
const warning = (message, remedy) => ({ status: 'warning', message, remedy });
const error = (message, remedy) => ({ status: 'error', message, remedy });

const some = (list, limit = 5) => list.slice(0, limit).join(', ') + (list.length > limit ? ` and ${list.length - limit} more` : '');
const directories = (path) => (existsSync(path)
    ? readdirSync(path, { withFileTypes: true }).filter((entry) => entry.isDirectory() || entry.isSymbolicLink()).map((entry) => entry.name).sort()
    : []);

/** What PHP knows about the install; every part null when PHP is missing or the install does not boot. */
export function probeMagento(root) {
    const nothing = { env: null, config: null, locales: null, imageBacklog: null };
    const run = spawnSync('php', [PROBE, root], { cwd: root, encoding: 'utf8', timeout: 60000 });
    if (run.error) return nothing;
    try {
        return { ...nothing, ...JSON.parse(run.stdout) };
    } catch (_error) {
        return nothing;
    }
}

/** The shipped stylesheets, scripts and icons a manifest names. */
const manifestFiles = (manifest) => [...new Set(Object.values(manifest).flatMap((entry) => [entry.file, ...(entry.css ?? []), ...(entry.assets ?? [])]).filter(Boolean))];

/** The `# hyperion-vcl-version:` value of a VCL file, null when it carries none. */
const vclVersion = (file) => /^# hyperion-vcl-version:\s*(\S+)/m.exec(readText(file))?.[1] ?? null;

/** Up to `limit` resized catalog images, taken from every directory of the cache in turn. */
function sampleImages(cache, limit) {
    const sizes = directories(cache);
    const perSize = Math.ceil(limit / Math.max(1, sizes.length));
    const found = [];
    for (const size of sizes) {
        const taken = [];
        const walk = (directory) => {
            for (const entry of readdirSync(directory, { withFileTypes: true })) {
                if (taken.length >= perSize) return;
                const path = join(directory, entry.name);
                if (entry.isDirectory()) walk(path);
                else if (/\.(?:jpe?g|png)$/i.test(entry.name)) taken.push(path);
            }
        };
        walk(join(cache, size));
        found.push(...taken);
    }
    return found.slice(0, limit);
}

/** The admin labels of the design configuration fields that print markup into every page. */
const DESIGN_FIELDS = { 'design/head/includes': 'Scripts and Style Sheets', 'design/footer/absolute_footer': 'Miscellaneous HTML' };

/** Checks of the install, `[id, check]`; each check gets the context of `diagnose()`. */
const INSTALL_CHECKS = [
    ['node', () => {
        const floor = Number(/\d+/.exec(ownPackage.engines.node)[0]);
        return Number(process.versions.node.split('.')[0]) >= floor
            ? ok(`Node ${process.versions.node}`)
            : error(`Node ${process.versions.node} is older than ${ownPackage.engines.node}`, `Install Node ${floor} or later.`);
    }],
    ['parent-present', ({ parent, version }) => (parent
        ? ok(`${PARENT_THEME} ${version ?? '(no version)'}`)
        : error('the Hyperion theme is not installed', 'Run: composer require magentofullstackdev/theme-hyperion'))],
    ['manifest', ({ parent, manifest }) => {
        if (!parent) return skipped('the parent theme is missing');
        const remedy = 'Reinstall magentofullstackdev/theme-hyperion: the built assets are part of the package.';
        if (!manifest) return error('web/manifest.json of the parent theme is missing or is not JSON', remedy);
        const keys = Object.entries(MANIFEST_KEYS).filter(([, key]) => !manifest[key]?.file).map(([name]) => name);
        if (!Object.keys(manifest).some((key) => key.startsWith('src/css/critical/'))) keys.push('the critical sheets of the page types');
        if (keys.length) return error(`web/manifest.json has no entry for ${keys.join(', ')}`, remedy);
        const missing = manifestFiles(manifest).filter((file) => !existsSync(join(parent, 'web', file)));
        return missing.length
            ? error(`files named by web/manifest.json are missing: ${some(missing)}`, remedy)
            : ok(`${manifestFiles(manifest).length} built files present`);
    }],
    ['static-deployed', ({ root, manifest, facts, themes }) => {
        if (!manifest) return skipped('no parent manifest to compare with');
        if (facts.env?.mode === 'developer') return ok('developer mode: files are published on request');
        const entry = manifest[MANIFEST_KEYS.entry];
        const files = [entry?.file, ...(entry?.css ?? []), manifest[MANIFEST_KEYS.htmx]?.file].filter(Boolean);
        const missing = [];
        let locales = 0;
        for (const theme of [PARENT_THEME, ...themes.map((path) => path.split('/').slice(-2).join('/'))]) {
            const base = join(root, 'pub/static/frontend', theme);
            for (const locale of directories(base)) {
                locales += 1;
                // The compact strategy keeps what every locale shares in a "default" directory.
                const absent = files.filter((file) => !existsSync(join(base, locale, file)) && !existsSync(join(base, 'default', file)));
                if (absent.length) missing.push(`${theme}/${locale}`);
            }
        }
        const remedy = 'Run: bin/magento setup:static-content:deploy';
        if (missing.length) return error(`the parent's entry files are not deployed for ${some(missing)}`, remedy);
        if (locales) return ok(`${locales} deployed locale directories are current`);
        if (!facts.env) return skipped('nothing deployed, and the Magento mode could not be read');
        return facts.env.mode === 'production'
            ? error('production mode, and no locale of the theme is deployed', remedy)
            : ok('nothing deployed yet: files are published on request');
    }],
    ['minify', ({ config }) => {
        if (!config) return null;
        const broken = ['js', 'css'].filter((type) => config[`dev/${type}/minify_files`] === '1'
            && ![config[`dev/${type}/minify_exclude`] ?? []].flat().some((pattern) => pattern.includes('/assets/')));
        return broken.length
            ? error(`minification of ${broken.join(' and ')} is on without the exclude of the hashed build files`, 'Restore the hyperion_build item of dev/js/minify_exclude and dev/css/minify_exclude (HyperionCore/etc/config.xml).')
            : ok('the build files are excluded, or minification is off');
    }],
    ['caching-application', ({ config, varnish }) => config && (varnish
        ? ok('Varnish')
        : warning('the built-in page cache is in use: degraded mode', 'See "Running without Varnish" in docs/varnish.md.'))],
    ['http-cache-hosts', ({ config, varnish, facts }) => {
        if (!config || !facts.env) return null;
        if (!varnish) return ok('not needed without Varnish');
        return facts.env.httpCacheHosts > 0
            ? ok(`${facts.env.httpCacheHosts} host(s)`)
            : warning('Varnish is on and http_cache_hosts is not set: saves do not purge it', 'Run: bin/magento setup:config:set --http-cache-hosts=<host:port>');
    }],
    ['vcl-version', ({ root, vcl }) => {
        if (!vcl) return skipped('pass --vcl <file> to compare a deployed VCL');
        const core = hyperionModuleDir(root, 'Magentofullstackdev_HyperionCore');
        const shipped = core && existsSync(join(core, 'etc/varnish/default.vcl')) ? vclVersion(join(core, 'etc/varnish/default.vcl')) : null;
        if (!shipped) return skipped('the installed HyperionCore ships no versioned VCL');
        const deployed = vclVersion(vcl);
        return deployed === shipped
            ? ok(`VCL ${shipped}`)
            : warning(`the VCL is ${deployed ? `version ${deployed}` : 'not versioned'}, HyperionCore ships version ${shipped}`, 'Deploy HyperionCore/etc/varnish/default.vcl again with your hosts (docs/varnish.md).');
    }],
    ['checkout-flag', ({ config }) => config && (config['hyperion_checkout/general/enabled'] === '1'
        ? ok('the Hyperion checkout is on')
        : warning('the Hyperion checkout is off', 'Run: bin/magento config:set hyperion_checkout/general/enabled 1'))],
    ['consumers', ({ facts }) => {
        if (!facts.env) return null;
        const { consumers } = facts.env;
        if (consumers.length && !consumers.includes(IMAGE_TOPIC)) {
            return warning(`cron_consumers_runner.consumers of env.php leaves out ${IMAGE_TOPIC}`, `Add "${IMAGE_TOPIC}" to the list, or run the consumer under a process manager.`);
        }
        if (facts.imageBacklog === null) return ok('cron may start the image consumer (its backlog could not be read)');
        return facts.imageBacklog < BACKLOG_LIMIT
            ? ok(`${facts.imageBacklog} image message(s) waiting`)
            : warning(`${facts.imageBacklog} messages wait for ${IMAGE_TOPIC}`, `Check that cron runs, or run: bin/magento queue:consumers:start ${IMAGE_TOPIC}`);
    }],
    ['image-companions', ({ root, config }) => {
        if (!config) return null;
        if (config['hyperion_image/general/enabled'] !== '1' || config['hyperion_image/webp/enabled'] !== '1') return ok('WebP conversion is off');
        const images = sampleImages(join(root, 'pub/media/catalog/product/cache'), IMAGE_SAMPLE);
        if (!images.length) return skipped('no resized catalog image on disk');
        const converted = images.filter((file) => existsSync(`${file}.webp`)).length;
        const message = `${converted} of ${images.length} sampled catalog images have a WebP companion`;
        return converted * 2 >= images.length
            ? ok(message)
            : warning(message, 'Run: bin/magento hyperion:image:convert --paths=catalog/product/cache');
    }],
    ['trusted-proxies', ({ config, varnish }) => {
        if (!config) return null;
        if (!varnish) return ok('not needed without Varnish');
        return config['hyperion/security/trusted_proxies']
            ? ok('set')
            : warning('Varnish is on and hyperion/security/trusted_proxies is empty: every shopper shares the proxy\'s rate limit', 'Set it to the addresses of your proxies (docs/configuration.md).');
    }],
    ['multishipping', ({ config }) => config && (config['multishipping/options/checkout_multiple'] === '1'
        ? warning('shipping to multiple addresses is on and has no Hyperion pages', 'Run: bin/magento config:set multishipping/options/checkout_multiple 0')
        : ok('off'))],
    ['session-concurrency', ({ facts }) => {
        if (!facts.env) return null;
        const { sessionSave, sessionConcurrency } = facts.env;
        if (!['redis', 'valkey'].includes(sessionSave)) return ok(`sessions are in ${sessionSave}`);
        return (sessionConcurrency ?? 0) >= MIN_SESSION_CONCURRENCY
            ? ok(`${sessionConcurrency}`)
            : warning(`max_concurrency of the ${sessionSave} session is ${sessionConcurrency ?? 'not set'}: parallel requests of one session can fail`, `Run: bin/magento setup:config:set --session-save-${sessionSave}-max-concurrency=24`);
    }],
    ['design-scripts', ({ facts }) => {
        if (!Array.isArray(facts.designScripts)) return null;
        if (!facts.designScripts.length) return ok('no script in the design configuration fields');
        const named = facts.designScripts.map(({ path, stores }) => `${DESIGN_FIELDS[path] ?? path} (${some(stores)})`);
        return warning(
            `a script is pasted into ${named.join(' and ')}: it loads on every page without the cookie consent and without a load policy, and the checkout page refuses an inline script`,
            'Move it into a Google Tag Manager container or a module (docs/third-party-scripts.md).'
        );
    }],
];

/** Checks of one child theme. */
const THEME_CHECKS = [
    ['child-theme-xml', ({ theme }) => {
        const parent = themeParent(theme);
        return parent === PARENT_THEME
            ? ok(`parent ${parent}`)
            : error(`the parent in theme.xml is ${parent ? `"${parent}"` : 'missing'}`, `Set <parent>${PARENT_THEME}</parent>.`);
    }],
    ['version-drift', ({ theme, version }) => {
        const manifest = readJson(join(theme, 'package.json'));
        if (!manifest) return skipped('the theme has no package.json');
        if (!version) return skipped('the version of the parent theme is unknown');
        const declared = { ...manifest.dependencies, ...manifest.devDependencies };
        const drift = Object.keys(declared).filter((name) => name.startsWith('@magentofullstackdev/hyperion-')).flatMap((name) => {
            const installed = readJson(join(theme, 'node_modules', name, 'package.json'))?.version;
            // Not installed: "^1.2.3" names a version, ">=1.2.3 <2" and "file:..." do not.
            const used = installed ?? /^[~^]?(\d[\w.+-]*)$/.exec(declared[name])?.[1];
            return used && used !== version ? [`${name} ${used}`] : [];
        });
        return drift.length
            ? warning(`${some(drift)}, while Composer installed ${version}`, `Run: npm install ${drift.map((entry) => `${entry.split(' ')[0]}@${version}`).join(' ')}`)
            : ok(`the npm packages match ${version}`);
    }],
    ['child-build', ({ theme }) => {
        if (!existsSync(join(theme, 'src/js/entry.js'))) return skipped('the theme has no src/js/entry.js');
        const remedy = 'Run "npm run build" in the theme directory.';
        const built = ['web/assets/entry.js', 'web/assets/entry.css'].map((file) => join(theme, file));
        const missing = built.filter((file) => !existsSync(file));
        if (missing.length) return warning(`${missing.map((file) => relative(theme, file)).join(', ')} not built`, remedy);
        const builtAt = Math.min(...built.map((file) => statSync(file).mtimeMs));
        const newer = listFiles(theme, { skip: ['node_modules', 'web', '.git', '.vscode'] })
            .filter((file) => /^src\/(?!.*\.test\.)|\.phtml$|\/layout\/.*\.xml$|^(?:vite|tailwind|postcss)\.config\./.test(file))
            .filter((file) => statSync(join(theme, file)).mtimeMs > builtAt);
        return newer.length ? warning(`newer than the build: ${some(newer)}`, remedy) : ok('the build is newer than the sources');
    }],
    ['stale-overrides', ({ root, parent, templates }) => {
        if (!parent) return skipped('the parent theme is missing');
        const recorded = templates.map((template) => ({ ...template, hash: recordedHash(readText(template.file)) })).filter(({ hash }) => hash);
        const stale = recorded.filter((template) => {
            const source = findParentTemplate(root, template);
            return !source || sha256(readText(source)) !== template.hash;
        });
        return stale.length
            ? warning(`the parent changed under ${some(stale.map(({ id }) => id))}`, `Compare with "hyperion diff ${stale[0].id}", merge, then raise @hyperion-parent-version and @hyperion-parent-hash.`)
            : ok(`${recorded.length} override(s) record their parent, all current`);
    }],
    ['critical-fold', ({ theme, templates, contract }) => {
        if (!contract) return skipped('the contract list of the parent is missing');
        const inFold = templates.filter(({ id }) => Object.values(contract.fold).some((ids) => ids.includes(id)));
        if (!inFold.length) return ok('no override paints the fold of a page type');
        const layouts = listFiles(theme, { skip: ['node_modules', 'web', 'src'] }).filter((file) => /\/layout\/.*\.xml$/.test(file));
        if (layouts.some((file) => readText(join(theme, file)).includes('critical_css_type'))) return ok('the theme sets critical_css_type');
        return warning(`painted from the parent's critical sheet until the stylesheets apply: ${some(inFold.map(({ id }) => id))}`, 'Keep the rules of new classes in the theme\'s own stylesheet, or set an empty critical_css_type on hyperion.head.scripts for the page (docs/child-themes.md).');
    }],
    ['contract-attributes', ({ templates, contract }) => {
        if (!contract) return skipped('the contract list of the parent is missing');
        const broken = templates.flatMap(({ id, file }) => {
            const text = readText(file);
            const missing = (contract.attributes[id] ?? []).filter((name) => !new RegExp(`${name}(?![\\w-])`).test(text));
            return missing.length ? [`${id} (${some(missing, 3)})`] : [];
        });
        return broken.length
            ? warning(`attributes the parent's scripts or styles read are missing: ${some(broken)}`, 'Copy them from the parent template ("hyperion diff" shows them).')
            : ok('every override keeps the attributes the parent reads');
    }],
    ['physical-utilities', ({ root, theme, facts }) => {
        const deployed = [theme.split('/').slice(-2).join('/'), PARENT_THEME].flatMap((name) => directories(join(root, 'pub/static/frontend', name)));
        const rtl = [...new Set([...(facts.locales ?? []), ...deployed])].filter((locale) => RTL_LANGUAGES.has(locale.split('_')[0]));
        if (!rtl.length) return facts.locales ? ok('no store uses a right to left locale') : skipped('the store locales could not be read');
        const found = listFiles(theme, { skip: ['node_modules', 'web'] })
            .filter((file) => /\.(?:phtml|xml|[jt]s|css)$/.test(file))
            .flatMap((file) => [...new Set(readText(join(theme, file)).match(PHYSICAL_UTILITY) ?? [])].map((name) => `${name} in ${file}`));
        return found.length
            ? warning(`left / right utilities, while ${some(rtl)} reads right to left: ${some(found)}`, 'Use the logical twins (ms-, me-, ps-, pe-, start-, end-, text-start, text-end).')
            : ok('only logical utilities');
    }],
];

/**
 * Run every check.
 *
 * @param {{root: string, themes: string[], vcl?: string|null, probe?: typeof probeMagento}} target
 */
export function diagnose({ root, themes, vcl = null, probe = probeMagento }) {
    const facts = probe(root);
    const parent = parentThemeDir(root);
    const context = {
        root,
        themes,
        vcl,
        facts,
        parent,
        config: facts.config,
        varnish: facts.config?.['system/full_page_cache/caching_application'] === VARNISH,
        version: parentVersion(root),
        manifest: parent ? readJson(join(parent, 'web/manifest.json')) : null,
        contract: readJson(CONTRACT),
    };
    const unknown = skipped('unknown: PHP could not read the configuration of this install');
    const checks = INSTALL_CHECKS.map(([id, check]) => ({ id, ...(check(context) ?? unknown) }));
    for (const theme of themes) {
        const name = theme.split('/').slice(-2).join('/');
        const templates = themeTemplates(theme);
        checks.push(...THEME_CHECKS.map(([id, check]) => ({ id, theme: name, ...check({ ...context, theme, templates }) })));
    }
    const count = (status) => checks.filter((check) => check.status === status).length;
    return { version: HYPERION_VERSION, root, themes, errors: count('error'), warnings: count('warning'), checks };
}

const LABELS = { ok: 'ok     ', warning: 'WARNING', error: 'ERROR  ', skipped: 'skipped' };

/** @returns {number} the exit code */
export function doctor(args, { out }) {
    const root = resolveMagentoRoot(args.options['magento-root']);
    const named = namedTheme(args.options.theme, root);
    const vcl = args.options.vcl ? resolve(args.options.vcl) : null;
    if (vcl && !existsSync(vcl)) fail(`${vcl} does not exist.`);
    const report = diagnose({ root, themes: named ? [named] : childThemes(root), vcl });

    if (args.options.json) {
        out(`${JSON.stringify(report, null, 2)}\n`);
    } else {
        out(`hyperion doctor ${report.version}: ${root}\n\n`);
        for (const { id, theme, status, message, remedy } of report.checks) {
            out(`${LABELS[status]} ${theme ? `${theme} ` : ''}${id}: ${message}\n`);
            if (remedy) out(`        ${remedy}\n`);
        }
        if (!report.themes.length) out(`\nNo child theme of ${PARENT_THEME} found: only the install was checked.\n`);
        out(`\n${report.errors} error(s), ${report.warnings} warning(s)\n`);
    }
    return report.errors ? 1 : 0;
}
