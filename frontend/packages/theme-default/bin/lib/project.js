// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Where things are in a Magento install: the root, the Hyperion theme and
 * modules (a Composer install under vendor/, or a checkout under app/), the
 * child themes and the template an override copies. Reads only.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PARENT_THEME, fail } from './cli.js';

const TEMPLATE_ID = /^([A-Z][A-Za-z0-9]*_[A-Za-z0-9]+)::([\w./-]+\.phtml)$/;

export const readText = (file) => readFileSync(file, 'utf8');
export const sha256 = (content) => createHash('sha256').update(content).digest('hex');

export function readJson(file) {
    try {
        return JSON.parse(readText(file));
    } catch (_error) {
        return null;
    }
}

const isDirectory = (path) => existsSync(path) && statSync(path).isDirectory();
const subdirectories = (path) => (isDirectory(path)
    ? readdirSync(path).filter((name) => isDirectory(join(path, name))).sort()
    : []);

/** Every file below a directory, as paths relative to it, sorted; `skip` names directories left out. */
export function listFiles(directory, { skip = [] } = {}) {
    const found = [];
    const walk = (relative) => {
        for (const entry of readdirSync(join(directory, relative), { withFileTypes: true })) {
            const path = relative ? `${relative}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                if (!skip.includes(entry.name)) walk(path);
            } else {
                found.push(path);
            }
        }
    };
    if (isDirectory(directory)) walk('');
    return found.sort();
}

const isMagentoRoot = (path) => existsSync(join(path, 'app/etc')) || existsSync(join(path, 'bin/magento'));

/** The Magento root: the option when given, else the nearest one at or above the current directory. */
export function resolveMagentoRoot(option, cwd = process.cwd()) {
    if (option) {
        const root = resolve(cwd, option);
        if (!isMagentoRoot(root)) fail(`${root} is not a Magento root (no app/etc and no bin/magento).`);
        return root;
    }
    for (let path = resolve(cwd); ; path = dirname(path)) {
        if (isMagentoRoot(path)) return path;
        if (dirname(path) === path) break;
    }
    return fail(`no Magento root at or above ${resolve(cwd)}: run the command inside an install or pass --magento-root <dir>.`);
}

/** The `<parent>` of a theme.xml, null when the file or the element is missing. A comment becomes a space, so what stands on its two sides never joins into a tag. */
export function themeParent(themeDir) {
    const file = join(themeDir, 'theme.xml');
    if (!existsSync(file)) return null;
    const parent = /<parent>\s*([^<]*?)\s*<\/parent>/.exec(readText(file).replace(/<!--[\s\S]*?-->/g, ' '));
    return parent ? parent[1] : null;
}

/** The directories of app/design/frontend whose theme.xml names the Hyperion theme as parent. */
export function childThemes(root) {
    const design = join(root, 'app/design/frontend');
    return subdirectories(design)
        .flatMap((vendor) => subdirectories(join(design, vendor)).map((theme) => join(design, vendor, theme)))
        .filter((directory) => themeParent(directory) === PARENT_THEME);
}

/** The theme directory named by `--theme` (a path or `Vendor/Theme`) or holding the current directory, else null. */
export function namedTheme(option, root, cwd = process.cwd()) {
    if (option) {
        const candidates = [resolve(cwd, option), join(root, 'app/design/frontend', option)];
        return candidates.find((path) => existsSync(join(path, 'theme.xml'))) ?? fail(`no theme.xml in ${candidates.join(' or ')}.`);
    }
    for (let path = resolve(cwd); path !== root && dirname(path) !== path; path = dirname(path)) {
        if (existsSync(join(path, 'theme.xml'))) return path;
    }
    return null;
}

/** The one child theme a command writes to. */
export function resolveTheme(option, root, cwd = process.cwd()) {
    const named = namedTheme(option, root, cwd);
    if (named) {
        if (themeParent(named) !== PARENT_THEME) fail(`the parent of ${named} is not ${PARENT_THEME}.`);
        return named;
    }
    const themes = childThemes(root);
    if (themes.length === 1) return themes[0];
    return fail(themes.length
        ? `several child themes, name one with --theme <Vendor/Theme>: ${themes.map((path) => path.split('/').slice(-2).join('/')).join(', ')}.`
        : `no child theme of ${PARENT_THEME} under ${join(root, 'app/design/frontend')} (create one with "hyperion create Vendor/Theme").`);
}

/** The installed Hyperion theme, null when there is none. */
export function parentThemeDir(root) {
    return [join(root, 'vendor/magentofullstackdev/theme-hyperion'), join(root, 'app/design/frontend', PARENT_THEME)]
        .find((path) => existsSync(join(path, 'composer.json'))) ?? null;
}

export function parentVersion(root) {
    const directory = parentThemeDir(root);
    return directory ? readJson(join(directory, 'composer.json'))?.version ?? null : null;
}

/** The directory of an installed Hyperion module (`Magentofullstackdev_HyperionCore`), null when it is absent. */
export function hyperionModuleDir(root, moduleName) {
    const short = /^Magentofullstackdev_(Hyperion\w+)$/.exec(moduleName)?.[1];
    if (!short) return null;
    const composerName = short.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    return [join(root, 'vendor/magentofullstackdev', `module-${composerName}`), join(root, 'app/code/Magentofullstackdev', short)]
        .find((path) => existsSync(join(path, 'registration.php'))) ?? null;
}

/** `Module_Name::path/file.phtml` as its two parts; refuses anything that could leave the templates directory. */
export function parseTemplateId(id) {
    const match = TEMPLATE_ID.exec(id ?? '');
    if (!match || match[2].startsWith('/') || match[2].split('/').some((part) => part === '..' || part === '.' || part === '')) {
        fail(`"${id ?? ''}" is not a template id like Magento_Catalog::product/view.phtml.`);
    }
    return { module: match[1], path: match[2] };
}

/** The file a child theme's override of `id` replaces: the parent theme's, else the Hyperion module's. Null when neither ships it. */
export function findParentTemplate(root, { module, path }) {
    const theme = parentThemeDir(root);
    const moduleDir = hyperionModuleDir(root, module);
    const candidates = [
        ...(theme ? [join(theme, module, 'templates', path)] : []),
        ...(moduleDir ? [join(moduleDir, 'view/frontend/templates', path), join(moduleDir, 'view/base/templates', path)] : []),
    ];
    return candidates.find((file) => existsSync(file)) ?? null;
}

/** Every template override of a child theme: its id, its parts and its absolute path. */
export function themeTemplates(themeDir) {
    return listFiles(themeDir, { skip: ['node_modules', 'web', 'src'] }).flatMap((relative) => {
        const match = /^([A-Z][A-Za-z0-9]*_[A-Za-z0-9]+)\/templates\/(.+\.phtml)$/.exec(relative);
        return match ? [{ id: `${match[1]}::${match[2]}`, module: match[1], path: match[2], file: join(themeDir, relative) }] : [];
    });
}
