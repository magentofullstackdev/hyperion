// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/**
 * Tests of the component manifest (build/cem/manifest.mjs) and of the
 * reference it renders (build/cem/render-docs.mjs), on the three-element
 * package of `fixtures/cem-package`: a light DOM element registered by its
 * registration module, a shadow element registered from a `[tag, Class]`
 * list, and one the entry registers.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    createManifest,
    customElements,
    dispatchedEventNames,
    extractExamples,
    isPublicMember,
    readRegistrations,
    serialize,
    toVsCodeCustomData,
} from '../cem/manifest.mjs';
import { GENERATED_NOTICE, cell, escapeProse, renderComponentsDoc, renderDescription } from '../cem/render-docs.mjs';

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'cem-package');

const manifest = await createManifest({ packageDir: PACKAGE });
const elements = customElements(manifest);
const byTag = (tag) => elements.find((element) => element.tagName === tag);

describe('readRegistrations', () => {
    it('reads the tags of the registration modules and of the entry, sorted by tag', () => {
        assert.deepEqual(readRegistrations(PACKAGE).map(({ tag, className, registeredIn }) => [tag, className, registeredIn]), [
            ['hyperion-alpha', 'Alpha', 'src/js/components/hyperion-alpha.js'],
            ['hyperion-beta', 'Beta', 'src/js/components/hyperion-pair.js'],
            ['hyperion-gamma', 'Gamma', 'src/js/entry.js'],
        ]);
    });

    it('refuses one tag registered with two classes', () => {
        const dir = mkdtempSync(join(tmpdir(), 'hyperion-cem-'));
        try {
            cpSync(PACKAGE, dir, { recursive: true });
            mkdirSync(join(dir, 'src/js/components'), { recursive: true });
            writeFileSync(join(dir, 'src/js/components/hyperion-zeta.js'),
                "import { Gamma } from './pair.js';\ndefine('hyperion-alpha', Gamma);\n");
            assert.throws(() => readRegistrations(dir), /<hyperion-alpha> is registered with Alpha .* and Gamma/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe('createManifest', () => {
    it('links every registered tag to its class', () => {
        assert.deepEqual(elements.map((element) => [element.tagName, element.name, element.modulePath]), [
            ['hyperion-alpha', 'Alpha', 'src/js/components/alpha.js'],
            ['hyperion-beta', 'Beta', 'src/js/components/pair.js'],
            ['hyperion-gamma', 'Gamma', 'src/js/components/pair.js'],
        ]);
        const definitions = manifest.modules.flatMap((module) => (module.exports ?? [])
            .filter((entry) => entry.kind === 'custom-element-definition')
            .map((entry) => `${module.path} ${entry.name}`));
        assert.deepEqual(definitions.sort(), [
            'src/js/components/hyperion-alpha.js hyperion-alpha',
            'src/js/components/hyperion-pair.js hyperion-beta',
            'src/js/components/pair.js hyperion-gamma',
        ]);
    });

    it('keeps public members only and drops Lit state from attributes and members', () => {
        const alpha = byTag('hyperion-alpha');
        assert.deepEqual(alpha.members.map((member) => member.name), ['context', 'label', 'open', 'reset']);
        assert.equal(alpha.members.find((member) => member.name === 'context').attribute, undefined);
        assert.deepEqual(alpha.attributes.map((attribute) => attribute.name), ['data-mode', 'label', 'open']);
        assert.equal(alpha.attributes.find((attribute) => attribute.name === 'label').description, 'Name of the field.');
    });

    it('reads summary, events, slots, parts, CSS properties and examples from the JSDoc', () => {
        const alpha = byTag('hyperion-alpha');
        const beta = byTag('hyperion-beta');
        assert.equal(alpha.summary, 'The alpha element.');
        assert.deepEqual(alpha.events.map((event) => event.name), ['alpha-change']);
        assert.deepEqual(alpha.examples, ['<hyperion-alpha label="Name">\n    <input data-alpha-field>\n</hyperion-alpha>']);
        assert.deepEqual(beta.slots.map((slot) => slot.name), ['']);
        assert.deepEqual(beta.cssParts.map((part) => part.name), ['box']);
        assert.deepEqual(beta.cssProperties.map((property) => property.name), ['--beta-gap']);
    });

    it('holds no absolute path and no timestamp, and is the same on a second run', async () => {
        const text = serialize(manifest);
        assert.ok(!text.includes(PACKAGE), 'absolute path in the manifest');
        assert.ok(!/\d{4}-\d{2}-\d{2}T/.test(text), 'timestamp in the manifest');
        assert.ok(text.endsWith('}\n'));
        assert.equal(serialize(await createManifest({ packageDir: PACKAGE })), text);
    });
});

describe('manifest helpers', () => {
    it('tells public members from private and lifecycle ones', () => {
        assert.equal(isPublicMember({ kind: 'method', name: 'show' }), true);
        assert.equal(isPublicMember({ kind: 'method', name: '_sync' }), false);
        assert.equal(isPublicMember({ kind: 'field', name: '#secret' }), false);
        assert.equal(isPublicMember({ kind: 'method', name: 'connectedCallback' }), false);
        assert.equal(isPublicMember({ kind: 'field', name: 'styles', static: true }), false);
        assert.equal(isPublicMember({ kind: 'field', name: 'busy', privacy: 'protected' }), false);
    });

    it('extracts the examples of a JSDoc comment, dedented', () => {
        const comment = '/**\n * Text.\n *\n * @example\n * <a-b>\n *     <c-d></c-d>\n * </a-b>\n * @attr x - X.\n */';
        assert.deepEqual(extractExamples(comment), ['<a-b>\n    <c-d></c-d>\n</a-b>']);
    });

    it('names the events dispatched by a literal name only', () => {
        const source = "new CustomEvent('one'); new CustomEvent(\"two\", {}); new CustomEvent(type); new CustomEvent(`x-${y}`);";
        assert.deepEqual([...dispatchedEventNames(source)].sort(), ['one', 'two']);
    });

    it('turns the manifest into VS Code custom data with described attributes', () => {
        const data = toVsCodeCustomData(manifest);
        assert.equal(data.version, 1.1);
        assert.deepEqual(data.tags.map((tag) => tag.name), ['hyperion-alpha', 'hyperion-beta', 'hyperion-gamma']);
        const alpha = data.tags[0];
        assert.match(alpha.description.value, /The alpha element\./);
        assert.deepEqual(alpha.attributes.find((attribute) => attribute.name === 'open').valueSet, 'v');
        assert.match(alpha.references[0].url, /components\.md#hyperion-alpha$/);
    });
});

describe('renderComponentsDoc', () => {
    const doc = renderComponentsDoc(manifest);

    it('starts with the line that says it is generated, and by which script', () => {
        assert.equal(doc.split('\n')[0], GENERATED_NOTICE);
        assert.match(GENERATED_NOTICE, /Generated by frontend\/build\/cem\/render-docs\.mjs/);
    });

    it('indexes every tag and gives each one a section whose anchor is the tag', () => {
        for (const tag of ['hyperion-alpha', 'hyperion-beta', 'hyperion-gamma']) {
            assert.ok(doc.includes(`(#${tag})`), `${tag} in the index`);
            assert.ok(doc.includes(`\n## \`<${tag}>\`\n`), `${tag} section`);
        }
    });

    it('prints attributes, events, slots, parts, CSS properties and the example', () => {
        assert.ok(doc.includes('| `data-mode` |  |  | `a` or `b`. |'));
        assert.match(doc, /\| `alpha-change` \| Bubbles; `detail: \{ value \}`\. Sent after a change\. \|/);
        assert.match(doc, /\| \(default\) \| The content\. \|/);
        assert.match(doc, /\| `box` \| The box\. \|/);
        assert.match(doc, /\| `--beta-gap` \| Gap of the box\. \|/);
        assert.ok(doc.includes('```html\n<hyperion-beta size="2">Content</hyperion-beta>\n```'));
    });

    it('escapes markup in prose and keeps an indented table as a block', () => {
        assert.ok(doc.includes('It wraps &lt;form&gt; markup'));
        assert.ok(doc.includes('```text\ndata-alpha-field    the field\ndata-alpha-status   the status line\n```'));
    });

    it('is the same text on every run', () => {
        assert.equal(renderComponentsDoc(manifest), doc);
    });
});

describe('render helpers', () => {
    it('escapes angle brackets outside code spans only', () => {
        assert.equal(escapeProse('a <b> `<c>` d'), 'a &lt;b&gt; `<c>` d');
    });

    it('escapes the pipe of a table cell and the backslashes in front of it', () => {
        assert.equal(cell('a | b'), 'a \\| b');
        assert.equal(cell('a \\| b'), 'a \\\\\\| b');
        assert.equal(cell('`Magento\\Paypal`'), '`Magento\\Paypal`');
    });

    it('keeps a list item with its indented continuation as prose', () => {
        const text = 'Intro:\n\n  * first item\n    continued\n  * second item';
        assert.equal(renderDescription(text), 'Intro:\n\n  * first item\n    continued\n  * second item');
    });
});
