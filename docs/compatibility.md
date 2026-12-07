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
| 1 | Magento Open Source 2.4.9 (MariaDB, OpenSearch 3) | 8.4 | 7.7 | Composer, copied, clean install on Luma sample data | developer | `0.9.0-beta.9` | 2026-12-06, part again on 2026-12-07 | 89 / 89 | all green, counts below | 3104 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9, same install, JS, CSS and HTML minification on | 8.4 | 7.7 | Composer, copied, `setup:static-content:deploy` | production | `0.9.0-beta.9` | 2026-12-06 | 89 / 89 | all green: the full battery without the two optional modules, five scripts with them, see "Production mode" below | the run of the row above | the run of the row above | the run of the row above |
| 1 | Mage-OS 4.0.0 (MariaDB 12.3, OpenSearch 3.9, Valkey 8.1) | 8.5 | 7.7 | Composer, copied, `create-project` from repo.mage-os.org + Luma sample data | developer | `0.9.0-beta.9` | 2026-12-06 | 89 / 89 | all green, see the note on counts below | 3046 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9 (MariaDB 12.3, OpenSearch 3.9, Valkey 9) | 8.5 | 8 | Composer, from the published Composer repository, clean install on Luma sample data | developer (battery), production (checked by hand) | `0.9.0-beta.8` | 2026-12-02 | 89 / 89 | all green, see the note on counts below | 2082 (PHPUnit 12) | 0 | 0 |
| 2 | Magento Open Source 2.4.8-p5 | 8.3 | 7.6 | Composer, copied, clean install on Luma sample data | developer | `0.9.0-beta.9` | 2026-12-06, part again on 2026-12-07 | 89 / 89 | smoke set: `pw-a11y` 352, `pw-keyboard` 273, `pw-cls` 388, `pw-listing-state` 46; also `pw-delivery` 126 and `pw-instore-pickup` 97 (see the note below) | 3090 (PHPUnit 10) | 0 | not in the smoke battery |
| 2 | Mage-OS 3.6.0 (OpenSearch 3.9, Valkey 8.1) | 8.4 | 7.7 | Composer, copied, `create-project` from repo.mage-os.org + Luma sample data | developer | `0.9.0-beta.9` | 2026-12-06, part again on 2026-12-07 | 89 / 89 | smoke set: `pw-a11y` 356 (see the note below), `pw-keyboard` 273, `pw-cls` 388, `pw-listing-state` 46 | 3046 (PHPUnit 12) | 0 | not in the smoke battery |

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
2026-11-30. It is unchanged in `0.9.0-beta.9`.

On the Mage-OS 4.0 row the full battery ran on 2026-12-06, with the two
optional modules installed, and every step passed on its first run.
Thirteen scripts count differently there because the install has one store
view, one currency, no reCAPTCHA v3 keys, no Braintree module and no PayPal
Express method, and because the platform SEO module prints the Open Graph
tags and the JSON-LD documents (`pw-a11y.mjs` 338, `pw-keyboard.mjs` 258,
`pw-reflow.mjs` 496, `pw-megamenu.mjs` 39, `pw-megamenu-admin.mjs` 30,
`pw-cart-features.mjs` 106, `pw-fallback-pages.mjs` 84,
`pw-catalog-completeness.mjs` 70, `pw-checkout-flow.mjs` 160 without the
Braintree card orders, `pw-payment-api.mjs` 129,
`pw-extension-points.mjs` 209, `pw-instore-pickup.mjs` 99 without the part
on the payment methods blocked in pickup mode, `pw-captcha.mjs` 93 with
the reCAPTCHA v3 parts skipped and three checks of the reCAPTCHA v2
checkbox journey skipped, because Google's widget did not confirm the tick
for the headless browser). On that install no request of the checkout
left the store's origin while a guest chose in-store pickup, searched a
postcode and confirmed a store (48 requests, no map adapter configured). At
`0.9.0-beta.8` two steps of this row's battery ran twice, PHPUnit and
`pw-catalog-completeness.mjs`, on corrected tests, with no difference in
shipped code.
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

