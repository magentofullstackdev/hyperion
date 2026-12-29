# Install

This is the procedure that was verified on a clean Magento Open Source
2.4.8-p5 with the Luma sample data (2,040 products), then repeated on Magento
2.4.9, Mage-OS 3.6.0 and Mage-OS 4. The supported platforms, their tiers and the
dates of the test runs are in [Compatibility](./compatibility.md).

## Prerequisites

| Requirement | Value |
|---|---|
| PHP | 8.3, 8.4 or 8.5, with `ext-gd` (`ext-imagick` recommended for catalogs with 1000+ products) |
| Magento | Open Source 2.4.8 or 2.4.9, Mage-OS 3.6 or 4.x (`magento/framework ^103.0.8`). Tier 1: Magento 2.4.9 and Mage-OS 4.x (tested on 4.2.0); Tier 2: Magento 2.4.8 and Mage-OS 3.6 ([support policy](./compatibility.md#support-policy)). Older platforms keep the last release that supported them ([Previously tested](./compatibility.md#previously-tested)) |
| Core modules | `Magento_PageBuilder`, `Magento_Swatches`, `Magento_Review`, `Magento_Wishlist`, `Magento_Cms`, `Magento_CatalogWidget`, `Magento_MessageQueue`, `Magento_Elasticsearch`, `Magento_AdvancedSearch`, `Magento_Backend`, `Magento_Ui`, `Magento_Widget` must be present (they are in every Open Source and Mage-OS install) |
| Search engine | Elasticsearch or OpenSearch (the only engines Magento 2.4 supports): the search module queries the engine for the autocomplete and the relevance tuning |
| Full page cache | Varnish recommended. Varnish 7.4 to 8.x tested; the VCL is `vcl 4.1` and uses only `std`; 6.0 LTS untested. Without Varnish the ESI fragments render inline: Magento's built-in page cache is tested on Magento 2.4.9, see [Running without Varnish](./varnish.md#running-without-varnish) for what differs |
| Cron | running (`bin/magento cron:run`): the image consumer `hyperion.image.convert` is started by cron |
| Node.js | not needed for a Composer install |

Optional core modules that Hyperion detects at runtime and uses when they are
enabled (Composer `suggest`, never required): `Magento_Msrp`,
`Magento_GiftMessage`, `Magento_Paypal`, `Magento_OrderCancellation`,
`Magento_LoginAsCustomer`, `Magento_ReCaptchaUi` (without it no storefront
form renders a reCAPTCHA), and on Mage-OS 4 `MageOS_Seo` (it then owns the
Open Graph tags, see [Compatibility](./compatibility.md#mage-os-4-seo-module)).

## 1. Composer

Hyperion is distributed through its own Composer repository, built by
[Satis](https://github.com/composer/satis) from every release tag and served
on GitHub Pages at `https://repo.hyperionfront.dev/`. It only
contains the `magentofullstackdev/*` packages; Magento itself keeps coming
from `repo.magento.com` or `repo.mage-os.org` as before. Run this once from
the Magento root:

<!-- hyperion-version -->

```bash
composer config repositories.hyperion composer https://repo.hyperionfront.dev/
composer config minimum-stability beta
composer config prefer-stable true
composer require magentofullstackdev/theme-hyperion:^0.9.0-beta.11
composer require magentofullstackdev/module-hyperion-sample-data:^0.9.0-beta.11   # optional, see below
```

`minimum-stability beta` is needed while the release is a beta: the theme
requires its modules at the exact version `0.9.0-beta.11`, and a stability
flag on the root constraint (`^0.9.0-beta.11`) does not reach those
transitive requirements. `prefer-stable` keeps every other package on its
stable release, and Magento projects already ship with it set. The step
disappears with the first stable release.

<!-- /hyperion-version -->

`magentofullstackdev/theme-hyperion` requires the ten runtime modules, so
one command installs the suite: the theme and ten modules (eleven packages).
The suite has eleven modules with the optional sample data module, and two
more optional modules add delivery features; each of the three is installed
on its own:

| Package | Type |
|---|---|
| `magentofullstackdev/theme-hyperion` | theme `Magentofullstackdev/hyperion` |
| `magentofullstackdev/module-hyperion-core` | ESI, asset manifest, HTMX plugins, header state, the Varnish VCL, rate limiter |
| `magentofullstackdev/module-hyperion-catalog` | listing and product page blocks, fragment endpoints, swatches |
| `magentofullstackdev/module-hyperion-catalog-mode` | catalog mode: purchasing limited to selected customer groups (off by default) |
| `magentofullstackdev/module-hyperion-checkout` | Lit checkout, cart page, mini-cart fragments |
| `magentofullstackdev/module-hyperion-customer` | wishlist, compare, welcome and account fragments, order cancellation, Login as Customer |
| `magentofullstackdev/module-hyperion-navigation` | header, footer and top menu blocks |
| `magentofullstackdev/module-hyperion-cms` | CMS and PageBuilder renderers |
| `magentofullstackdev/module-hyperion-image` | WebP / AVIF generation |
| `magentofullstackdev/module-hyperion-search` | search engine autocomplete (products, popular terms, categories), typo tolerance, SKU and promoted boosts, stop words, zero-results fallback |
| `magentofullstackdev/module-hyperion-mega-menu` | admin menu builder (Content > Menu > Menu Management) rendered by the Hyperion navigation; the category tree stays the menu until a group exists |
| `magentofullstackdev/module-hyperion-sample-data` | optional, demo stores only: moves the Luma sample widgets to Hyperion, styles the Luma sample content, adds three test products |
| `magentofullstackdev/module-hyperion-store-pickup` | optional: in-store pickup of MSI in the Lit checkout ([Optional delivery packages](#optional-delivery-packages)) |
| `magentofullstackdev/module-hyperion-delivery` | optional: delivery date, time slots and courier note in the checkout, delivery estimate on the product page |

Install `module-hyperion-sample-data` only on a store that has the Luma
sample data and shows it with Hyperion: it is a demo helper. It does the
following:

- At `setup:upgrade`, while `Magento_WidgetSampleData` is enabled, it moves
  the 17 CMS block widgets the Luma sample data creates (matched by type and
  title) and their layout links from `Magento/luma` to the Hyperion theme;
  bound to Luma they would never render. Other widgets and the custom
  layout updates of categories, products and CMS pages are not touched.
- Its sample content styles (the home promo grid, the content headings, the
  category menus, the sample privacy page) are a static view file of the
  module, `view/frontend/web/css/sample-content.css`, linked through the
  layout handle `hyperion_sample_content` on the CMS pages (home and 404
  included) and the category pages of store views that run Hyperion or a
  child of it. Product, cart, checkout and account pages never load it. In
  production mode it is published by `setup:static-content:deploy`.
- It keeps the `{{MEDIA_URL}}styles.css` link of the Luma sample data out
  of the pages of the store views that run Hyperion or a child of it, from
  the moment the theme is assigned: the link is left out of the head when
  the page renders, whatever `design/head/includes` holds, as long as
  `pub/media/styles.css` is the Luma sample sheet, the copy an earlier
  release of the module wrote there, the module's own sheet without rules
  (recognized by its marker comment), or missing. On every
  `setup:upgrade` it also takes the link out of the configuration rows
  of those store views (a row shared with a store view on another theme
  stays as it is; the value without the link is written for the Hyperion
  store views that inherit it), and when `pub/media/styles.css` holds the
  copy an earlier release of the module wrote there, gives the file back:
  the Luma original from `styles.css.luma.bak`, else that sheet without
  rules (only while no store view links it). A file of your own under that
  name, an empty one or one PHP cannot read included, is never changed, and
  its link stays. A page already stored in the page cache keeps the head it
  was rendered with: after replacing `pub/media/styles.css` with a
  stylesheet of your own, or removing yours, clean the full page cache.
- At `setup:upgrade` it creates the products `HYP-BUNDLE-TRAVEL-KIT`,
  `HYP-VIRTUAL-GIFT-WRAP` and `HYP-CUSTOM-ENGRAVED-BOTTLE` when the Luma
  catalog is present; a failure is logged and never aborts the deploy.
- Two data patches, applied once, give the sample store its look: the store
  name `HYPERION` (Store Information > Store Name, only when the store has no
  name yet), which the theme prints as the wordmark while no logo image is
  configured, and the CMS block `hyperion-footer-about` with a sample
  sentence under the footer logo (only when no block with that identifier
  exists). The sentence is a `{{trans}}` directive translated by the module's
  `i18n/` files. Change the name or the block in the admin afterwards; the
  patches never run again.
- A data patch creates the product page blocks `hyperion_pdp_buybox` (lines
  under the Add to Cart button) and `hyperion_size_guide` (the Size guide
  dialog) when no block with that identifier exists; disable them to hide
  those lines and the button.

**Do not install it on a production store, and not on a store that serves
Luma to customers on another store view.** A widget instance has one theme:
a sample widget moved to Hyperion no longer renders on a Luma store view.

### Optional delivery packages

Two packages the theme suggests in its `composer.json` and does not
require ([Delivery and in-store pickup](./delivery.md)):

```bash
composer require magentofullstackdev/module-hyperion-store-pickup
composer require magentofullstackdev/module-hyperion-delivery
bin/magento setup:upgrade
```

- `module-hyperion-store-pickup` (`Magentofullstackdev_HyperionStorePickup`)
  requires Magento's Multi-Source Inventory with its in-store pickup modules
  (`magento/module-inventory-in-store-pickup*`) and suggests
  `magento/module-inventory-distance-based-source-selection` for the search
  by postcode or city. The pickup shows once core's In-Store Pickup Delivery
  carrier is enabled and a custom source is a pickup location.
- `module-hyperion-delivery` (`Magentofullstackdev_HyperionDelivery`) adds
  the tables `hyperion_delivery_quote` and `hyperion_delivery_order` and the
  product attribute `hyperion_handling_days`. Its courier note is on as soon
  as it is installed; the delivery date, the time slots and the product page
  estimate are off until enabled in Stores > Configuration > Hyperion Theme
  > Delivery.

Both need the Lit checkout (`hyperion_checkout/general/enabled`).

## 2. Magento setup

```bash
bin/magento setup:upgrade
bin/magento setup:di:compile
bin/magento setup:static-content:deploy -f
```

`setup:upgrade` registers the theme in the `theme` table and creates the CMS
page `terms-and-conditions` that the footer links as Terms and Conditions
(a visible placeholder asking you to replace it; nothing is created when a
page with that identifier already exists). On the clean 2.4.8
install it took 24 s, `setup:di:compile` 18 s, the static deploy for the
theme alone 2.5 s. To deploy only the Hyperion theme:
`bin/magento setup:static-content:deploy -f --theme Magentofullstackdev/hyperion`.

## 3. Assign the theme

Either in the admin: Content > Design > Configuration, edit the scope
(global, website or store view) and pick "Hyperion by Magentofullstackdev".

Or from the CLI, with the theme id from the `theme` table:

```bash
bin/magento config:set design/theme/theme_id <id>
```

To find the id, query the database (`SELECT theme_id, theme_path FROM theme
WHERE theme_path = 'Magentofullstackdev/hyperion';`). On the clean 2.4.8
install the id was 4; it depends on how many themes the store already had.
`config:set` writes the default scope; add `--scope=stores --scope-code=<code>`
for one store view.

## 3b. Warm the product image cache (optional)

Every product image of the theme is served from `pub/media/catalog/product/cache/`
through Magento's image helper: a size that does not exist yet is resized
during the render of the first page that needs it, exactly as in Luma, so a
fresh install, a media import or a change of the image sizes in `etc/view.xml`
never show a broken image. (Magento's own `get.php` resizes a missing cache
file on demand as well, when the web server routes `/media/` misses to it the
way `nginx.conf.sample` does; the theme does not rely on that routing.)

The first visitor of a product still pays for its gallery sizes (the four
`hyperion_gallery_*` stage widths from 400 to 1200 px, plus the large image
of the zoom and the lightbox, a few hundred milliseconds each), so before
opening a store with a large catalog warm the cache once:

```bash
bin/magento catalog:images:resize
```

Images uploaded in the admin afterwards are resized at save time. With many
products, `--async` queues the work for the `media.storage.catalog.image.resize`
consumer that cron runs.

The same command also schedules the WebP / AVIF companions of every cache file
it writes (`HyperionImage` hooks core's resize service, so the admin save and
`get.php` are covered too): in the default `queue` mode the files are encoded
by the `hyperion.image.convert` consumer that cron starts, so the companions
appear within a minute of the next cron tick (`bin/magento
queue:consumers:start hyperion.image.convert` runs it by hand); in `sync` mode
they are written during the command. The storefront is a safety net for a
cache file that still has no companion: the render that finds it missing
schedules the conversion once (one attempt a day per file) and the page is
re-rendered after the consumer invalidated the product's cache tags. To
backfill synchronously in one pass instead, run
`bin/magento hyperion:image:convert --paths=catalog/product/cache` (see
`configuration.md`, Images).

## 4. Enable the Lit checkout

```bash
bin/magento config:set hyperion_checkout/general/enabled 1
```

The flag defaults to 0. With the flag off, `/checkout` renders the stock
Knockout checkout, which depends on RequireJS and does not work on Hyperion.
Enable it before you open the checkout on the Hyperion theme, or keep Luma
assigned until you do. Details: [Checkout](./checkout.md).

## 5. Full page cache on Varnish

```bash
bin/magento config:set system/full_page_cache/caching_application 2
bin/magento setup:config:set --http-cache-hosts=<varnish host>:<port>
bin/magento cache:flush
```

Load `app/code/Magentofullstackdev/HyperionCore/etc/varnish/default.vcl`
(in `vendor/magentofullstackdev/module-hyperion-core/etc/varnish/` after the
Composer install) into Varnish. Before use, set the backend host / port, add
your Magento hosts to the purge ACL and, if needed, a debugging host to the
debug ACL: [Varnish](./varnish.md). After an update whose changelog says the
VCL changed, install the new file again with your own backend and ACLs and
reload Varnish. `http-cache-hosts`
is what lets `cache:flush` and product saves purge Varnish.

When PHP sits behind Varnish, a TLS terminator or a load balancer, tell the
anti-abuse shield which addresses may set `X-Forwarded-For`. Until then the
rate limiter ignores the header when PHP's peer is a public address, and
behind a proxy on a private network it keys its budget on the proxy's address
plus the forwarded address left after skipping the known proxies and at most
one more hop in the proxy's own subnet. That is a guess at your topology, not
a guarantee: list the proxies in production.

```bash
bin/magento config:set hyperion/security/trusted_proxies <varnish ip>,<proxy ip>
```

The limits themselves are in Stores > Configuration > Hyperion Theme >
Anti-Abuse Shield ([Configuration](./configuration.md)).

## 6. Verify

- `hyperion doctor` finds nothing to correct. It changes nothing and needs
  Node and PHP on the same machine
  ([Checking an install](./child-themes.md#checking-an-install)):
  `npx -p @magentofullstackdev/hyperion-theme hyperion doctor`
- The home page answers with `x-magento-cache-debug: MISS` on the first
  request and `HIT` on the second
  (`curl -sI -H 'X-Magento-Debug: 1' <url> | grep -i cache-debug`, sent to
  Varnish from a host of its `debug` ACL; outside developer mode the verdict
  is delivered only to such requests, see
  [Varnish](./varnish.md#what-to-check)).
- A category page, a product page, the cart and the checkout render with the
  Hyperion markup, as a guest and as a logged-in customer.
- Stores > Configuration shows the "Hyperion Theme" tab with the sections
  Hyperion Theme, Catalog Mode, Checkout, Images and Search (and Delivery with
  its optional module); Content > Menu > Menu Management opens the mega menu builder; the category edit form has
  "Infinite Scroll" under Display Settings.
- The header search field opens the autocomplete after two characters
  (products, popular terms, categories), served by `/hyperion/search/suggest`
  with `x-magento-cache-debug: MISS` then `HIT` (same request header).

## Production checklist

Before a store opens, work through the [Production checklist](./production.md):
production mode, static content, minification, product images, cron and the
queue consumers, the session store, Varnish, the nginx edge, trusted proxies,
crawlers, mail, the warm-up of the cache, the deploy order and what to
monitor, each with a way to check it. JS, CSS and HTML minification are
supported ([Minification](./production.md#minification)).

## Upgrading

[Upgrading](./upgrading.md) has the steps between two releases and the chapter
[0.9 to 1.0](./upgrading.md#09-to-10). Every Hyperion package (the theme, the
eleven suite modules and the two optional delivery modules, whichever of them
are installed) carries the same version and requires the others with
`self.version`, so they always move together. A release that needs more than
the usual commands says so in the "Upgrade notes" of the
[changelog](../CHANGELOG.md).

When something does not work after the install or an update, start with
[Troubleshooting](./troubleshooting.md).

## Uninstalling

1. Assign another theme (Content > Design > Configuration, or
   `bin/magento config:set design/theme/theme_id <id of the other theme>`)
   and set `hyperion_checkout/general/enabled` to 0.
2. `bin/magento theme:uninstall --theme frontend/Magentofullstackdev/hyperion`
   removes the theme package and its registration (Composer-installed themes
   only), then `composer remove` the `magentofullstackdev/module-hyperion-*`
   packages.
3. Empty `generated/code` and `generated/metadata`, then
   `bin/magento setup:upgrade`, `setup:di:compile`, `cache:flush`.

The Hyperion configuration rows (`hyperion/*`, `hyperion_catalog_mode/*`,
`hyperion_checkout/*`, `hyperion_image/*`, `hyperion_search/*`,
`hyperion_delivery/*`), the mega menu tables (`hyperion_megamenu_group`,
`hyperion_megamenu_item`, `hyperion_megamenu_item_store`), the delivery
tables (`hyperion_delivery_quote`, `hyperion_delivery_order`), the category
attribute `hyperion_infinite_scroll`, the product attributes
`hyperion_available_from` and `hyperion_handling_days`, the
`terms-and-conditions` CMS page and the
generated `.webp` / `.avif` files next to the catalog images stay in place; delete them by hand if you want a clean
database and media directory. Uninstalling was not part of the verified
test run.

## What happens to Luma

Installing and enabling the suite's modules does not change a store that
still runs Luma. On the clean 2.4.8 install the storefront was checked after
`setup:upgrade` and before the theme switch: eight page types answered
HTTP 200, with no new exceptions and no Hyperion markup or asset on any Luma
page. You can therefore install, compile and deploy during normal operation
and switch the theme per store view when you are ready.
