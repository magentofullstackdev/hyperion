// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** `hyperion add component <name>`: a Lit component of a child theme, wired into its entry. */
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { componentFiles } from '../templates/component.js';
import { fail, writeFiles } from './cli.js';
import { kebab } from './names.js';
import { readText, resolveMagentoRoot, resolveTheme } from './project.js';

const COMPONENT_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** Add an import after the last one at the top level of an entry file, once. */
export function withImport(entry, specifier) {
    const line = `import '${specifier}';`;
    if (entry.includes(line)) return entry;
    const last = [...entry.matchAll(/^import\s[^;]*;[^\n]*\n?/gm)].pop();
    if (!last) return `${line}\n${entry}`;
    const end = last.index + last[0].length;
    return `${entry.slice(0, end)}${last[0].endsWith('\n') ? '' : '\n'}${line}\n${entry.slice(end)}`;
}

export function addComponent(args, { out }) {
    const [name] = args.positional;
    if (!COMPONENT_NAME.test(name)) fail(`"${name}" is not a component name: use kebab case, for example size-note.`);
    if (name === 'hyperion' || name.startsWith('hyperion-')) {
        fail(`"${name}": leave the hyperion- prefix out, it belongs to the parent theme. The tag gets the vendor name of your theme.`);
    }
    const theme = resolveTheme(args.options.theme, resolveMagentoRoot(args.options['magento-root']));
    const prefix = kebab(theme.split('/').at(-2));
    const tag = name.startsWith(`${prefix}-`) ? name : `${prefix}-${name}`;
    const entry = join(theme, 'src/js/entry.js');
    if (!existsSync(entry)) fail(`${entry} does not exist: the theme was not scaffolded by "hyperion create".`);

    writeFiles(theme, componentFiles({ name, tag, shadow: args.options.shadow === true }), {
        force: args.options.force,
        log: (line) => out(`${line}\n`),
    });
    writeFileSync(entry, withImport(readText(entry), `./components/register-${name}.js`));
    out(`  ~ src/js/entry.js

Use it in a template:

  <${tag} label="<?= $escaper->escapeHtmlAttr(__('Your text')) ?>"></${tag}>

Then run "npm test" and "npm run build" in the theme directory.
`);
}
