# Compatibility

## Support policy

- Tier 1: Magento Open Source 2.4.9 and Mage-OS 4.0, PHP 8.4 and 8.5. Full battery on every release, blocking CI gate.
- Tier 2: Magento Open Source 2.4.8 and Mage-OS 3.6 (upstream no longer maintains 3.6 since 4.0 shipped; expected to work, kept at no code cost). One smoke battery per release candidate, best-effort fixes, not in the CI gate.
- Dropped: Magento 2.4.7 and Mage-OS 2.x. `0.9.0-beta.4` is the last release whose notes mention them; those rows were last verified on 2026-10-29. Newer `magento/framework` versions install but are untested until their row appears.

Tier 1 rows are rerun on every release, Tier 2 rows on every release
candidate. Each row of the matrix below shows the release it was run on and
the date of the run.

## Declared requirements

| | Value |
|---|---|
| PHP | `~8.3.0 \|\| ~8.4.0 \|\| ~8.5.0`, `ext-gd` (`ext-imagick` suggested) |
| Magento framework | `magento/framework ^103.0.8`: Magento Open Source 2.4.8 and 2.4.9, Mage-OS 3.6 and 4.0 |
| Magento modules | `magento/module-catalog >= 104.0.8` and `magento/module-media-storage >= 100.4.7` (HyperionImage, the 2.4.8 versions), the others unconstrained. Hard requirements on core modules that a store could in principle remove: `magento/module-re-captcha-ui` (Core), `magento/module-page-builder` (Cms), `magento/module-wishlist` (Customer), `magento/module-elasticsearch` and `magento/module-advanced-search` (Search), `magento/module-backend`, `module-ui`, `module-widget` (MegaMenu); all of them ship with every Open Source and Mage-OS install |
| Search engine | Elasticsearch or OpenSearch (the Search module queries the engine) |
| Varnish | Varnish 7.4 to 8.x tested; the VCL is `vcl 4.1` and uses only `std`; 6.0 LTS untested |
| Node.js | `>= 22` (child themes and development only) |

The two optional delivery modules add requirements of their own, met by
every Open Source and Mage-OS install that keeps Magento's Multi-Source
Inventory: `module-hyperion-store-pickup` requires the MSI inventory and
in-store pickup modules (`magento/module-inventory-api`,
`module-inventory-in-store-pickup`, `-api`, `-quote`, `-shipping-api`,
`-sales-api`, `module-inventory-sales-api`,
`module-inventory-configuration-api`) and suggests
`magento/module-inventory-distance-based-source-selection`; a store that
removed MSI cannot install it. `module-hyperion-delivery` requires only
core modules (catalog, checkout, quote, sales, shipping and their
neighbors). Neither module is part of the runs recorded in the matrix
below, which predate them.

