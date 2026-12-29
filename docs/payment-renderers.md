# Payment extensions outside the checkout

How a payment module adds a "save a card" action to the stored payment
methods page, how many express buttons each placement shows, the hint
of a payment form field, and the description and logo of a payment row. The
payment renderers of the checkout itself, the
express button entries and the rules every pool shares are in
[Extending Hyperion](./extensions.md); this page builds on them.

## Vault management entries

The stored payment methods page of the customer account
(`vault/cards/listaction`, template `Magento_Vault::cards_list.phtml`)
lists the saved cards with a delete button. A payment module that lets the
shopper save a card outside an order adds an entry of
`Model\Payment\VaultManagementPool` (`@api`), declared in the module's
`etc/frontend/di.xml` under the argument `providers`. Hyperion ships two
entries of its own, "Add a card" and "Add a PayPal account" of Braintree
([Checkout](./checkout.md#braintree)), shown while the module and its vaults
are active; without any entry the page is exactly the stock list.

The entry either links to a page of the module (`route`) or mounts a
custom element on the page itself (`tag` with `module`):

```xml
<type name="Magentofullstackdev\HyperionCheckout\Model\Payment\VaultManagementPool">
    <arguments>
        <argument name="providers" xsi:type="array">
            <item name="vendor_psp_vault" xsi:type="array">
                <item name="method" xsi:type="string">vendor_psp</item>
                <item name="label" xsi:type="string" translate="true">Add a card</item>
                <item name="tag" xsi:type="string">vendor-psp-vault</item>
                <item name="module" xsi:type="string">Vendor_Psp::js/hyperion/vault.js</item>
                <item name="sort_order" xsi:type="number">10</item>
                <item name="provider" xsi:type="string">Vendor\Psp\Model\Hyperion\VaultManagement</item>
                <item name="phrases" xsi:type="array">
                    <item name="save" xsi:type="string" translate="true">Save the card</item>
                </item>
            </item>
            <item name="vendor_psp_wallet" xsi:type="array">
                <item name="method" xsi:type="string">vendor_psp</item>
                <item name="label" xsi:type="string" translate="true">Manage my wallet</item>
                <item name="route" xsi:type="string">vendorpsp/wallet/index</item>
                <item name="sort_order" xsi:type="number">20</item>
            </item>
        </argument>
    </arguments>
</type>
```

| Key | Meaning |
|---|---|
| `method` | required: the payment method code (`^[A-Za-z0-9_]+$`). The entry is shown only while that method is active on the store view (`PaymentMethodListInterface::getActiveList()`); the provider of an inactive method is not asked. |
| `label` | required: the text of the link or of the button that opens the element, translated when the page renders. |
| `route` | a link to `route` (`front/controller/action`, one to three parts), built as a secure URL of the store view. |
| `tag`, `module` | the custom element and the module that defines it, as for a payment renderer (`module` is an asset id, `Vendor_Module::path.js`; an address is refused). |
| `sort_order` | the order of the entries, lowest first. |
| `provider` | a class implementing `Api\VaultManagementProviderInterface`. |
| `options` | static options for the element, merged under the provider's. |
| `phrases` | strings the element reads through `context.t()`, translated when the page renders. |
| `api_version` | as in the common rules. |

An entry has a `route` OR a `tag` with its `module`, never both and never
neither. A broken entry (missing method or label, both kinds, a malformed
route or tag, a module URL of another origin, a provider class that does
not implement the interface) is dropped and logged once; the page still
renders. An unknown key is ignored with one notice.

**Provider.** `Api\VaultManagementProviderInterface` has two methods:
`isAvailable(): bool` (false hides the entry, for example while the
gateway has no credentials for the store view) and `getOptions(): array`
(merged over the static `options`, passed to the element). The page is
private to the signed-in customer, so a provider may read the customer
session. A provider that throws hides its entry and is logged;
`SkipExtensionException` hides it without a log line.

**When nothing shows.** The actions are printed only for a visitor who may
buy (`HyperionCore\ViewModel\Purchase::canPurchase()`: a customer group
that catalog mode excludes from purchasing sees the stock list) and only
when at least one entry remains. With no entry left the page carries no
extra markup at all.

### The page markup

The actions follow the list of cards (also when the customer has no saved
card yet) inside `<div data-hyperion-vault-actions>`. A `route` entry is a
link `<a data-hyperion-vault-link="<id>">`. An element entry is printed in
the light DOM as:

```html
<hyperion-vault-add class="block"
    data-hyperion-vault="{...the entry...}"
    base-url="https://shop.example/"
    error-message="Something went wrong with your request. Please try again later.">
    <button type="button" data-hyperion-vault-open aria-expanded="false"
        aria-controls="hyperion-vault-form-vendor_psp_vault">Add a card</button>
    <p data-hyperion-vault-error role="alert" class="..."></p>
    <div id="hyperion-vault-form-vendor_psp_vault" data-hyperion-vault-mount hidden></div>
</hyperion-vault-add>
```

`data-hyperion-vault` holds the entry as JSON, with a fixed shape:

```json
{"id":"vendor_psp_vault","method":"vendor_psp","label":"Add a card","url":null,"tag":"vendor-psp-vault","moduleUrl":"https:\/\/shop.example\/static\/frontend\/...\/Vendor_Psp\/js\/hyperion\/vault.js","builtin":null,"apiVersion":"1","sortOrder":10,"options":{},"phrases":{"save":"Save the card"}}
```

`url` is null for an element entry; `tag`, `moduleUrl` and `builtin` are
null for a route entry; empty `options` and `phrases` are `{}`. The
buttons are at least 44 pixels tall below the `md` breakpoint.

### The element contract

`<hyperion-vault-add>` (the theme) loads the module only when the shopper
presses the button, never with the page; it then opens the mount, creates
the element named by `tag` inside it and hands it:

- `context`: `storefront()` ([Calling a controller of your module](./extensions.md#calling-a-controller-of-your-module)),
  `t(source)` (the entry's `phrases`), `notify(message, tone)` (the page
  toast),
  `loadScript(url, attributes)`, `cspNonce` and `redirect(url)` (same
  origin);
- `options`: the merged options of the entry.

The element class declares `static hyperionApi = '1'`, as every extension
element: a class without it, or with another major, is not used.

Events (bubbling, composed), dispatched by the element:

| Event | Detail | Effect |
|---|---|---|
| `hyperion-vault:ready` | none | the element is ready for input |
| `hyperion-vault:added` | none | the card is saved: the page reloads to list it |
| `hyperion-vault:error` | `{ message }` | the message is shown in the error line (`role="alert"`) |

A module that fails to load, or an element that cannot be used, shows
`error-message` in the same line.

Closing the form (its button again, or Escape) removes the element, and the
next press creates a new one: an element keeps nothing between two openings
and releases its fields and SDK instances in `disconnectedCallback()`.

A minimal element:

```js
// view/frontend/web/js/hyperion/vault.js
class VendorPspVault extends HTMLElement {
    static hyperionApi = '1';

    async connectedCallback() {
        await this.context.loadScript('https://js.vendor-psp.example/v3/');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = this.context.t('Save the card');
        button.addEventListener('click', () => this.save());
        this.append(button);
        this.dispatchEvent(new CustomEvent('hyperion-vault:ready', { bubbles: true, composed: true }));
    }

    async save() {
        try {
            await this.context.storefront('vendorpsp/vault/save', { method: 'POST', body: { /* token */ } });
            this.dispatchEvent(new CustomEvent('hyperion-vault:added', { bubbles: true, composed: true }));
        } catch (error) {
            this.dispatchEvent(new CustomEvent('hyperion-vault:error', {
                bubbles: true,
                composed: true,
                detail: { message: this.context.t('The card could not be saved.') },
            }));
        }
    }
}

customElements.get('vendor-psp-vault') ?? customElements.define('vendor-psp-vault', VendorPspVault);
```

The saved card itself is a token of core's vault
(`Magento\Vault\Api\PaymentTokenRepositoryInterface`), stored by the
module's controller as for any Magento store; the list shows it after the
reload.

## How many express buttons a placement shows

Each placement of `Model\Payment\ExpressButtonPool` shows at most a set
number of buttons: the first available entries in their `sort_order`. An
entry whose provider answers unavailable does not count, and the entries
after the last button kept are not asked. The page reserves the height of
the buttons it keeps only.

| Setting | Placement | Default |
|---|---|---|
| `hyperion_checkout/express/max_buttons_product` | product page | 2 |
| `hyperion_checkout/express/max_buttons_cart` | cart | 3 |
| `hyperion_checkout/express/max_buttons_minicart` | mini-cart | 2 |
| `hyperion_checkout/express/max_buttons_checkout_top` | above the checkout | 3 |

Admin: Stores > Configuration > Hyperion Theme > Checkout > Express
Buttons, per website and store view. `0` shows no button in that
placement and prints nothing there, the reserved space included. A value
that is not a whole number of 0 or more falls back to the default. The
entry key `max_buttons` stays reserved (accepted, ignored, one notice).

A placement without any button prints nothing at all: above the checkout
no box and no reserved height.

## The hint of a form field

A field of a `form` payment renderer (`fields` item,
[Payment renderers](./extensions.md#payment-renderers)) takes an optional
`hint`, a short note shown under the control, for example the expected
format. It is announced with the field, and it stays after the message when
the value is refused, so the shopper reads how to correct it:

```xml
<item name="reference" xsi:type="array">
    <item name="label" xsi:type="string" translate="true">Sample invoice reference</item>
    <item name="pattern" xsi:type="string">^[A-Z]{2}-[0-9]{4,8}$</item>
    <item name="hint" xsi:type="string" translate="true">Two letters, a hyphen and 4 to 8 digits, as in AB-1234.</item>
</item>
```

It is translated when the page renders and reaches the browser as
`hint` (a string, or null without one). A `hint` that is not a string is
ignored with an error line; a field with a `pattern` and no `hint` is
logged once as a notice, because the shopper then gets no suggestion of
the format the pattern expects.

## The row of a payment method

The row of every entry can carry a logo. The row of a `redirect`,
`redirect-before-order` or `form` entry, which has no element of its own to
say what the method is, can carry a line of text as well. Both come from the
entry ([Payment renderers](./extensions.md#payment-renderers)) or, for an
entry that serves several codes through `pattern`, per method code from its
provider:

```xml
<item name="vendor_hosted" xsi:type="array">
    <item name="method" xsi:type="string">vendor_hosted</item>
    <item name="type" xsi:type="string">redirect</item>
    <item name="redirect_route" xsi:type="string">vendor/redirect/start</item>
    <item name="fallback_route" xsi:type="string">vendor/redirect/resume</item>
    <item name="description" xsi:type="string" translate="true">You finish the payment on the page of the gateway.</item>
    <item name="logo" xsi:type="string">Vendor_Module::images/hosted.svg</item>
</item>
```

- The description is plain text, printed under the title, and wraps
  freely. It is the description of the row's radio (`aria-describedby`);
  the name of the radio stays the title. Markup in it is shown as text.
- The logo is a static file of your module (`svg`, `png`, `webp`, `jpg`,
  `jpeg` or `gif`), served from the store's static origin. It is drawn as
  decoration (`alt=""`: the title names the method) inside a fixed box of
  40 by 24 pixels at the end of the row, scaled to fit, so a row keeps its
  height whatever the file is. A file id that cannot be resolved is ignored
  with one log line, and so is a remote address: the logo is a file of the
  module that declares the entry.
- An `element` entry takes `logo` like the others, on the entry and per code.
  The row of a stored card shows no logo: its title names the card.
- The server prints the same row before the application starts, so a
  description or a logo moves nothing when the checkout takes over.
- On an `element` entry `description` is ignored with a log line: the
  element says what it needs in the body of its row. A per-code `title` and
  per-code `options` apply to every type.

Both reach the browser as `description` and `logoUrl` of the entry, and
per code inside `methods`.

