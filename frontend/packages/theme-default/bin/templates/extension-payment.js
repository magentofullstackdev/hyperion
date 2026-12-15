// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** The payment part of `hyperion create-extension`: a method, its pool entry and its element. */
import { pascal } from '../lib/names.js';

const PHRASES = {
    reference: 'Payment reference',
    missing: 'Enter a payment reference.',
    total: 'You will pay {total}.',
};

/** @param {import('./extension.js').Extension & {className: string}} extension */
export function paymentFiles({ moduleName, module, tag, file, code, namespace, className }) {
    const facade = `${pascal(tag)}Facade`;
    return {
        phrases: Object.values(PHRASES),
        enable: `bin/magento config:set payment/${code}/active 1`,
        readme: [
            `\`src/js/${file}.js\`: the element under the payment row. It asks for a plain reference; a gateway puts its hosted fields there and returns a token from \`getPaymentData()\`. Never let card data reach Magento.`,
            '`Observer/DataAssignObserver.php`: copies what `getPaymentData()` returned onto the payment.',
            '`etc/di.xml`: the payment method. It places the order without calling a gateway: add a `commandPool` for authorize and capture.',
            '`Model/Hyperion/Options.php`: what the element gets from the server as `options`. It is printed into the page: no secrets.',
            '`etc/frontend/di.xml`: the entry of the checkout (`type`, `owns_place_order`, `redirect_hosts` and the other keys).',
        ],
        files: {
            'etc/config.xml': `<?xml version="1.0"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:module:Magento_Store:etc/config.xsd">
    <default>
        <payment>
            <${code}>
                <active>0</active>
                <model>${facade}</model>
                <title>${module}</title>
                <order_status>pending</order_status>
                <is_gateway>0</is_gateway>
                <can_use_checkout>1</can_use_checkout>
                <can_use_internal>0</can_use_internal>
                <allowspecific>0</allowspecific>
                <sort_order>100</sort_order>
            </${code}>
        </payment>
    </default>
</config>
`,
            'etc/adminhtml/system.xml': `<?xml version="1.0"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:module:Magento_Config:etc/system_file.xsd">
    <system>
        <section id="payment">
            <group id="${code}" translate="label" type="text" sortOrder="500"
                   showInDefault="1" showInWebsite="1" showInStore="1">
                <label>${module}</label>
                <field id="active" translate="label" type="select" sortOrder="10"
                       showInDefault="1" showInWebsite="1" showInStore="0" canRestore="1">
                    <label>Enabled</label>
                    <source_model>Magento\\Config\\Model\\Config\\Source\\Yesno</source_model>
                </field>
                <field id="title" translate="label" type="text" sortOrder="20"
                       showInDefault="1" showInWebsite="1" showInStore="1" canRestore="1">
                    <label>Title</label>
                </field>
                <field id="sort_order" translate="label" type="text" sortOrder="30"
                       showInDefault="1" showInWebsite="1" showInStore="0" canRestore="1">
                    <label>Sort Order</label>
                </field>
            </group>
        </section>
    </system>
</config>
`,
            'etc/di.xml': `<?xml version="1.0"?>
<!--
    The payment method. Global scope: the order is placed through REST and
    read in the admin, so the method has to exist in every area.
-->
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:ObjectManager/etc/config.xsd">
    <virtualType name="${pascal(tag)}Config" type="Magento\\Payment\\Gateway\\Config\\Config">
        <arguments>
            <argument name="methodCode" xsi:type="string">${code}</argument>
        </arguments>
    </virtualType>
    <virtualType name="${pascal(tag)}ValueHandler" type="Magento\\Payment\\Gateway\\Config\\ConfigValueHandler">
        <arguments>
            <argument name="configInterface" xsi:type="object">${pascal(tag)}Config</argument>
        </arguments>
    </virtualType>
    <virtualType name="${pascal(tag)}ValueHandlerPool" type="Magento\\Payment\\Gateway\\Config\\ValueHandlerPool">
        <arguments>
            <argument name="handlers" xsi:type="array">
                <item name="default" xsi:type="string">${pascal(tag)}ValueHandler</item>
            </argument>
        </arguments>
    </virtualType>
    <virtualType name="${facade}" type="Magento\\Payment\\Model\\Method\\Adapter">
        <arguments>
            <argument name="code" xsi:type="string">${code}</argument>
            <argument name="formBlockType" xsi:type="string">Magento\\Payment\\Block\\Form</argument>
            <argument name="infoBlockType" xsi:type="string">Magento\\Payment\\Block\\Info</argument>
            <argument name="valueHandlerPool" xsi:type="object">${pascal(tag)}ValueHandlerPool</argument>
        </arguments>
    </virtualType>
</config>
`,
            'etc/events.xml': `<?xml version="1.0"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:Event/etc/events.xsd">
    <event name="payment_method_assign_data_${code}">
        <observer name="${code}_data_assign" instance="${namespace}\\Observer\\DataAssignObserver"/>
    </event>
</config>
`,
            'etc/frontend/di.xml': `<?xml version="1.0"?>
<!--
    The entry of the Hyperion checkout. The pools are read from
    etc/frontend/di.xml only: the same item in the global di.xml is dropped.
-->
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:ObjectManager/etc/config.xsd">
    <type name="Magentofullstackdev\\HyperionCheckout\\Model\\Payment\\RendererPool">
        <arguments>
            <argument name="renderers" xsi:type="array">
                <item name="${code}" xsi:type="array">
                    <item name="method" xsi:type="string">${code}</item>
                    <item name="type" xsi:type="string">element</item>
                    <item name="tag" xsi:type="string">${tag}</item>
                    <item name="module" xsi:type="string">${moduleName}::js/hyperion/${file}.js</item>
                    <item name="api_version" xsi:type="string">1</item>
                    <item name="owns_place_order" xsi:type="boolean">false</item>
                    <item name="sort_order" xsi:type="number">100</item>
                    <item name="options_provider" xsi:type="string">${namespace}\\Model\\Hyperion\\Options</item>
                    <item name="phrases" xsi:type="array">
${Object.entries(PHRASES).map(([name, phrase]) => `                        <item name="${name}" xsi:type="string" translate="true">${phrase}</item>`).join('\n')}
                    </item>
                </item>
            </argument>
        </arguments>
    </type>
</config>
`,
            'Model/Hyperion/Options.php': `<?php
declare(strict_types=1);

namespace ${namespace}\\Model\\Hyperion;

use Magento\\Quote\\Api\\Data\\CartInterface;
use Magentofullstackdev\\HyperionCheckout\\Api\\ExtensionOptionsProviderInterface;

/**
 * What <${tag}> reads as \`options\`. Printed into the checkout page: public
 * values only. Throw Magentofullstackdev\\HyperionCheckout\\Api\\SkipExtensionException
 * to leave the method out of this page.
 */
class Options implements ExtensionOptionsProviderInterface
{
    /**
     * @inheritDoc
     */
    public function getOptions(CartInterface $quote): array
    {
        return ['maxLength' => 64];
    }
}
`,
            'Observer/DataAssignObserver.php': `<?php
declare(strict_types=1);

namespace ${namespace}\\Observer;

use Magento\\Framework\\Event\\Observer;
use Magento\\Payment\\Observer\\AbstractDataAssignObserver;
use Magento\\Quote\\Api\\Data\\PaymentInterface;

/**
 * Copies what the element sent in additional_data onto the payment. The
 * browser is not trusted: only the known key, and only as short text.
 */
class DataAssignObserver extends AbstractDataAssignObserver
{
    /**
     * @inheritDoc
     */
    public function execute(Observer $observer)
    {
        $data = $this->readDataArgument($observer)->getData(PaymentInterface::KEY_ADDITIONAL_DATA);
        if (is_array($data) && is_scalar($data['reference'] ?? null)) {
            $this->readPaymentModelArgument($observer)
                ->setAdditionalInformation('reference', mb_substr(trim((string) $data['reference']), 0, 64));
        }
    }
}
`,
            [`src/js/${file}.js`]: `import { LitElement, html, nothing } from 'lit';

/**
 * <${tag}>: the element under the payment row.
 *
 * The checkout sets \`context\`, \`options\`, \`method\`, \`config\` and \`token\`
 * before it connects the element and keeps the element for the life of the
 * page. Every element is light DOM, styled with the custom properties of the
 * theme.
 */
export class ${className} extends LitElement {
    /**
     * The major of the element contract. The checkout compares it with its own
     * (\`checkoutConfig.hyperion.extensionApi\`) and leaves out another major.
     */
    static hyperionApi = '1';

    static properties = {
        context: { attribute: false },
        options: { attribute: false },
        method: { attribute: false },
        config: { attribute: false },
        token: { attribute: false },
        _reference: { state: true },
        _error: { state: true },
    };

    #unsubscribe = null;

    constructor() {
        super();
        this.context = null;
        this.options = {};
        this.method = null;
        this.config = {};
        this.token = null;
        this._reference = '';
        this._error = '';
    }

    createRenderRoot() {
        return this;
    }

    connectedCallback() {
        super.connectedCallback();
        // The total under the field follows the shipping method and the coupons.
        this.#unsubscribe = this.context?.subscribe(() => this.requestUpdate()) ?? null;
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        this.#unsubscribe?.();
        this.#unsubscribe = null;
    }

    /** Asked on every order attempt: show what is missing, focus it, answer false to stop. */
    validate() {
        if (this._reference.trim() !== '') return true;
        this._error = this.#t('${PHRASES.missing}');
        this.#emit('hyperion-payment:invalid', { message: this._error });
        this.querySelector('input')?.focus();
        return false;
    }

    /** What the order request carries. A gateway tokenizes here; a rejection stops the order and shows its message. */
    async getPaymentData() {
        return { additional_data: { reference: this._reference.trim() } };
    }

    render() {
        const id = '${tag}-reference';
        const totals = this.context?.snapshot().totals;
        return html\`
            <label for=\${id} style="display: block; font-weight: 600">\${this.#t('${PHRASES.reference}')}</label>
            <input
                id=\${id}
                type="text"
                autocomplete="off"
                maxlength=\${this.options?.maxLength ?? 64}
                required
                aria-invalid=\${this._error ? 'true' : 'false'}
                aria-describedby=\${this._error ? \`\${id}-error\` : nothing}
                style="box-sizing: border-box; inline-size: 100%; min-block-size: 44px; padding: 0 0.75rem; border: 1px solid rgb(var(--color-field)); border-radius: 6px; font: inherit"
                .value=\${this._reference}
                @input=\${this.#onInput}
            >
            <p id="\${id}-error" role="alert" style="margin: 0.25rem 0 0; color: rgb(var(--color-error-strong))">\${this._error}</p>
            \${totals
                ? html\`<p style="margin: 0.25rem 0 0">\${this.#t('${PHRASES.total}', { total: this.context.formatPrice(totals.display.grandTotal) })}</p>\`
                : nothing}
        \`;
    }

    #onInput(event) {
        this._reference = event.target.value;
        if (this._reference.trim() === '') return;
        this._error = '';
        this.#emit('hyperion-payment:valid');
    }

    #t(phrase, params) {
        return this.context ? this.context.t(phrase, params) : phrase;
    }

    #emit(name, detail) {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }
}

if (!customElements.get('${tag}')) customElements.define('${tag}', ${className});
`,
            [`src/js/${file}.test.js`]: `import { describe, expect, it } from 'vitest';
import { mountPaymentElement, runPaymentRendererContract } from '@magentofullstackdev/hyperion-checkout/testing';
import './${file}.js';

const type = async (element, text) => {
    const input = element.querySelector('input');
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await element.updateComplete;
};

describe('the payment element contract', () => {
    runPaymentRendererContract({
        tag: '${tag}',
        it,
        expect,
        options: { options: { maxLength: 64 }, prepare: (element) => type(element, 'REF-1') },
    });
});

it('stops the order until a reference is entered, then sends it', async () => {
    const { element, events, unmount } = mountPaymentElement('${tag}');
    await element.updateComplete;

    expect(element.validate()).toBe(false);
    expect(events.last('hyperion-payment:invalid').detail).toEqual({ message: '${PHRASES.missing}' });

    await type(element, ' REF-1 ');
    expect(element.validate()).toBe(true);
    expect(await element.getPaymentData()).toEqual({ additional_data: { reference: 'REF-1' } });
    unmount();
});
`,
        },
    };
}
