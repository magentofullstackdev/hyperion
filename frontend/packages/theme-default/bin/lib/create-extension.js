// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** `hyperion create-extension <Vendor_Module> --type ...`: a module on the public extension contracts. */
import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { EXTENSION_TYPES, extensionFiles } from '../templates/extension.js';
import { fail, writeFiles } from './cli.js';
import { kebab, snake } from './names.js';
import { resolveMagentoRoot } from './project.js';

const MODULE_NAME = /^([A-Z][A-Za-z0-9]*)_([A-Z][A-Za-z0-9]*)$/;

/** Tag prefixes the checkout keeps for its own elements: an entry with one of them is dropped. */
const RESERVED_PREFIXES = ['hyperion', 'hc', 'checkout', 'payment', 'shipping', 'address', 'order', 'summary', 'place', 'coupon', 'loading', 'error'];

export function createExtension(args, { out }) {
    const [moduleName] = args.positional;
    const [, vendor, module] = MODULE_NAME.exec(moduleName) ?? fail(`"${moduleName}" is not a module name like Acme_DemoPay.`);
    const { type } = args.options;
    if (!EXTENSION_TYPES.includes(type)) fail(`--type must be one of ${EXTENSION_TYPES.join(', ')}.`);

    const tag = `${kebab(vendor)}-${kebab(module)}`;
    const reserved = RESERVED_PREFIXES.find((prefix) => tag.startsWith(`${prefix}-`));
    if (reserved) fail(`the element would be <${tag}>, and tags starting with "${reserved}-" belong to Hyperion: use another vendor name.`);

    const root = resolveMagentoRoot(args.options['magento-root']);
    const destination = join(root, 'app/code', vendor, module);
    if (existsSync(destination) && readdirSync(destination).length > 0 && !args.options.force) {
        fail(`${destination} already exists and is not empty (use --force to overwrite).`);
    }

    const extension = { vendor, module, moduleName, type, tag, file: kebab(module), code: snake(tag), namespace: `${vendor}\\${module}` };
    out(`Creating ${moduleName} (${type}) in ${destination}\n`);
    writeFiles(destination, extensionFiles(extension), { force: true, log: (line) => out(`${line}\n`) });
    out(`
Done! Next steps:
  cd ${relative(root, destination)}
  npm install
  npm test
  npm run build
  cd - && bin/magento module:enable ${moduleName} && bin/magento setup:upgrade
The README.md of the module names what to change first.
`);
}
