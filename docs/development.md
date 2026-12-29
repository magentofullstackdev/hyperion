# Development

How the repository is laid out, how to build and test the frontend, which
PHP checks must pass, and how a release is cut. Read
[CONTRIBUTING.md](../CONTRIBUTING.md) for the ground rules first.

## Repository layout

```
app/
  code/Magentofullstackdev/
    HyperionCore/          ESI, asset manifest, view model registry,
                           HTMX-aware plugins, header state, rate limiter, VCL
    HyperionCatalog/       listing and product page blocks, fragment endpoints, swatches
    HyperionCatalogMode/   catalog mode: purchase restriction by customer group, route guard
    HyperionCheckout/      Lit checkout block and controller, cart page, mini-cart
    HyperionCustomer/      wishlist / compare / welcome fragments, order cancellation,
                           Login as Customer
    HyperionNavigation/    header, footer, top menu (ESI fragment)
    HyperionCms/           CMS and PageBuilder renderers
    HyperionImage/         WebP / AVIF generation (queue consumer, CLI, PHPUnit tests)
    HyperionMegaMenu/      admin menu builder (groups, items, per store view values), navigation source
    HyperionSearch/        engine autocomplete fragment, relevance plugins, zero-results fallback, shield routes
    HyperionSampleData/    optional, demo stores: moves the Luma sample widgets to the theme,
                           sample content stylesheet, test products
    HyperionStorePickup/   optional: in-store pickup of MSI in the Lit checkout, pickup search limiter
    HyperionDelivery/      optional: delivery date, time slots, courier note, product page estimate
  design/frontend/Magentofullstackdev/hyperion/
                           the theme: layout and template overrides of 36 core
                           modules (plus MageOS_ThemeOptimization), committed
                           build output in web/
frontend/
  pnpm-workspace.yaml, pnpm-lock.yaml, package.json, eslint.config.js, tsconfig.base.json
  packages/shared/         @magentofullstackdev/hyperion-shared (source only)
  packages/theme-default/  @magentofullstackdev/hyperion-theme (+ the hyperion CLI)
  packages/module-checkout/  @magentofullstackdev/hyperion-checkout
docs/                      this documentation
satis.json                 Composer repository definition (path repositories of this tree)
.github/workflows/         frontend.yml, php.yml, release.yml, split.yml, e2e.yml, ci-image.yml,
                           codeql.yml, dependencies.yml
.github/e2e/               the end-to-end stack (compose.yaml, bootstrap.sh, run-scripts.sh)
.github/                   allowed_signers, ISSUE_TEMPLATE/, PULL_REQUEST_TEMPLATE.md
.github/scripts/           build-satis.sh (one path repository per release tag),
                           split-packages.sh (one repository per Composer package),
                           check-plugin-targets.php (every plugin method has a target),
                           dependency-report.sh (the dependencies that have a newer version)
```

