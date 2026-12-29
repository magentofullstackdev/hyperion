# API stability

What a store, a child theme or an extension may rely on, at which level, and
how a change is announced. The lists themselves are generated: the file
[`api-surface.json`](./api-surface.json) holds every entry of every class
below, and the continuous integration compares it with the sources on each
change.

## Stability levels

**Stable.** Covered by semantic versioning. A removal, a rename or an
incompatible change happens only in a major version, after at least one minor
release in which the element was marked deprecated.

**Stable in intent.** Meant to keep working and changed only for a reason,
but a minor release may change it. The CHANGELOG says so under "Changed".

**Internal.** Everything not listed in this document: PHP classes without
`@api`, hashed asset names and chunk boundaries, the build manifest format,
class names inside shadow roots, unit test helpers, everything under `Test/`.
It can change in any release.

## How to check

The snapshot is one JSON object with a key per class; each class has its
`level` and a sorted list of `entries` (`key`, or `key = value`).

```bash
# what is promised, one class at a time
jq -r '.templates.entries[]' docs/api-surface.json

# from frontend/: do the sources still hold every entry of the snapshot?
node build/api-surface.mjs --check

# the surface of another checkout, for example an older tag, to compare
node build/api-surface.mjs --root ../../other-checkout --out /tmp/surface.json
```

`--check` exits 1 when an entry of the snapshot is gone or its value changed,
and prints those entries; an addition is printed and passes. A release that
changes an entry on purpose (a new accepted key of a pool, a VCL change)
writes the snapshot again with `--write` and says so in its CHANGELOG entry.

## The surface, class by class

The name in parentheses is the key of the class in `api-surface.json`.

### 1. PHP types (`php_api`): Stable

Every class and interface marked `@api`, with its public method signatures
and its public constants (name and value; a constant marked `@internal` is a
tuning value and is not listed).

- `@api` in the class docblock: every public method is public API, except the
  constructor, the methods whose name starts with an underscore and the
  methods marked `@internal`.
- `@api` on single methods of a class that has no class mark: only those
  methods.
- `@api` on a constructor: its array arguments are extension points (class 3);
  the class itself is usually `@internal`.

Stable covers the name, the parameters and the return type. For a method that
returns an array, the keys a docblock or a guide lists are Stable; other keys
are Stable in intent. Where a concrete class and an interface exist for the
same service (`CacheHeadersInterface`, `FragmentRendererInterface`,
`NotificationRendererInterface`), type-hint the interface: the class is
Internal.

Internal on purpose, because no guide shows how to extend them: the
PageBuilder renderer pool of `HyperionCms` and its `RendererInterface`, the
encoder and format interfaces and the queue message of `HyperionImage`, every
plugin, observer and controller, and the model events Magento derives for the
mega menu entities (`hyperion_megamenu_item_*`, `hyperion_megamenu_group_*`).

### 2. View models that templates call (`view_models`): Stable

The view models a shipped template asks for with
`$viewModels->require(...)` or `$viewModels->optional(...)` and that carry
`@api`. Their methods are listed in class 1. `ViewModelRegistry` and the
template variable `$viewModels` are part of this contract.

The following view models are called by shipped templates and are Internal:
each mirrors one component, one optional module or a document whose shape is
set elsewhere, so a template that overrides the listed file copies a call
that may change in a minor release.

