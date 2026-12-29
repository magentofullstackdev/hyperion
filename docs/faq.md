# Frequently asked questions

Short answers, each with a link to the page that holds the detail. If
something does not work on your store, start with
[Troubleshooting](./troubleshooting.md).

## About Hyperion

### What is Hyperion?

A storefront theme for Magento 2 and Mage-OS with no parent theme, together
with the PHP modules it needs. It is built with Tailwind CSS 3.4, Lit 3 web
components and htmx 2, and it is designed to be served through Varnish with
ESI fragments. One Composer package installs the theme and ten modules,
among them a single-page checkout, search suggestions, a mega menu, catalog
mode and WebP / AVIF image generation. The list of features is in the
[README](../README.md#what-you-get).

### What is it not?

It is not a headless storefront: Magento renders the pages, and there is no
second application to host. It is not a child of Luma or Blank, so it does
not inherit their templates, styles or JavaScript. It is not a page builder
or an admin theme: content is written with Magento's own PageBuilder
([PageBuilder](./pagebuilder.md)). It does not cover every native feature
either; [Known limitations](./known-limitations.md) lists what is missing.

### How does it compare with Luma?

Luma is the theme that ships with Magento. Its storefront JavaScript is
built on RequireJS, jQuery and Knockout; Hyperion uses none of the three.
Hyperion pages are rendered on the server, htmx swaps HTML fragments for
actions such as filtering, and the checkout is a Lit application on
Magento's REST API. The practical consequence is that an extension written
for the Luma storefront needs an adapter for its storefront part, see
[Does extension X work?](#does-extension-x-work).

### What sets Hyperion apart?

The combination, in one Composer package: pages rendered by Magento and
cached by Varnish, with ESI and htmx fragments for the parts that change; Lit
web components, with no RequireJS, jQuery or Knockout; a single-page checkout
with documented extension points; and build outputs that are committed, so
installing it needs no Node.js. What a store or an extension may rely on is
written down and checked on every change
([API stability](./api-stability.md)).

It stays a Magento theme: layout XML, `.phtml` templates, view models, child
themes and static content deployment work the usual way. It is a young
project with one maintainer and few adapters for third-party extensions:
check the extensions your store depends on before you decide.

### How does it compare with a headless storefront?

A headless storefront is a separate application that reads Magento through
an API and is deployed on its own. Hyperion runs inside Magento: the same
deployment, the same URLs, the same full page cache, and server-side
extensions keep working on the pages they already act on. Only the checkout
is a browser application, served by a Magento module
([Checkout](./checkout.md)).

## Extensions and payments

### Does extension X work?

It depends on where the extension does its work:

- **On the server** (pricing, shipping, tax, ERP connectors, admin modules):
  unaffected.
- **In the browser, with RequireJS, Knockout or jQuery** (payment forms,
  search overlays, sliders, pop-ups): no. Hyperion has no RequireJS and does
  not process `x-magento-init` or `data-mage-init`, so that part needs an
  adapter.

To find out, look in the extension's `view/frontend` directory for a
`requirejs-config.js`, Knockout templates (`.html`) and templates that print
`x-magento-init` or `data-mage-init`. Then try it on a staging store. For a
payment extension, `bin/magento hyperion:checkout:payments` lists the active
methods and the ones no renderer serves. Details:
[Third-party extensions](./known-limitations.md#third-party-extensions).

### What is an adapter?

A small separate module that shows the storefront part of an extension in
Hyperion, through the public extension contract. The original extension stays
installed and keeps doing its work: for a payment extension, the payment, the
order, webhooks, refunds and the admin stay with the provider's module. The
published adapters are for the official extensions of Stripe, Mollie and
Klarna ([Payment adapters](./checkout.md#payment-adapters)). You can write
your own without rebuilding the checkout: [Extending Hyperion](./extensions.md)
describes the contract and a command that writes a starting module.

### Which payment methods work?

Built in: the offline methods, purchase order, PayPal Express and the
Braintree methods. Through an adapter: Stripe, Mollie and Klarna. They were
not all verified to the same depth: some have completed orders in a sandbox
on record, others are implemented without one. Read the status of the method
you need in [Payment methods](./checkout.md#payment-methods),
[Braintree](./checkout.md#braintree) and
[Payment adapters](./checkout.md#payment-adapters). A method without a
renderer is hidden from shoppers, and the admin names it
([Methods without a renderer](./extensions.md#methods-without-a-renderer)).
Apple Pay and Adobe Payment Services are not available.

## Platforms and stores

### Which Magento versions are supported?

Magento Open Source 2.4.8 and 2.4.9, and Mage-OS 3.6 and 4.x, with PHP 8.3
to 8.5. The platforms are in two tiers: the full test battery runs on Tier 1
for every release, a smoke battery on Tier 2 for every release candidate.
The policy and the dated test runs are in
[Compatibility](./compatibility.md#support-policy).

### Does it work on Adobe Commerce?

It was not tested there. Adobe Commerce is not in the support policy, and
features that exist only in Commerce, such as Dynamic Blocks and gift cards,
are not covered ([Not tested](./compatibility.md#not-tested)).

### Is it suitable for B2B?

The Adobe Commerce B2B extension was not tested. On Magento Open Source and
Mage-OS two features help a store that sells to companies: catalog mode
limits purchasing to selected customer groups
([Catalog Mode](./configuration.md#catalog-mode-hyperion_catalog_mode)), and
the checkout supports the Purchase Order method with its required number
([Payment methods](./checkout.md#payment-methods)). Company accounts, quotes
and requisition lists are not part of Hyperion.

### Does it support right-to-left languages?

It is not verified. Templates and stylesheets use logical properties, but no
right-to-left store view has been tested, no right-to-left translation ships
with the suite, and the side a drawer opens from and the direction of the
carousels still follow left to right
([Known limitations](./known-limitations.md#languages-and-layout)).

### Can I run several stores, languages and currencies?

Yes. The theme is assigned per website or store view like any Magento theme,
its settings follow Magento's configuration scopes, and the page cache keeps
separate entries per currency. Hyperion's own strings ship in thirteen
locales; Magento's strings come from a language pack you install
([Languages](./configuration.md#languages)). When the display currency
differs from the base currency, the checkout names the amount that is
charged in the base currency ([Payment methods](./checkout.md#payment-methods)).

### Can Luma and Hyperion run side by side on different store views?

Yes, the theme is chosen per store view, and installing the modules does not
change a store view that runs Luma
([What happens to Luma](./install.md#what-happens-to-luma)). Three things to
know:

- The checkout has a switch of its own, `hyperion_checkout/general/enabled`.
  It decides which checkout a store view gets, whatever its theme is: set it
  to 1 on the Hyperion store views and leave it at 0 on the Luma ones
  ([Enabling it](./checkout.md#enabling-it)).
- Do not install the optional sample data module on such a store: it moves
  the sample widgets from Luma to Hyperion.
- The [tested matrix](./compatibility.md#tested-matrix) has no row for a
  store that serves both themes, so test the store views together before you
  go live.

### Can I use the theme without its checkout?

Not with Magento's stock checkout. The theme requires the checkout module,
and while the Hyperion checkout is off `/checkout` renders the Knockout
checkout, which needs RequireJS and does not work on the theme. Turn the
Hyperion checkout on before a store view with this theme takes orders
([Enabling it](./checkout.md#enabling-it)).

## Installing and running

### Does it need Varnish?

No, but Varnish is strongly recommended and is the setup Hyperion is built
for. Without it Magento's built-in page cache works: the menus are rendered
into every page instead of being shared fragments, and a cached page is
answered by PHP. What differs is under
[Running without Varnish](./varnish.md#running-without-varnish). The settings
for a live store are in [Production](./production.md).

### Does it need Node.js?

Not to install or run it: the built files are part of the packages. You need
Node.js to build a child theme that adds its own CSS or JavaScript, or to
work on the sources. The versions are in
[Toolchain](./child-themes.md#toolchain).

### Which browsers are supported?

The current Chrome, Edge, Firefox and Safari. The oldest Safari the built
scripts are written for is 15.4 (iOS 15.4)
([Declared requirements](./compatibility.md#declared-requirements)). Pages
can be read without JavaScript, but adding to the cart on a cached page and
the checkout need it.

### Is it accessible?

Hyperion partially conforms to WCAG 2.2 Level AA: two success criteria are
not fully met, and one situation was not verified. What was evaluated, how,
the known gaps and what a store must keep true are in
[Accessibility](./accessibility.md); the verdict per criterion is in the
[conformance report](./accessibility-conformance-report.md). The claim covers
what ships, not your content, your child theme or third-party extensions.

## Customizing and updating

### How do I customize it?

With a child theme, as in any Magento project: template and layout overrides
at the same paths, design tokens for colors and spacing, and an optional
build for your own components. The `hyperion` command creates one, copies
templates to override and shows what changed in the parent after an update
([Child themes](./child-themes.md)).

### Will Tailwind, htmx and Lit stay on their current major versions?

Yes, for the whole 1.x line: Tailwind CSS 3, htmx 2 and Lit 3. A move to a
new major of one of them that changes the markup, token or preset contracts
is left to 2.0
([Versioning and deprecation](./api-stability.md#versioning-and-deprecation)).
A child theme built for 1.0 therefore does not have to migrate its Tailwind
configuration during 1.x.

### How do versions and updates work?

Every package of the suite carries the same version and is updated together
with `composer update "magentofullstackdev/*"`. From 1.0 on, a patch release
holds fixes, a minor release adds features, and a removal or an incompatible
change of anything listed as Stable waits for a major version, after at least
one minor release in which it was marked as deprecated. What counts as Stable
is in [API stability](./api-stability.md); the steps are in
[Upgrading](./upgrading.md), with a chapter for the move
[from 0.9 to 1.0](./upgrading.md#09-to-10). The payment adapters have their
own versions.

## Project

### What does it cost, and may I use it commercially?

Hyperion is released under the [MIT license](../LICENSE). There is no license
fee, and you may use, modify, distribute and sell it, for your own store or
for a client, as long as the copyright and license notice stays in copies of
the software. It comes without warranty. The bundled libraries and their
licenses are listed in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).

### Who maintains it, and what support is there?

One person, [Sergiu Ro](https://ropot.dev), with contributions through pull
requests ([CONTRIBUTING.md](../CONTRIBUTING.md)). Help is given in public, in
the issues and discussions of the repository, without a promised response
time. Security reports are the exception: [SECURITY.md](../SECURITY.md)
states when a report is acknowledged and when a fix or a dated plan follows,
and which versions receive fixes.

### Where do I report a problem?

- **A bug, a missing feature or a platform that does or does not work:** an
  [issue](https://github.com/magentofullstackdev/hyperion/issues/new/choose),
  with the form that fits.
- **An accessibility problem:** the
  [accessibility form](https://github.com/magentofullstackdev/hyperion/issues/new?template=accessibility.yml).
- **A question or an idea:** the
  [discussions](https://github.com/magentofullstackdev/hyperion/discussions).
- **A security problem:** never a public issue. Use the private reporting
  described in [SECURITY.md](../SECURITY.md).
- **A problem with a payment adapter:** the repository of that adapter,
  linked under [Payment adapters](./checkout.md#payment-adapters).
