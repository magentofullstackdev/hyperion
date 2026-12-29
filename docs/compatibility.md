# Compatibility

## Support policy

Which platforms a release is made for, and for how long. What was run on each
of them, and when, is the [test record](#tested-matrix).

| Tier | Platforms | What it means |
|---|---|---|
| 1 | Magento Open Source 2.4.9 and Mage-OS 4.x (tested on 4.2.0), PHP 8.4 and 8.5 | The full battery for every release, on an install of each line, and a blocking gate in CI. |
| 2 | Magento Open Source 2.4.8 and Mage-OS 3.6 (which upstream no longer maintains), PHP 8.3 and 8.4 | One smoke battery per release candidate, best-effort fixes, not in the CI gate. |

- **New lines.** Tier 1 follows the latest lines of Magento Open Source and
  Mage-OS. A new line is adopted within 30 days of its release: the battery
  runs, then a release adds its row. A newer `magento/framework` installs
  before that, and is untested until its row appears.
- **End of Tier 2.** Magento 2.4.8 stays until the first minor release of
  Hyperion after Magento 2.4.10 is generally available, Mage-OS 3.6 until
  Mage-OS 5 is released. PHP 8.3 stays allowed by the Composer constraint.
- **Dropped.** Magento 2.4.7 and Mage-OS 2.x: `0.9.0-beta.4` is the last
  release whose notes mention them ([Previously tested](#previously-tested)).
- **Fixes.** Which Hyperion versions receive fixes is in the
  [security policy](../SECURITY.md#supported-versions).

## Declared requirements

| | Value |
|---|---|
| PHP | `~8.3.0 \|\| ~8.4.0 \|\| ~8.5.0`, `ext-gd` (`ext-imagick` suggested) |
| Magento framework | `magento/framework ^103.0.8`: Magento Open Source 2.4.8 and 2.4.9, Mage-OS 3.6 and 4.x |
| Magento modules | `magento/module-catalog >= 104.0.8` and `magento/module-media-storage >= 100.4.7` (HyperionImage, the 2.4.8 versions), the others unconstrained. Hard requirements on core modules that a store could in principle remove: `magento/module-page-builder` (Cms), `magento/module-wishlist` (Customer), `magento/module-elasticsearch` and `magento/module-advanced-search` (Search), `magento/module-backend`, `module-ui`, `module-widget` (MegaMenu); all of them ship with every Open Source and Mage-OS install |
| Search engine | Elasticsearch or OpenSearch (the Search module queries the engine) |
| Varnish | Varnish 7.4 to 8.x tested; the VCL is `vcl 4.1` and uses only `std`; 6.0 LTS untested |
| Browsers | The current Chrome, Edge, Firefox and Safari. The oldest Safari the built scripts are written for is 15.4 (iOS 15.4): a test of the build checks their syntax, and a guest order was placed in WebKit 15.4 |
| Node.js | `>= 22` (child themes and development only); 1.1 raises it to 24 |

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
neighbors). Both modules were installed in every run recorded in the
matrix below.

What the framework constraint means in practice: Magento 2.4.8 and 2.4.9
resolve, and so do Mage-OS 3.6 and 4.x (both replace `magento/framework`
103.0.9, Composer cannot tell them apart). What it means for the dropped
platforms is under [Previously tested](#previously-tested).

## Tested matrix

The test record. A row says what ran, on which release and on which day, and
nothing more: a row whose release is older than the current one was not run
again since.

The full battery is the end-to-end suite (guest and logged-in customer
journeys, every product type, orders placed), every feature script of
`frontend/e2e/` (listed with its count below), the accessibility, layout
shift and critical CSS gates, PHPUnit, phpstan level 5, phpcs with the
Magento2 standard and the plugin target check
(see [Development](./development.md)). A smoke battery is PHPUnit, phpstan
level 5 and five scripts: `pw-suite.mjs`, `pw-a11y.mjs`,
`pw-keyboard.mjs`, `pw-cls.mjs` and `pw-listing-state.mjs`.

| Tier | Platform | PHP | Varnish | Install | Mode | Release | Date | E2E suite | Feature scripts | PHPUnit | phpstan L5 errors | phpcs errors |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Magento Open Source 2.4.9 (MariaDB, OpenSearch 3) | 8.4 | 7.7 | Composer, copied, clean install on Luma sample data | developer | `0.9.0-beta.11` | 2026-12-27 | 89 / 89 | all green, counts below | 3728 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9, same install, JS, CSS and HTML minification on | 8.4 | 7.7 | Composer, copied, `setup:static-content:deploy` | production | `0.9.0-beta.11` | 2026-12-27 | 89 / 89 | all green: the full battery with the two optional modules, see "Production mode" below | 3728 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9, same install, without Varnish (Magento's built-in page cache, in Redis) | 8.4 | none | Composer, copied | developer | `0.9.0-beta.10` | 2026-12-22 | 89 / 89, one part of a check skipped | built-in page cache: tested, degraded as documented, see "Built-in page cache" below | 3569 (PHPUnit 12) | 0 | 0 |
| 1 | Mage-OS 4.2.0 (MariaDB 12.3, OpenSearch 3.9, Valkey 8.1) | 8.5 | 7.7 | Composer, copied, `create-project` from repo.mage-os.org + Luma sample data | developer | `0.9.0-beta.11` | 2026-12-26 | 89 / 89 | all green, see the note on counts below | 3728 (PHPUnit 12) | 0 | 0 |
| 1 | Magento Open Source 2.4.9 (MariaDB 12.3, OpenSearch 3.9, Valkey 9) | 8.5 | 8 | Composer, from the published Composer repository, clean install on Luma sample data | developer (battery), production (checked by hand) | `0.9.0-beta.11` | 2026-12-27 | 89 / 89 | all green, see the note on counts below | 3728 (PHPUnit 12) | 0 | 0 |
| 2 | Magento Open Source 2.4.8-p5 | 8.3 | 7.6 | Composer, copied, clean install on Luma sample data | developer | `0.9.0-beta.11` | 2026-12-27 | 89 / 89 | smoke set: `pw-a11y` 357, `pw-keyboard` 307, `pw-cls` 393, `pw-listing-state` 46 (see the note below) | 3728 (PHPUnit 10) | 0 | not in the smoke battery |
| 2 | Mage-OS 3.6.0 (OpenSearch 3.9, Valkey 8.1) | 8.4 | 7.7 | Composer, copied, `create-project` from repo.mage-os.org + Luma sample data | developer | `0.9.0-beta.11` | 2026-12-26 | 89 / 89 | smoke set: `pw-a11y` 361, `pw-keyboard` 307, `pw-cls` 393, `pw-listing-state` 46 | 3728 (PHPUnit 12) | 0 | not in the smoke battery |

The plugin target check passed on every row run for this release (every
plugin method of the modules targets an existing public method of its
subject).

The Magento 2.4.9 / PHP 8.5 / Varnish 8 row is an install that takes the
packages from the published Composer repository, so its battery runs after
the publication of a release: the full battery passed there on 2026-12-27,
on the published `0.9.0-beta.11` packages, with the two optional modules
installed, and every step passed on its first run. Thirteen scripts counted
differently than on the first row because that install has no reCAPTCHA v3
keys, no active Braintree method, no PayPal Express method, one display
currency, order cancellation off and no sign-in prompt in the guest
checkout (`pw-a11y.mjs` 378, `pw-keyboard.mjs` 289, `pw-reflow.mjs` 500
with the Cancel tooltips of the order list skipped, `pw-cls.mjs` 408,
`pw-catalogmode.mjs` 103 without three Braintree Google Pay routes,
`pw-cart-features.mjs` 138, `pw-fallback-pages.mjs` 98,
`pw-persistent.mjs` 58, `pw-checkout-flow.mjs` 160 without the Braintree
card orders, `pw-captcha.mjs` 96 with the reCAPTCHA v3 parts skipped,
`pw-payment-api.mjs` 392, `pw-extension-points.mjs` 209,
`pw-instore-pickup.mjs` 99 without the part on the payment methods blocked
in pickup mode). `pw-braintree.mjs`, `pw-express-buttons.mjs` and
`pw-csp-payments.mjs` skip every check there, and `pw-megamenu.mjs` counts
40: its two checks of the
category tree drawer run there, while the install of the first row has a
menu group of its own in the header. Production mode was checked by hand on
the public demo, deployed from the same packages (home, category, category
with marketing parameters, product, cart, search, sign-in and checkout
pages, the four other store views: no console error, no page error, no
failed request).
The shipped VCL changed in `0.9.0-beta.8`: it compiled (`varnishd -C`) and
passed its 13 `varnishtest` cases on Varnish 8.0, 7.7, 7.6 and 7.4 on
2026-11-30. In `0.9.0-beta.10` its marketing parameter list changed: it
compiled and passed the 13 cases on Varnish 7.7 and 8.0. `0.9.0-beta.11`
ships the same file.

On the Mage-OS 4.2 row the full battery ran on 2026-12-26, with the two
optional modules installed, and every step passed on its first run.
Several scripts count differently there because the install has one store
view, one currency, no reCAPTCHA v3 keys, no Braintree module, no PayPal
Express method, order cancellation off and no sign-in prompt in the guest
checkout, and because the platform SEO module prints the Open Graph tags
and the JSON-LD documents (`pw-a11y.mjs` 343, `pw-keyboard.mjs` 289,
`pw-reflow.mjs` 496, `pw-cls.mjs` 408, `pw-catalogmode.mjs` 79,
`pw-megamenu.mjs` 39, `pw-megamenu-admin.mjs` 30, `pw-cart-features.mjs`
136 with the parts that need a second display currency skipped,
`pw-fallback-pages.mjs` 93, `pw-catalog-completeness.mjs` 70,
`pw-persistent.mjs` 58, `pw-checkout-flow.mjs` 160 without the Braintree
card orders, `pw-payment-api.mjs` 386, `pw-extension-points.mjs` 209,
`pw-instore-pickup.mjs` 99 without the part on the payment methods blocked
in pickup mode, `pw-captcha.mjs` 96 with the reCAPTCHA v3 parts skipped).
`pw-braintree.mjs`, `pw-express-buttons.mjs` and `pw-csp-payments.mjs` skip
every check without the Braintree module. `pw-mageos4.mjs`, the script of
the Mage-OS 4 modules, passed 83 checks in the battery, where the passkey
module is off; with it on it passed 113 of 113 on 2026-12-22, at
`0.9.0-beta.10` (passkey sign-in with
a virtual authenticator of the browser, returns as a customer and as a guest
with an attachment, the FAQ widget, the shopping feed variant links, the
stock visualizer, the SEO module's head output, an axe scan and the reflow
at 320 px of every page it scans). The passkey part needs
`MageOS_PasskeyAuth` and `Magento_TwoFactorAuth` enabled for the run; on
Magento 2.4.9 the script ends with "skipped: not Mage-OS 4".

At `0.9.0-beta.9` no request of the checkout of that install left the
store's origin while a guest chose in-store pickup, searched a postcode and
confirmed a store (48 requests, no map adapter configured). At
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
module, see "Mage-OS 4 SEO module" below.

Five rows were run for `0.9.0-beta.11`, on the release candidate tree on
2026-12-26 and 2026-12-27: the first Magento 2.4.9 row and the Mage-OS 4.2
row with one full battery each, the production mode row with a full
battery, and the two Tier 2 rows with one smoke battery each. The Mage-OS
4.2 install ran the full battery in production mode as well (see
"Production mode" below). The row without Varnish is the run of
`0.9.0-beta.10` (see "Built-in page cache" below). The row of the
published Composer repository ran its full battery on the published
packages on 2026-12-27, after the publication.

Those batteries found two defects of the shipped code and two of the
end-to-end scripts, all corrected before the release:

- Magento 2.4.8: `pw-cls.mjs` failed four of its checks. Braintree is
  enabled without credentials on that install, so the checkout has a row
  for one payment method only, and that method was chosen a moment after
  the first frame: its row grew 12 px. The checkout now knows which
  methods it can present before it reads the cart.
- Magento 2.4.8: phpstan reported two errors that only this version shows,
  in the admin message about scripts in the design configuration
  (`escapeHtml()` is declared to answer a string or an array there). The
  two values are cast.
- Production mode on Magento 2.4.9: `pw-payment-api.mjs` and
  `pw-shipping-extensions.mjs` failed three checks between them, because
  they looked for the unminified names of three scripts of the sample
  modules. The scripts accept both names; no shipped code changed.
- `pw-orders-widgets-ga4.mjs` failed one check in two of the four full
  batteries: a browser reports, to the first page of a window, a pointer
  move nobody made, and the check on the load of the Google tag counted it
  as the shopper's first interaction. The script tells that move apart;
  the theme loaded the tag at the right time in every run.

With the corrections the whole smoke battery passed again on Magento 2.4.8,
`pw-cls.mjs` and the suite on Mage-OS 3.6, and `pw-cls.mjs`,
`pw-orders-widgets-ga4.mjs`, `pw-payment-api.mjs` and
`pw-shipping-extensions.mjs` on the first row; the last two also passed in
production mode there. On Mage-OS 4.2 the developer mode battery was not
run again after the checkout correction (its production mode battery ran
with it), and `pw-orders-widgets-ga4.mjs` was not run again there: its
corrected part passed six times in a row on Magento 2.4.9.

The last corrections of the release came after those batteries, from tests
by hand in Chrome 159 and in Safari on an iPhone and on a Mac: the cart
that jumped to the footer, the gallery that moved the page, the bar at the
bottom of the screen, the Filters and Sort bar and the filter drawer (see
the changelog). They are theme scripts, styles and one template, the same
files on every platform. After the first of them the first row ran a
second full battery, on 2026-12-27, and after the others it repeated every
step they touch; the counts below are those runs. The corrected pages were
then looked at by hand in Safari 26.6 on an iPhone, in Safari 18.4, 26.4
and 26.6 on a Mac, and in Opera, Edge and Firefox on Windows. The other
rows were not run again after these corrections: `pw-mobile-ux.mjs` counts
184 on the Mage-OS 4.2 row and in production mode, and
`pw-cart-features.mjs` 146 in production mode, before the checks the
corrections added to them.

At `0.9.0-beta.10` two batteries found something, corrected before that
release: on the first row `pw-reflow.mjs` failed one of its 514 checks (the
email address of a PayPal account in the payment details of an order did
not break in its column, so the page scrolled sideways with the WCAG text
spacing), and on Magento 2.4.8 phpstan reported two messages passed as a
`Phrase` where that version declares a `string`, while `pw-a11y.mjs` and
`pw-cls.mjs` expected Braintree buttons on an install where Braintree is
enabled without credentials.

A fresh install of Mage-OS 4.2 with the Luma sample data and Hyperion
installed from the release candidate tree in the order of
[Install](./install.md) (the end-to-end stack of `.github/e2e/`) ran the
suite and ten feature scripts on 2026-12-26, and every one passed:
`pw-suite.mjs` 89, `pw-a11y.mjs` 287, `pw-keyboard.mjs` 248,
`pw-reflow.mjs` 427, `pw-cls.mjs` 158, `pw-ui-polish.mjs` 108,
`pw-listing-state.mjs` 46, `pw-search-shield.mjs` 74, `pw-megamenu.mjs` 39,
`pw-megamenu-admin.mjs` 30 and `pw-catalogmode.mjs` 79. At `0.9.0-beta.10`
its first attempt stopped while the PHP image was built: phpredis 6.4.0,
published the evening before, did not compile there, so the image pins
6.3.0.

At `0.9.0-beta.9` the same stack, on Mage-OS 4.0, ran the same scripts on
2026-12-08. `pw-megamenu-admin.mjs` failed one check there: a
page error raised by the admin itself. The default admin theme of Mage-OS
4.0 turns on cross-document view transitions, and a navigation that
interrupts one rejects promises nobody on the admin page awaits. The
script now ignores that rejection on admin pages only, and it passed 30 of
30 checks three times on a new fresh install (the rejection came twice and
was ignored); every other page error still fails it.

At `0.9.0-beta.8` the first row was a full battery that predated the last
part of that release's work, completed on the release tree by the static
gates and 18 scripts, and the other eleven scripts ran on the release tree
in the production mode row.

Since `0.9.0-beta.9` both Tier 2 rows have the two optional modules
installed and `pw-keyboard.mjs` is part of the smoke set.

At `0.9.0-beta.9` the smoke run on Magento 2.4.8 found a defect before the
release. The checkout searches the pickup stores with a `POST` of core's pickup location
search, which Magento 2.4.8 declares for `GET` only, so the store list
could not load there (the pickup run of `pw-cls.mjs` failed four checks).
The store pickup module now declares the `POST` route itself, see
[Delivery](./delivery.md). With it `pw-cls.mjs` passed on that install, and
`pw-delivery.mjs` (126) and `pw-instore-pickup.mjs` (97, without the parts
that need PayPal Express and the sample payment module) ran there as well,
which the smoke set does not include (on 2026-12-06, before the last
changes of the release). On the same install two checks of `pw-keyboard.mjs`
failed on the first run because the script expected the arrow keys to
choose a payment method in a list of one radio (Braintree is enabled
without credentials there, so the checkout renders one method); the script
now chooses a single radio with Space, and no shipped code changed for it.

The install of the Mage-OS 3.6 row is the only one with the PageBuilder page that holds every content type, on which
axe-core reported four rules at `0.9.0-beta.8`. All four are gone: the Tabs
and Video elements and the products carousel were fixed in `0.9.0-beta.9` (the
pause / play button of the carousel covered a button of a product tile,
`target-size`, a WCAG 2.2 rule the script gained in that release), and the
fourth was an image link without a target in that page's own content,
corrected in the page. The smoke battery of 2026-12-26 passed all 361
checks of the script there.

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
with notes under the table, from the second full battery of 2026-12-27
and the steps repeated after it:

| Script | Checks |
|---|---|
| `pw-suite.mjs` (guest and customer journeys) | 89 |
| `pw-a11y.mjs` (accessibility gate: axe-core on the page list and its states, with the forced colors and reduced motion passes) | 447 |
| `pw-keyboard.mjs` (the purchase path and the account with the keyboard only, guest and customer, desktop and phone) | 309 |
| `pw-reflow.mjs` (no sideways scrolling and no clipped content at 320 px, at 200% zoom, on a phone held sideways and with the WCAG text spacing values) | 514 |
| `pw-ui-polish.mjs` | 108 |
| `pw-cls.mjs` (layout shift, CLS 0) | 416 |
| `pw-critical.mjs` | 48 |
| `pw-search-shield.mjs` | 74 |
| `pw-catalogmode.mjs` | 106 |
| `pw-megamenu.mjs` | 38 |
| `pw-megamenu-admin.mjs` | 31 |
| `pw-infinite-scroll.mjs` | 41 |
| `pw-cart-features.mjs` | 148 |
| `pw-agreements.mjs` | 15 |
| `pw-orders-widgets-ga4.mjs` | 141 |
| `pw-fallback-pages.mjs` | 104 |
| `pw-catalog-completeness.mjs` | 83 |
| `pw-checkout-login.mjs` | 13 |
| `pw-persistent.mjs` (the remembered visitor of Persistent Shopping Cart) | 75 |
| `pw-sidebars.mjs` | 16 |
| `pw-custom-attributes.mjs` (customer and address attributes) | 15 |
| `pw-cart-edit.mjs` | 20 |
| `pw-variant-stock.mjs` | 7 |
| `pw-listing-state.mjs` | 46 |
| `pw-mobile-ux.mjs` (the storefront on a phone, guest and customer) | 190 |
| `pw-checkout-flow.mjs --with-braintree` | 178 |
| `pw-checkout-resilience.mjs` | 101 |
| `pw-braintree.mjs` (Braintree sandbox payments and stored payment methods) | 101 |
| `pw-express-buttons.mjs` (the express buttons and their review pages) | 115 |
| `pw-csp-payments.mjs` (the payment pages under an enforced Content Security Policy) | 27 |
| `pw-captcha.mjs --with-braintree` | 127 |
| `pw-payment-api.mjs` (payment renderer contract, sample payment module) | 406 |
| `pw-shipping-extensions.mjs` (sample shipping extension, the module's own picker and the pickup points kit) | 164 |
| `pw-extension-points.mjs` (storefront containers and hooks) | 211 |
| `pw-delivery.mjs` (delivery date, time slots and courier note in the checkout, the product page estimate, table rates) | 126 |
| `pw-instore-pickup.mjs` (in-store pickup: the checkout, the order pages, the ready for pickup email) | 101 |

`pw-perf.mjs --assert` (the budgets: JavaScript requests per page type,
the size of the entry script, the HTML size of the category and product
pages) passed on every run. `pw-a11y.mjs`, `pw-keyboard.mjs` and
`pw-catalogmode.mjs` place an order as a customer: in the second full
battery that customer's cart held lines of a test by hand, so the three
scripts skipped that order (444, 308 and 103 checks). Their counts in the
table are those of the runs with an empty cart: the repeated steps for the
first two, the first battery of the candidate and the production mode run
for the third. `pw-cart-features.mjs` with `--with-fpt
--with-custom-total` ran 115 checks on 2026-11-18. `pw-captcha.mjs`
ran its 127 checks on this run and in production mode.

Frontend unit tests (Vitest) on the release tree: theme 2466, checkout 2385,
the checkout testing kit 118, the shared package 54.
PHPUnit: every module of the suite has tests; the count in the matrix is what
the PHPUnit version of the platform reports.

Lighthouse 12, run locally against the first row's install on 2026-12-22
(developer mode behind Varnish, pages warm in the cache; mobile and desktop
presets, CPU slowdown 4x, three runs per page, the median) on the home page,
a category, a configurable product page and the cart with one item, with
the wallets of that install switched on (PayPal Express, and the PayPal
and Google Pay express buttons of Braintree on the product page, in the
cart and in the mini-cart): performance 100 on every desktop page and on
the configurable product page with the mobile preset, 99 on the category
page and the cart and 98 on the home page with the mobile preset (largest
contentful paint 2220 ms on the home page, 1530 to 2090 ms on the other
mobile pages, 487 to 560 ms on desktop), total blocking time 0 to 20 ms,
cumulative layout shift 0 on every run. The same pages without the Braintree
buttons, minutes earlier: the same scores except 100 on the category page
(1627 ms), total blocking time 0 to 15 ms. At `0.9.0-beta.9` the mobile
scores were 98, 100, 99 and 99 with 2230, 1523, 2197 and 1983 ms. On that
install a mobile run of a page falls in one of two groups about 700 ms
apart: the page loads without network latency, and the entry script runs
either before or after the first frame; the median of three runs moves
with the group two of them fall in (the category page here: 2108, 1524
and 2090 ms; the configurable product page: 1530, 1500 and 2189 ms). It is
a lab number on a developer machine, not a field measurement.

### Production mode

The second row is a run in production mode on Magento 2.4.9 with
Magento's JS, CSS and HTML minification on (`dev/js/minify_files`,
`dev/css/minify_files`, `dev/template/minify_html`), on 2026-12-27: the
full battery of the first row, PHPUnit, phpstan and phpcs included, with
the two optional modules and the two sample modules installed. Every step
passed with the counts of the first row, but for `pw-cart-features.mjs`
(146) and `pw-mobile-ux.mjs` (184), which ran before the last checks were
added to them, and after the correction of the two scripts that looked for
unminified file names (see above). In production mode `pw-payment-api.mjs`
runs the shopper's side of one check (a payment method without a renderer
is hidden, no diagnostic row).

The Mage-OS 4.2 install ran the same battery in production mode with the
same minification on 2026-12-27, the first production mode run on Mage-OS.
Every step passed with the counts of its developer mode run except one
check of `pw-orders-widgets-ga4.mjs` (140 of 141): the pointer move
described above, a defect of the script. That run has no row of its own in
the matrix.

The public demo ([demo.hyperionfront.dev](https://demo.hyperionfront.dev),
Magento 2.4.9, PHP 8.5, Varnish 8) runs in production mode and is the
standing production-mode install. On every other row the battery ran in
developer mode. HTML minification is supported from `0.9.0-beta.6` on, see
[Minification](./production.md#minification). The production mode run
before this one was that of `0.9.0-beta.9`, on 2026-12-06.

### Built-in page cache

The third row is the install of the first row with Varnish taken out of the
path: the web server answers the browser itself and Magento's caching
application is the built-in cache (Stores > Configuration > Advanced >
System > Full Page Cache), in developer mode. It ran in two parts.

On 2026-12-21, on the tree before the last fixes of this release, the
browser battery ran unchanged (37 steps: the suite, the accessibility,
keyboard, reflow, layout shift, critical CSS and performance gates, and
every feature script, the checkout, the Braintree sandbox payments, the
express buttons, delivery, in-store pickup and CAPTCHA among them). Every
check passed except those that assert what only the edge does (the table),
two checks of `pw-a11y.mjs` that lost their page to a network interruption
on the test machine, and three checks of `pw-persistent.mjs` and one of
`pw-keyboard.mjs` written for fixes that tree did not have yet. All of
them passed in the second part.

| Script | What differs without Varnish |
|---|---|
| `pw-megamenu.mjs` | no ESI include in the origin page, so the two menu fragments are not part of it; the menu tags are on every page; a menu change turns every cached page into a miss, not the two fragments |
| `pw-search-shield.mjs` | a category address with `gad_source`, `gbraid` and `srsltid` is stored once per value |
| `pw-fallback-pages.mjs`, `pw-cart-edit.mjs` | a page that is never stored has no `UNCACHEABLE` verdict: it says `MISS` on every request |
| `pw-mobile-ux.mjs` | nothing differs in the store: the script reads the cache tags at the origin, which has no port behind Varnish there |
| `pw-suite.mjs` | a hit of the built-in cache starts a session, so a visitor without cookies gets a session cookie on a cached category or product page (still no header state request) |

On 2026-12-22, on the release tree, those scripts and the ones the last
fixes touch ran with `HYPERION_E2E_NO_EDGE=1`
([Development](./development.md#end-to-end-suite)), all green: the suite 89
(one part of a check skipped), `pw-a11y.mjs` 447, `pw-keyboard.mjs` 301,
`pw-search-shield.mjs` 74 (one check skipped), `pw-catalogmode.mjs` 106,
`pw-megamenu.mjs` 36 (two checks skipped), `pw-fallback-pages.mjs` 104,
`pw-persistent.mjs` 72, `pw-cart-edit.mjs` 20, `pw-mobile-ux.mjs` 148,
`pw-braintree.mjs` 101, `pw-express-buttons.mjs` 108, with PHPUnit,
phpstan, phpcs and the plugin target check of the same tree. The other
steps are those of the first part: `pw-reflow.mjs` 514, `pw-ui-polish.mjs`
108, `pw-cls.mjs` 416, `pw-critical.mjs` 48, `pw-perf.mjs`,
`pw-megamenu-admin.mjs` 31, `pw-infinite-scroll.mjs` 41,
`pw-cart-features.mjs` 146, `pw-agreements.mjs` 15,
`pw-orders-widgets-ga4.mjs` 126, `pw-catalog-completeness.mjs` 83,
`pw-checkout-login.mjs` 13, `pw-sidebars.mjs` 16,
`pw-custom-attributes.mjs` 15, `pw-variant-stock.mjs` 7,
`pw-listing-state.mjs` 46, `pw-checkout-flow.mjs` 178,
`pw-checkout-resilience.mjs` 93, `pw-csp-payments.mjs` 27,
`pw-payment-api.mjs` 156, `pw-shipping-extensions.mjs` 164,
`pw-extension-points.mjs` 211, `pw-delivery.mjs` 126,
`pw-instore-pickup.mjs` 101, `pw-captcha.mjs` 127.

Lighthouse 12 on that install without Varnish, on 2026-12-22 (the same
pages, presets and three runs as above): performance 99 on the home page
and the cart and 100 on the category and the configurable product page
with the mobile preset (largest contentful paint 1521 to 2191 ms), 100 on
every desktop page (474 to 528 ms), total blocking time 0 to 12 ms,
cumulative layout shift 0 on every run.

What a store gives up without Varnish is listed under
[Running without Varnish](./varnish.md#running-without-varnish). Not run on
the built-in cache: production mode, Mage-OS, a file or database cache
backend.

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
Mage-OS 4.2 with PHP 8.4 and with PHP 8.5. Three legs are informative and
never fail the workflow: PHP 8.3 on Mage-OS 4.2, Mage-OS 3.6 on PHP 8.4,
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
- Magento 2.4.8 runs PHPUnit 10; Magento 2.4.9, Mage-OS 3.6 and Mage-OS 4
  run PHPUnit 12. Data providers carry the `#[DataProvider]` attribute only
  (annotations are gone in PHPUnit 12), and the tests avoid the APIs removed
  after PHPUnit 9 (`withConsecutive`, `at()`).
- `Magento_Theme::root.phtml` prints `$headCritical` and `$headAssets`,
  which every supported version provides.
- Symfony Mailer (every supported version) rejects `sendmail_path` helper
  scripts; configure SMTP (see [Mail](./production.md#mail)).
- Mage-OS 4.0 adds `MageOS_PasskeyAuth`, which depends on `Magento_TwoFactorAuth`:
  a development install that switches the admin 2FA off has to disable the two
  modules together (`module:disable MageOS_PasskeyAuth Magento_TwoFactorAuth`).

## Mage-OS 4 SEO module

Mage-OS 4.0 and later ship `MageOS_Seo`, which prints Open Graph tags and JSON-LD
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

- Production mode on Magento 2.4.8 and Mage-OS 3.6 (the production batteries
  ran on Magento 2.4.9 and Mage-OS 4.2).
- HTML minification (`dev/template/minify_html`) on Magento 2.4.8 and
  Mage-OS 3.6: the two production runs had it on, no other run did.
- A child theme deployed with Magento's JS minification on: the file names
  of the scaffold were checked against the exclude patterns by a unit test
  and a real build, not by a static content deploy.
- Magento's built-in full page cache in production mode, on Mage-OS, or with
  a cache backend other than Redis (the run of "Built-in page cache" was
  Magento 2.4.9 in developer mode).
- Varnish 6.0 LTS.
- Mage-OS `MageOS_ThemeOptimization`: the theme keeps the speculation
  rules prefetch and removes the view transitions opt-in and the bfcache
  handler (both written for Luma; the transition opt-in raised a page error on
  redirected navigations). Its response plugin that strips `no-store` only
  acts with the built-in page cache, not with Varnish.
- The script-driven parts of the Mage-OS 4 stock visualizer and the other
  parts of the Mage-OS 4 modules listed under
  [Known limitations](./known-limitations.md#third-party-extensions).
- A guest order placed while passkey autofill is offered in the checkout
  (the field and its request were checked, an order was not placed).
- PHP 8.2 (not in the Composer constraints).
- Adobe Commerce, B2B, Dynamic Blocks, gift cards and every other
  Commerce-only feature.
- Saving a PayPal account through Braintree (`braintree_paypal_vault`): the
  attempt of 2026-11-18 ended on the PayPal sandbox's own error page after
  the consent step. Braintree Google Pay: the button and the sheet request
  were verified against the Braintree sandbox, the payment itself was not
  made (it needs a Google account in a real browser); the same holds for its
  express button.
- Venmo (the window opens up to Venmo's sign-in, no payment), ACH Direct
  Debit (Braintree enables it for a sandbox account on request only) and the
  Braintree local payment methods other than Bancontact and EPS.
- The Braintree webhook that completes a local payment whose shopper never
  came back, and "Skip order review" of the express buttons (both need a
  store the providers can reach).
- PayPal Express redirect flow (`in_context = 0`) through to the placed
  order, and `payflow_express` against a live account (unit tested only).
- Real PayPal Express payments on the supported platforms: the sandbox
  payments were made on a platform of "Previously tested". Braintree sandbox
  payments (card, 3D Secure, stored card, PayPal, Bancontact, EPS) were made
  on Magento 2.4.9 only.
- Downloadable link download limits and shareable links.
- Fixed product tax and the swatch filter chips outside Magento 2.4.9, where
  `pw-cart-features.mjs --with-fpt` and `pw-catalog-completeness.mjs` cover
  them.
- Third-party extensions, apart from the payment extensions of Stripe, Mollie
  and Klarna with their adapters
  ([Payment adapters](./checkout.md#payment-adapters)).