Five rows were run for `0.9.0-beta.9` on 2026-12-06, on the release tree.
The row of the published Composer repository still shows `0.9.0-beta.8`:
its battery runs on the published packages, after the publication. The
first Magento 2.4.9 row is one full battery. Two of its steps failed and
passed when repeated: the installer of the two sample modules (a storefront
request generated a class while the installer emptied the generated code;
the modules were enabled, and the three scripts that need them passed in
the same run) and one check of `pw-instore-pickup.mjs`, whose expectation
predated a fix of this release (the script was corrected, no shipped code
changed). The production mode row is described under "Production mode"
below. The Mage-OS 4.0 row is one full battery; the two Tier 2 rows are
smoke runs, see the notes on them below. Six things changed after the
full batteries of the three Tier 1 rows: the route declaration of the
store pickup module that the Magento 2.4.8 smoke run asked for (one
configuration file and its two unit tests), the step of `pw-keyboard.mjs`
for a payment list of one radio, one frontend unit test file, the
versions of four development dependencies of the lint and test tools
(two builds after it wrote the same bytes as before), the `sizes` and the
list mode candidates of the product tile image (one template, with 20 new
checks in `pw-ui-polish.mjs`; that script and the six others that read
listing tiles ran again on the first Magento 2.4.9 row), and documentation
text; none of the six touched a storefront script or a built file. With
the route declaration PHPUnit (3046) and `pw-instore-pickup.mjs` ran again
on the first Magento 2.4.9 row and on the Mage-OS 4.0 row, where core
declares the same route and the two merge; the frontend unit tests ran
after the last change. Nothing else of those batteries was repeated for
them.