What the framework constraint means in practice: Magento 2.4.8 and 2.4.9
resolve, and so do Mage-OS 3.6 and 4.0 (both replace `magento/framework`
103.0.9, Composer cannot tell them apart). What it means for the dropped
platforms is under [Previously tested](#previously-tested).

## Tested matrix

The full battery is the end-to-end suite (guest and logged-in customer
journeys, every product type, orders placed), every feature script of
`frontend/e2e/` (listed with its count below), the accessibility, layout
shift and critical CSS gates, PHPUnit, phpstan level 5, phpcs with the
Magento2 standard and the plugin target check
(see [Development](./development.md)). A smoke battery is PHPUnit, phpstan
level 5 and four scripts: `pw-suite.mjs`, `pw-a11y.mjs`, `pw-cls.mjs` and
`pw-listing-state.mjs`.

| Tier | Platform | PHP | Varnish | Install | Mode | Release | Date | E2E suite | Feature scripts | PHPUnit | phpstan L5 errors | phpcs errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Magento Open Source 2.4.9 (MariaDB, OpenSearch 3) | 8.4 | 7.7 | Composer, copied, clean install on Luma sample data | developer | `0.9.0-beta.8` | 2026-11-29 | 89 / 89 | all green, counts below | 2081 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9, same install, JS, CSS and HTML minification on | 8.4 | 7.7 | Composer, copied, `setup:static-content:deploy` | production | `0.9.0-beta.8` | 2026-11-29 | 89 / 89 | all green, the full battery with the counts of the row above | 2081 (PHPUnit 12) | 0 | 0 |
| 1 | Mage-OS 4.0.0 (MariaDB 12.3, OpenSearch 3.9, Valkey 8.1) | 8.5 | 7.7 | Composer, copied, `create-project` from repo.mage-os.org + Luma sample data | developer | `0.9.0-beta.8` | 2026-11-30 | 89 / 89 | all green after two reruns, see the note on counts below | 2081 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9 (MariaDB 12.3, OpenSearch 3.9, Valkey 9) | 8.5 | 8 | Composer, from the published Composer repository, clean install on Luma sample data | developer (battery), production (checked by hand) | `0.9.0-beta.8` | 2026-12-02 | 89 / 89 | all green, see the note on counts below | 2082 (PHPUnit 12) | 0 | 0 |
| 2 | Magento Open Source 2.4.8-p5 | 8.3 | 7.6 | Composer, copied, clean install on Luma sample data | developer | `0.9.0-beta.8` | 2026-11-30 | 89 / 89 | smoke set: `pw-a11y` 73, `pw-cls` 139, `pw-listing-state` 46 | 2081 (PHPUnit 10) | 0 | not in the smoke battery |
| 2 | Mage-OS 3.6.0 (OpenSearch 3.9, Valkey 8.1) | 8.4 | 7.7 | Composer, copied, `create-project` from repo.mage-os.org + Luma sample data | developer | `0.9.0-beta.8` | 2026-11-30 | 89 / 89 | smoke set: `pw-a11y` 74 of 75 (see the note below), `pw-cls` 139, `pw-listing-state` 46 | 2081 (PHPUnit 12) | 0 | not in the smoke battery |

The plugin target check passed on every row run for this release (every
plugin method of the modules targets an existing public method of its
subject).

The Magento 2.4.9 / PHP 8.5 / Varnish 8 row is an install that takes the
packages from the published Composer repository, so its battery runs after
the publication of a release: the full battery passed there on 2026-12-02,
on the published `0.9.0-beta.8` packages. Six scripts count fewer checks
than on the first row because that install has no reCAPTCHA v3 keys and no
active Braintree method (`pw-cart-features.mjs` 106, `pw-fallback-pages.mjs`
88, `pw-checkout-flow.mjs` 160 without the Braintree card orders,
`pw-captcha.mjs` 96 with the reCAPTCHA v3 parts skipped,
`pw-payment-api.mjs` 135, `pw-extension-points.mjs` 209), and
`pw-megamenu.mjs` counts 27: its two checks of the category tree drawer run
there, while the install of the first row has a menu group of its own in
the header. PHPUnit reports 2082 tests on that row: its run includes the
unit test of a script inside a PageBuilder slide, which the runs of the
other rows predate. Production mode was checked by hand on a storefront
deployed from the same packages (home, category, product, cart, search,
checkout with a product in the cart and sign-in pages, two more store
views: no console error, no failed request of the store).
The shipped VCL changed in `0.9.0-beta.8`: it compiled (`varnishd -C`) and
passed its 13 `varnishtest` cases on Varnish 8.0, 7.7, 7.6 and 7.4 on
2026-11-30.

On the Mage-OS 4.0 row the full battery ran on 2026-11-30. Ten scripts
count differently there because the install has one store view, one
currency, no reCAPTCHA v3 keys and no Braintree module, and because the
platform SEO module prints the Open Graph tags and the JSON-LD documents
(`pw-a11y.mjs` 73, `pw-megamenu.mjs` 27, `pw-megamenu-admin.mjs` 21,
`pw-cart-features.mjs` 106, `pw-fallback-pages.mjs` 83,
`pw-catalog-completeness.mjs` 70, `pw-checkout-flow.mjs` 160 without the
Braintree card orders, `pw-captcha.mjs` 96 with the reCAPTCHA v3 parts
skipped, `pw-payment-api.mjs` 129, `pw-extension-points.mjs` 209). Two
steps of that battery ran twice, PHPUnit and
`pw-catalog-completeness.mjs`: the counts are those of the second runs,
on the tests as they ship, and no shipped code differs between the two.
PHP 8.5 reads the header of an SVG, so the image encoder refuses an SVG
file named like a JPEG one check later than on PHP 8.4, and the unit
test accepts either refusal. The platform SEO module prints the JSON-LD
breadcrumb list, and the script compares that list with the visible
trail only when the theme prints it. At `0.9.0-beta.7`
a run on this platform found two defects, both fixed in that release: the
platform answers the order id as a JSON string, which kept a redirect
payment method from reaching its hosted page, and the closed discount
code form of the cart had no reserved height. At `0.9.0-beta.6` the platform's HTTP 429 answer
to a refused CAPTCHA word at Place Order (Magento answers 400) was found
the same way; the checkout shows that refusal at the CAPTCHA field on both.
On that row the Open Graph and JSON-LD checks ran against the platform SEO
module, see "Mage-OS 4.0 SEO module" below.

Every row was run for `0.9.0-beta.8`; the row of the published Composer
repository is one full battery on the published packages. The production mode row is
one full battery on the release tree (the night of 2026-11-29). The first
Magento 2.4.9 row is a full battery of 2026-11-29 that predates the last
part of the release work, completed on the release tree by a run of the
static gates and of the 18 scripts that part reaches; the eleven
scripts not repeated in developer mode (`pw-megamenu.mjs`,
`pw-megamenu-admin.mjs`, `pw-agreements.mjs`, `pw-checkout-login.mjs`,
`pw-custom-attributes.mjs`, `pw-checkout-flow.mjs`,
`pw-checkout-resilience.mjs`, `pw-payment-api.mjs`,
`pw-shipping-extensions.mjs`, `pw-extension-points.mjs`, `pw-captcha.mjs`)
ran on the release tree in the production mode row. The Mage-OS 4.0 row is
one full battery on the release tree, with the two reruns described above;
the two Tier 2 rows are smoke runs on the same tree, see the notes on them
below. The runs of the two Magento 2.4.9 rows on PHP 8.4 predate one assertion of a
unit test, one condition of an end-to-end script and documentation text
of the release; PHPUnit ran on every platform with that assertion. Every
row but the one of the published Composer repository predates the final
duration of the product image transition in the
stylesheet, which the frontend unit tests and the transition checks of
`pw-cls.mjs` on Mage-OS 4.0 cover, and the final form of the check the
PageBuilder content filter makes on each parsed element, which the unit
tests cover on libxml 2.9 and 2.15 and a load of the PageBuilder page
with every content type on Mage-OS 3.6.

On both Tier 2 rows `pw-cls.mjs` ran by itself, with the install
directory argument that its checks of tile settings need. On the
Mage-OS 3.6 row one check of `pw-a11y.mjs`
fails: that install is the only one with the PageBuilder page that holds
every content type, which entered the script's page list in this release,
and axe-core reports four rules there. Two are the theme's and older than
this release (the Tabs and Video elements, see
[Known limitations](./known-limitations.md), "Other notes"); two are
choices of that page's own content (the body text color on tinted row
backgrounds, an image link without a target). The other 74 checks of the
script passed there.