| View model | Why Internal | Shipped template that calls it |
|---|---|---|
| `HyperionCatalog\ViewModel\Msrp` | dialogs of the optional `Magento_Msrp` module | `Magento_Msrp/templates/product/price/msrp.phtml` |
| `HyperionCatalog\ViewModel\StructuredData`, `OrganizationData`, `WebsiteData` | schema.org documents, whose shape follows the search engines | `Magento_Catalog/templates/product/view/structured-data.phtml`, module templates |
| `HyperionCheckout\ViewModel\CheckoutSkeleton` | mirrors the markup of the checkout application | the checkout page templates of the module |
| `HyperionCheckout\ViewModel\ExpressButtons` | data of `<hyperion-express-slot>` | the express slot template of the module |
| `HyperionCheckout\ViewModel\VaultManagement` | data of `<hyperion-vault-add>` | `Magento_Vault/templates/cards_list.phtml`, `customer_account/credit_card.phtml` |
| `HyperionCheckout\ViewModel\PaypalExpress`, `PaypalPayLater` | PayPal settings of one component each | `Magento_Paypal/templates/hyperion/buttons.phtml`, `paylater/banner.phtml` |
| `HyperionCheckout\ViewModel\PaypalBillingAgreements` | account menu link of the optional `Magento_Paypal` module | `Magento_Customer/templates/account/navigation.phtml` |
| `HyperionCheckout\ViewModel\BraintreeLpmReturn` | return page of the Braintree local payment methods | `PayPal_Braintree/templates/lpm/fallback.phtml` |
| `HyperionCore\ViewModel\Recaptcha` | settings of `<hyperion-recaptcha>` | `Magento_ReCaptchaFrontendUi/templates/recaptcha.phtml` |
| `HyperionCore\ViewModel\SpeculationRules` | the speculation rules document of the page head | a head template of the module |
| `HyperionCustomer\ViewModel\LoginAsCustomer` | banner of the optional `Magento_LoginAsCustomer` modules | `Magento_LoginAsCustomerFrontendUi/templates/html/notices.phtml` |
| `HyperionCustomer\ViewModel\Sales\OrderActions` | order action buttons, the optional order cancellation included | `Magento_OrderCancellationUi/templates/order/history.phtml`, `recent.phtml`, the order actions template of the module |
| `HyperionCustomer\ViewModel\PersistentSession`, `SidebarWidgets`, `UserAttributes` | one module fragment each (`UserAttributes` keeps a public argument, class 3) | module templates |
| `HyperionDelivery\ViewModel\DeliveryEstimate` | data of `<hyperion-delivery-estimate>` | a module template |

Also Internal, reached through a layout argument or a block and not through
the registry: `HyperionCatalog\ViewModel\CompareData`,
`HyperionCore\ViewModel\HtmxConfig`, `HyperionSearch\ViewModel\Suggest`.
The current list is printed by
`node build/api-surface.mjs --list-internal-view-models`.

### 3. DI extension arguments (`di_pools`): Stable

The array constructor arguments a module fills from its `di.xml`: the type,
the argument name, the scope files in which the suite itself fills it and,
where the pool validates its items, the accepted item keys. Among them the
checkout pools (`RendererPool` `renderers`, `ExpressButtonPool` `buttons`,
`Shipping\ExtensionPool` `extensions`, `Checkout\ExtensionPool` `extensions`
and `address_fields`, `VaultManagementPool` `providers`, `MapAdapterPool`
`adapters`, `TotalRowPool` `renderers`), `HeaderStatePool` `fragments`,
`PublicRouteRegistry` `paths`, `RateLimiter` `groups`, `Availability`
`restrictions`, `ThemeScope` `themes`, `SourcePool` `sources`.

Add items in the SAME scope file in which the entry of the snapshot says the
argument is filled: an area file (`etc/frontend/di.xml`) replaces the array a
global `etc/di.xml` declares, it does not merge with it.

For most pools the argument is the whole promise: the class that receives it
is `@internal`, and so are its getters, which return data shaped for one
component. A new accepted key is an addition to the contract, and it changes
the entry of the pool in the snapshot.

### 4. Events (`events`): Stable

`hyperion_header_state_render_after` (data `fragments`, `transport` with
`additional_html`) and `hyperion_htmx_action_response` (data `action`,
`messages`, `transport` with `additional_html`). The action names are the
`ACTION_*` constants of `HyperionCore\Model\Htmx\ActionResponse` (class 1).
See [Extending Hyperion](./extensions.md).

### 5. Layout contract (`layout`): Stable

- the layout handles `hyperion_*` of the storefront, `hyperion_checkout_index`
  included;
- every block name that starts with `hyperion.` and that a storefront layout
  declares: a child theme can address any of them with `referenceBlock`;
- the containers that start with `hyperion.` and that a guide offers as a
  place to add blocks;