A last round on 2026-12-07 did change shipped code after those batteries:
the PageBuilder products carousel and the controls of `<hyperion-carousel>`
(one component), the removal of the browsing lists on the signed-out page
(one template and the theme's entry script), the address texts of the
pickup points kit (the checkout bundle), the list mode `sizes` of the
product tile image (the same template again) and the sample stylesheet
link of `HyperionSampleData` (PHP), with new parts in three scripts
(`pw-shipping-extensions.mjs`: the pickup points kit;
`pw-cart-features.mjs`: the shipping lines of the cart and the mini-cart;
`pw-ui-polish.mjs`: the sign-out). On that final tree the first Magento
2.4.9 row ran again PHPUnit (3090), phpstan, phpcs, the plugin target
check, the suite and twelve feature scripts (`pw-a11y.mjs`,
`pw-keyboard.mjs`, `pw-reflow.mjs`, `pw-ui-polish.mjs`, `pw-cls.mjs`,
`pw-critical.mjs`, `pw-perf.mjs --assert`, `pw-search-shield.mjs`,
`pw-cart-features.mjs`, `pw-mobile-ux.mjs`, `pw-checkout-flow.mjs` and
`pw-shipping-extensions.mjs`), every step green on its first run. The
Mage-OS 3.6 row ran again `pw-a11y.mjs` (356), `pw-listing-state.mjs` (46)
and the suite; the Magento 2.4.8 row PHPUnit (3090 on PHPUnit 10), phpstan,
the plugin target check, `pw-listing-state.mjs` (46) and the suite; the
Mage-OS 4.0 row the new part of `pw-cart-features.mjs` alone (30 checks, two
more skipped with one currency). The other scripts of the batteries were
not repeated after that round, on any row, so the counts of the Mage-OS 4.0
row are all of 2026-12-06 (its PHPUnit count, 3046, and its
`pw-cart-features.mjs` count, 106, predate the round). The frontend unit
tests and the static gates ran on the final tree.

One more change came after that round: with `overrideAddress`, the pickup
points kit keeps the point's address in place of the typed one across a
reload of the checkout (the checkout bundle, the checkout skeleton view
model and its template). On that tree the first Magento 2.4.9 row ran
again PHPUnit (3104), phpstan, phpcs, the plugin target check, the suite,
`pw-cls.mjs`, `pw-checkout-flow.mjs --with-braintree`,
`pw-shipping-extensions.mjs` (164, with new checks for the reload) and
`pw-instore-pickup.mjs`, every step green on its first run; the other
scripts and the other rows were not repeated for it. The frontend unit
tests and the static gates ran after it.

At `0.9.0-beta.8` the first row was a full battery that predated the last
part of that release's work, completed on the release tree by the static
gates and 18 scripts, and the other eleven scripts ran on the release tree
in the production mode row.

On both Tier 2 rows the two optional modules were installed for this
release and the smoke set gained `pw-keyboard.mjs`.

The smoke run on Magento 2.4.8 found a defect before the release. The
checkout searches the pickup stores with a `POST` of core's pickup location
search, which Magento 2.4.8 declares for `GET` only, so the store list
could not load there (the pickup run of `pw-cls.mjs` failed four checks).
The store pickup module now declares the `POST` route itself, see
[Delivery](./delivery.md). With it `pw-cls.mjs` passed on that install, and
`pw-delivery.mjs` (126) and `pw-instore-pickup.mjs` (97, without the parts
that need PayPal Express and the sample payment module) ran there as well,
which the smoke set does not include. PHPUnit ran again on that install on
2026-12-07, on the final tree (3090 on PHPUnit 10, the count of the first
row). On the same install two checks of `pw-keyboard.mjs`
failed on the first run because the script expected the arrow keys to
choose a payment method in a list of one radio (Braintree is enabled
without credentials there, so the checkout renders one method); the script
now chooses a single radio with Space, and no shipped code changed for it.

On the Mage-OS 3.6 row `pw-cls.mjs` passed when run by itself; in the smoke
run one of its 388 checks recorded a layout shift of 0.0041 in the page
header while the workstation was busy with other work. That install is the
only one with the PageBuilder page that holds every content type, on which
axe-core reported four rules at `0.9.0-beta.8`. All four are gone: the Tabs
and Video elements and the products carousel are fixed in this release (the
pause / play button of the carousel covered a button of a product tile,
`target-size`, a WCAG 2.2 rule the script gained in this release), and the
fourth was an image link without a target in that page's own content,
corrected in the page. In the smoke run of 2026-12-06 two of the script's
356 checks still failed on that page; `pw-a11y.mjs` ran again there on
2026-12-07, on the final tree, and passed all 356.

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

Counts of the first row (Magento 2.4.9, PHP 8.4, developer mode, with the
two optional modules installed), one line per script, every check passed,
with notes under the table. The suite and the scripts marked with a star
are the run of 2026-12-07 on the final tree, the others the battery of
2026-12-06:

| Script | Checks |
|---|---|
| `pw-suite.mjs` (guest and customer journeys) * | 89 |
| `pw-a11y.mjs` (accessibility gate: axe-core on the page list and its states, with the forced colors and reduced motion passes) * | 392 |
| `pw-keyboard.mjs` (the purchase path and the account with the keyboard only, guest and customer, desktop and phone) * | 275 |
| `pw-reflow.mjs` (no sideways scrolling and no clipped content at 320 px, at 200% zoom, on a phone held sideways and with the WCAG text spacing values) * | 514 |
| `pw-ui-polish.mjs` * | 108 |
| `pw-cls.mjs` (layout shift, CLS 0) * | 388 |
| `pw-critical.mjs` * | 48 |
| `pw-search-shield.mjs` * | 74 |
| `pw-catalogmode.mjs` | 38 |
| `pw-megamenu.mjs` | 38 |
| `pw-megamenu-admin.mjs` | 31 |
| `pw-infinite-scroll.mjs` | 41 |
| `pw-cart-features.mjs` * | 144 |
| `pw-agreements.mjs` | 15 |
| `pw-orders-widgets-ga4.mjs` | 126 |
| `pw-fallback-pages.mjs` | 94 |
| `pw-catalog-completeness.mjs` | 83 |
| `pw-checkout-login.mjs` | 13 |
| `pw-sidebars.mjs` | 16 |
| `pw-custom-attributes.mjs` (customer and address attributes) | 15 |
| `pw-cart-edit.mjs` | 20 |
| `pw-variant-stock.mjs` | 7 |
| `pw-listing-state.mjs` | 46 |
| `pw-mobile-ux.mjs` (the storefront on a phone, guest and customer) * | 148 |
| `pw-checkout-flow.mjs --with-braintree` * | 182 |
| `pw-checkout-resilience.mjs` | 93 |
| `pw-captcha.mjs --with-braintree` | 127 |
| `pw-payment-api.mjs` (payment renderer contract, sample payment module) | 149 |
| `pw-shipping-extensions.mjs` (sample shipping extension, the module's own picker and the pickup points kit) * | 164 |
| `pw-extension-points.mjs` (storefront containers and hooks) | 211 |
| `pw-delivery.mjs` (delivery date, time slots and courier note in the checkout, the product page estimate, table rates) | 126 |
| `pw-instore-pickup.mjs` (in-store pickup: the checkout, the order pages, the ready for pickup email) | 101 |

`pw-perf.mjs --assert` (the budgets: JavaScript requests per page type,
the size of the entry script, the HTML size of the category and product
pages) passed on both runs. `pw-cart-features.mjs` with `--with-fpt
--with-custom-total` ran 115 checks on 2026-11-18. `pw-captcha.mjs`
ran its 127 checks on this run; on the production mode row Google's
reCAPTCHA v2 widget did not confirm the tick for the headless browser in
two journeys and the script skipped three checks in each (121).

Frontend unit tests (Vitest) on the release tree: theme 2039, checkout 2084,
the checkout testing kit 89.
PHPUnit: every module of the suite has tests; the count in the matrix is what
the PHPUnit version of the platform reports.

Lighthouse 12, run locally against the first row's install on 2026-12-06
(developer mode behind Varnish, pages warm in the cache; mobile and desktop
presets, CPU slowdown 4x, three runs per page, the median) on the home page,
a category, a configurable product page and the cart with one item:
performance 100 on every desktop page and on the category page with the
mobile preset, 99 on the configurable product page and the cart and 98 on
the home page with the mobile preset (largest contentful paint 2230 ms on
the home page, 1523 to 2197 ms on the other mobile pages, 448 to 583 ms on
desktop), total blocking time 0 to 11 ms, cumulative layout shift 0 on
every run. On that install a mobile run of a page falls in one of two
groups about 700 ms apart: the page loads without network latency, and the
entry script runs either before or after the first frame. At
`0.9.0-beta.8` the configurable product page scored 100 with 1548 ms, the
median of runs of 2232, 1548 and 1518 ms; nine runs of this release gave
three in the faster group and six in the slower one. Whether that is the
release or the sampling is not established. It is a lab number on a
developer machine, not a field measurement.

### Production mode

The second row is a run in production mode on Magento 2.4.9 with
Magento's JS, CSS and HTML minification on (`dev/js/minify_files`,
`dev/css/minify_files`, `dev/template/minify_html`), on 2026-12-06, in two
parts. With the two optional modules (`HyperionDelivery`,
`HyperionStorePickup`) disabled and the install compiled without them,
every feature script of the first row and the suite passed with the counts
of the first row, with four differences: `pw-cls.mjs` counts 153 (the
parts of the two modules are skipped), `pw-delivery.mjs` and
`pw-instore-pickup.mjs` do not run without their module, and
`pw-captcha.mjs` counts 121 (Google's reCAPTCHA v2 widget did not confirm
the tick for the headless browser in two journeys, three checks each). In
that state the configuration of the checkout lists none of their shipping
extensions and the page requests no script of the delivery kits. With the
two modules enabled, `pw-delivery.mjs` (126), `pw-instore-pickup.mjs` (101),
`pw-cls.mjs` (388), `pw-checkout-flow.mjs` (182) and the suite (89) passed
in production mode. PHPUnit, phpstan and phpcs were not repeated in
production mode: their results are those of the first row, on the same
tree. The home page is minified HTML and the entry script and stylesheet
it names are served. In production mode `pw-payment-api.mjs` runs the shopper's side of one check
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
