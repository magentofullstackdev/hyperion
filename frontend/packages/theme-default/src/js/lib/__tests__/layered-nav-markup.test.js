// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

// The layered navigation prints dozens of option links per listing page, so
// its templates write the repeated markup flush left and declare the htmx
// target and swap once on a container instead of on every link. These checks
// read the templates as text: what a template emits is its source with the
// PHP blocks taken out (PHP drops the newline right after a closing tag).

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../../../..');
const LAYER = `${REPO}/app/design/frontend/Magentofullstackdev/hyperion/Magento_LayeredNavigation/templates/layer`;
const read = (name) => readFileSync(`${LAYER}/${name}`, 'utf8');

const TEMPLATES = ['view.phtml', 'state.phtml', 'filter.phtml'];
const source = Object.fromEntries(TEMPLATES.map((name) => [name, read(name)]));

// The literal HTML of a template: echo tags become a placeholder, every other
// PHP block (code, control structures, comments) disappears with the newline
// that follows it.
const literalHtml = (text) => text
    .replace(/<\?=[\s\S]*?\?>/g, 'X')
    .replace(/<\?php[\s\S]*?\?>\n?/g, '');

const tags = (html, name) => html.match(new RegExp(`<${name}\\s[^>]*>`, 'g')) ?? [];
const openingTag = (html, marker) => tags(html, '[a-z-]+').find((tag) => tag.includes(marker));

describe('layered navigation output', () => {
    test.each(TEMPLATES)('%s prints no line that starts with whitespace and no blank line', (name) => {
        const html = literalHtml(source[name]);
        const lines = html.split('\n').slice(0, -1);
        expect(lines.length).toBeGreaterThan(3);
        expect(lines.filter((line) => /^\s/.test(line))).toEqual([]);
        expect(lines.filter((line) => line === '')).toEqual([]);
    });

    test('the stop before the filters is an in-page link to the product grid, outside the drawer element', () => {
        const view = literalHtml(source['view.phtml']);
        const skip = tags(view, 'a').filter((tag) => tag.includes('data-hyperion-skip-to-list'));
        expect(skip).toHaveLength(1);
        expect(skip[0]).toMatch(/\shref="#X"/);
        expect(skip[0]).not.toMatch(/\shx-/);
        expect(skip[0]).toMatch(/class="sr-only max-md:hidden focus:not-sr-only /);
        // Before the drawer element, so before the heading and every filter
        // control: the focus walk of the phone drawer counts every link
        // inside it, and this one is not rendered below md.
        expect(view.indexOf(skip[0])).toBeLessThan(view.indexOf('<hyperion-dropdown'));
        expect(skip[0]).not.toMatch(/focus:(?:top|start|inset)-/);
    });

    test.each(TEMPLATES)('every link of %s carries its href and its hx-get and nothing htmx inherits', (name) => {
        // The skip link of the filters is an in-page link: no request.
        const links = tags(literalHtml(source[name]), 'a').filter((tag) => !tag.includes('data-hyperion-skip-to-list'));
        expect(links.length).toBeGreaterThanOrEqual(2);
        for (const link of links) {
            expect(link).toMatch(/\shref="X"/);
            expect(link).toMatch(/\shx-get="X"/);
            expect(link).not.toMatch(/\shx-(?:target|swap|push-url)=/);
        }
    });

    test('the navigation wrapper declares the target and the swap of its links once', () => {
        const wrapper = openingTag(literalHtml(source['view.phtml']), 'id="hyperion-layered-nav"');
        expect(wrapper).toMatch(/\shx-target="#X"/);
        expect(wrapper).toMatch(/\shx-swap="outerHTML"/);
        expect(wrapper).toMatch(/\shx-sync="#X:replace"/);
        expect(literalHtml(source['view.phtml']).match(/\shx-target=/g)).toHaveLength(1);
    });

    test('the active filters wrapper declares them too, for a render outside the navigation', () => {
        const wrapper = openingTag(literalHtml(source['state.phtml']), 'id="hyperion-active-filters"');
        expect(wrapper).toMatch(/\shx-target="#X"/);
        expect(wrapper).toMatch(/\shx-swap="outerHTML"/);
    });

    test('the empty active filters wrapper is hidden by its attribute, its classes never change', () => {
        // htmx keeps the old `class` of an element with the same id until the settle of a swap.
        const line = source['state.phtml'].split('\n').find((row) => row.startsWith('<div id="hyperion-active-filters"'));
        expect(line).toMatch(/class="[^"<]*\[&\[hidden\]\]:hidden[^"<]*"<\?= empty\(\$activeFilters\) \? ' hidden' : '' \?>>$/);
    });

    test('the filter renderer puts them on its swatch list and its option list', () => {
        const filter = source['filter.phtml'];
        expect(filter).toMatch(/\$inherited = \$fragmentUrl !== '' \? ' hx-target="#' \. \$escaper->escapeHtmlAttr\(\$gridId\) \. '" hx-swap="outerHTML"' : '';/);
        const html = literalHtml(filter);
        expect(openingTag(html, 'data-hyperion-swatch-filter=')).toMatch(/X>$/);
        expect(tags(html, 'ol')[0]).toMatch(/X>$/);
    });

    test('no template pushes a URL from an attribute: the fragment answer names it in a header', () => {
        for (const name of TEMPLATES) expect(literalHtml(source[name])).not.toContain('hx-push-url');
    });

    test('an option label and its count stay separated by a space', () => {
        for (const name of ['view.phtml', 'filter.phtml']) {
            expect(source[name]).toMatch(/<\/span><\?php if \(\$showCount\): \?> <span /);
        }
        // "Color: Black" and the remove icon of an active filter chip.
        expect(source['state.phtml']).toMatch(/getName\(\)\) \?>: <\?= /);
        expect(source['state.phtml']).toMatch(/getLabel\(\)\)\) \?> <\?= \/\* @noEscape \*\/ \$icons->render\('close'/);
    });

    test('the hooks the listing scripts and the styles read are still printed', () => {
        const view = literalHtml(source['view.phtml']);
        for (const hook of [
            'id="hyperion-filter-drawer"',
            'data-hyperion-layered-nav',
            'data-hyperion-filter="X"',
            'data-hyperion-swatch-filter="X"',
            'data-hyperion-swatch-kind="X"',
            'data-hyperion-swatch-option="X"',
            'data-hyperion-swatch-type="X"',
            'aria-label="X" title="X"',
            'data-hyperion-filter-footer',
            'data-hyperion-filter-close',
            'data-hyperion-filter-clear',
            'role="list"',
        ]) expect(view).toContain(hook);
        const state = literalHtml(source['state.phtml']);
        expect(state).toContain('data-hyperion-filter="X"');
        expect(state).toContain('data-hyperion-filter-clear');
    });
});