- the core names listed under
  [Storefront containers](./extensions.md#storefront-containers), which the
  theme keeps alive (marked `core` in the snapshot): no shipped layout
  removes them.

A container is session agnostic: a block added to one must not print session
data and must not be `cacheable="false"`, unless the guide says otherwise for
that container.

Internal: the admin handles and the containers no guide names
(`hyperion.sidebar.inline`, `hyperion.header.announcement`,
`hyperion.category.top` and its two children). Core names outside the table are Magento's own; the theme makes no
promise about them.

### 6. Template paths (`templates`): Stable path, Internal markup

Every `.phtml` a child theme may override: the theme's
`<Module_Name>/templates/**` and each module's `view/frontend/templates/**`.
The path is Stable. The markup inside a template may change in a minor
release, except for the contracts of class 7; `hyperion diff` and
`hyperion doctor` show what moved under an override
([Child themes](./child-themes.md#the-hyperion-cli)).

Five theme templates are Internal, path included, because the theme removes
the core block that would render them (a store layout that brings the block
back gets them, so the files stay):
`Magento_Checkout/templates/cart/form.phtml`,
`Magento_Checkout/templates/cart/noItems.phtml`,
`Magento_Catalog/templates/product/view/details.phtml`,
`Magento_Catalog/templates/product/view/addtocart.phtml`,
`Magento_Catalog/templates/product/view/description.phtml`.

### 7. Markup contracts (`markup`): Stable

The `data-hyperion-*` attributes the shipped markup prints and the parent
JavaScript and CSS read, among
them `data-hyperion-product-view` and `data-hyperion-tile`, and the element
ids scripts, htmx targets and out-of-band swaps rely on
(`#hyperion-notification`, `#hyperion-mini-cart-count`,
`#hyperion-wishlist-count`, `#hyperion-compare-count`,
`#hyperion-account-menu`, `#hyperion-gtag-events`, `#hyperion-variant-stock`
and the others the snapshot lists). An override that keeps them keeps
working: see
[Markup contracts the parent JavaScript relies on](./child-themes.md#markup-contracts-the-parent-javascript-relies-on).

Not a contract, and not listed: an attribute a script sets on its own
elements to keep state, and an attribute a guide only describes as markup an
element renders or as a hook "without which nothing breaks".

### 8. Custom elements (`custom_elements`): Stable

The theme components as the committed `custom-elements.json` describes them:
tag names, attributes and properties, slots, dispatched events, CSS custom
properties and parts, plus the registration hook
`window.hyperion.define(tag, Class)` with its `window.hyperionQueue`
fallback. The readable form is the [Component reference](./components.md).

Of the checkout elements only the form elements of the extension contract
(class 10) are public. Every other `hc-*` tag is Internal, and so are class
names inside shadow roots.

### 9. Design tokens (`tokens`): Stable name and meaning, Stable in intent value

The CSS custom properties of the shared token sheets and the `--hyperion-*`
properties of the theme CSS, the motion tokens included. A value may change
in a minor release with a CHANGELOG line; the contrast tests keep guarding
the ratios. The readable form is [Design tokens](./tokens.md).

### 10. Checkout contracts (`checkout`): Stable, API version "1.0"

- the declarations of
  `@magentofullstackdev/hyperion-checkout/extension-api` (payment, express,
  shipping and generic contracts, the contexts, the outcome types) and of
  `/testing`;
- the version key `checkoutConfig.hyperion.extensionApi`;
- the event names `hyperion-payment:*`, `hyperion-shipping:*`,
  `hyperion-express:*`, `hyperion-vault:*` and `hyperion:checkout:*`;
- the keys of `checkoutConfig.hyperion` the PHP providers write.

The value behind a key of `checkoutConfig.hyperion` is Stable where the
type declarations describe it and Stable in intent elsewhere. The key
`checkoutVersion` is Internal. Guides:
[Extending Hyperion](./extensions.md),
[Shipping extensions](./shipping-extensions.md),
[Payment extensions outside the checkout](./payment-renderers.md).

### 11. Configuration and data (`configuration`): Stable

Configuration paths with their defaults, the fields of the admin
configuration, ACL resource ids, the database tables and columns, the EAV
attributes the modules add, the extension attributes they declare (on the
payment and shipping information of the checkout, on the order, on pickup
locations) with their types, the widget of the mega menu with its parameters,
and the name of the queue topic. A changed default is a
changed entry: the release says so under "Upgrade notes". The readable form
is [Configuration](./configuration.md). The switches of the sample modules
under `dev/` are Internal.

### 12. HTTP surface and the VCL (`http`): Stable

The routes of the `hyperion` front name, the paths registered as public
(cacheable for every visitor), the response headers the VCL depends on
(`X-Esi`, `X-Hyperion-*`), the VCL version marker and the SHA-256 of the
shipped `default.vcl`. A release whose VCL hash differs requires a VCL
change on the store: it is at least a minor release and says so in the first
line of its CHANGELOG entry. The htmx settings, the request headers and the
`HX-*` response headers the controllers send (`HX-Redirect`, `HX-Push-Url`,
`HX-Replace-Url`, `HX-Trigger`, `HX-Reswap`) are listed under
[The htmx contract](./child-themes.md#the-htmx-contract) and are part of this
class. See also [Varnish and caching](./varnish.md).

### 13. npm packages and command lines (`packages`): Stable

The `exports` and `bin` maps of the three npm packages, the commands and
options of the `hyperion` CLI, and the Magento console commands
(`hyperion:image:convert`, `hyperion:checkout:payments`,
`hyperion:shield:whoami`) with their options.

A wildcard export (`./src/*`, `./lib/*`, `./components/*`) freezes the map
key, not every file behind it: a module behind a wildcard is Stable only when
a guide names it, or when it is part of class 8 or 10.

Internal: the release tooling (`frontend/build/release.mjs`), the workflows
under `.github/`, `lighthouserc.cjs`, `BUILD_INFO.json`, and the sample
modules under `dev/modules/`, which are reference implementations and are
not packaged. The payment adapters are separate packages with their own
versions: they are consumers of this surface, not part of it.

### 14. End-to-end command lines (`e2e_cli`): Stable in intent

The arguments of the scripts under `frontend/e2e/`, as each script's usage
line states them: the base URL first, the install directory second where the
script needs it, then the options.

## Versioning and deprecation

**Patch (1.0.x):** fixes, translations, dependency updates that do not change
an output contract. No new configuration, no VCL change.

**Minor (1.x.0):** features; new configuration with a backward compatible
default; additions to any Stable surface; deprecations; a new platform row;
the removal of a platform that is past its vendor's end of regular support,
announced one minor ahead. A release that requires a VCL change is at least a
minor and says so in the first line of its CHANGELOG entry.

**Major (2.0.0):** the removal or incompatible change of anything listed as
Stable; a platform dropped inside its vendor's support window; a move to a
new major of htmx, Tailwind CSS or Lit that changes the markup, token or
preset contracts.

**Deprecation.** A Stable element is deprecated for at least one minor
release before it is removed. A deprecation consists of: `@deprecated` with
the replacement in the PHP docblock or the JSDoc; a line under "Deprecated"
in the CHANGELOG; a `console.warn` in developer builds for client contracts
and a log line in developer mode for PHP entry points where that is feasible.
Deprecated elements keep working until the next major.

**Checkout contracts.** The payment, express, shipping and generic checkout
contracts share one version, `checkoutConfig.hyperion.extensionApi`, which is
"1.0". Additive changes raise its minor in a minor release of Hyperion. An
extension declares the major it was built for (`hyperionApi`, `api_version`);
the host loads every extension whose major equals its own.

**Toolchain.** The 1.x line stays on htmx 2, Tailwind CSS 3 and Lit 3. Child
themes may rely on htmx attribute inheritance, on the `htmx:*` event names of
htmx 2 and on the `HX-*` headers named in class 12.

**Pre-releases.** After 1.0.0, pre-release versions are published to the npm
dist-tag `next` and need `minimum-stability` or a stability flag in Composer.
`latest` moves only on stable versions.