Every module sequences on `Magentofullstackdev_HyperionCore` in
`etc/module.xml`; Composer names are `magentofullstackdev/module-hyperion-<domain>`
and the theme is `magentofullstackdev/theme-hyperion`. The theme requires
the ten runtime modules with `self.version`; the suite's eleventh module
(`HyperionSampleData`) and the two optional delivery modules
(`HyperionStorePickup`, `HyperionDelivery`, listed under `suggest` in the
theme's `composer.json`) are installed on their own.

## Frontend workspace

Node.js 22 and pnpm (the version is pinned in `frontend/package.json`,
`packageManager`; Corepack or `npm i -g pnpm` installs it). npm cannot
install the workspace: the packages depend on each other with the
`workspace:^` protocol.

```bash
cd frontend
pnpm install --frozen-lockfile
pnpm -r build        # shared (no-op), then theme, then checkout
pnpm -r test         # Vitest (happy-dom for the theme, jsdom for the checkout)
pnpm -r typecheck    # tsc --noEmit in every package
pnpm -r lint         # ESLint 10 flat config (typescript-eslint 8) in frontend/eslint.config.js
pnpm lint:a11y       # static accessibility gate of templates and components (build/a11y-static.mjs)
```

Per package: `pnpm --filter @magentofullstackdev/hyperion-theme build`,
`... dev` (Vite dev server on port 5173 for the theme, 5175 for the
checkout). A single test file: `npx vitest run path/to/file.test.ts` from
the package directory. Tests live in `__tests__/` folders next to the code;
a new component gets a test in `src/js/components/__tests__/`.

The dev servers listen on localhost only. Do not start them with `--host` and
do not publish their port through a tunnel or a container on a shared network:
a dev server can read files and run code with your rights.

Dependency advisories: `pnpm audit --prod` (the graph a child theme installs:
Tailwind, PostCSS, the Hyperion packages) must report nothing, and the full
`pnpm audit` nothing critical or high; what is left in build and test tools
(the Vitest runner, the dev server) is evaluated at every release and noted
in the changelog, it never reaches a shipped asset. The pins live in
`pnpm.overrides` of `frontend/package.json`; the `hyperion create`
scaffold writes those a child theme's dependency graph needs into a new
child theme.

Where the builds write:

| Package | Output |
|---|---|
| `theme-default` | `app/design/frontend/Magentofullstackdev/hyperion/web/assets/*` (hashed), `web/manifest.json`, `web/css/email.css` + `email-inline.css` (unhashed, for transactional emails) |
| `module-checkout` | `app/code/Magentofullstackdev/HyperionCheckout/view/frontend/web/assets/*` and `.vite/manifest.json` |

The theme build has one script input, `src/js/entry.js`. Every component and
page library is a dynamic `import()` in one of the entry's loader maps
(`EAGER`, `ON_PRESENCE`, `ON_INTENT`), so a new component needs its class
module, its registration module and a line in a map, or it never loads
([Child themes](./child-themes.md#adding-a-lit-component)). Rollup gives each
loaded module its own chunk, except the modules listed by path in
`CHUNK_GROUPS` of `vite.config.ts` (`header`, `lists`, `express`,
`product-bar`), which share one chunk per group; the manifest keeps each
grouped source path as a key of its group's file. The icon sprite is built
from `src/icons/*.svg` (manifest key `icons`). HTMX is copied as a standalone UMD asset and patched into
the manifest under the key `htmx`. The checkout build first runs
`scripts/sync-i18n.mjs`, then Vite with `base: './'`. Never put a hand-made
file under the theme's `web/`: the build empties that directory on every
run; anything that must ship there is emitted by the build.

In a Magento install, after a build:

```bash
bin/magento cache:flush
bin/magento setup:static-content:deploy -f
```

If `pub/static` still holds symlinks to the previous hashed assets, remove
them first: `find pub/static -xtype l -delete`.

## End-to-end suite

The Playwright scripts live in `frontend/e2e/` and run against any
Hyperion storefront with the Luma sample data (the Luma sample customer
and the `HyperionSampleData` products). They use the
workspace's `@playwright/test`; install its browser once:

```bash
cd frontend
pnpm exec playwright install chromium
pnpm e2e https://your-store.example            # the suite, guest + customer journeys
pnpm e2e -- https://your-store.example --shots /tmp/shots --skip-order
pnpm e2e:check https://your-store.example/     # one page: status, htmx, defined elements, errors
pnpm e2e:perf https://your-store.example       # TTFB / LCP / CLS / request counts
```

The scripts name the sample data pages with the stock `.html` suffix and
resolve the store's real category / product URL suffix once at start (a
probe of `/women/tops-women`, `e2e/lib/url-suffix.mjs`), so a store whose
`catalog/seo/*_url_suffix` is empty works unchanged; `HYPERION_URL_SUFFIX`
(the empty string allowed) skips the probe.

The scripts read the cache verdict (`X-Magento-Cache-Debug`): run them
against a store in developer mode, or from an address of the VCL's `debug`
ACL ([Varnish](./varnish.md#the-vcl)).

A store without Varnish, on Magento's built-in page cache
([Running without Varnish](./varnish.md#running-without-varnish)), is told
with `HYPERION_E2E_NO_EDGE=1` in the environment of a run, or with
`--no-edge` on the command line of a script that asserts what the edge does
(`pw-suite.mjs`, `pw-megamenu.mjs`, `pw-search-shield.mjs`,
`pw-fallback-pages.mjs`, `pw-cart-edit.mjs`, `pw-mobile-ux.mjs`, and every
script built on `e2e/lib/harness.mjs`). `e2e/lib/edge-mode.mjs` lists what changes: the
checks of the ESI includes, of the marketing parameters and of the session
cookie on a cached page are one SKIP line each, a menu change is expected to reach every page instead of the two
fragments, a page that is never stored is recognized by two misses in a
row, and the origin is read on the web server's own port. The built-in
cache prints its verdict in developer mode only.

`pw-suite.mjs`, `pw-check.mjs`, `pw-perf.mjs`, `pw-cls.mjs`,
`pw-ui-polish.mjs`, `pw-critical.mjs`, `pw-a11y.mjs`, `pw-keyboard.mjs`,
`pw-reflow.mjs` and `pw-snapshot.mjs`
need only the URL and change no setting on the store (`pw-snapshot.mjs` also
takes an output directory, and its signed in pass empties the sample
customer's cart, wish list and compare list; the suite places
orders, subscribes one `suite.news.<timestamp>@example.com` address to the
newsletter per run and adds products to carts; `pw-cls.mjs` registers one
customer per run for its checkout part unless `--customer=` names one, and
`pw-cls.mjs`, `pw-a11y.mjs`, `pw-keyboard.mjs` and `pw-reflow.mjs` leave guest
carts behind, and the accessibility and keyboard scripts place orders unless
`--skip-order` is given; `pw-cls.mjs`, `pw-ui-polish.mjs`, `pw-a11y.mjs`,
`pw-keyboard.mjs` and `pw-reflow.mjs` take the install directory as an
optional second argument for the parts that switch a setting or apply a
fixture, put back as found, and skip those parts without it). Every
other script takes `<baseUrl> <slotDir>` (the Magento install directory,
with its `.env` and docker compose files) and changes store configuration or
creates fixtures for the run, restoring everything at the end. Those scripts
assume a Docker install: `<slotDir>` holds the `compose.yaml`, the services
are named `php-fpm`, `db` and `varnish`, the Magento root inside `php-fpm` is
`/var/www/html` and its user is `www-data`; they run `docker compose
--project-directory <slotDir> exec` for `bin/magento`, SQL and `varnishadm`,
and `docker compose cp` for the fixture scripts of `frontend/e2e/fixtures/`.
Every script prints one PASS / FAIL line per check, an `N / M passed` line
and a JSON summary, and exits 1 on a failure, a page error or an HTTP 5xx.
The number of checks of each script on the last full run is in
[Compatibility](./compatibility.md#tested-matrix).

A script that changes configuration takes a snapshot first and restores
exactly what it found, through `e2e/lib/config-snapshot.mjs`: a setting has
three stored states (no row, a row holding SQL NULL, a row with a value),
which reading the effective value cannot tell apart, and writing a value
back with `config:set` would leave a row where there was none. Use the same
helper in a new script; never restore to a fixed default. Scripts that do
not run on `e2e/lib/harness.mjs` use `e2e/lib/run-config.mjs`: `set` takes
the snapshot on the first change of a setting, `restore` / `restoreAll` put
the settings back, and `onAbort(label, undo)` registers the undo of anything
else the run creates (a fixture, a file, a customer). An interrupted run
(SIGINT, SIGTERM, SIGHUP) runs the registered undo steps in reverse order
(a failing one does not skip the others), restores every setting, flushes
the caches and exits 130.

| Script | Arguments | What it checks | Changes on the store (restored) | reCAPTCHA relaxation |
|---|---|---|---|---|
| `pw-suite.mjs` | `<baseUrl> [--shots dir] [--skip-order]` | the guest and customer journeys: every page type, add to cart for every product type, compare, wishlist, cart, a guest order (address edited before the order) and a customer order, the success page offer and the delegated registration, the newsletter form, account and order pages; in the checkout: a guest address entry typed key by key takes at most three web API calls, an HTML 503 on the shipping save shows the translated message in its section with a control that sends the save again, a double click places one order | places orders, one newsletter subscriber | yes |
| `pw-check.mjs` | `<url> [screenshot.png]` | one page: status, htmx, defined elements, errors | none | no |
| `pw-perf.mjs` | `<baseUrl> [[role=]path ...] [--assert] [--json <file>] [--manifest <path>]` | TTFB, LCP, CLS, requests, third parties; with a flag also a cold first load per page (document bytes, inline SVG count, script requests and bytes) and, with `--manifest` (the theme `web/manifest.json`), the gzip size of the entry and its static imports; `--assert` fails on the limits below | none | no |
| `pw-snapshot.mjs` | `<baseUrl> <outDir> [--only=<page,...>] [--viewports=<WxH,...>] [--customer=<email>:<password>] [--order-id=<id>] [--allow-host=<host,...>]`, or `--compare <dirA> <dirB> [--max-diff 0] [--diff-dir <dir>]` | deterministic full page and fold screenshots of a fixed list of pages and states (listings, product types, cart, customer pages, the 404, the open mini-cart, navigation drawer, filter drawer, mega menu panel and quick add dialog) on four viewports; `--compare` pairs two captures by name and fails on a pair that differs by more than `--max-diff` pixels (crops of the differences in the diff directory). For a change that must not alter the rendering | none; the signed in pass empties the customer's cart, wish list and compare list | for the signed in pages |
| `pw-cls.mjs` | `<baseUrl> [<slotDir>] [--only=<parts>] [--viewport=desktop\|phone] [--dump=<file>] [--customer=<email>:<password>] [--coupon=<code>:<product path>]` | CLS 0 on the key page types under a slow network and CPU, desktop and phone (cart and checkout: a WARN line above 0, a failure above 0.01 or 2 px); skeleton parity; motion knob; view transitions; the cart coupon form (part `coupon`: closed, open with an applied coupon after a reload, still open after a successful Cancel, open after a refused code, and the Apply button keeps its width while its request runs; `--coupon=` names a valid code and the product its rule applies to, default the sample data coupon `H20` on `/affirm-water-bottle.html`); the interactions, the tiles, the quick add dialog, the product image transition, the drawers on a phone, sideways overflow and, with `<slotDir>`, the Load previous prepend; the order list labels opening and closing (part `tooltips`, the sample customer); a page painted while its HTML still arrives (part `arriving`: the document is cut inside the header and inside the quantity stepper of the cart, and what is there already sits at its final place); with `<slotDir>`, the cookie notice appearing on nine page types and going after each button (part `consent`); the checkout as a flow (see below); with `<slotDir>`, the placeholders of the delivery kits (part `checkout-kits`, needs `HyperionDelivery`) and the delivery mode control and pickup panel of the skeleton (part `checkout-pickup`, needs `HyperionStorePickup` and core's pickup modules); the Braintree express buttons in their four placements (part `braintree`, needs `PayPal_Braintree` in sandbox mode) | none with the URL only; with `<slotDir>`: `hyperion/catalog/infinite_scroll` (part `prepend`), `hyperion/catalog/tile_hide_rating_mobile` (part `tiles`), `hyperion_delivery/date/*`, `slots/*` and `note/*` (part `checkout-kits`), `carriers/instore/active`, `carriers/instore/search_radius`, `hyperion_checkout/store_pickup/*` and `cataloginventory/source_selection_distance_based/provider` (part `checkout-pickup`, which also applies `fixtures/instore-pickup-fixture.php`: it rebinds the stock of the default website, so no other script may run meanwhile, and is always removed at the end) `web/cookie/cookie_restriction` (part `consent`) and the Braintree and express button settings (part `braintree`), put back as found; registers one customer unless `--customer=` is given | no |
| `pw-ui-polish.mjs` | `<baseUrl> [<slotDir>]` | header footprint, drawer scroll lock, toasts, category landings; request synchronization: a double click on Add to Cart adds one unit (product page and tile), the button shows its busy text without changing size and keeps the focus, rapid taps on the mini-cart stepper end at the right quantity with one or two requests; the cart on a phone: the sticky bar with the order total and the checkout link, its footprint, its place in the flow and the state it shares with the summary card; product tile images: none is stretched from a file narrower than the tile (five viewport and pixel ratio pairs on the category grid, the list mode, the search grid and the home page widgets); browsing lists: the storefront records a recent search and a viewed product and an ordinary page keeps both lists, the signed-out page removes the recent searches and the recently viewed and compared products. Only with `<slotDir>`, the store settings part: wish list, newsletter and contact off (no wish list link or icon, no subscribe form, no contact link, guest and the sample customer; the header keeps its footprint with the wish list off), `maxlength` of the header search fields from the search settings (the minimum stays 2), the logo size settings (the ratio at the drawn 40 px height, header and footer), the layered navigation counts switched off, one visible "Out of stock" on a product taken out of stock | none with the URL only (guest carts); with `<slotDir>`: `wishlist/general/active`, `newsletter/general/active`, `contact/contact/enabled`, `catalog/search/*_query_length`, `design/header/logo_*` and a logo image copied into `pub/media/logo/`, `catalog/layered_navigation/display_product_count`, `fixtures/stock-zero-fixture.php` (all undone, also when the run is interrupted) | with `<slotDir>` |
| `pw-critical.mjs` | `<baseUrl>` | the critical sheet of each page type paints the fold like the full stylesheet (pixel comparison), the non blocking stylesheet applies, the mini-cart adopts it, the untyped pages keep the synchronous link | none | no |
| `pw-a11y.mjs` | `<baseUrl> [<slotDir>] [--only=<parts>] [--store=<code>] [--baseline=<file>] [--coupon=<code>:<product path>] [--skip-order] [--dump=<file>] [--shots=<dir>]` | axe-core at a desktop and a phone size on the page types, the open states, the cart, the checkout, the account and every store view, plus forced colors, reduced motion and target size passes (see below); parts `tooltips` (the order list labels open, label contrast, the forced colors border) and, with `<slotDir>`, `consent` (the cookie notice on three page types at both sizes and in forced colors, equal weight of its two buttons, a scan after each button) and `braintree` (the express buttons, every Braintree row of the checkout opened, the forms of Stored Payment Methods): fails on a violation of any WCAG 2.2 Level A or AA rule, whatever its impact; best practices are listed | none (guest carts; the customer parts put a product into the wish list and the compare list and take it out; one order of the sample customer unless `--skip-order`); part `consent`: `web/cookie/cookie_restriction`, part `braintree`: the Braintree and express button settings, put back as found | for the customer parts |
| `pw-keyboard.mjs` | `<baseUrl> [<slotDir>] [--guest] [--skip-order] [--only=<parts>] [--coupon=<code>:<product path>] [--dump=<file>]` | the purchase path and the account with the keyboard only, guest and customer, desktop and phone: skip link, Tab walks (visible focus, no trap, target size), drawers and dialogs (focus in, kept, Escape gives it back), the announcement after Add to Cart, the focus after a filter, a refused required option, every cart action, scroll regions, the wish list, and both checkouts (see below); parts `tooltips` (the View, Reorder and Cancel labels of the order lists: Tab, Escape, hover, names) and, with `<slotDir>`, `consent` (the notice takes no focus, both buttons in Tab order, the focus after Decline and Allow Cookies, the cookies after a reload); part `recaptcha-note` (needs `<slotDir>` and reCAPTCHA v3 keys: the two links of the attribution under the footer newsletter form show the focus on the dark band) | none (guest carts; what the customer parts add is taken out; one guest and one customer order unless `--skip-order`; part `tooltips` places one check / money order order only when no listed order can be canceled and the cart is empty); part `consent`: `web/cookie/cookie_restriction`, put back as found; part `recaptcha-note`: `recaptcha_frontend/type_for/newsletter`, put back as found | for the customer parts |
| `pw-reflow.mjs` | `<baseUrl> [<slotDir>] [--only=<modes>] [--dump=<file>]` | no sideways scrolling of the page and no clipped text or control at 320 px, at 200% zoom, on a phone held sideways and with the WCAG text spacing values, on the storefront and account pages and the open drawers; the order list between 768 and 1300 px (see below); modes `tooltips` (the order list labels inside the viewport and the list at 320 px, right to left, German) and, with `<slotDir>`, `consent` (the notice in the five layouts, its buttons 44 px high at 320 px) | none (one guest cart); mode `consent`: `web/cookie/cookie_restriction`, put back as found | for the customer pages |
| `pw-mobile-ux.mjs` | `<baseUrl> <slotDir> [--only <block,...>] [--who guest\|customer\|both] [--shots <dir>]` | the storefront on a phone (390 x 844 with touch, and 320 x 640), blocks `filter-drawer`, `sticky-atc`, `quick-add`, `tile-height`, `back-restore`, `header`, `sign-out`: the filter drawer (focus, inert page, two filters, chips, address, Escape, the rail without the component at 1440 px), the product page add bar, the quick add fragment and dialog, equal tile heights with the rating row hidden and shown, Back from a product restores the tile and Load previous keeps the products in view, the header autohide (phones, and a desktop page at 1366 px with its open menus and the two settings) and the cart's checkout bar, and Sign Out on a phone, in the navigation drawer (with the name of the customer; none for a guest, after a sign-out or in a cached page) and in the menu of the account pages; guest and customer | `hyperion/catalog/infinite_scroll`, `catalog/frontend/swatches_per_product`, `hyperion/catalog/tile_hide_rating_mobile`, `hyperion/design/header_autohide`, `hyperion/design/header_autohide_desktop`; the customer pass leaves its products in the cart | for the customer pass |
| `pw-agreements.mjs` | `<baseUrl> <slotDir>` | checkout agreements, guest and customer order | one agreement, `checkout/options/enable_agreements` | yes |
| `pw-checkout-login.mjs` | `<baseUrl> <slotDir>` | inline checkout login: one availability request for an email typed key by key, the notice with the "Sign in" control, the password form on a click, quote merge, the typed address back after the sign-in | `checkout/options/enable_guest_checkout_login` | yes |
| `pw-catalogmode.mjs` | `<baseUrl> <slotDir>` | catalog mode (every guarded route, the addresses a gateway calls, the REST and GraphQL setting, an order with it on) and the listing Add to Cart setting | `hyperion_catalog_mode/*`, `hyperion/catalog/add_to_cart_from_listing`, `recaptcha_frontend/type_for/place_order` (put back as found) | handles it itself |
| `pw-persistent.mjs` | `<baseUrl> <slotDir> [--only remembered,cached,checkout,notyou,signedin,payments,express,braintree,guest,cartoff,inline] [--shots dir]` | Persistent Shopping Cart: Remember Me on the sign-in pages and in the checkout, the greeting and "Not you?", no data of the customer in a cached page, in the checkout, in the guest gift message or in a PayPal Express payment, the review page of PayPal Express (part `express`, which writes a payer id on the customer's cart and removes it) and of a Braintree wallet (part `braintree`), a guest order of a remembered visitor, the customer who signs in again, a plain guest | `persistent/options/*`, `checkout/options/enable_guest_checkout_login`, `checkout/options/guest_checkout`, the Braintree settings (part `braintree`); a customer of its own, deleted at the end | yes |
| `pw-cart-features.mjs` | `<baseUrl> <slotDir> [--with-fpt] [--with-custom-total] [--keep-recaptcha] [--only=<part,...>]` | estimator, Move to Wishlist, VAT field (one on the register form), gift message, shipping policy, FPT lines, the coupon form and its reCAPTCHA; cart money: estimator rates in a non-base display currency equal the Shipping totals row and the newly selected rate is the one marked, a carrier error rate is text and a forged post of it is refused, unit price and row total follow the cart tax display, a decimal quantity survives an update of another line; quantities post by themselves (one request for a burst, the focus stays on the line); the minimum order amount (checkout links disabled with the reason, opened by a quantity change, a direct visit to the checkout comes back with a notice); a refused coupon keeps the form open; a virtual cart has no estimator; a grouped child links to its parent; item options as label / value pairs; a customer's default address rates load when the estimate panel opens; "After Adding a Product Redirect to Shopping Cart" on (part `redirect to cart`, with "Add to Cart from Listing Page" on): an add from a tile and from a product page lands on the cart page with the success message, guest and customer, and with the setting back as found the add shows the toast; the shipping summary (part `shipping summary`, guest and customer): no free shipping line with the store defaults; with a threshold the line of the cart and of the mini-cart (the sentence, the `progress` value, the reached state after a quantity change without a reload, its box and the rows under it unmoved by the swap, the amount left converted into another display currency at an unchanged share), the Free Shipping carrier's minimum order amount when no threshold is set, the mini-cart teaser without and with a method, the note line before an estimate, "Shipping from" and "Order Total (shipping not included)" after it, the Shipping row once a method is applied (not beside `pw-shipping-extensions.mjs`, whose sample carrier changes the cheapest rate); the estimator answers 429 above its budget (last check: the budget stays spent for the window). `--with-fpt`: the FPT demo must be in place (`fixtures/weee-demo.php`, then a price reindex); the script turns `tax/weee/*` on for the run and also checks the price box of the product page and of a listing in the four FPT display modes. `--with-custom-total`: installs a module with an unknown quote total (`fixtures/custom-total-fixture.php`, enabled and COMPILED, removed and compiled again at the end: the storefront answers errors meanwhile) and checks that the cart and the checkout summary list the same row. `--keep-recaptcha`: leaves the `coupon_code` reCAPTCHA setting as found. `--only=`: runs the named parts (`guest`, `quantity`, `minimum order`, `lines`, `multi-currency`, `error rate`, `tax display`, `decimal quantity`, `customer`, `custom total`, `fpt display`, `fpt variants`, `toast action`, `redirect to cart`, `shipping summary`, `rate limit`) | VAT visibility, shipping policy, coupon reCAPTCHA, carrier and tax display settings, the minimum order amount (the shortest possible window), `checkout/cart/redirect_to_cart` and `hyperion/catalog/add_to_cart_from_listing`, `hyperion/cart/free_shipping_bar`, `free_shipping_threshold`, `free_shipping_basis`, `show_shipping_estimate_row` and `estimate_autoselect_cheapest`, `carriers/freeshipping/active` and `free_shipping_subtotal`, `tax/weee/*` with `--with-fpt`; `fixtures/tax-display-fixture.php`, `fixtures/decimal-qty-fixture.php`, a customer of the run (`fixtures/customer-fixture.php`, deleted at the end) | yes |
| `pw-orders-widgets-ga4.mjs` | `<baseUrl> <slotDir> [--only=journeys,container,consent,policy,redirect,map]` | every Google host and the test tagging origin answered by the script itself; `journeys`: the GA4 data layer events (guest and customer, the loader timing), history widgets, sidebars; bank transfer instructions under the selected method and on the customer and guest order views; a guest purchase order (Place Order closed without the number, the number stored on the order); the check payee; `container`: the Tag Manager mode and its policy header; `consent`: the three consent modes, Decline and Allow Cookies; `policy`: with the container on and the storefront policy enforced, on the home, category, product, cart and checkout pages nothing reaches Google before the idle path of an untouched page, no policy violation is reported and the container script carries the nonce of a page that has one, and nothing reaches Google before the cookie notice is answered; `redirect`: `add_to_cart` on the cart page with "After Adding a Product Redirect to Shopping Cart" on; `map`: no price in the product events of a MAP product | bank transfer, purchase order, `payment/checkmo/payable_to`, `google/gtag/*`, `hyperion/gtm/*`, `web/cookie/cookie_restriction`, `csp/mode/storefront/report_only` for `policy`, `checkout/cart/redirect_to_cart`, `hyperion/catalog/add_to_cart_from_listing`, CMS page (`fixtures/sprint3-fixtures.php`), MAP on `MH01` for `map` (`fixtures/sprint1-fixtures.php`, two reindexes); registers one customer; everything put back, also when the run is interrupted | yes (`customer_login`, `customer_create`) |
| `pw-fallback-pages.mjs` | `<baseUrl> <slotDir> [--with-fpt]` | drawers' keyboard model, print pages, tracking popup, Orders and Returns widget, popular search terms, Email a Friend, the billing agreement pages and their link (with Magento_Paypal), the guest invoice / shipment / refund tabs, the footer service links, the demo store notice (styled bar, no layout shift), the newsletter form with Google's reCAPTCHA script blocked (one post, a message on the landing page; skipped without a key pair), no sideways scroll at phone widths; the checkout failure page (served to the session of the order, order number, one link to the cart and one to the store); a stored Braintree PayPal account on Stored Payment Methods and its Delete (skipped without the Braintree module); with the tax display of order items on "both", the item rows of the order view, the invoice page and the print pages (customer and guest) show both amounts, each labeled; the invoice comment on the customer and guest invoice pages; RSS (the category page links its feed and the feed answers XML, the order view links the order status feed, `/rss/` lists the feeds); the compare page prints through its Print This Page button, which is hidden in print; the dashboard's recently viewed block renders nothing with an empty history and lists a viewed product. `--with-fpt`: places the order with the FPT demo (`fixtures/weee-demo.php`, applied for the run and removed when the run applied it) and checks the FPT line of its order row | invoice, shipment, credit memo of a fresh order with a visible invoice comment, CMS page (`fixtures/sprint4-fixtures.php`), `tax/sales_display/price`, `rss/config/active`, `rss/catalog/category`, `rss/order/status`, `tax/weee/enable` and `tax/weee/display_sales` with `--with-fpt`, a customer of the run (`fixtures/customer-fixture.php`), a stored token row (`fixtures/vault-token-fixture.php`), `sendfriend/email/*`, `design/head/demonotice`, `recaptcha_frontend/type_for/newsletter` when the form is not protected | yes |
| `pw-catalog-completeness.mjs` | `<baseUrl> <slotDir>` | Open Graph (one set of tags whoever emits them: the theme, or a platform SEO module with its JSON-LD Product), stock notices, video, MAP, bundle total, review breakdown, grid / list, limiter, swatch filter chips; bundle prices under an including-tax catalog display; the label of the second amount when both tax displays are on; the variant price in the number format of a decimal-comma store view | MAP on `MH01`, a video on `24-MB01`, stock config (`fixtures/sprint1-fixtures.php`), `fixtures/tax-display-fixture.php` | yes |
| `pw-search-shield.mjs` | `<baseUrl> <slotDir>` | autocomplete layout and caches, relevance tuning, zero results, suggest freshness, Varnish query sorting, marketing parameters (one cache object, never counted by the limiter), filter guard, the search engine outage (the listing fragments and the suggest answer a degraded response no cache keeps; skipped without an `opensearch` service), rate limiter with junk toolbar values counted (last: the budget stays spent); the search popularity request (a results page served from the page cache counts its term once through the browser's request, not again inside the dedupe window, nothing from an automated browser without the test attribute, 422 for a bad form key, a GET refused (422 without a valid form key, 404 with one), 429 above the budget) | `hyperion_search/*`, `hyperion/catalog/*`, `hyperion/security/*` (`search_log_limit` included), `catalog/search/max_count_cacheable_search_terms`; fixture products (`fixtures/search-freshness-fixture.php`, `HYP-FRESH-HYPERIONPOPULARITYCHECK` and its `search_query` rows, removed before and after); stops and restarts the `opensearch` service | no |
| `pw-sidebars.mjs` | `<baseUrl> <slotDir> [shotsDir]` | wishlist and compare rails on every page layout; Recently Ordered: in the account sidebar of a customer with orders, with a POST form and at most five items, adding the ticked item to the cart; never for a guest, never on a category page | a category's `page_layout`, wishlist config, the cart line it adds (removed at the end) | yes |
| `pw-custom-attributes.mjs` | `<baseUrl> <slotDir> [--shots dir]` | custom customer and address attributes on the account forms, as a new customer: the registration form renders the customer fields with their labels and rules (no address attribute there), an empty required field blocks the submit in the browser, the registration saves the values, the account edit form shows them after a reload and saves a change, a new address saves its attribute and the address form shows it after a reload; no page error, HTTP 5xx or Content Security Policy violation | three customer attributes and one address attribute (`fixtures/custom-attributes-fixture.php`, removed at the end), a customer of the run (deleted), `recaptcha_frontend/type_for/customer_create` and `customer_edit` cleared for the run. While the required attribute exists every new customer needs it: never run it next to another script that registers customers | clears the registration and account edit types itself |
| `pw-mageos4.mjs` | `<baseUrl> <slotDir> [--only seo,faq,feed,stock,rma,passkeys] [--shots dir]` | the optional Mage-OS 4 modules on the theme; ends with "skipped: not Mage-OS 4" (exit code 0) without `MageOS_Seo`. `MageOS_Seo` head output (one `og:title`, one product node of JSON-LD), the `MageOS_Faq` widget (`<details>` rows, keyboard, `FAQPage` JSON-LD), shopping feed variant links (fragment and query form: swatches, hidden inputs, price), the stock visualizer panel (level as a word, per source rows, no script), returns as a customer and as a guest (order link, items, a refused and an uploaded attachment, the stored request, comment, history), passkeys through a virtual authenticator of the browser (prompt, add, rename, sign-in by autofill and by the button, checkout field, delete); an axe scan and zero RequireJS markup on every page it opens. The passkey part is skipped while `MageOS_PasskeyAuth` is disabled | the modules' switches (`rma/general/enabled`, `customer/passkey/*`, `cataloginventory/stock_visualizer/*`), the sign-in reCAPTCHA type, a customer, a FAQ group with its CMS page, two shipped orders (`e2e/fixtures/mageos4-fixture.php`; the orders stay) | no (clears the sign-in type itself) |
| `pw-megamenu.mjs` | `<baseUrl> <slotDir> [shotsDir]` | storefront mega menu: fallback, panel grid, badges, store override, cache tags, hover and accordion; the two menu fragments (desktop and drawer as ESI includes, the drawer fragment and its tags, another device refused, the drawer assembled at the edge and inline without ESI), no menu tags on a page under ESI, the live category name of an item without a title, the purge scope (a save of a product of the menu and a builder move turn the two fragments MISS and no cached page, a product outside the menu nothing), as a guest and as roni_cost | one group and a CMS block (`fixtures/megamenu-fixture.php`); for the run only the store view name of one category, saves of `24-MB01` and `24-WG03` with no value change, a sign in of roni_cost | no |
| `pw-megamenu-admin.mjs` | `<baseUrl> <slotDir> [shotsDir]` | admin builder: group form, import (timed, items with an empty title, a second import creates nothing), inspector, badge, drag and drop, store view title override; an item added in a store view is saved once as an item of that store view, the single "Use Default Value" box of the target and a target override, a customer group restriction set and cleared; no Content Security Policy violation and no inline handler on the builder pages; the storefront fragments confirm each | a temporary admin user and a group | no |
| `pw-delivery.mjs` | `<baseUrl> <slotDir> [--only=options,estimate,rates]` | `options`: the delivery date, time slot and courier note kits of the checkout (off, on as a guest and as roni_cost, required, refused REST saves, a method outside the date's rows, a note with markup refused at the field), the request on the order, `GET /V1/orders/:id`, the success page, the admin and storefront order views and the print page; `estimate`: the product page estimate under a controlled clock in a time zone other than the store's (countdown, cutoff, weekend, holiday, cache HIT, no layout shift); `rates`: table rates in the three shipping tax displays, carrier error rows, a coupon across a rate bracket, in the checkout and the cart estimator | `hyperion_delivery/*` and the shipping and tax settings it needs; `fixtures/delivery-fixture.php`, `fixtures/shipping-rates-fixture.php`, a temporary admin user; places orders (a guest and roni_cost) that stay | yes, for the customer part (`customer_login`) |
| `pw-instore-pickup.mjs` | `<baseUrl> <slotDir> [--only=<part,...>]` | in-store pickup: off and unavailable (no control, no chunk), a guest pickup order end to end (search, availability, billing, order with its location, the pickup card on the success, order and print pages), back to delivery (blocked wallets and express buttons return), a reload in pickup mode without requests or layout shift, a US location, a location withdrawn before the order, roni_cost, the admin "Notify Order is Ready for Pickup" email | `fixtures/instore-pickup-fixture.php` (two pickup sources and a stock bound to the default website for the run: run it alone; its removal rebuilds the stock, price and search indexes, because a shipment on the pickup stock can drop a shipped product from the last two, see [Known limitations](./known-limitations.md#delivery-and-in-store-pickup)), the carrier and module settings; places orders that stay; the `admin` part reads admin credentials from the install's `.env` and needs MailHog | yes, for the `customer` part (`customer_login`) |
| `pw-infinite-scroll.mjs` | `<baseUrl> <slotDir> [shotsDir]` | pager / Load more / automatic modes, append fragment, category override, search results | `hyperion/catalog/infinite_scroll`, a category's `hyperion_infinite_scroll` (`fixtures/infinite-scroll-fixture.php`) | yes |
| `pw-listing-state.mjs` | `<baseUrl> <slotDir> [shotsDir] [--with-customer]` | a listing keeps its layered filters through sort, direction, grid / list, page size, the pager, Back and Forward, Load more and the automatic loading, on a category and on the search results; two quick filter clicks end in one consistent state; a page number far past the end answers 200; the first, last and jump links of the pager; the layered navigation of the "Empty" page layout; the toolbar values remembered by "Remember Category Pagination" in the fragments and the vary cookie; a tile setting reaches the next cold page with only the page cache cleaned. Guest; `--with-customer` repeats the remembered values for the sample customer | `hyperion/catalog/infinite_scroll` and its cap, `catalog/frontend/remember_pagination`, `design/pagination/pagination_frame` and `pagination_frame_skip`, `hyperion/catalog/tile_hide_rating_mobile`, a category's page layout | with `--with-customer` |
| `pw-cart-edit.mjs` | `<baseUrl> <slotDir>` | cart line Edit: `checkout/cart/configure` with the line's options and qty preselected, Update Cart replaces the line (configurable and bundle) | none (guest cart) | no |
| `pw-variant-stock.mjs` | `<baseUrl> <slotDir>` | per variant "Only N left" of a configurable within the stock threshold | a child's qty and `cataloginventory/options/stock_threshold_qty` (`fixtures/variant-stock-fixture.php`) | no |
| `pw-checkout-resilience.mjs` | `<baseUrl> <slotDir> [--shots <dir>] [--who guest\|customer] [--only <name,...>]` | what the checkout does when a request fails or loses its answer, each as a guest and as a customer the script registers: `offline` (the connection drops around a shipping method change), `unavailable` (an HTML 503 on the shipping save), `rate-limit` (a 429 with `Retry-After` on the estimate), `timeout` (the estimate gets no answer; the page clock is moved past the client's limit), `session` (401 on the customer cart routes, then a real sign-in; customer only), `unconfirmed` (the order request and the cart read both fail), `payment-load` (the script of the payment section does not arrive: the message, "Try again" and Place Order), `refused` (the store refuses the order with a sentence: the message above the sections comes into view), `one-order` (double click, Enter, a street edited right before the press), `not-placed`, `placed` (the answer to the order is lost), `other-tab` (the order is placed in a second tab). In every scenario no raw transport error, HTTP status, "No such entity" phrase or HTML source may show. Every failure is injected in the browser (request routing, the offline switch, the page clock) | none on the server; places ten orders and registers one customer; reads order addresses with the read-only `fixtures/order-address-fixture.php`. The store must offer two shipping methods and Check / Money order | yes (login and registration) |
| `pw-checkout-flow.mjs` | `<baseUrl> <slotDir> [--only F3,F5] [--shots dir] [--with-recaptcha] [--with-braintree]` | the journeys through the checkout besides the plain order: F1 virtual and downloadable quotes; F2 coupons (invalid code, a 100 percent code selects `free`, removal, a free order; `--with-recaptcha` switches the `coupon_code` reCAPTCHA on and expects the token header); F3 reload in the middle of the flow, guest and customer (typed data back, Place Order usable with no REST request before it, one background rate refresh after it, a saved address that is not the default kept; prints the time from first contentful paint to a usable Place Order); F4 billing address different from shipping, Back from the success page lands on the cart; F5 a customer without saved addresses, "Add New Address" with and without "Save in address book"; F6 a cart price rule on the payment method; F7 country switch (required state, postcode warning, free text region, optional postcode); F8 shipping method change, no rate for an address, a coupon that makes shipping free; F10 a 390 px viewport (the total at load and beside Place Order, the summary bar opens); F11 a display currency other than the base currency; F12 an item that sells out between load and order, the minimum order amount at load and after a coupon; F13 no Content Security Policy violation while each gateway row is selected; with `--with-braintree` the `card` part of `pw-braintree.mjs` runs afterwards and counts in the exit code | Bank Transfer for F6, the minimum order amount for F12, the coupon reCAPTCHA with `--with-recaptcha` (put back as found, also when the run is interrupted); `fixtures/checkout-flow-fixture.php`, `fixtures/payment-rule-fixture.php`, `fixtures/stock-zero-fixture.php`; customers with a unique email per run and the orders they place stay | yes |
| `pw-braintree.mjs` | `<baseUrl> <slotDir> [--only card,declined,threeds,vault,lpm,account,us] [--shots dir]` | Braintree payments against the sandbox of the store, with the gateway's public test cards: `card` (guest and customer), `declined`, `threeds` (frictionless, challenge answered, refused, canceled), `vault` (a card stored at an order, then an order with it), `lpm` (local payment methods: paid, canceled, failed, window closed, the return page), `account` (add a card with and without 3D Secure, delete it, the PayPal form), `us` (Venmo up to its sign-in, ACH Direct Debit; only with merchant country US and base currency USD). A method the sandbox account does not have prints SKIP | the settings of each part, put back as found; a customer it registers and removes; the orders stay. SKIP and exit code 0 without `PayPal_Braintree` in sandbox mode | yes |
| `pw-express-buttons.mjs` | `<baseUrl> <slotDir> [--only html,placements,product,cancel,review,approve] [--shots dir]` | the Braintree PayPal and Google Pay buttons on the product page, in the cart, in the mini-cart and above the checkout: reserved heights, no token in the HTML, no payment request before the page is used, a first Add to Cart beside the token request, missing options, the cart after a product press and a closed window (it keeps what it held, with its subtotal), one width and one left edge above the checkout, the open mini-cart drawer over the buttons of the product page; both review pages as a guest, as a customer and without JavaScript, with the gateway's test nonces; with a PayPal sandbox buyer (`PAYPAL_SANDBOX_BUYER_EMAIL`, `PAYPAL_SANDBOX_BUYER_PASSWORD`, from the environment or the `.env` of the install) an approved payment per placement | the settings of the buttons, an agreement, put back as found; a customer it registers and removes; the orders stay. SKIP without `PayPal_Braintree`, its GraphQL module or sandbox mode | yes |
| `pw-csp-payments.mjs` | `<baseUrl> <slotDir> [--only express,checkout,account,return] [--shots dir]` | every page that loads a payment provider under an enforced Content Security Policy: the express placements, each gateway row of the checkout, the forms of Stored Payment Methods, the return page of the local payment methods | `csp/mode/storefront/report_only` and the Braintree settings, put back as found; a customer it registers and removes. SKIP without `PayPal_Braintree` in sandbox mode | yes |
| `pw-captcha.mjs` | `<baseUrl> <slotDir> [--with-braintree] [--only <phase,...>] [--v3-threshold <score>] [--shots dir]`, or `<baseUrl> <slotDir> --restore` | the image CAPTCHA (sign-in after failed attempts and always, coupon, Place Order) and reCAPTCHA v2 invisible, v2 checkbox and v3 for Place Order, the coupon and the inline login, guest and customer; Google's script blocked and retried; `--with-braintree` adds card orders with the Braintree reCAPTCHA form. Google's service must be reachable (a leg that depends on it prints SKIP otherwise) | sets Google's public test keys and every CAPTCHA setting for the run and restores what it found, also after an interrupted run with `--restore` | sets its own keys |
| `pw-payment-api.mjs` | `<baseUrl> <slotDir> [--only card,currency,...] [--shots dir]` | the payment renderer contract and the express slots with the sample payment module: a hosted card element (base totals in the nonce, a fake 3D Secure challenge, a stored card), the redirect and form types, a lost answer of the order request and a step after the order that does not finish, a fatal payment error, a message queued for the checkout page, the description, logo and per-code title of a payment row, the script of the payment section refused and asked for again, the express button, hidden methods and their diagnostic rows; guest and customer | needs `install-dev-modules.mjs` first; switches the sample methods on for the run | the customer parts log in |
| `pw-shipping-extensions.mjs` | `<baseUrl> <slotDir> [--only guest,customer,load-failure,kit-guest,kit-customer,kit-hostile,kit-map] [--shots dir]` | the shipping extension contract with the sample locker carrier: the module's own picker under the `locker` rate (beside the kit method, so kit support stays additive), the held save and the gate, the address override, the summary, a reload, a load failure; the first-party pickup-points kit under the `locker_kit` rate: only the kit's own chunk loads, its search, a point name made of markup shown as text, the unavailable point, the request with the point's address and the typed name and telephone, the separate billing address, a reload without an endpoint request, another rate clearing the point, the order; a point name made of markup sent as plain text in the address and stored that way on the order; the map adapter loaded only on "Show map", marker selection, no button without an adapter | needs `install-dev-modules.mjs` first; switches the sample module, its carrier, the kit method and the map adapter on for the run and restores them as found; removes any line it added to the sample customer's cart and did not order; never beside `pw-cart-features.mjs` (the sample carrier changes the cheapest rate) | the customer parts log in |
| `pw-extension-points.mjs` | `<baseUrl> <slotDir> [--only markers,account,footprint,checkout-api,checkout-error,consumers,off] [--shots dir]` | the storefront containers and both Core events with the sample markers, the generic checkout API (slot, gate, request filter, address field), the order comment and the newsletter opt-in, and that a disabled sample adds nothing | needs `install-dev-modules.mjs` first; switches the sample markers and the two first-party fields on for the run | the customer parts log in |

The reference VCL has a test suite of its own that needs no store:
`sh tests/run.sh` in `HyperionCore/etc/varnish/` on a machine with
`varnishd` and `varnishtest` ([Varnish and caching](./varnish.md)).

The three extension scripts need the development modules of
`dev/modules/` on the install: `node e2e/install-dev-modules.mjs <slotDir>`
copies them into `app/code/`, enables them and compiles; `--remove` takes
them out again. Every feature of those modules is off by default, and the
scripts switch on what they test and restore it
([Extending Hyperion](./extensions.md#testing-and-the-sample-modules)).

The fixture scripts in `frontend/e2e/fixtures/` are plain PHP that
bootstraps Magento from `/var/www/html`; each file header documents its
`apply` / `remove` arguments, and every check removes what it applied.
`tax-display-fixture.php` switches the catalog, cart and shipping tax display
to "including tax" for a destination an existing tax rule covers (nothing is
created in the tax tables) and `--remove` puts every `tax/*` row back as it
was, deleting the rows that did not exist; `decimal-qty-fixture.php <sku>`
makes the quantity of one simple product decimal and puts the previous flag
back.

The fixtures of the checkout and cart scripts:

| Fixture | Arguments (after the Magento root) | What it does |
|---|---|---|
| `checkout-flow-fixture.php` | `--apply` / `--remove`; `customer <email> <password> <0 or 2>` | three cart price rules with one coupon each (`HYPFLOW100` 100 percent with shipping, `HYPFLOW60` 60 percent, `HYPFLOWSHIP` free shipping); a customer with no saved address or with two (a default one in Michigan and a second one in Alaska). Customers are not removed: their orders keep pointing at them |
| `payment-rule-fixture.php` | `--apply` / `--remove` | a cart price rule of 5 percent whose condition is the payment method Bank Transfer; it only acts while that method is offered, which the calling script switches on and puts back |
| `stock-zero-fixture.php` | `--apply [sku]` / `--remove [sku]` | takes one simple product out of stock through the stock registry and puts it back (default `24-UG07`, which no other script buys); the values found are kept in `var/tmp` until `--remove` |
| `custom-total-fixture.php` | `--apply` / `--remove` | writes the module `HyperionTest_CustomTotal` into `app/code` of the install (a quote total `hyperion_test_fee`, 2.50 in the base currency), enables it and runs `setup:upgrade` and `setup:di:compile`; `--remove` undoes it and compiles again. The storefront answers errors while the compilation runs: never on a store that serves visitors |
| `customer-fixture.php` | `<email> <password> --apply` / `<email> --remove` | a confirmed customer with one default address (United States, Michigan), no welcome email; `--remove` deletes the customer |
| `vault-token-fixture.php` | `<customer email> --apply` / `--remove` | one stored PayPal account of the Braintree gateway in `vault_payment_token` for that customer (nothing is sent to a gateway: the row only renders); reports when the Braintree module is not enabled |
| `order-address-fixture.php` | `<increment id>` | read only: prints the shipping address of an order as one JSON line |
| `custom-attributes-fixture.php` | `--apply` / `--remove` | three user-defined customer attributes (a text, a select with two options, a required text) and one text attribute of the customer address, visible and assigned to the storefront and admin forms; an attribute that exists is left as it is; `--remove` deletes the four with their values. Flush the cache after each call |
| `weee-demo.php` | none / `--remove` | the Fixed Product Tax attribute `hyperion_fpt` with 5.00 on `24-MB01`. It writes no configuration: the script that uses it turns `tax/weee/*` on for its run and puts every row back (on a store checked by hand, set Sales > Tax > Fixed Product Taxes in the admin). Reindex prices and flush afterwards |

The customer login of the headless browser scores too low for reCAPTCHA v3,
so every check marked "yes" above needs the login form relaxed for the run
(only `pw-catalogmode.mjs` does it itself). Before the run:

```bash
bin/magento config:set recaptcha_frontend/type_for/customer_login ''
bin/magento config:set recaptcha_frontend/type_recaptcha_v3/score_threshold 0.1
bin/magento cache:flush
```

and afterwards restore the two values (`recaptcha_v3` and `0.5` on a stock
install, or whatever `bin/magento config:show` printed before).
`pw-checkout-resilience.mjs` and `pw-cls.mjs` also register a customer
through the storefront form, so on a store that protects it
(`recaptcha_frontend/type_for/customer_create`) the lowered score threshold
is what lets the headless browser through. Never leave a
store relaxed. `PW_HOST_RESOLVER="MAP store.example 10.0.0.4"` resolves a
host that is not in `/etc/hosts`. `pnpm lint:e2e` lints the scripts.

### Layout shifts and motion

`node e2e/pw-cls.mjs <baseUrl>` loads nine page types under a slow network
and a slowed CPU, desktop and phone, and fails on any layout shift (the
Layout Instability API, sources printed); it also checks that the skeletons
of the swatches and of the gallery thumbnails measure exactly what the
components render, and that the motion knob and the view transitions are in
place. The interactions follow, each measured with the same observer: the
phone add bar, the Add to Cart states and the toast, the confirm dialog, the
search panel, the filter drawer, the toolbar row; equal tile rows with and
without reviews and the estimate of the deferred tiles; the quick add dialog
from a real tile (phone sheet and desktop card); the tile to product image
transition (none under reduced motion); the drawers on a phone (closed panels
take no box, no sideways scrolling, also right to left); the text labels of
the order actions opening and closing (`tooltips`, signed in as the sample
customer); and, with the install directory as second argument, the Load
previous prepend of a listing and the cookie notice appearing on the nine
page types and going after each button (`consent`, the cookie restriction
mode switched on for the part). Run it after touching a listing template, a
component that renders after its chunk arrives, or the page layouts.

The checkout joins as a flow, not as a page: every step of a guest order
(load, an invalid then a valid email, the country, the address, the shipping
method, a reload) must leave the layout where it was; the server rendered
skeleton of the checkout must put the contact card, the shipping card and
the summary exactly where the application renders them (the entry script
blocked against the mounted page); and a customer run repeats both with a
hydrated quote. The target is 0 everywhere; only the cart and the checkout
have a tolerance, because the system font of the machine decides text heights
there: above a shift of 0.01 or a box that differs by more than 2 px the check
fails, between 0 and that it passes with a `WARN` line, which names something
to fix. With the install directory two more checkout parts run, each
as a guest and as a customer, desktop and phone: `checkout-kits` (with
`HyperionDelivery` enabled) switches the courier note and the delivery date
on in turn, as a select of days, with time slots and as a date field, and
checks that the server skeleton prints a placeholder per kit that keeps the
box of the kits until they mount and that the summary line of a held date
sits where the skeleton reserved it; `checkout-pickup` (with
`HyperionStorePickup` and core's pickup modules enabled) applies
`fixtures/instore-pickup-fixture.php`, which rebinds the stock of the
default website (no other script may run meanwhile; the part always removes
it at its end, also after a failure or an interruption), and checks that a
quote that ships while pickup is offered and a quote collected in store load
and reload without a shift, with the delivery mode control and the pickup
panel where the skeleton prints them. Options are written `--name=value`:

- `--only=<parts>`: comma separated, from `pages`, `skeletons`, `motion`,
  `coupon`, `interactions`, `tiles`, `quick-add`, `transition`, `drawers`,
  `overflow`, `prepend`, `checkout-flow`, `checkout-parity`,
  `checkout-customer`, `checkout-kits`, `checkout-pickup`, `tooltips`,
  `consent` (default: all);
- `--viewport=desktop|phone`: limits the checkout parts to one viewport;
- `--dump=<file>`: writes every checkout measurement (layout shift entries
  with their sources, every rectangle of the skeleton and of the
  application) to a JSON file, which is what you tune the skeleton from;
- `--customer=<email>:<password>`: an existing customer WITHOUT saved
  addresses for the customer run; by default the script registers a new one.

Run the checkout parts after touching `checkout.phtml`,
`ViewModel\CheckoutSkeleton`, a checkout component or its stylesheet.

### Critical CSS per page type

The home and CMS pages, the category and search results pages and the
product page paint their fold from an inline critical sheet and load the
theme stylesheet without blocking; every other page inlines the small tokens
sheet (`src/css/source/critical.css`) and links the stylesheet synchronously,
as before. The sheets live in `frontend/packages/theme-default/src/css/critical/`:
`cms.css`, `category.css` and `product.css` import the structural partials the
fold of that page type uses and run a second Tailwind pass (`@config` with
`tailwind.<type>.ts`) whose `content` is the list of templates, layout files
and PHP renderers that print the markup above the fold (`tailwind.ts`, lists
`FOLD_COMMON`, `FOLD_CMS`, `FOLD_CATEGORY`, `FOLD_PRODUCT`). The list, not a
rendered page, is the extraction: the build is the same on every machine and
the sheet covers every store that renders those templates. Vite emits them as
`critical-<type>.<hash>.css`; `HyperionCore\Block\AssetManifest::getCriticalCss($type)`
reads them and `head/scripts.phtml` inlines the one named by the layout
argument `critical_css_type` of the `hyperion.head.scripts` block (the theme
sets it in `cms_index_index.xml`, `cms_page_view.xml`,
`catalog_category_view.xml`, `catalogsearch_result_index.xml` and
`catalog_product_view.xml`). Two reductions apply to every typed sheet
(`criticalConfig()` in `tailwind.ts`): the class candidates of interaction
variants (hover, focus, active, an htmx request in flight) are dropped before
Tailwind reads a fold file, and the content typography keeps only the core
a fold uses (`_prose-core.css`, plus `_prose-tables.css` for CMS pages).
Partials that only matter after an interaction (`_component-states.css`,
`_motion-patterns.css`, `_topmenu-open.css`, `_lightbox.css`,
`_forced-colors.css`, ...) are not imported by the typed sheets. Sizes: about
11 KB gzip for product, 13 KB for cms, 15 KB for category (the full
stylesheet is about 25 KB), on top of every HTML response of the type; the
first paint no longer waits for the stylesheet request. The guard tests
`src/css/critical/__tests__/critical-sheets.test.js` and `fold-lists.test.js`
run with `pnpm -r test`.

Three companions keep the page stable in that mode: the stylesheet link
carries `media="print"` and an inline script right after it flips it to `all`
on load (a `<noscript>` link covers browsers without scripting); the entry
module fetches the component chunks only once the stylesheet applies
(`src/js/lib/theme-stylesheet.js`), so they do not share the connection with
the images of the fold; and `RenderBlockingMarkerPlugin` adds
`<link rel="expect" href="#hyperion-footer" blocking="render">` to the head,
so the browser does not paint a document that is still streaming in. The
link is in the head of every storefront page, the ones with the synchronous
stylesheet link included: a first paint between two parts of the header
moves the centered menu when the rest arrives.

`node e2e/pw-critical.mjs <baseUrl>` is the gate: it loads every typed page
(home, a CMS page, the 404 page, a category, the search results, a product)
with the stylesheet request aborted and again normally, desktop and phone,
and compares the viewport screenshots pixel by pixel (budget 0.1% of the
pixels); it also checks the link contract and that the untyped pages keep the
synchronous link. Something missing from a template list shows up there as a
difference; add the file to the list, never a rule by hand. To cover another
page type: a list in `tailwind.ts`, a `tailwind.<type>.ts`, a `<type>.css`
with the partials the fold needs, the input in `vite.config.ts`, the layout
argument on the handle, a page in `pw-critical.mjs`. `pw-cls.mjs` stays the
layout shift gate.

### Accessibility

Four gates cover what a machine can check. None of them replaces a pass with
a screen reader. What they prove together with the manual review, and what
is known not to be met, is in [Accessibility](./accessibility.md).

`pnpm lint:a11y` (`frontend/build/a11y-static.mjs`, also part of `pnpm lint`
at the workspace root) needs no store. It reads the theme templates and
layout, the storefront templates of the modules, the PHP classes that print
storefront markup, the components and the checkout sources, and fails on
the markup patterns that are known to fail
WCAG 2.2 Level AA in this code base: a field whose boundary uses the divider
color instead of `border-field`, primary or info text on its own tint, a
live region that an out of band swap replaces, a password field without its
`autocomplete` token, a control filled with the primary color whose focus
ring has no gap, a positive `tabindex`, an image without `alt`, a frame
without `title`, an accessible name written as a literal word (also in part,
or set from a script), a hidden part of a name that starts with a space or
is glued to the visible word (HTML minification drops a space there), a link
whose whole text is a generic phrase such as "Learn more" that does not name
its target, a link that opens a new tab without saying so (rule
`new-tab-notice`: a visually hidden "(opens in a new tab)" in the link, or
the same words in its `aria-label`; the three links of the checkout listed in
`NEW_TAB_EXEMPTIONS` are left out, and the summary counts them). A file the
reader cannot parse fails the gate. The header of the file lists
every rule and the comment that exempts a name which is the same in every
language (`a11y-literal: <reason>`); `--json <file>` writes the hits.

`node e2e/pw-a11y.mjs <baseUrl>` injects [axe-core](https://github.com/dequelabs/axe-core)
(the `axe-core` devDependency of the workspace) and runs every rule that
carries a WCAG 2.0, 2.1 or 2.2 Level A or AA tag, at 1366 x 900 and at
390 x 844. A violation of such a rule fails the run whatever its impact;
best practice rules are listed as warnings; a page error fails the page.
Open shadow roots are scanned, a frame of another origin is listed as not
scanned. The parts (`--only=` takes a comma separated list):

- `pages`: home, a category landing, a listing, a filtered listing, search
  results, one product of each type, compare, sign in, registration,
  forgotten password, contact, the empty cart, a CMS page, the 404 page and
  the PageBuilder kitchen sink page when the store has it.
- `states`: the search suggestions, the account menu, the store and currency
  switchers, a menu panel, the navigation drawer, the quick add dialog (focus
  inside, Escape returns it to the link), a filter applied from the sidebar
  and from the filter drawer, a refused sign in.
- `no-reviews`: a listing of a store view without reviews (`--store=<code>`,
  by default the first one the switcher offers).
- `customer-lists`: the wish list and the compare page of the sample
  customer.
- `cart`: the toast after Add to Cart, the open mini-cart, the cart with an
  item, the coupon form open, after a refused code and with a code applied
  (`--coupon=<code>:<product path>`, by default the sample data coupon), the
  remove confirmation.
- `checkout`: as it loads, with both address forms open after a press on
  Place Order with nothing filled in (every error message showing), and with
  the coupon form in its three states. There a duplicate id or a second main
  landmark fails the run.
- `customer`: the dashboard, the address book, the address form, the orders
  and one order of the sample customer; then the checkout with the saved
  address, one order and the success page. `--skip-order` scans that
  checkout and stops before the payment method; the order is placed only
  when the customer's cart was empty before the run, and a line the run
  added is removed again.
- `store-views`: home, a listing, a product and the checkout of every other
  store view.
- `forced-colors`: axe again in forced colors, plus what axe cannot judge
  (distinct swatch colors, a visible edge on primary buttons, a visible focus
  outline; `--shots=<dir>` keeps the screenshots).
- `reduced-motion`: the drawers and the quick add dialog are in place 50 ms
  after they open.
- `targets`: no control of a listing, a product page, the cart and the open
  mini-cart is under 24 x 24 CSS px without 24 px of spacing, on a phone.
- `tooltips`: the text labels of the order actions on the dashboard and the
  order list of the sample customer, at both sizes and in forced colors: axe
  with a label open, the contrast of the label's text (4.5:1) and of its
  background against the row (3:1), and a visible border in forced colors.
- `consent` (needs the install directory as second argument, one SKIP line
  without it; the cookie restriction mode is switched on for the part and
  put back as found): the cookie notice on the home page, a category and a
  product page in a fresh session, at both sizes and in forced colors: a
  named region exposed once, Decline and Allow Cookies with the same visual
  weight, an edge at rest and a visible focus outline on both buttons, and
  no notice on the next load after either button.

`--baseline=<file>` takes a JSON list of known violations (rule, page, node
target; the format is in `e2e/lib/a11y-axe.mjs`): they are printed as known
and do not fail the run, and an entry that no longer occurs is reported.
Without it nothing is forgiven. `--dump=<file>` writes every violation with
its nodes (selector, HTML, failure summary) and its scan to a JSON file.

`node e2e/pw-keyboard.mjs <baseUrl>` walks the purchase path and the account
with the keyboard only, as a guest and as the sample customer, at the same
two sizes. Every step presses real keys and asserts where the focus is
afterwards (followed through open shadow roots) and that it shows. Parts:
`skip-link`, `walk` (Tab walks: each stop has a focus indicator that can be
seen, 3:1 against what it touches on both sides and not cut by an ancestor
that clips, is not covered by the page, is a 24 x 24 px target, and the walk comes back to its
start), `drawers` (a modal one takes the focus, keeps it on Tab and
Shift+Tab, and Escape gives it back to the trigger), `add-to-cart` (the
polite announcement region holds the message once and the focus stays on the
button), `filters` (from 768 px the filters come before the product list,
behind a link that skips them; the focus lands on the chip of the chosen
filter),
`custom-option` (a required option left empty sends no request and takes the
focus), `cart` (every action, a discount code applied and canceled
included, leaves the focus on a named control and the status line states
the result once; `--coupon=<code>:<product path>` names the code, by default
the sample data coupon), `scroll-regions`, `wishlist`,
`checkout` (a guest and a customer order, each with an address error
corrected on the way, a refused discount code and, when the store offers the
sign in prompt, a refused sign in), `tooltips` (the View, Reorder and Cancel
labels of the order lists: Tab shows a label, Escape hides it and leaves the
focus, a hover shows it; Cancel needs an order that can still be canceled,
else the part places one check / money order order on an empty cart, never
with `--skip-order`) and `consent` (with the install directory as second
argument: the cookie notice takes no focus, Tab reaches its two buttons, and
Decline and Allow Cookies leave the focus on a named element and store their
cookie). `--skip-order` stops both orders on the
Place Order button, `--guest` leaves the customer sessions out. The customer
order is placed only when the customer's cart was empty, and never saves its
test address into the customer's address book.

`node e2e/pw-reflow.mjs <baseUrl>` loads the storefront and account pages in
five layouts (`--only=` takes `320`, `200%`, `landscape`, `spacing`,
`spacing-phone`, `states`, `order-list`, `tooltips`, `consent`): 320 x 640 CSS px, a 1280 px window
zoomed to 200%, a phone held sideways, and the WCAG text spacing values on a
desktop and on a phone. Two checks each: the page does not scroll sideways
(a data table or a carousel may scroll inside its own region) and no text
and no control of the main content is cut off by a box with hidden overflow
(a line clamp or an ellipsis is a deliberate truncation). The text spacing
values also reach the open shadow roots, and the cart and the checkout are
judged only once they show a product line and a mounted checkout. `states` opens the navigation drawer, the mini-cart,
the search sheet and the filter drawer at 320 px; `order-list` checks that
the View and Reorder links of the order list stay inside the list between
768 and 1300 px; `tooltips` checks that the labels of the order actions
open inside the viewport and the list at 320 px, right to left and on a
German store view when the switcher offers one, and at 1280 and 1366 px;
`consent` (with the install directory as second argument) checks the cookie
notice in the five layouts: no sideways scrolling, no button cut off, and
at 320 px buttons at least 44 px high and 8 px apart.

The three scripts take the Magento install directory as an optional second
argument (`<baseUrl> [<slotDir>]`): their `consent` part switches the cookie
restriction mode on for the run and puts it back as found, and is one SKIP
line without it (`pw-keyboard.mjs` also reads `sales/cancellation/enabled`
with it for `tooltips`, never writes it). The customer parts of the three scripts sign the sample customer in, so an
install with reCAPTCHA keys needs the customer sign in form relaxed for the
run. Run `pw-a11y.mjs` after touching the header, the footer, a form
template or a component that wraps light DOM content; `pw-keyboard.mjs`
after touching a drawer, a dialog, a form that htmx swaps or the checkout;
`pw-reflow.mjs` after a layout or typography change.

The keyboard and touch model of the desktop menu (root link, toggle button,
Arrow Down, Escape, Tab out) is described in
[How the storefront behaves](./storefront.md#header-navigation-and-cart)
and as a markup contract in [Child themes](./child-themes.md#markup-contracts-the-parent-javascript-relies-on).

### Performance budgets

`node e2e/pw-perf.mjs <baseUrl> --assert --manifest ../app/design/frontend/Magentofullstackdev/hyperion/web/manifest.json`
loads the home page, a category, the search results, a product page and the
empty cart in a fresh browser context (cold HTTP cache) and exits 1 when a
page goes over its limit:

| Measure | Limit |
|---|---|
| Script requests of a cold first load, third parties included | home 10, category 14, product 18, cart 8 |
| Document size, uncompressed | category and search 350,000 B, product 260,000 B (home recorded only) |
| Entry chunk plus the chunks it imports statically, gzip level 9 per file (only with `--manifest`) | 18,819 B |

The sample pages need 7, 11, 14 and 5 script requests with analytics,
reCAPTCHA and the express buttons off; the margin is for those. Other pages
are written `role=/path` (`category=/gear/bags.html`, roles `home`,
`category`, `search`, `product`, `cart`); `--json <file>` writes the result.
Run it after adding a component, a loader line or a chunk group member, and
after a change that adds markup to every tile.

With `PW_PERF_PROBES=load,interactions,checkout` (one or more of the three, or
`all`) the script measures those parts instead, on the sample catalog and a
phone profile: the load cost of three pages and the latency of the
interactions of the storefront, both with the CPU slowed down four times, and
the requests of each step of the guest checkout. It has no limits: it fails
only when an interaction could not be measured.

### Load scripts

`frontend/e2e/load/` holds two [k6](https://grafana.com/docs/k6/) scripts, for
the listing fragments and for the header state request. They are run by hand
against a store of your own, never by a workflow; the
[README](../frontend/e2e/load/README.md) of the directory has the limits they
enforce and how to run them.

### Lighthouse

`node e2e/lighthouse.mjs <baseUrl>` (from `frontend/`, settings in
`frontend/lighthouserc.cjs`) runs Lighthouse CI on the home page, a category
(`/gear/bags.html`), a product (`/joust-duffle-bag.html`) and the cart with
one product (added by a Playwright prelude, its cookies sent with the cart
runs): mobile, CPU 4x, three runs per page, then a table of the medians, the
assertions and the reports in `LHCI_OUTPUT_DIR`. The assertions only warn:
they become errors once the CI runner's own medians are known. Reference on
the end-to-end stack (`.github/e2e/`, developer mode, Mage-OS 4.2 with the
Luma sample data), medians of five executions:

| Page | Performance | Accessibility | Best practices | SEO | CLS | TBT | LCP | Script bytes | Stylesheet bytes |
|---|---|---|---|---|---|---|---|---|---|
| home | 0.98 | 1 | 1 | 0.92 | 0 | 24 ms | 2,349 ms | 65,326 | 29,302 |
| category | 1 | 1 | 1 | 0.90 | 0 | 15 ms | 1,424 ms | 72,764 | 29,302 |
| product | 1 | 1 | 1 | 1 | 0 | 25 ms | 1,816 ms | 81,085 | 29,302 |
| cart | 1 | 1 | 1 | 0.91 | 0 | 34 ms | 1,766 ms | 69,358 | 29,302 |

No third party request on any of them. `PW_HOST_RESOLVER` works as for the
other scripts, `CHROME_PATH` defaults to Playwright's Chromium.

### Checkout time to first byte in production mode

The checkout page is never cached, so its server time is what every shopper
waits for. To profile it:

1. Switch the install to production mode (`bin/magento deploy:mode:set
   production`, static content deployed) with the caches enabled, and put a
   product in a cart so `/checkout/` renders the application.
2. Load the page five times with that session and note the time to first
   byte of each load (`curl -s -o /dev/null -w '%{time_starttransfer}\n' -b
   'PHPSESSID=<the session of the cart>' <baseUrl>/checkout/`, or the
   Network panel of the browser that holds the cart). Without a cart the
   URL only answers the redirect to the cart page. Drop the first load: it
   warms the caches.
3. Time the config providers: `checkoutConfig` is built by every
   `ConfigProviderInterface` registered on
   `Magento\Checkout\Model\CompositeConfigProvider` (core's, Hyperion's and
   those of payment modules). Wrap each provider's `getConfig()` with a
   timer in a throwaway module or a profiler (Xdebug profile, Blackfire, or
   Magento's `MAGE_PROFILER`) and sort by time; a provider that asks a
   gateway or a carrier during the render is the usual cost.
4. Compare with the same five loads in developer mode only to rule out a
   measurement error: developer mode numbers say nothing about production.
5. Switch the mode back and redeploy.

## Committed build assets

The build outputs listed above are committed on purpose: the code ships as
Composer packages and merchants never run Node. Rules:

- Rebuild before you commit a frontend change; the assets are part of the
  change. The `Frontend` workflow rebuilds and fails when
  `app/**/web/assets`, `app/**/web/manifest.json`, `app/**/.vite/manifest.json`,
  `app/**/web/css`, `app/**/web/THIRD_PARTY_LICENSES.txt` or
  `app/**/web/custom-elements.json` differ from the sources. The same holds
  for what the build writes outside `app/`: `docs/components.md`,
  `docs/tokens.md`, `frontend/packages/shared/tokens.json` and
  `frontend/packages/theme-default/src/js/lib/contract.json` (the template
  attributes and fold lists `hyperion doctor` compares with).
- `THIRD_PARTY_LICENSES.txt` (theme `web/`, checkout `view/frontend/web/`) is
  written by the build too (`frontend/build/third-party-licenses.ts`,
  rollup-plugin-license): the full license text of every bundled library, for
  Composer consumers who never see the npm packages. A dependency without a
  license text or outside the allow list of that file fails the build.
- Never `.gitignore` or delete them. `emptyOutDir: true` removes old hashes
  on each build, so a rebuild never leaves stale files behind.

## PHP quality gate

The tools come with Magento's `require-dev`; run them from a Magento root
that has Hyperion installed (path repository with `symlink: true` for live
edits, see CONTRIBUTING.md):

```bash
vendor/bin/phpcs --standard=Magento2 --extensions=php,phtml -n path/to/hyperion/app
vendor/bin/phpstan analyse --level=5 path/to/hyperion/app/code/Magentofullstackdev
for t in path/to/hyperion/app/code/Magentofullstackdev/*/Test; do
  vendor/bin/phpunit --no-extensions --do-not-cache-result -c dev/tests/unit/phpunit.xml.dist "$t"
done
```

Every module (the eleven of the suite and the two optional delivery modules) has a `Test/` directory; the loop picks up
a new one without a change here or in CI. `--no-extensions` matters: core's
`phpunit.xml.dist` bootstraps the Allure extension with a config path that
is relative to the working directory, so from the Magento root every test
passes and the runner still exits 1. Never judge a QA command by its last
output line: check its exit code (`set -o pipefail` in scripts).

Required state: phpstan level 5 with no errors, phpcs with zero errors
(warnings remain), every `catch` block logs. Run
`vendor/bin/phpstan clear-result-cache` after `setup:di:compile`; phpstan
needs the generated factories, so compile first. Unit tests must run on
PHPUnit 10 (Magento 2.4.8) and 12 (Magento 2.4.9, Mage-OS 3.6 and 4.x):

- A data provider is a `public static` method named by the
  `#[\PHPUnit\Framework\Attributes\DataProvider('name')]` attribute, and by
  nothing else: no `@dataProvider` annotation (PHPUnit 12 ignores doc
  comment metadata).
- No `withConsecutive`, no `at()`.
- A double that only answers is `createStub()`; a double that verifies calls
  is `createMock()`, and then every test that uses it configures an
  expectation. `--display-all-issues` must print nothing.

**Plugin targets.** A plugin method whose subject has no such public method
compiles, passes phpstan and never runs. After `setup:di:compile`:

```bash
php path/to/hyperion/.github/scripts/check-plugin-targets.php <magento-root> path/to/hyperion
```

The script reads `etc/di.xml` and `etc/*/di.xml` of every module of the
repository (it autoloads the repository's classes, not the installed copy),
and for every public `before` / `after` / `around` method of a declared
plugin requires a public, non-static, non-final method of that name on the
target. It prints one line per miss and exits 1; a target that belongs to a
package of the module's Composer `suggest` and is not installed only raises
a warning. CI runs it on every leg.

Conventions the gate does not catch: templates escape with the
engine-provided `$escaper`, never `$block->escape*()`; inline `<script>`
tags carry an explicit `type`; theme layout files `referenceBlock` core
blocks instead of re-declaring them; every storefront page stays at zero
`x-magento-init` / `data-mage-init` occurrences; every source file starts
with the `SPDX-License-Identifier: MIT` header; no em dash or en dash
anywhere.

htmx conventions: it runs with `historyCacheSize: 0` and
`refreshOnHistoryMiss: true` (`HyperionCore\ViewModel\HtmxConfig`), so Back
and Forward across a pushed URL (listing changes, account navigation) are
full document requests for the public URL (the listing puts the tile
position back from `sessionStorage`, `hyperion_listing_return`); never listen
for `htmx:historyRestore`. An Add to Cart
form carries `hx-sync="this:drop"`, no `hx-disabled-elt` and no
`hx-indicator`, and its button the `data-hyperion-atc` markup described in
[Child themes](./child-themes.md#markup-contracts-the-parent-javascript-relies-on).
Listing controls share one request queue through `hx-sync` on the grid root
and on the layered navigation; listing URLs come from
`HyperionCatalog\ViewModel\Listing`, never from a concatenated query string.
The build output must keep the file name shape the minification excludes
match: a hashed file directly under `assets/`, named `name.<hash>` or
`name-<hash>` with an eight character hash
([Minification](./production.md#minification)).

## CI workflows

`.github/workflows/frontend.yml` (push to `main`, pull requests, and called
by the release workflow): two legs, the Node version of `frontend/.nvmrc`
(check name `Build, typecheck, lint, test`) and Node 24 (`Build, typecheck,
lint, test (Node 24)`). Each runs `pnpm install --frozen-lockfile`,
`pnpm -r typecheck`, `pnpm -r lint`, `pnpm lint:e2e`, `pnpm lint:examples`,
`pnpm lint:a11y`, `pnpm -r test`,
`pnpm test:build` (the `node:test` suites of the scripts in `frontend/build/`)
and `pnpm -r build`. Then:

- the committed-assets check, on the `.nvmrc` leg only (`git status
  --porcelain` over `app/**/web/assets/*`, `app/**/web/css/*`, the two
  manifests, the two `BUILD_INFO.json`, `app/**/web/THIRD_PARTY_LICENSES.txt`
  and the generated references (see [Committed build assets](#committed-build-assets));
  the trailing `/*` is what makes a git pathspec match the files of a
  directory). `BUILD_INFO.json` records the Node major and minor version of
  the build, so build the committed assets with the version of `.nvmrc`;
- `node build/api-surface.mjs --check`: the public surface extracted from the
  sources must still hold every entry of `docs/api-surface.json`
  ([API stability](./api-stability.md)). A removed or changed entry fails; a
  change made on purpose is recorded with `node build/api-surface.mjs --write`
  and committed with the change that causes it, with its CHANGELOG line;
- `pnpm size:check`: the gzip size (level 9) of the theme entry chunk, the
  theme stylesheet, the checkout entry and its stylesheet must stay within 5
  percent of `frontend/build/size-budget.json`. A deliberate growth is
  recorded with `node build/size-check.mjs --update` and committed with the
  change that causes it;
- the checkout boot set budget and the checkout `pack:check`;
- `pnpm pack` of every package and `node build/check-tarballs.mjs`: every
  file of a tarball comes from its package's `files`, `LICENSE` and
  `README.md` are there, no test, test runner configuration, sandbox fixture
  or development stylesheet ships;
- `node build/consumer-smoke.mjs <tarballs>`: installs those tarballs outside
  the workspace, scaffolds a child theme and a payment extension with the
  packed CLI, tests and builds both, bundles every exported subpath and runs
  `hyperion doctor --json` on the result;
- `pnpm audit --prod`, and `pnpm audit --audit-level high` over the build and
  test dependencies too, on the `.nvmrc` leg: reported as warnings, never
  blocking.

A second job, `actionlint and shellcheck`, lints every workflow (actionlint
also runs shellcheck on each `run` block) and the shell scripts of
`.github/scripts/`, `.github/e2e/` and the VCL test runner.

`.github/workflows/php.yml` (push to `main`, pull requests, and a nightly
schedule at 03:17 UTC): creates a Mage-OS project from `repo.mage-os.org`
(no authentication keys needed), installs Hyperion from the checkout through
path repositories with `symlink: false` (like a Packagist install), runs
`setup:install` against MariaDB 12.3 and OpenSearch 3 service containers and
`setup:di:compile`, then the plugin target check, phpcs (errors only),
phpstan level 5 and PHPUnit for every module that has a `Test/` directory.
The legs:

| Leg (check name) | Mage-OS | PHP | Blocking |
|---|---|---|---|
| `gate / Mage-OS 4 / PHP 8.4` | 4.2 | 8.4 | yes |
| `gate / Mage-OS 4 / PHP 8.5` | 4.2 | 8.5 | yes |
| `php-8.3 / Mage-OS 4 / PHP 8.3` | 4.2 | 8.3 | no |
| `tier-2 / Mage-OS 3.6 / PHP 8.4` | 3.6 | 8.4 | no |
| `canary / Mage-OS * / PHP 8.5` (nightly run only) | newest release | 8.5 | no |

The two `gate` legs also run `composer validate` on every manifest
(`app/code`, the theme and `dev/modules`, found by pattern) and
`node frontend/build/release.mjs --check`: every Composer and npm manifest
carries one and the same version. After the compile, the gate, tier-2 and
canary legs run the theme contract check,
`node frontend/build/contract-check.mjs <magento root> <repository root>`:
every template override of the theme has an upstream file in an enabled
module (a template without one must be referenced by a layout, a template or
a PHP class), and every `referenceBlock` and `referenceContainer` of the
frontend layout names a block or container that an enabled module, a Hyperion
module or the theme declares. Optional modules a project may lack (Braintree,
Payment Services, Mage-OS only modules) are listed with their reason in
`frontend/build/contract-allowlist.json`; an entry only excuses a name while
its module is absent. A defect fails the leg.
`node frontend/build/upstream-drift.mjs <project A> <project B>` is the
matching report (not a gate): for every override it compares the upstream
file between two installs (Magento and Mage-OS, or two releases), ignoring
whitespace and license headers, so an upstream change that an override must
follow shows up before a release. The non-blocking legs report a failure without
failing the workflow. A branch protection rule that lists required checks
names the two `gate` checks. Magento Open Source is not installed in CI (its
repository needs keys): Magento 2.4.9 and 2.4.8 are covered by the batteries
of [Compatibility](./compatibility.md).

One more job of `php.yml`: `vcl` runs `varnishd -C` and the `varnishtest`
suite of the VCL (see [Varnish](./varnish.md), "Tests") on Varnish 7.7, 8 and
9 (the versions a store may run are in
[Compatibility](./compatibility.md#declared-requirements)).
That `HyperionCore` only suggests reCAPTCHA UI, review and wish list has no
job of its own: a project cannot `replace` the three together with every
package requiring them, because the catalog, customer, sales and backend
modules of the platform require them, directly or through `Magento_Reports`.

`.github/workflows/release.yml` (a pushed `v*` tag, or by hand with
`dry_run`, on by default): the release pipeline, described step by step in
"Release procedure" below. Its Composer part runs
`.github/scripts/build-satis.sh`, which checks out every `v*` tag into a git
worktree, generates a `satis.json` with one pair of path repositories per
tag from the root `satis.json`, runs Satis (the `composer/satis` Docker
image) and produces the repository (`packages.json`, `p2/`, `dist/*.zip`,
`index.html`) that the workflow deploys to GitHub Pages with
`actions/deploy-pages`. The index is written again on every run; the
archives of the releases the published site already serves are fetched from
it first and kept byte for byte, so only the archives of a new release are
built. The index names the package metadata with the whole address of the
site (`metadata-url`), not with a path: Composer resolves a path against the
host a project names, so an earlier address that only redirects to the site
would otherwise stop resolving. The reason for keeping the archives: a `composer.lock` records the checksum of every archive,
and an archive that is built again keeps its URL but gets other file times
and another checksum, so `composer install` from a lock written before that
build fails with "The checksum verification of the file failed" on a
machine without a Composer cache ([Upgrading](./upgrading.md) has the
recovery). The build therefore aborts when the published site cannot be
read, when a published archive does not match the checksum of its metadata,
and when a released version would change or disappear.
`HYPERION_PUBLISHED_REPOSITORY=<url>` reads the released archives from
another address; an empty value builds every archive (a repository that was
never published; the `rebuild_all` input of the workflow, never for a
repository people install from). The build aborts when a `composer.json` of
a tag carries a `version` other than the tag (checked by
`release.mjs --check --composer-only --root <worktree> <version>`: a lagging
module would be archived under the wrong version and the theme's
`self.version` requirements would never resolve), and when an archive lacks
`LICENSE` (every package carries its own copy) or, for the theme and
HyperionCheckout, `THIRD_PARTY_LICENSES.txt`. The module archives leave out
`Test/` (`archive.exclude` of each `composer.json`). The same script builds
the working tree alone when no tag exists, and
`.github/scripts/build-satis.sh http://127.0.0.1:8099` builds a repository
for a local HTTP server (the release workflow installs from such a copy
before it deploys).

`.github/workflows/split.yml` (by hand, or called by another workflow) runs
`.github/scripts/split-packages.sh`: it splits every Composer package of the
tree, with its history, into the content of a repository of its own, the shape
Packagist reads (one `composer.json` per repository). By default it only checks
the split: the manifest, `LICENSE` and `registration.php` at the root,
`composer validate`. With `push`, on a tag, it pushes to those repositories,
whose archives carry `Test/`, like Magento's own modules. This is prepared,
not in use: the packages are not on Packagist, and the Composer repository
above is where they are installed from.

`.github/workflows/e2e.yml` (nightly at 02:30 UTC, by hand, and on a pull
request labeled `e2e`): starts the stack of `.github/e2e/` (Mage-OS 4.2 with
the Luma sample data behind nginx, rendered from
`HyperionCore/etc/nginx/hyperion-edge.conf.sample`, and Varnish with the
shipped VCL; see `CONTRIBUTING.md`, "A store in three commands") from the
prebuilt image, installs the checkout with the optional modules, and runs
`.github/e2e/run-scripts.sh` (by default `pw-suite`, `pw-a11y`, `pw-keyboard`, `pw-reflow`, `pw-cls`,
`pw-ui-polish`, `pw-listing-state`, `pw-search-shield`, `pw-megamenu`,
`pw-megamenu-admin`, `pw-catalogmode`; the `scripts` input picks others, among
them `pw-instore-pickup` and `pw-delivery`, which the nightly run leaves out).
The job summary lists each script with its result and duration and, for a
script that failed, its FAIL lines; the logs,
screenshots and a Varnish log of the 5xx answers are kept for 14 days. A
second job runs Lighthouse (`frontend/e2e/lighthouse.mjs`, settings in
`frontend/lighthouserc.cjs`: mobile, CPU 4x, three runs per page) on the home
page, a category, a product and the cart with one product; its budgets warn,
they do not fail the run. `.github/workflows/ci-image.yml` (weekly, by hand,
and when `.github/e2e/` changes on `main`) builds the prebuilt image
(`ghcr.io/magentofullstackdev/hyperion-ci-mageos:4.2-php8.5`) through the
cold path and publishes it; without the image the e2e workflow takes the
cold path itself.

`.github/workflows/codeql.yml` runs CodeQL on the JavaScript and TypeScript
sources that ship (the committed build output, the tests, the testing kit of
the checkout, the end-to-end scripts and the Vite configuration are left out). There is no
`.github/dependabot.yml`, so no pull request is opened for a new version of a
dependency. `.github/workflows/dependencies.yml` (weekly and by hand) runs
`.github/scripts/dependency-report.sh` instead: the npm packages of
`frontend/`, pnpm itself and the actions of the workflows that have a newer
version go into ONE issue, `Dependency versions to review`, which is opened
when the list starts, rewritten in place afterwards and closed when the list
is empty. A major version held back on purpose is not in the issue: the table
`held` at the top of the script names the package, the version and the
reason, and the log of the run repeats them. A line holds back one major
version (`jsdom|31`: 32 is listed as soon as it comes out) or, with `*`,
every newer one; an update inside the major version in use is always listed.
The workflow changes no file and never runs on a push or a pull request; the
versions are reviewed at every release (see "Release procedure"), and
Dependabot alerts report a known vulnerability of a dependency without
opening a pull request. One-time setup of the repository: see "Release
procedure".

## Purchase restrictions (extension point)

`Magentofullstackdev\HyperionCore\Model\Purchase\Availability` holds a pool of
`RestrictionInterface` rules (`isRestricted()`, `getMessage()`), evaluated
once per request; the first rule that restricts wins, a rule that throws is
logged and ignored. Templates never ask a rule directly: every purchase
affordance (product page form, tile buttons, compare and wishlist buttons,
reorder, mini-cart, mini-cart count fragment) reads
`$viewModels->require(\Magentofullstackdev\HyperionCore\ViewModel\Purchase::class)->canPurchase()`,
and `HyperionCatalog\ViewModel\ProductList::canAddToCartFromListing()` adds
the "Add to Cart from Listing Page" setting for tiles. A new template with
an Add to Cart button must go through the same view model. The catalog mode
module registers its rule and a route guard
(`Plugin\Framework\App\Action\CheckoutGuardPlugin`, around
`ActionInterface::execute`, prefixes configured in its `etc/frontend/di.xml`)
and owns no template. A rule must decide from state that is part of the
page cache key (customer group, store, currency).

## Release procedure

Before the release notes, review the dependency versions: the issue
`Dependency versions to review` (or `.github/scripts/dependency-report.sh`
from the repository root, with the frontend dependencies installed) lists the
npm packages, pnpm and the actions that have a newer version. The images of
`.github/e2e/` are read by hand, and so is the table of the versions held
back in that script: a line goes when its reason has ended. An update the
release should carry goes in as a commit of its own, before the batteries,
with `pnpm -r build` when it touches the frontend toolchain.

1. Write the release notes under `## [Unreleased]` of `CHANGELOG.md`. Its
   `### Upgrade notes` start with four lines, each with a value (`none` is
   one), then the numbered details:

   ```markdown
   ### Upgrade notes

   - **VCL or nginx change:** none
   - **Schema or data patch:** none
   - **Configuration default change:** none
   - **Child theme contract change:** none
   ```
2. Set the version: `node build/release.mjs <version>` from `frontend/`
   (`--dry-run` shows what it would write). It writes the version into every
   Composer and npm manifest (found by pattern; the development modules of
   `dev/modules/` follow, they are never published), into the version
   markers of the documentation (a pair of `hyperion-version` HTML comments), turns
   `[Unreleased]` into `[<version>] - <date>` under a new empty
   `[Unreleased]` and updates the compare links. It refuses, and writes
   nothing, when the version is not above the current one, the manifests
   disagree, a marker is missing or the four upgrade note lines are not
   there. `node build/release.mjs --check` verifies the result (CI runs it on
   every push). Then `pnpm -r build` with the Node version of
   `frontend/.nvmrc`: `BUILD_INFO.json` carries the version, so the committed
   build output changes with every bump and CI refuses a release commit
   without it.
3. Rehearse: the two workflows green on the release commit, a run of
   `release.yml` by hand on it (a rehearsal: the gates, the Composer
   repository with the version of the commit added to the released ones and
   its install smoke test, `npm publish --dry-run` of the three tarballs in a
   job that needs no approval, nothing deployed), then the Tier 1 platforms: install into Magento 2.4.9 and
   Mage-OS 4.x and run the full battery on each (PHP 8.4 and 8.5 between
   them), plus one production-mode run with JS and CSS minification on. On a
   release candidate, run the smoke battery on the Tier 2 platforms (Magento
   2.4.8, Mage-OS 3.6). Write the release, the date and the counts of each
   run into the matrix of [Compatibility](./compatibility.md).
4. Tag `v<version>` (for this release <!-- hyperion-version -->`v0.9.0-beta.11`<!-- /hyperion-version -->), annotated and signed
   (`git tag -s` with an SSH signing key, `gpg.format ssh`, listed in
   `.github/allowed_signers`: the workflow verifies SSH signatures), and push
   the tag. The first line of the tag message becomes the title of the
   GitHub Release when it starts with the tag name and a comma
   (`v<version>, a few words about the release`); otherwise the title is the
   tag name. `release.yml` then:
   - runs the frontend and PHP gates on the tagged commit;
   - checks first that the tag is annotated (a lightweight tag always stops
     the release) and signed (an error when the repository variable
     `REQUIRE_SIGNED_TAGS` is `true`, a warning otherwise), then that every
     manifest carries the version of the tag;
   - builds the Composer repository, keeping the published archives (its log
     says `released archives kept: <n>`, one per package of each earlier release), and
     installs `magentofullstackdev/theme-hyperion:<version>` from a local copy
     of it into a new Mage-OS project (`setup:install`, `setup:upgrade`,
     `setup:di:compile`) before anything is deployed;
   - packs the three npm packages, inspects the tarballs
     (`build/check-tarballs.mjs`), writes `SHA256SUMS` and a CycloneDX SBOM of
     the production dependencies;
   - publishes the packages to npm through a trusted publisher (no token),
     shared, then theme, then checkout, when the repository variable
     `NPM_TRUSTED_PUBLISHING` is `true`; a version already on the registry is
     skipped, so a rerun is safe;
   - deploys the Composer repository to GitHub Pages
     (`https://repo.hyperionfront.dev/`);
   - creates the GitHub Release with the changelog section of the version,
     the tarballs, the checksums and the SBOM (marked as the latest release;
     a version with a suffix is marked as a pre-release once a stable version
     exists, the rule of the npm dist-tag).
5. The npm dist-tag comes from `node build/release.mjs --dist-tag`: a stable
   version and, while no stable version exists, a pre-release go to the
   default `latest` (that is what makes
   `npm install @magentofullstackdev/hyperion-theme` and
   `npx -p @magentofullstackdev/hyperion-theme hyperion create Vendor/Theme`
   resolve out of the box: published only under another tag, `latest` never
   exists and both commands fail with "No matching version found"); a
   pre-release published after a stable version goes to `next`.
6. Check the result: `composer require magentofullstackdev/theme-hyperion:^<version>`
   in a clean project as described in [Install](./install.md), and
   `npm view @magentofullstackdev/hyperion-theme dist-tags`.

Without trusted publishing configured, the npm job is skipped and the
packages are published by hand from the clean, tagged checkout:
`pnpm -r publish --access public --tag <dist-tag>` from `frontend/` (pnpm
rewrites `workspace:^` to the real version in the tarballs; it refuses an
uncommitted tree, so publish from the release commit).

One-time setup of the repository (the header of `release.yml` repeats it):
Pages > Source = "GitHub Actions" and a `v*` tag rule in the `github-pages`
environment; an `npm-publish` environment with a required reviewer and, on
npmjs.com, a trusted publisher for each package (this repository, workflow
`release.yml`, environment `npm-publish`), then `NPM_TRUSTED_PUBLISHING=true`;
the maintainers' signing keys in `.github/allowed_signers`, then
`REQUIRE_SIGNED_TAGS=true`; the label `e2e` for pull requests that should run
the end-to-end workflow; the package of the CI image on GHCR set to public.