At `0.9.0-beta.7` the production mode row was a run of 2026-11-25 on a
build that lacked the last changes of that release (the persistent cart
rules for SOAP, GraphQL, the gift message and the cart estimator, the
writer of a handed-over checkout draft, the express add with "redirect
to cart" on, the admin field of the cart summary limit); they had unit
tests and were part of the runs of the other five rows.

At `0.9.0-beta.6` one row ran on a build that lacked the last changes of
that release: the
production mode row predates the HTTP 429 change above, the rule that hides
a Braintree method without a client token, and the last additions (the void
of an authorization after a failed order, the Braintree client token cache
and icon read, the busy state of the checkout links, the configurable
product image default). All of them have unit tests and are part of the
runs of every other `0.9.0-beta.6` row.

Counts of the first row (Magento 2.4.9, PHP 8.4, developer mode,
2026-11-29), one line per script, every check passed, with a note under
the table:

| Script | Checks |
|---|---|
| `pw-suite.mjs` (guest and customer journeys) | 89 |
| `pw-a11y.mjs` (accessibility gate, with the forced colors and reduced motion passes) | 78 |
| `pw-ui-polish.mjs` | 86 |
| `pw-cls.mjs` (layout shift, CLS 0) | 139 |
| `pw-critical.mjs` | 48 |
| `pw-search-shield.mjs` | 64 |
| `pw-catalogmode.mjs` | 37 |
| `pw-megamenu.mjs` | 25 |
| `pw-megamenu-admin.mjs` | 22 |
| `pw-infinite-scroll.mjs` | 41 |
| `pw-cart-features.mjs` | 112 |
| `pw-agreements.mjs` | 15 |
| `pw-orders-widgets-ga4.mjs` | 49 |
| `pw-fallback-pages.mjs` | 93 |
| `pw-catalog-completeness.mjs` | 83 |
| `pw-checkout-login.mjs` | 13 |
| `pw-sidebars.mjs` | 16 |
| `pw-custom-attributes.mjs` (customer and address attributes) | 15 |
| `pw-cart-edit.mjs` | 20 |
| `pw-variant-stock.mjs` | 7 |
| `pw-listing-state.mjs` | 46 |
| `pw-mobile-ux.mjs` (the storefront on a phone, guest and customer) | 138 |
| `pw-checkout-flow.mjs --with-braintree` | 182 |
| `pw-checkout-resilience.mjs` | 93 |
| `pw-captcha.mjs --with-braintree` | 124 |
| `pw-payment-api.mjs` (payment renderer contract, sample payment module) | 149 |
| `pw-shipping-extensions.mjs` (sample shipping extension) | 63 |
| `pw-extension-points.mjs` (storefront containers and hooks) | 211 |

`pw-perf.mjs --assert` (the budgets: JavaScript requests per page type,
the size of the entry script, the HTML size of the category and product
pages) passed on the same run. `pw-cart-features.mjs` with `--with-fpt
--with-custom-total` ran 115 checks on 2026-11-18. `pw-captcha.mjs`
skipped three checks of the reCAPTCHA v2 checkbox journey on this run,
because Google's widget did not confirm the tick for the headless browser
(127 checks on the production mode row).

Frontend unit tests (Vitest) on the release tree: theme 1390, checkout 1477,
the checkout testing kit 87.
PHPUnit: every module of the suite has tests; the count in the matrix is what
the PHPUnit version of the platform reports.

Lighthouse 12, run locally against the first row's install on 2026-11-29
(developer mode behind Varnish, pages warm in the cache; mobile and desktop
presets, CPU slowdown 4x, three runs per page, the median) on the home page,
a category, a simple and a configurable product page and the cart with one
item: performance 100 on every desktop page and on the category and product
pages with the mobile preset, 99 on the cart and 98 on the home page with
the mobile preset (largest contentful paint 2158 ms on the home page, 1530
to 1979 ms on the other mobile pages, 409 to 545 ms on desktop), total
blocking time 0 to 5 ms, cumulative layout shift 0 on every run. The home
page mobile run of the same install before this release scored 99 with
1830 ms; the page is lighter now on every measured input (requests, script
time, document size), so whether the difference is the simulation or the
release is not established. It is a lab number on a developer machine, not
a field measurement.

### Production mode

The second row is a run in production mode on Magento 2.4.9 with
Magento's JS, CSS and HTML minification on (`dev/js/minify_files`,
`dev/css/minify_files`, `dev/template/minify_html`), on 2026-11-29: the
full battery of the first row passed there with the same counts (PHPUnit,
phpstan, phpcs, every feature script, the suite), the home page is
minified HTML and every Hyperion asset kept its built file name. In
production mode `pw-payment-api.mjs` runs the shopper's side of one check
(a payment method without a renderer is hidden, no diagnostic row). The
public demo ([demo.hyperionfront.dev](https://demo.hyperionfront.dev),
Magento 2.4.9, PHP 8.5, Varnish 8) runs in production mode and is the
standing production-mode install. On every other row the battery ran in
developer mode. HTML minification is supported from `0.9.0-beta.6` on, see
[Install](./install.md#production-checklist).

### What the suite covers

Every page type, add to cart for every product type (simple, configurable,
grouped, bundle, downloadable, virtual, custom options), compare, wishlist,
cart, a guest order and a customer order, the guest success page offer and
the delegated registration, the newsletter form, an address edit before the
order, and the account and order pages, as a guest and as a logged-in
customer. The feature scripts are described one by one in
[Development](./development.md#end-to-end-suite).

## Previously tested

Platforms that are no longer supported. The results are the last ones
recorded for them; nothing was rerun since.

| Platform | PHP | Varnish | Install | Mode | E2E suite | phpstan L5 errors | phpcs errors | PHPUnit | Last release that lists it | Last verified |
|---|---|---|---|---|---|---|---|---|---|---|
| Magento Open Source 2.4.7-p10 | 8.3 | 7.4 | Composer path repository, symlinked | developer | 71 / 71 | 0 | 0 | 208 (PHPUnit 9, 2026-10-28) | `0.9.0-beta.4` | 2026-10-29 |
| Mage-OS 2.3.0 | 8.4 | 7.7 | Composer, copied | developer | 71 / 71 | 0 | 0 | 208 (PHPUnit 10, 2026-10-29) | `0.9.0-beta.4` | 2026-10-29 |

Composer and the dropped platforms: Magento 2.4.7 ships `magento/framework`
103.0.7 and no longer resolves this release; such a project keeps
`0.9.0-beta.4`, the last compatible release. Mage-OS 2.3 replaces 103.0.8
and therefore still resolves although it is dropped: not supported, not
blocked.

One verification was made on these platforms only and was not repeated on
the supported ones: PayPal Express with real sandbox payments (Mage-OS
2.3.0). The Braintree card, stored card and 3D Secure payments first made
on Magento 2.4.7-p10 were made again on Magento 2.4.9 on 2026-11-18
([Checkout](./checkout.md#braintree)); see "Not tested" below.

## CI

`.github/workflows/php.yml` installs a Mage-OS project from
`repo.mage-os.org`, installs Hyperion into it from the checkout and runs
`setup:di:compile`, the plugin target check, phpcs (errors only), phpstan
level 5 and PHPUnit for every module that has tests. Two legs are blocking:
Mage-OS 4.0 with PHP 8.4 and with PHP 8.5. Three legs are informative and
never fail the workflow: PHP 8.3 on Mage-OS 4.0, Mage-OS 3.6 on PHP 8.4,
and a nightly canary that installs the newest Mage-OS release on PHP 8.5.
The blocking legs also validate every Composer manifest and check that every
Composer and npm manifest carries the same version. `.github/workflows/frontend.yml` runs the
type check, the lint, the unit tests and the build, and fails when the
committed assets differ from a fresh build. Details:
[Development](./development.md#ci-workflows). Magento Open Source itself is
not installed in CI (its repository needs authentication keys); the Magento
rows of the matrix come from the batteries above.

## PHP and PHPUnit notes

- PHP 8.3, 8.4 and 8.5 are the declared range, the same as
  `magento/framework` 103.0.9. PHP 8.2 is not declared.
- Magento 2.4.8 declares `ManagerInterface::addErrorMessage()` /
  `addSuccessMessage()` for `string` (2.4.9 accepts `string|\Stringable`);
  Hyperion casts its `Phrase` messages so the same code passes phpstan on
  every supported version.
- Magento 2.4.8 runs PHPUnit 10; Magento 2.4.9, Mage-OS 3.6 and Mage-OS 4.0
  run PHPUnit 12. Data providers carry the `#[DataProvider]` attribute only
  (annotations are gone in PHPUnit 12), and the tests avoid the APIs removed
  after PHPUnit 9 (`withConsecutive`, `at()`).
- `Magento_Theme::root.phtml` prints `$headCritical` and `$headAssets`,
  which every supported version provides.
- Symfony Mailer (every supported version) rejects `sendmail_path` helper
  scripts; configure SMTP (see [Install](./install.md#mail)).
- Mage-OS 4.0 adds `MageOS_PasskeyAuth`, which depends on `Magento_TwoFactorAuth`:
  a development install that switches the admin 2FA off has to disable the two
  modules together (`module:disable MageOS_PasskeyAuth Magento_TwoFactorAuth`).

## Mage-OS 4.0 SEO module

Mage-OS 4.0 ships `MageOS_Seo`, which prints Open Graph tags and JSON-LD
structured data through the page head. The two sources never overlap:

- **Open Graph.** With the module enabled and its "Enable OG Tags" option on
  (`mageos_seo_general/og_tags/enabled`, store scope, on by default), the
  module is the one source of Open Graph tags and Hyperion emits none. With
  the option off, or without the module, Hyperion emits its own tags on
  product pages. The option is the switch: removing the module's block by
  name while the option stays on leaves the product page without Open Graph.
- **Differences when the module owns the tags.** `product:availability`
  reads `in stock` / `out of stock` (Hyperion: `instock` / `oos`);
  `og:description` is cut at 160 characters (Hyperion: 300); `og:image` is
  the large product page image (Hyperion: the base image); `og:site_name` is
  the organization or store view name; the module adds `og:locale` and the
  `twitter:*` card tags, and prints `og:*` on category and CMS pages too.
- **Structured data.** With the module enabled and its structured data
  option on (`mageos_seo_general/structured_data/enabled`), the module's
  JSON-LD is the one source and Hyperion prints none of its documents
  (`Product` / `ProductGroup`, `BreadcrumbList`, `Organization`, `WebSite`).
  With the option off, or without the module, Hyperion prints its own. The
  theme carries no microdata, so `structured_data/remove_theme_microdata`
  has nothing to remove.
- **Meta description.** No overlap: the module never writes
  `<meta name="description">`; Hyperion's fallback
  (`hyperion/seo/meta_description_fallback`) fills an empty one as on
  Magento.

On Magento Open Source nothing changes: Hyperion emits the product Open
Graph tags and its JSON-LD documents.

## Not tested

- Production mode on Mage-OS (the production battery ran on Magento 2.4.9).
- HTML minification (`dev/template/minify_html`) outside Magento 2.4.9: the
  production row ran with it on, no other platform did.
- A child theme deployed with Magento's JS minification on: the file names
  of the scaffold were checked against the exclude patterns by a unit test
  and a real build, not by a static content deploy.
- Magento's built-in full page cache (every run used Varnish).
- Varnish 6.0 LTS.
- Mage-OS `MageOS_ThemeOptimization`: the theme keeps the speculation
  rules prefetch and removes the view transitions opt-in and the bfcache
  handler (both written for Luma; the transition opt-in raised a page error on
  redirected navigations). Its response plugin that strips `no-store` only
  acts with the built-in page cache, not with Varnish.
- The Mage-OS 4.0 modules with a storefront of their own (passkey sign-in,
  returns, FAQ, shopping feed blocks): no Hyperion templates, see
  [Known limitations](./known-limitations.md).
- PHP 8.2 (not in the Composer constraints).
- Adobe Commerce, B2B, Dynamic Blocks, gift cards and every other
  Commerce-only feature.
- Saving a PayPal account through Braintree (`braintree_paypal_vault`): the
  attempt of 2026-11-18 ended on the PayPal sandbox's own error page after
  the consent step. Braintree Google Pay: the button and the sheet request
  were verified against the Braintree sandbox, the payment itself was not
  made (it needs a Google account in a real browser).
- PayPal Express redirect flow (`in_context = 0`) through to the placed
  order, and `payflow_express` against a live account (unit tested only).
- Real PayPal Express payments on the supported platforms: the sandbox
  payments were made on a platform of "Previously tested". Braintree sandbox
  payments (card, 3D Secure, stored card, PayPal) were made on Magento 2.4.9
  only.
- Downloadable link download limits and shareable links.
- Persistent cart ("Remember Me"): not exercised. Fixed product tax is
  covered by the cart features check (`pw-cart-features.mjs --with-fpt`) and
  the swatch filter chips by `pw-catalog-completeness.mjs`, both on Magento
  2.4.9.
- Third-party extensions of any kind.
