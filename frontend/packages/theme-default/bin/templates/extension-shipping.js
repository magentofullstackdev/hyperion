// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev

/** The shipping part of `hyperion create-extension`: an element under a rate, stored on the quote and the order. */
import { pascal } from '../lib/names.js';

const PHRASES = {
    label: 'Delivery instructions',
    missing: 'Enter the delivery instructions.',
};

/** @param {import('./extension.js').Extension & {className: string}} extension */
export function shippingFiles({ moduleName, tag, file, code, namespace, className }) {
    const accessor = pascal(tag);
    return {
        phrases: Object.values(PHRASES),
        enable: '',
        readme: [
            '`etc/frontend/di.xml`: `match` names the rate the element belongs to (Flat Rate here), `slot` where it shows, `required` whether the order waits for it.',
            `\`src/js/${file}.js\`: the element. It asks for a line of text and reports it with \`hyperion-shipping:data\`.`,
            `\`Plugin/SaveInstructions.php\`: stores the text on the shipping address of the quote (column \`${code}\`, \`etc/db_schema.xml\`). Check the value there: the browser is not trusted.`,
            '`Plugin/CopyToOrder.php`: copies it to the order address.',
            '`Model/Hyperion/Value.php`: what the quote already holds, so a reload restores the field.',
        ],
        files: {
            'etc/extension_attributes.xml': `<?xml version="1.0"?>
<!-- What the element adds to shipping_address: an undeclared key makes REST refuse the request. -->
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:Api/etc/extension_attributes.xsd">
    <extension_attributes for="Magento\\Quote\\Api\\Data\\AddressInterface">
        <attribute code="${code}" type="string"/>
    </extension_attributes>
</config>
`,
            'etc/db_schema.xml': `<?xml version="1.0"?>
<schema xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:Setup/Declaration/Schema/etc/schema.xsd">
    <table name="quote_address">
        <column xsi:type="varchar" name="${code}" nullable="true" length="255" comment="${PHRASES.label}"/>
    </table>
    <table name="sales_order_address">
        <column xsi:type="varchar" name="${code}" nullable="true" length="255" comment="${PHRASES.label}"/>
    </table>
</schema>
`,
            'etc/db_schema_whitelist.json': `${JSON.stringify(Object.fromEntries(['quote_address', 'sales_order_address'].map((table) => [table, { column: { [code]: true } }])), null, 4)}\n`,
            'etc/di.xml': `<?xml version="1.0"?>
<!-- Global scope: the shipping information is saved and the order placed through REST. -->
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:ObjectManager/etc/config.xsd">
    <type name="Magento\\Checkout\\Model\\ShippingInformationManagement">
        <plugin name="${code}_save" type="${namespace}\\Plugin\\SaveInstructions"/>
    </type>
    <type name="Magento\\Quote\\Model\\Quote\\Address\\ToOrderAddress">
        <plugin name="${code}_copy_to_order" type="${namespace}\\Plugin\\CopyToOrder"/>
    </type>
</config>
`,
            'etc/frontend/di.xml': `<?xml version="1.0"?>
<!--
    The entry of the Hyperion checkout. The pools are read from
    etc/frontend/di.xml only: the same item in the global di.xml is dropped.
-->
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
        xsi:noNamespaceSchemaLocation="urn:magento:framework:ObjectManager/etc/config.xsd">
    <type name="Magentofullstackdev\\HyperionCheckout\\Model\\Shipping\\ExtensionPool">
        <arguments>
            <argument name="extensions" xsi:type="array">
                <item name="${code}" xsi:type="array">
                    <item name="match" xsi:type="array">
                        <item name="carrier" xsi:type="string">flatrate</item>
                        <item name="method" xsi:type="string">flatrate</item>
                    </item>
                    <item name="slot" xsi:type="string">below-method</item>
                    <item name="tag" xsi:type="string">${tag}</item>
                    <item name="module" xsi:type="string">${moduleName}::js/hyperion/${file}.js</item>
                    <item name="api_version" xsi:type="string">1</item>
                    <item name="required" xsi:type="boolean">true</item>
                    <item name="sort_order" xsi:type="number">100</item>
                    <item name="options" xsi:type="array">
                        <item name="maxLength" xsi:type="number">255</item>
                    </item>
                    <item name="value_provider" xsi:type="string">${namespace}\\Model\\Hyperion\\Value</item>
                    <item name="phrases" xsi:type="array">
${Object.entries(PHRASES).map(([name, phrase]) => `                        <item name="${name}" xsi:type="string" translate="true">${phrase}</item>`).join('\n')}
                    </item>
                </item>
            </argument>
        </arguments>
    </type>
</config>
`,
            'Model/Hyperion/Value.php': `<?php
declare(strict_types=1);

namespace ${namespace}\\Model\\Hyperion;

use Magento\\Quote\\Api\\Data\\CartInterface;
use Magento\\Quote\\Model\\Quote;
use Magentofullstackdev\\HyperionCheckout\\Api\\ShippingExtensionValueProviderInterface;
use ${namespace}\\Plugin\\SaveInstructions;

/**
 * What the quote already holds, in the shape <${tag}> reports it.
 */
class Value implements ShippingExtensionValueProviderInterface
{
    /**
     * @inheritDoc
     */
    public function getValue(CartInterface $quote): ?array
    {
        if (!$quote instanceof Quote || $quote->isVirtual()) {
            return null;
        }
        $text = (string) $quote->getShippingAddress()->getData(SaveInstructions::COLUMN);

        return $text === '' ? null : [
            'address' => [SaveInstructions::COLUMN => $text],
            'summary' => ['label' => (string) __('${PHRASES.label}'), 'lines' => [$text]],
        ];
    }
}
`,
            'Plugin/SaveInstructions.php': `<?php
declare(strict_types=1);

namespace ${namespace}\\Plugin;

use Magento\\Checkout\\Api\\Data\\ShippingInformationInterface;
use Magento\\Checkout\\Model\\ShippingInformationManagement;
use Magento\\Quote\\Api\\CartRepositoryInterface;
use Magento\\Quote\\Model\\Quote;
use Magento\\Quote\\Model\\ResourceModel\\Quote\\Address as AddressResource;

/**
 * Stores the instructions on the shipping address of the quote. Another
 * rate sends none, which clears them. Guests pass here too.
 */
class SaveInstructions
{
    public const COLUMN = '${code}';

    /**
     * @param CartRepositoryInterface $cartRepository
     * @param AddressResource $addressResource
     */
    public function __construct(
        private readonly CartRepositoryInterface $cartRepository,
        private readonly AddressResource $addressResource
    ) {
    }

    /**
     * Save what the request carries once core saved the address.
     *
     * @param ShippingInformationManagement $subject
     * @param mixed $result
     * @param int|string $cartId
     * @param ShippingInformationInterface $addressInformation
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterSaveAddressInformation(
        ShippingInformationManagement $subject,
        $result,
        $cartId,
        ShippingInformationInterface $addressInformation
    ) {
        $quote = $this->cartRepository->getActive((int) $cartId);
        if ($quote instanceof Quote) {
            $text = (string) $addressInformation->getShippingAddress()->getExtensionAttributes()?->get${accessor}();
            $address = $quote->getShippingAddress();
            $address->setData(self::COLUMN, mb_substr(trim($text), 0, 255) ?: null);
            $this->addressResource->save($address);
        }

        return $result;
    }
}
`,
            'Plugin/CopyToOrder.php': `<?php
declare(strict_types=1);

namespace ${namespace}\\Plugin;

use Magento\\Framework\\DataObject;
use Magento\\Quote\\Model\\Quote\\Address;
use Magento\\Quote\\Model\\Quote\\Address\\ToOrderAddress;
use Magento\\Sales\\Api\\Data\\OrderAddressInterface;

/**
 * Copies the instructions to the order: core converts the fields of its own
 * interface only.
 */
class CopyToOrder
{
    /**
     * Set the column on the converted address.
     *
     * @param ToOrderAddress $subject
     * @param OrderAddressInterface $result
     * @param Address $object
     * @return OrderAddressInterface
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterConvert(ToOrderAddress $subject, OrderAddressInterface $result, Address $object)
    {
        if ($result instanceof DataObject) {
            $result->setData(SaveInstructions::COLUMN, $object->getData(SaveInstructions::COLUMN));
        }

        return $result;
    }
}
`,
            [`src/js/${file}.js`]: `import { LitElement, html, nothing } from 'lit';

/**
 * <${tag}>: the element under the shipping rate.
 *
 * The checkout sets \`context\`, \`options\`, \`method\` and \`value\` (the last
 * report, or what the quote holds) before it connects the element. A new
 * value resets validity: every \`hyperion-shipping:data\` is followed by
 * \`:valid\` or \`:invalid\`. Every element is light DOM, styled with the
 * custom properties of the theme.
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
        value: { attribute: false },
        _text: { state: true },
        _error: { state: true },
    };

    constructor() {
        super();
        this.context = null;
        this.options = {};
        this.method = null;
        this.value = null;
        this._text = '';
        this._error = '';
    }

    createRenderRoot() {
        return this;
    }

    connectedCallback() {
        super.connectedCallback();
        const stored = this.value?.address?.${code};
        if (typeof stored === 'string') this._text = stored;
        this.#report();
    }

    /** Asked on every order attempt: show what is missing, focus it, answer false to stop. */
    validate() {
        if (this._text.trim() !== '') return true;
        this._error = this.#t('${PHRASES.missing}');
        this.querySelector('input')?.focus();
        return false;
    }

    render() {
        const id = '${tag}-text';
        return html\`
            <label for=\${id} style="display: block; font-weight: 600">\${this.#t('${PHRASES.label}')}</label>
            <input
                id=\${id}
                type="text"
                autocomplete="off"
                maxlength=\${this.options?.maxLength ?? 255}
                required
                aria-invalid=\${this._error ? 'true' : 'false'}
                aria-describedby=\${this._error ? \`\${id}-error\` : nothing}
                style="box-sizing: border-box; inline-size: 100%; min-block-size: 44px; padding: 0 0.75rem; border: 1px solid rgb(var(--color-field)); border-radius: 6px; font: inherit"
                .value=\${this._text}
                @input=\${(event) => { this._text = event.target.value; this._error = ''; }}
                @change=\${this.#report}
            >
            <p id="\${id}-error" style="margin: 0.25rem 0 0; color: rgb(var(--color-error-strong))">\${this._error}</p>
        \`;
    }

    #report() {
        const text = this._text.trim();
        this.#emit('hyperion-shipping:data', text === '' ? {} : {
            address: { ${code}: text },
            summary: { label: this.#t('${PHRASES.label}'), lines: [text] },
        });
        if (text === '') this.#emit('hyperion-shipping:invalid', { message: this.#t('${PHRASES.missing}') });
        else this.#emit('hyperion-shipping:valid', {});
    }

    #t(phrase) {
        return this.context ? this.context.t(phrase) : phrase;
    }

    #emit(name, detail) {
        this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
    }
}

if (!customElements.get('${tag}')) customElements.define('${tag}', ${className});
`,
            [`src/js/${file}.test.js`]: `import { describe, expect, it } from 'vitest';
import { mountShippingElement, runShippingExtensionContract } from '@magentofullstackdev/hyperion-checkout/testing';
import './${file}.js';

const type = async (element, text) => {
    const input = element.querySelector('input');
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await element.updateComplete;
};

describe('the shipping element contract', () => {
    runShippingExtensionContract({
        tag: '${tag}',
        it,
        expect,
        options: {
            value: { address: { ${code}: 'Ring twice' } },
            interact: (element) => type(element, 'Ring twice'),
        },
    });
});

it('restores what the quote holds', async () => {
    const { element, unmount } = mountShippingElement('${tag}', { value: { address: { ${code}: 'Ring twice' } } });
    await element.updateComplete;

    expect(element.querySelector('input').value).toBe('Ring twice');
    expect(element.validate()).toBe(true);
    unmount();
});
`,
        },
    };
}
