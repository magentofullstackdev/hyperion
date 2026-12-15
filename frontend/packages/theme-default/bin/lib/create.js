// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** `hyperion create <Vendor>/<Theme>`: scaffolds a child theme. */
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { themeFiles } from '../templates/theme.js';
import { PARENT_THEME, fail, writeFiles } from './cli.js';

const NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

function parseThemeName(raw) {
    const parts = raw.split('/');
    if (parts.length !== 2) fail(`theme name must be "<Vendor>/<Theme>", got "${raw}".`);
    const [vendor, theme] = parts;
    for (const part of parts) {
        if (!NAME_PATTERN.test(part)) {
            fail(`"${part}" is not a valid name: use letters, digits and underscores, starting with a letter.`);
        }
    }
    if (raw === PARENT_THEME) fail(`"${raw}" is the parent theme itself.`);
    return { vendor, theme };
}

export function create(args, { out }) {
    const name = parseThemeName(args.positional[0]);
    const path = `${name.vendor}/${name.theme}`;
    // Not searched for above the current directory: a scaffold lands where the command runs.
    const magentoRoot = resolve(args.options['magento-root'] ?? '.');
    const destination = join(magentoRoot, 'app/design/frontend', name.vendor, name.theme);

    if (!existsSync(join(magentoRoot, 'app'))) {
        out(`Note: no app/ directory in ${magentoRoot}; this does not look like a Magento root, creating app/design/frontend anyway.\n`);
    }
    if (existsSync(destination) && readdirSync(destination).length > 0 && !args.options.force) {
        fail(`${destination} already exists and is not empty (use --force to overwrite).`);
    }

    out(`Creating theme ${path} in ${destination}\n`);
    writeFiles(destination, themeFiles(name), { force: true, log: (line) => out(`${line}\n`) });
    out(`
Done! Next steps:
  cd app/design/frontend/${path}
  npm install
  npm run build
  cd - && bin/magento setup:upgrade && bin/magento cache:flush
Then assign "${name.theme} by ${name.vendor}" in Content > Design > Configuration.
"npx hyperion doctor" in the theme directory checks the result.
`);
}
