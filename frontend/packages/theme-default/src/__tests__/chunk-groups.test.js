// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The chunk groups of the theme build (vite.config.ts) and the registration
// modules that a group chunk evaluates together.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHUNK_GROUPS, chunkGroup, createManualChunks } from '../../vite.config';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const componentsDir = resolve(packageDir, 'src/js/components');
const entrySource = readFileSync(resolve(packageDir, 'src/js/entry.js'), 'utf8');
const grouped = Object.values(CHUNK_GROUPS).flat();

/** The modules that the loader map `name` of entry.js imports, as paths of this package. */
function loaderImports(name) {
    const start = entrySource.indexOf(`const ${name} = {`);
    const block = entrySource.slice(start, entrySource.indexOf('\n};', start));
    return [...block.matchAll(/import\('\.\/([^']+)'\)/g)].map((match) => `src/js/${match[1]}`);
}

describe('chunk groups', () => {
    it('name only files that exist, each in one group', () => {
        const missing = grouped.filter((file) => !existsSync(resolve(packageDir, file)));
        expect(missing).toEqual([]);
        expect(new Set(grouped).size).toBe(grouped.length);
    });

    it('leave every chunk loaded on intent out of a group', () => {
        const intent = loaderImports('ON_INTENT');
        expect(intent).toEqual(expect.arrayContaining([
            'src/js/lib/search-combobox.js',
            'src/js/lib/size-guide.js',
            'src/js/components/hyperion-quick-add.js',
        ]));
        expect(intent.filter((file) => chunkGroup(resolve(packageDir, file)))).toEqual([]);
        expect(intent.map((file) => file.replace('/hyperion-', '/')).filter((file) => grouped.includes(file))).toEqual([]);
    });

    it('leave the page lifecycle and the mini-cart out of a group', () => {
        for (const file of ['src/js/lib/page-lifecycle.js', 'src/js/components/hyperion-mini-cart.js', 'src/js/components/mini-cart.js']) {
            expect(chunkGroup(resolve(packageDir, file))).toBeUndefined();
        }
    });

    it('group only modules that a loader line of the entry reaches', () => {
        const loaded = [...loaderImports('EAGER'), ...loaderImports('ON_PRESENCE')];
        const registrations = grouped.filter((file) => /\/hyperion-[^/]+\.js$/.test(file));
        const reached = registrations.filter((file) => loaded.includes(file) || file.endsWith('/hyperion-paypal-buttons.js'));
        expect(reached).toEqual(registrations);
    });

    it('find the group of a module id that carries a query', () => {
        const id = resolve(packageDir, 'src/js/lib/sticky-atc.js');
        expect(chunkGroup(id)).toBe('product-bar');
        expect(chunkGroup(`${id}?used`)).toBe('product-bar');
        expect(chunkGroup(resolve(packageDir, 'src/js/lib/listing.js'))).toBeUndefined();
    });
});

describe('manual chunks', () => {
    const graph = (imports) => ({ getModuleInfo: (id) => ({ importedIds: imports[id] ?? [] }) });

    it('keep the static imports of the entry in the entry chunk and put group members in their group', () => {
        const dropdown = resolve(packageDir, 'src/js/components/hyperion-dropdown.js');
        const manualChunks = createManualChunks('/entry.js');
        const modules = graph({ '/entry.js': ['/lit.js', '/confirm.js'], '/confirm.js': ['/lit.js'], [dropdown]: ['/lit.js'] });
        expect(manualChunks('/lit.js', modules)).toBe('entry');
        expect(manualChunks('/confirm.js', modules)).toBe('entry');
        expect(manualChunks(dropdown, modules)).toBe('header');
        expect(manualChunks('/listing.js', modules)).toBeUndefined();
    });

    it('fail the build when the entry imports a group member statically', () => {
        const scrollLock = resolve(packageDir, 'src/js/lib/scroll-lock.js');
        const manualChunks = createManualChunks('/entry.js');
        expect(() => manualChunks('/entry.js', graph({ '/entry.js': ['/confirm.js'], '/confirm.js': [scrollLock] })))
            .toThrow(/statically/);
    });
});

describe('registration modules', () => {
    const DEFINE = "const define = window.hyperion?.define ?? ((tag, cls) => (window.hyperionQueue = window.hyperionQueue || []).push([tag, cls]));";
    const SINGLE = new RegExp([
        '^import \\{ (\\w+) \\} from \'\\./[a-z-]+\\.js\';',
        '',
        'const TAG = \'(hyperion-[a-z-]+)\';',
        DEFINE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'if \\(!window\\.hyperion\\?\\.isClaimed\\?\\.\\(TAG\\)\\) define\\(TAG, (\\w+)\\);',
        '$',
    ].join('\\n'), 'm');
    const MULTI = new RegExp([
        '^import \\{ [\\w, ]+ \\} from \'\\./[a-z-]+\\.js\';',
        '',
        'const TAGS = \\[(?:\\[\'hyperion-[a-z-]+\', \\w+\\](?:, )?)+\\];',
        DEFINE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'for \\(const \\[tag, cls\\] of TAGS\\) \\{',
        '    if \\(!window\\.hyperion\\?\\.isClaimed\\?\\.\\(tag\\) && !customElements\\.get\\(tag\\)\\) define\\(tag, cls\\);',
        '\\}',
        '$',
    ].join('\\n'), 'm');
    const files = readdirSync(componentsDir).filter((file) => /^hyperion-.+\.js$/.test(file));

    it('exist for the components', () => {
        expect(files.length).toBeGreaterThan(30);
    });

    it.each(files)('%s asks whether its tag is claimed before it defines it', (file) => {
        const source = readFileSync(resolve(componentsDir, file), 'utf8');
        expect(source.startsWith('// SPDX-License-Identifier: MIT\n')).toBe(true);
        const code = source.slice(source.indexOf('\nimport ') + 1);
        const single = SINGLE.exec(code);
        if (single) {
            expect(single[3]).toBe(single[1]);
            expect(file).toBe(`${single[2]}.js`);
            return;
        }
        expect(code).toMatch(MULTI);
    });
});
