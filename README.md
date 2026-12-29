<p align="center">
  <img src="docs/assets/hyperion-banner.png" alt="Hyperion: Magento storefront theme built with Tailwind CSS, Lit and htmx" width="900">
</p>

<p align="center">
  <a href="https://github.com/magentofullstackdev/hyperion/releases"><img src="https://img.shields.io/github/v/release/magentofullstackdev/hyperion?include_prereleases&style=flat-square&label=Release" alt="Latest release"></a>
  <a href="https://www.npmjs.com/package/@magentofullstackdev/hyperion-theme"><img src="https://img.shields.io/npm/v/%40magentofullstackdev%2Fhyperion-theme?style=flat-square&label=npm" alt="npm version"></a>
  <a href="https://github.com/magentofullstackdev/hyperion/actions/workflows/frontend.yml"><img src="https://img.shields.io/github/actions/workflow/status/magentofullstackdev/hyperion/frontend.yml?branch=main&style=flat-square&label=Frontend%20CI" alt="Frontend CI"></a>
  <a href="https://github.com/magentofullstackdev/hyperion/actions/workflows/php.yml"><img src="https://img.shields.io/github/actions/workflow/status/magentofullstackdev/hyperion/php.yml?branch=main&style=flat-square&label=PHP%20CI" alt="PHP CI"></a>
  <a href="https://github.com/magentofullstackdev/hyperion/actions/workflows/e2e.yml"><img src="https://img.shields.io/github/actions/workflow/status/magentofullstackdev/hyperion/e2e.yml?branch=main&style=flat-square&label=E2E%20Nightly" alt="E2E Nightly"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/magentofullstackdev/hyperion?style=flat-square&color=eab308" alt="MIT License"></a>
</p>
<p align="center">
  <img src="https://img.shields.io/badge/PHP-8.3%20%7C%208.4%20%7C%208.5-777BB4?style=flat-square" alt="PHP 8.3, 8.4, 8.5">
  <img src="https://img.shields.io/badge/Magento-2.4.8%20%7C%202.4.9-F46F25?style=flat-square" alt="Magento 2.4.8 and 2.4.9">
  <img src="https://img.shields.io/badge/Mage--OS-3.6%20%7C%204.x-EA580C?style=flat-square" alt="Mage-OS 3.6 and 4.x">
  <a href="https://demo.hyperionfront.dev"><img src="https://img.shields.io/badge/Live%20Demo-demo.hyperionfront.dev-16a34a?style=flat-square" alt="Live demo"></a>
</p>

# Hyperion

Hyperion is a Magento 2 storefront theme with no parent theme. It is built
with Tailwind CSS 3.4, Lit 3 web components (light DOM, with a shadow root
only where a component needs one) and HTMX 2, and it is designed to be
served through Varnish with ESI fragments. It does not use
RequireJS, jQuery or Knockout anywhere on the storefront. The theme requires
ten PHP modules (core, catalog, catalog mode, checkout, customer, search,
mega menu, navigation, CMS, image), so one Composer package installs the
whole suite; an eleventh module of the suite (sample data for demo stores)
and two optional modules (in-store pickup, and delivery date, courier note
and delivery estimate) are installed on their own.

