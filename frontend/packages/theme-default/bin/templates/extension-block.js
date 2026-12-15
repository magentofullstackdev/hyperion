// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** The block part of `hyperion create-extension`: a template and its element in a product page container. */

const CONTAINERS = [
    'hyperion.product.media.after',
    'hyperion.product.info.top',
    'hyperion.product.info.after_price',
    'hyperion.product.info.before_addtocart',
    'hyperion.product.form.additional',
    'hyperion.product.info.after_addtocart',
    'hyperion.product.info.extra',
];

const PHRASES = { text: 'Free returns within 30 days' };

/** @param {import('./extension.js').Extension & {className: string}} extension */
export function blockFiles({ moduleName, tag, file, code, className }) {
    return {
        phrases: Object.values(PHRASES),
        enable: '',
        readme: [
            `\`view/frontend/layout/catalog_product_view.xml\`: the container the block goes into (${CONTAINERS.slice(1).map((name) => `\`${name}\``).join(', ')} are the others of the product page).`,
            `\`view/frontend/templates/${file}.phtml\`: the markup. The page is cached for every visitor: print nothing that depends on the session.`,
            `\`src/js/${file}.js\`: the element that takes over in the browser.`,
        ],
        files: {
            'view/frontend/layout/catalog_product_view.xml': `<?xml version="1.0"?>
<!--
    The product page is cached at the edge and its view is block cached: the
    block is the same for every visitor and never cacheable="false".
-->
<page xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
      xsi:noNamespaceSchemaLocation="urn:magento:framework:View/Layout/etc/page_configuration.xsd">
    <body>
        <referenceContainer name="hyperion.product.info.extra">
            <block class="Magento\\Framework\\View\\Element\\Template"
                   name="${code.replaceAll('_', '.')}"
                   template="${moduleName}::${file}.phtml"/>
        </referenceContainer>
    </body>
</page>
`,
            [`view/frontend/templates/${file}.phtml`]: `<?php
/**
 * The text is in the markup, so the page is complete before the script runs.
 *
 * @var \\Magento\\Framework\\View\\Element\\Template $block
 * @var \\Magento\\Framework\\Escaper $escaper
 */
?>
<${tag}><p class="text-sm text-muted"><?= $escaper->escapeHtml(__('${PHRASES.text}')) ?></p></${tag}>
<script type="module" src="<?= $escaper->escapeUrl($block->getViewFileUrl('${moduleName}::js/hyperion/${file}.js')) ?>"></script>
`,
            [`src/js/${file}.js`]: `import { LitElement, html } from 'lit';

/**
 * <${tag}>: keeps the server rendered text and adds what needs a script.
 *
 * A module of the store has no access to the theme's Tailwind build, so the
 * shadow root brings its own styles and reads the custom properties of the
 * theme; the text stays in the light DOM and shows through the slot.
 */
export class ${className} extends LitElement {
    render() {
        return html\`<slot></slot>\`;
    }
}

if (!customElements.get('${tag}')) customElements.define('${tag}', ${className});
`,
            [`src/js/${file}.test.js`]: `import { expect, it } from 'vitest';
import './${file}.js';

it('keeps the text the template printed', async () => {
    document.body.innerHTML = '<${tag}><p>Free returns</p></${tag}>';
    const element = document.querySelector('${tag}');
    await element.updateComplete;

    expect(element.renderRoot.querySelector('slot').assignedElements()[0].textContent).toBe('Free returns');
});
`,
        },
    };
}
