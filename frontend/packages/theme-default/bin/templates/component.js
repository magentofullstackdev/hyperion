// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** The files of `hyperion add component`. */
import { pascal } from '../lib/names.js';

/** @param {{name: string, tag: string, shadow: boolean}} component */
export function componentFiles({ name, tag, shadow }) {
    const className = pascal(tag);
    const base = shadow ? 'LitElement' : 'HyperionLightElement';
    const imports = shadow
        ? "import { LitElement, css, html } from 'lit';"
        : "import { html } from 'lit';\nimport { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';";
    const about = shadow
        ? ` * Renders into a shadow root: the page's stylesheet does not reach it, the
 * custom properties of the theme (--color-primary, ...) do.`
        : ` * Renders into the light DOM, so the Tailwind utilities of the theme apply.`;
    const styles = shadow
        ? `    static styles = css\`
        :host { display: block; }
        p { margin: 0; color: rgb(var(--color-text-default)); }
    \`;

`
        : '';

    return {
        [`src/js/components/${name}.js`]: `${imports}

/**
 * <${tag}>
 *
${about}
 * This module only exports the class; register-${name}.js defines the tag.
 *
 * @attr {string} label - The text, already translated by the template.
 */
export class ${className} extends ${base} {
${styles}    static properties = {
        label: { type: String },
    };

    constructor() {
        super();
        this.label = '';
    }

    render() {
        return html\`<p${shadow ? '' : ' class="text-sm text-muted"'}>\${this.label}</p>\`;
    }
}
`,
        [`src/js/components/register-${name}.js`]: `import { ${className} } from './${name}.js';

// Through the parent's registry, or its queue when this bundle runs first.
if (window.hyperion?.define) window.hyperion.define('${tag}', ${className});
else (window.hyperionQueue = window.hyperionQueue || []).push(['${tag}', ${className}]);
`,
        [`src/js/components/${name}.test.js`]: `import { afterEach, expect, test } from 'vitest';
import { ${className} } from './${name}.js';

customElements.define('${tag}', ${className});

afterEach(() => {
    document.body.replaceChildren();
});

test('<${tag}> shows its label', async () => {
    const element = document.createElement('${tag}');
    element.setAttribute('label', 'Hello');
    document.body.append(element);
    await element.updateComplete;

    expect(element.renderRoot.querySelector('p').textContent).toBe('Hello');
});
`,
    };
}