describe('layered navigation component classes', () => {
    const sheet = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../css/source/_listing.css'), 'utf8');
    // The utilities each class stands for (the rings are inset: the card clips what leaves it).
    const CLUSTERS = {
        'hyperion-filter-card': 'rounded-xl bg-surface border border-subtle overflow-hidden',
        'hyperion-filter-summary': 'flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-bold uppercase tracking-wide text-secondary select-none hover:bg-surface-raised transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
        'hyperion-filter-option': 'flex items-center justify-between gap-3 px-4 py-2 max-md:min-h-[2.75rem] text-sm text-secondary hover:bg-primary/10 hover:text-primary-strong transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary',
        'hyperion-filter-count': 'text-xs text-muted shrink-0',
    };
    const sorted = (list) => list.split(/\s+/).filter(Boolean).sort();
    const applied = (name) => {
        const rule = sheet.match(new RegExp(`\\.${name}\\s*\\{\\s*@apply([^;]*);\\s*\\}`));
        return rule ? sorted(rule[1]) : null;
    };

    test.each(Object.keys(CLUSTERS))('the stylesheet defines %s in the components layer with the utilities it replaces', (name) => {
        const layer = sheet.slice(sheet.indexOf('@layer components'));
        expect(layer).toContain(`.${name} {`);
        expect(applied(name)).toEqual(sorted(CLUSTERS[name]));
    });

    test('the cards, their headings, the option rows and the counts carry the class, not the utility list', () => {
        const view = literalHtml(source['view.phtml']);
        expect(view).toContain('<detailsX data-hyperion-filter="X" class="group hyperion-filter-card">');
        expect(view).toContain('<summary class="hyperion-filter-summary">');
        const option = tags(view, 'a').find((tag) => !tag.includes('data-hyperion-swatch-option') && !tag.includes('data-hyperion-filter-clear') && !tag.includes('data-hyperion-skip-to-list'));
        expect(option).toMatch(/\sclass="hyperion-filter-option"/);
        expect(view).toContain('<span class="hyperion-filter-count">');
        for (const cluster of Object.values(CLUSTERS)) expect(source['view.phtml']).not.toContain(cluster);
    });
});
