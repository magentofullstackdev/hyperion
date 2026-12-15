#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * hyperion -- command line tools shipped with @magentofullstackdev/hyperion-theme.
 *
 *   npx -p @magentofullstackdev/hyperion-theme hyperion create Vendor/Theme
 *   npx hyperion doctor                     (only inside a project that has this
 *                                            package installed locally; elsewhere
 *                                            npx fetches an unrelated "hyperion")
 *
 * No runtime dependencies besides the Hyperion packages: Node 22+ built-ins
 * only (the `engines` field of the package). Each command is a module of
 * bin/lib/, the files it writes are functions of bin/templates/.
 */
import { addComponent } from './lib/add-component.js';
import { CliError, HYPERION_VERSION, PARENT_THEME, fail } from './lib/cli.js';
import { create } from './lib/create.js';
import { createExtension } from './lib/create-extension.js';
import { doctor } from './lib/doctor.js';
import { diff, override } from './lib/override.js';

/** Command => how many arguments it takes, the options it knows, and what runs it. */
const COMMANDS = {
    create: { usage: 'create <Vendor>/<Theme>', args: 1, options: ['force', 'magento-root'], run: create },
    doctor: { usage: 'doctor', args: 0, options: ['json', 'magento-root', 'theme', 'vcl'], run: doctor },
    override: { usage: 'override <Module_Name::path/file.phtml>', args: 1, options: ['force', 'magento-root', 'theme'], run: override },
    diff: { usage: 'diff <Module_Name::path/file.phtml>', args: 1, options: ['magento-root', 'theme'], run: diff },
    'add component': { usage: 'add component <name>', args: 1, options: ['force', 'magento-root', 'shadow', 'theme'], run: addComponent },
    'create-extension': { usage: 'create-extension <Vendor_Module> --type payment|shipping|block', args: 1, options: ['force', 'magento-root', 'type'], run: createExtension },
};
const FLAGS = ['force', 'json', 'shadow'];
const VALUES = ['magento-root', 'theme', 'type', 'vcl'];

const USAGE = `hyperion ${HYPERION_VERSION}

Usage:
  hyperion create <Vendor>/<Theme> [--force]
  hyperion add component <name> [--shadow] [--force]
  hyperion override <Module_Name::path/file.phtml> [--force]
  hyperion diff <Module_Name::path/file.phtml>
  hyperion doctor [--json] [--vcl <file>]
  hyperion create-extension <Vendor_Module> --type payment|shipping|block [--force]

Commands:
  create            Scaffold a Magento 2 child theme of ${PARENT_THEME} into
                    app/design/frontend/<Vendor>/<Theme>/ of the current directory,
                    which should be your Magento root.
  add component     Add a Lit component, its registration and its test to a child theme.
  override          Copy a template of the parent theme, or of a Hyperion module,
                    into a child theme and record the version it came from.
  diff              Show what separates such a copy from the installed parent.
  doctor            Check the install and its child themes. Changes nothing;
                    exits 1 when a check finds an error, 0 with warnings.
  create-extension  Scaffold a module in app/code/ that adds a payment renderer, a
                    shipping extension or a storefront block.

Options:
  --magento-root <dir>  The Magento root (default: the nearest one at or above the
                        current directory; create: the current directory).
  --theme <Vendor/Theme or dir>
                        The child theme (default: the one the current directory is
                        in, else the only one of the install; doctor: all of them).
  --json                Print the report of doctor as JSON.
  --vcl <file>          Compare a deployed VCL with the shipped one.
  --shadow              Render the component into a shadow root.
  --force               Overwrite files that already exist.
  -h, --help            Show this help.
  -v, --version
`;

function parseArgs(argv) {
    const args = { positional: [], options: {}, help: false, version: false };
    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];
        const [, name, inline] = /^--([a-z-]+)(?:=(.*))?$/s.exec(arg) ?? [];
        if (arg === '-h' || arg === '--help') args.help = true;
        else if (arg === '-v' || arg === '--version') args.version = true;
        else if (FLAGS.includes(name) && inline === undefined) args.options[name] = true;
        else if (VALUES.includes(name)) {
            const value = inline ?? argv[index += 1];
            if (!value || (inline === undefined && value.startsWith('-'))) fail(`--${name} needs a value.`);
            args.options[name] = value;
        } else if (arg.startsWith('-')) fail(`unknown option "${arg}"\n\n${USAGE}`);
        else args.positional.push(arg);
    }
    return args;
}

/** @returns {number} the exit code */
export function run(argv, io) {
    const args = parseArgs(argv);
    if (args.version) {
        io.out(`${HYPERION_VERSION}\n`);
        return 0;
    }
    if (args.help || !args.positional.length) {
        io.out(USAGE);
        return args.help ? 0 : 1;
    }
    const words = args.positional[0] === 'add' ? 2 : 1;
    const name = args.positional.splice(0, words).join(' ');
    const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : fail(`unknown command "${name}"\n\n${USAGE}`);
    if (args.positional.length !== command.args) fail(`usage: hyperion ${command.usage}`);
    const foreign = Object.keys(args.options).find((option) => !command.options.includes(option));
    if (foreign) fail(`"${name}" has no option --${foreign}.`);
    return command.run(args, io) ?? 0;
}

// `hyperion diff ... | head` closes stdout early; exit quietly instead of
// dumping a stack trace for the broken pipe.
process.stdout.on('error', (error) => {
    if (error && error.code === 'EPIPE') process.exit(0);
    throw error;
});

try {
    process.exitCode = run(process.argv.slice(2), {
        out: (text) => process.stdout.write(text),
        err: (text) => process.stderr.write(text),
    });
} catch (error) {
    if (!(error instanceof CliError)) throw error;
    process.stderr.write(`hyperion: ${error.message}\n`);
    process.exitCode = 1;
}