Built and maintained by [Sergiu Ro](https://ropot.dev).

## Status

| | |
|---|---|
| Release | <!-- hyperion-version -->0.9.0-beta.11<!-- /hyperion-version -->, public beta |
| Website | [hyperionfront.dev](https://hyperionfront.dev) |
| Live demo | [demo.hyperionfront.dev](https://demo.hyperionfront.dev) |
| License | [MIT](./LICENSE) |
| Supported versions | see [SECURITY.md](./SECURITY.md) |

The default flows of a Magento Open Source store (browse, search, every
product type, cart, checkout, account, orders) pass the same end-to-end suite
on every platform of the table below. What Hyperion leaves out on purpose, and
what is still open, is in [Known limitations](./docs/known-limitations.md):
read it before you plan a migration. What a store or an extension may rely on
is in [API stability](./docs/api-stability.md).

## Tested platforms

Hyperion supports two tiers ([support policy](./docs/compatibility.md#support-policy)):

- **Tier 1**: Magento Open Source 2.4.9 and Mage-OS 4.x (tested on 4.2.0), PHP 8.4 and 8.5.
  The full battery (the end-to-end suite with guest and logged-in customer
  journeys, every product type and orders placed; every feature script; the
  accessibility, layout shift and critical CSS gates; PHPUnit, phpstan,
  phpcs) runs for every release, on an install of each line.
- **Tier 2**: Magento Open Source 2.4.8 and Mage-OS 3.6. One smoke battery
  per release candidate, best-effort fixes.

Each row shows the release and the date of its run; the full record is in
[Compatibility](./docs/compatibility.md#tested-matrix).

| Tier | Platform | PHP | Varnish | Mode | Release | Date | E2E suite |
|---|---|---|---|---|---|---|---|
| 1 | Magento Open Source 2.4.9 (clean install on Luma sample data) | 8.4 | 7.7 | developer | 0.9.0-beta.11 | 2026-12-27 | 89 / 89 |
| 1 | Magento Open Source 2.4.9, same install, JS, CSS and HTML minification on | 8.4 | 7.7 | production | 0.9.0-beta.11 | 2026-12-27 | 89 / 89 |
| 1 | Mage-OS 4.2.0 (clean install on Luma sample data, OpenSearch 3.9, Valkey 8.1, MariaDB 12.3) | 8.5 | 7.7 | developer | 0.9.0-beta.11 | 2026-12-26 | 89 / 89 |
| 1 | Magento Open Source 2.4.9 (clean install on Luma sample data, OpenSearch 3.9, Valkey 9, MariaDB 12.3) | 8.5 | 8 | developer and production | 0.9.0-beta.11 | 2026-12-27 | 89 / 89 |
| 2 | Magento Open Source 2.4.8-p5 (clean install on Luma sample data)| 8.3 | 7.6 | developer | 0.9.0-beta.11 | 2026-12-27 | 89 / 89 |
| 2 | Mage-OS 3.6.0 (clean install on Luma sample data, OpenSearch 3.9, Valkey)| 8.4 | 7.7 | developer | 0.9.0-beta.11 | 2026-12-26 | 89 / 89 |

The Magento 2.4.9 / PHP 8.5 / Varnish 8 row installs from the published
Composer repository, so its battery runs after a release is published.

Production mode: the second row is the dated production-mode run, and
the [live demo](https://demo.hyperionfront.dev) is the standing
production-mode install. Counts per script, what was not tested, the
platforms that were tested before and are no longer supported, and the
PHPUnit notes: [Compatibility](./docs/compatibility.md).

## Requirements

- PHP 8.3, 8.4 or 8.5 (`~8.3.0 || ~8.4.0 || ~8.5.0`), with `ext-gd`;
  `ext-imagick` is recommended for large catalogs.
- Magento Open Source 2.4.8 or 2.4.9, or Mage-OS 3.6 or 4.x
  (`magento/framework ^103.0.8`). Older platforms keep resolving the last
  release that supported them, see
  [Compatibility](./docs/compatibility.md#previously-tested).
- Elasticsearch or OpenSearch as the search engine (the only engines Magento
  2.4 supports): the search module queries it for the autocomplete.
- Varnish in front of Magento is strongly recommended: the desktop and
  phone menus are ESI fragments and public fragments are cached at the edge. Varnish 7.4 to 8.x tested; the VCL is `vcl 4.1` and uses only `std`; 6.0 LTS untested.
  Without Varnish the fragments render inline; the built-in full page cache
  is tested and works, with the differences listed under
  [Running without Varnish](./docs/varnish.md#running-without-varnish).
- Node.js 22 only if you build a child theme or work on the theme sources.
  Merchants installing through Composer never need Node: the build outputs
  are committed.

## Quick install

The verified procedure, run from the Magento root (details and every option in
[Install](./docs/install.md)):

<!-- hyperion-version -->

```bash
composer config repositories.hyperion composer https://repo.hyperionfront.dev/
composer config minimum-stability beta      # beta release; prefer-stable keeps everything else stable
composer config prefer-stable true
composer require magentofullstackdev/theme-hyperion:^0.9.0-beta.11
composer require magentofullstackdev/module-hyperion-sample-data:^0.9.0-beta.11   # optional, Luma sample data stores only
bin/magento setup:upgrade
bin/magento setup:di:compile
bin/magento setup:static-content:deploy -f
bin/magento config:set design/theme/theme_id <id of Magentofullstackdev/hyperion in the theme table>
bin/magento config:set hyperion_checkout/general/enabled 1
bin/magento config:set system/full_page_cache/caching_application 2
bin/magento setup:config:set --http-cache-hosts=<varnish host>:<port>
bin/magento config:set hyperion/security/trusted_proxies <varnish ip>,<tls proxy ip>   # when PHP sits behind a proxy
bin/magento cache:flush
```

<!-- /hyperion-version -->

Then load `app/code/Magentofullstackdev/HyperionCore/etc/varnish/default.vcl`
into Varnish after adapting the backend host / port and the purge ACL
([Varnish](./docs/varnish.md)).

Installing the modules does not change a Luma storefront: nothing Hyperion
renders until the theme is assigned.

## What you get

**Catalog**: product listing with layered navigation (a filter drawer on
phones), HTMX sort / page size / filters, configurable swatches, add to cart
from the listing (a quick add dialog for configurable products), product page
with a 4:5 gallery that downloads only the images in view, lightbox, a phone
add bar, tabs, tier prices, reviews, custom
options, bundle, grouped, downloadable and virtual products, MSRP / MAP
("click for price"), wishlist and compare with membership state on cached
pages, advanced search, WebP / AVIF generation for catalog images (queue
consumer or synchronous), catalog mode (purchasing limited to selected
customer groups: no Add to Cart, no mini-cart, cart and checkout routes
redirect to the login page).

**Languages**: every Hyperion string is translated in twelve locales next to
English (it, de, fr, es, pt, nl, pl, ro, uk, nb, sv, da) and ships with the
theme and the modules; Magento's own strings come from the language pack of
your choice, as usual (see [Languages](./docs/configuration.md#languages)).

**Search**: the header search is a keyboard combobox with an instant panel
for an empty field; the autocomplete is driven by the search engine (products
with the engine's total, popular terms, categories with their path, recent
searches from the browser), cached at the edge and in the application cache;
typo tolerance, SKU and promoted-SKU boosts, stop words and a zero-results
fallback on the results page.

**Mega menu**: menu groups built in the admin (Content > Menu > Menu
Management) with a drag and drop tree, import from categories, live
subcategories, badges, CMS block columns, customer group / store view / device
limits and per store view values; rendered by the Hyperion navigation as a
full width mega panel, a dropdown list or a vertical list, opened from the
keyboard and on touch screens by a toggle button next to each top level
link, cached at the edge with the tags of everything it shows (on the menu
fragments only). Without a group the category tree is
the menu, as before.

**Infinite loading**: category and search listings paginate, append the next
page with a "Load more" link, or load automatically while scrolling (with a
cap), per store and per category.

**Anti-abuse shield**: a rate limiter on the search and layered navigation
routes (HTTP 429), a parameter allowlist and a maximum number of active
filters per request (HTTP 400), `noindex` on multi-filter category pages, and
query string sorting in the Varnish VCL so filter permutations share one
cache entry.

**Delivery** (two optional modules, [Delivery and in-store pickup](./docs/delivery.md)):
in-store pickup of Magento's Multi-Source Inventory in the Lit checkout
(store search with availability per store, the pickup card on the order
pages); a delivery date, time slots and a note for the courier kept on the
order (admin, emails, order pages, REST); a delivery estimate with an order
countdown on the cached product page. In the suite itself: a free shipping
progress line in the cart and the mini-cart, the cheapest estimated rate in
the cart totals, and back order and preorder wording on the product page.

**Checkout**: a single-page Lit checkout (address, shipping, payment, review)
driven by Magento's REST API, behind a feature flag (`hyperion_checkout/general/enabled`,
default off). Every change of the cart goes through one serialized queue
that Place Order waits for; every kind of failure (offline, timeout, expired
session, rate limit, store unavailable) has a translated message and a way
out; a lost answer to the order is resolved by reading the cart; typed data
survives a reload or a sign-in; reCAPTCHA (v3, v2 invisible, v2 checkbox)
and the image CAPTCHA work for sign-in, coupon and Place Order. Cart page and mini-cart with coupon, gift messages, downloadable
links and bundle selections, PayPal smart buttons and Pay Later messages on
the storefront.

**Extension points**: other modules add payment methods, express buttons,
shipping options (a pickup point picker, or a first-party kit: pickup
points from a carrier's JSON endpoint with an optional map, a delivery
date, a courier note; [Shipping extensions](./docs/shipping-extensions.md)),
checkout fields, gates and request filters through DI pools and plain
custom elements, without rebuilding the checkout, and blocks through named layout containers on the
product page, the tiles, the cart, the header and the account pages
(API version `1.0`, [Extending Hyperion](./docs/extensions.md)).
Optional order comment and newsletter opt-in in the checkout.

**Payment methods in the checkout** (verification status from the test
reports):

| Method | Status |
|---|---|
| Check / money order, bank transfer, cash on delivery, purchase order (number required, stored on the order), free | verified; instructions and the purchase order number by the automated checks of 2026-11-11 on Magento 2.4.9 |
| PayPal Express Checkout, in-context (smart button) | verified with real sandbox payments (on a platform now in "Previously tested") |
| PayPal Express Checkout, redirect flow (`in_context = 0`) | reaches PayPal, payment completion not verified |
| Braintree card (hosted fields), 3D Secure | verified against a Braintree sandbox on Magento 2.4.9 (orders with and without 3D Secure, a challenge answered, refused and canceled, a declined card, 2026-12-16) |
| Braintree stored cards (vault) | verified against a Braintree sandbox on Magento 2.4.9 (card stored at an order and on the account page with 3D Secure, then orders with it, 2026-12-16) |
| Braintree PayPal | verified against the Braintree and PayPal sandboxes on Magento 2.4.9 (guest, customer, a display currency other than the base one, a virtual cart, 2026-11-18); saving the PayPal account (vault) not completed: the PayPal sandbox answered its own error page |
| Braintree Google Pay (with 3D Secure and stored cards) | the button renders against the Braintree sandbox and opens Google's window (2026-11-18); a payment was not made (it needs a Google account in a real browser) |
| Braintree local payment methods | Bancontact and EPS verified against a Braintree sandbox on Magento 2.4.9 (paid, canceled, failed, window closed, return page, 2026-12-16); the other methods implemented, not verified |
| Braintree express buttons (PayPal, Google Pay) on the product page, in the cart, in the mini-cart and above the checkout | see [Checkout](./docs/checkout.md#braintree-express-buttons) for what was verified on 2026-12-16; a Google Pay payment was not made |
| Braintree Venmo, ACH Direct Debit | implemented, not verified (Venmo opens up to its sign-in; ACH needs a sandbox account Braintree enabled for it) |
| Stripe, Mollie, Klarna | through the [payment adapters](./docs/checkout.md#payment-adapters), a separate package for each provider's Magento extension: verified in the provider's test environment on Magento 2.4.9 and Mage-OS 4.2 (2026-12-28) |
| Everything else | not shown to shoppers until a module registers a renderer ([Extending Hyperion](./docs/extensions.md#payment-renderers)) |

**Customer**: registration (optional address fields), login, password reset,
account dashboard (with the recently viewed products), address book with
region selector, name prefix / suffix, custom customer and address
attributes on the account forms, orders with invoices, shipments, credit
memos, print, reorder and a Recently Ordered sidebar on the account pages,
order status and category RSS feeds, self-service
order cancellation, Login as Customer banner, wishlist (sharing,
edit with options), newsletter, product alerts, my downloadable products,
cookie restriction notice with Allow Cookies and Decline, reCAPTCHA on every
form.

**Analytics and consent** ([Analytics and consent](./docs/analytics.md)):
GA4 and Google Ads through the Google tag, or a Google Tag Manager container
(`hyperion/gtm/*`, a server-side tagging origin allowed in the Content
Security Policy; the container wins when both are configured); Google
Consent Mode v2 tied to the cookie notice; a load policy that keeps Google's
script out of the page load; 14 GA4 events from the listings to the
purchase (`view_item_list`, `select_item`, `search`, `view_cart`,
`add_shipping_info`, `add_payment_info`, `login`, `sign_up` and the others),
none of them with a `user_id`.

**CMS / PageBuilder**: every PageBuilder content type renders with its admin
settings, without RequireJS ([PageBuilder](./docs/pagebuilder.md)); full-width
page layouts for CMS pages, categories and products; store, store view and
currency switchers; transactional email CSS.

**Performance and SEO**: a local Lighthouse run on 2026-11-18 against
Magento 2.4.9 in production mode (mobile and desktop presets, CPU slowdown
4x; a lab number on a developer machine, not a field measurement) scored
performance 99 to 100 on the home page, a category, a product page and the
cart on both presets (eight runs; 99 is the home page on mobile), with a
cumulative layout shift of 0.
Cumulative layout shift is 0 on nine page types (home, a category in grid
and in list mode, a top-level category landing, a configurable and a simple
product, search results, cart, contact), desktop and phone, under a throttled
network and CPU: components that arrive after their chunk render
on top of server rendered skeletons with the same geometry. Third-party
scripts (PayPal SDK, reCAPTCHA, Braintree, Google Maps) load only on first
interaction or when the relevant element is on the page; a cold first load
requests 7 scripts on the home page, 11 on a category, 14 on a product page.
JSON-LD structured data (product, breadcrumbs, organization, site search),
Open Graph and product price meta tags on the product page (on Mage-OS 4 the platform's
SEO module emits them, see [Compatibility](./docs/compatibility.md#mage-os-4-seo-module)); GA4 and Google Ads events
through a lazily loaded `<hyperion-gtag>` that requests Google's script on
the first interaction or an idle moment after the page load.

**Motion**: a 120 ms cross-fade between pages (view transitions) and the
tile image growing into the product image, htmx swaps fading in, the grid
dimmed while it loads; motion tokens in the shared package set it for the
whole storefront and `prefers-reduced-motion` turns it off
([How the storefront behaves](./docs/storefront.md#motion)).

**Accessibility**: partially conforms to WCAG 2.2 Level AA
([what was evaluated, how, and the known gaps](./docs/accessibility.md); the
[verdict per success criterion](./docs/accessibility-conformance-report.md)).
A static check, axe-core, a keyboard walk of the purchase path and a reflow
check run on every release.

## Known limitations

The short version; the full list is in [Known limitations](./docs/known-limitations.md).

- Analytics is GA4 / Google Ads, directly or through a Google Tag Manager
  container (no Universal Analytics); promotions and refunds are not sent.
- Multishipping and Adobe Payment Services are not available. In-store pickup (an optional module,
  [Delivery](./docs/delivery.md)) is offered in the Lit checkout only, not in
  express flows that start outside it.
- Saving a PayPal account through Braintree, a Google Pay payment, a card
  stored through Google Pay, Venmo and ACH Direct Debit are implemented but
  have no completed sandbox payment. Apple Pay is not available.
- Accessibility: partially conforms to WCAG 2.2 Level AA; two success
  criteria are not fully met ([Accessibility](./docs/accessibility.md#known-gaps)).
- Third-party extensions with Knockout / RequireJS frontends need an adapter;
  Stripe, Mollie and Klarna have one ([Payment adapters](./docs/checkout.md#payment-adapters)).
- Adobe Commerce / B2B were not tested.

## Documentation

- [Install](./docs/install.md)
- [Production checklist](./docs/production.md)
- [Upgrading](./docs/upgrading.md), with the chapter [0.9 to 1.0](./docs/upgrading.md#09-to-10)
- [Troubleshooting](./docs/troubleshooting.md)
- [Frequently asked questions](./docs/faq.md)
- [Configuration](./docs/configuration.md)
- [How the storefront behaves](./docs/storefront.md)
- [Analytics and consent](./docs/analytics.md)
- [Third-party scripts](./docs/third-party-scripts.md)
- [Varnish and caching](./docs/varnish.md)
- [Crawlers: robots.txt and rate limits](./docs/varnish.md#crawlers)
- [Child themes](./docs/child-themes.md)
- [Component reference](./docs/components.md)
- [Design tokens](./docs/tokens.md)
- [Checkout and payment renderers](./docs/checkout.md)
- [Extending Hyperion](./docs/extensions.md)
- [API stability](./docs/api-stability.md)
- [Payment extensions outside the checkout](./docs/payment-renderers.md)
- [Delivery and in-store pickup](./docs/delivery.md)
- [Shipping extensions: kits, pickup points and map adapters](./docs/shipping-extensions.md)
- [PageBuilder](./docs/pagebuilder.md)
- [Compatibility](./docs/compatibility.md)
- [Known limitations](./docs/known-limitations.md)
- [Accessibility](./docs/accessibility.md) and the [conformance report](./docs/accessibility-conformance-report.md)
- [Development](./docs/development.md)
- [Architecture](./ARCHITECTURE.md)
- AI coding assistants: [CLAUDE.md](./CLAUDE.md), [AGENTS.md](./AGENTS.md), [llms.txt](./llms.txt)
- [Changelog](./CHANGELOG.md)
- [Roadmap](https://hyperionfront.dev/#roadmap)

Frontend package READMEs: [`@magentofullstackdev/hyperion-shared`](./frontend/packages/shared/README.md),
[`@magentofullstackdev/hyperion-theme`](./frontend/packages/theme-default/README.md),
[`@magentofullstackdev/hyperion-checkout`](./frontend/packages/module-checkout/README.md).

## Contributing, security, license

- [CONTRIBUTING.md](./CONTRIBUTING.md): ground rules and development setup.
- [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md): Contributor Covenant 2.1.
- [SECURITY.md](./SECURITY.md): supported versions, how to report a vulnerability.
- [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md): bundled libraries.
- [LICENSE](./LICENSE): MIT.
