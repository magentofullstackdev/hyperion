# Upgrading

How to move a store from one Hyperion release to the next. The upgrade notes
of every release are at the end of its section in
[CHANGELOG.md](../CHANGELOG.md). Since `0.9.0-beta.9` they open with four
lines (VCL or nginx change, schema or data patch, configuration default
change, child theme contract change), followed by the details.

| You run | Read |
|---|---|
| any 0.9 beta and want 1.0 | [0.9 to 1.0](#09-to-10) |
| 1.x and want a later 1.x | [The usual steps](#the-usual-steps) and the upgrade notes of each release in between. What a minor release may change is in [API stability](./api-stability.md) |

## The usual steps

Take a backup of the database and keep `composer.lock` of the running
release first ([Going back](#going-back)). Try the update on a copy of the
store before production.

```bash
bin/magento maintenance:enable
composer update "magentofullstackdev/*"
rm -rf generated/code generated/metadata
bin/magento setup:upgrade
bin/magento setup:di:compile
bin/magento setup:static-content:deploy -f
bin/magento cache:flush
```

The `rm` comes right after Composer, because `bin/magento` may not start with
the new code and the compiled files of the old release
([HTTP 500 after an update](./troubleshooting.md#http-500-after-an-update)).
From there to the end of the static content deploy a store in production mode
cannot render a page; Varnish answers with the pages it holds until a cache
flush. Plan the update for a quiet hour, or build the release in another
directory and switch to it.

Then:

1. When the release notes say the VCL changed, install the new `default.vcl`
   with your backend and ACLs and reload Varnish
   ([Varnish](#varnish) below, [Varnish and caching](./varnish.md)).
2. Restart php-fpm when its opcache does not look at the files again
   (`opcache.validate_timestamps=0`), then run
   `bin/magento maintenance:disable`.
3. Ban Varnish (`varnishadm "ban req.url ~ ."`), so no cached page names the
   script and style files of the previous build.
4. When the release adds or changes an image size, run
   `bin/magento catalog:images:resize` once. It writes every size, its WebP
   and AVIF companions follow through `HyperionImage`, and the pages of those
   products are invalidated. Without it a missing size is resized while the
   first page that needs it renders.
5. Rebuild a child theme that uses the npm packages, with the packages of the
   same release. On a production store do it before the static content deploy,
   which copies the files the build writes.
6. Run `npx hyperion doctor` in the child theme
   ([Checking an install](./child-themes.md#checking-an-install)), or
   `npx -p @magentofullstackdev/hyperion-theme hyperion doctor` in the
   Magento root when there is no child theme.

In developer mode `pub/static` can keep symlinks to files of the previous
build. Remove the dangling ones before the deploy:
`find pub/static -xtype l -delete`.

What else belongs to a deploy on a production server, the warm-up of the cache
for example, is in the [Production checklist](./production.md).

### Pages open during a deploy

A visitor whose page was loaded before the deploy may still ask for a script
chunk that the new build no longer has. The theme then reloads that page once
(at most once per path and tab, `sessionStorage` key `hyperion_reloaded`),
never while the browser is offline and never over a form field the visitor
has edited (a toast appears instead). Plain links and forms keep working
without the chunk.

## 0.9 to 1.0

This chapter covers a store on any beta from `0.9.0-beta.1` to
`0.9.0-beta.11`. Its lists were made by comparing the published trees: every
template, layout file, controller, `config.xml`, `composer.json`, VCL and
token file of `0.9.0-beta.1` with the same files of this release, and each
beta with the next to say when a thing changed.

How much there is to do depends on where you start:

| From | Work to expect |
|---|---|
| `0.9.0-beta.11` | the version constraint, the usual steps and the notes of this release; no VCL, schema or configuration default change |
| `0.9.0-beta.10` | the same, plus the child theme notes of `0.9.0-beta.11` |
| `0.9.0-beta.8` or `0.9.0-beta.9` | a new VCL, and child theme templates to merge; from `0.9.0-beta.8` also new tables and attributes |
| `0.9.0-beta.7` or earlier | all of the above, new product image sizes, and most overridden templates copied again |
| `0.9.0-beta.4` or earlier on Magento 2.4.7 or Mage-OS 2.x | the platform first: see [Requirements](#requirements) |

You can go to 1.0 in one step. The betas in between need not be installed;
their upgrade notes still apply, all together
([Notes by release](#notes-by-release)).

### Requirements

| | `0.9.0-beta.1` | 1.0 |
|---|---|---|
| PHP | 8.3, 8.4, 8.5 | the same |
| `magento/framework` | `^103.0.6` | `^103.0.8` (since `0.9.0-beta.5`) |
| Magento | 2.4.7 to 2.4.9 | 2.4.8, 2.4.9 |
| Mage-OS | 2.x, 3.x | 3.6, 4.x |

`0.9.0-beta.4` is the last release for Magento 2.4.7 and Mage-OS 2.x. On
Magento 2.4.7 Composer finds no later one. On Mage-OS 2.3 a later release
installs, because Mage-OS 2.3 provides `magento/framework` 103.0.8, but it is
not supported. Update the platform first, then Hyperion. The tested versions
are in [Compatibility](./compatibility.md).

These core modules became requirements since `0.9.0-beta.1`. All of them are
part of a standard Magento install; a project that removed or disabled one
puts it back:

| Package | New requirements |
|---|---|
| `module-hyperion-core` | `module-csp`, `module-directory`, `module-email`, `symfony/http-foundation` (`^6.4 \|\| ^7.0 \|\| ^8.0`) |
| `module-hyperion-catalog` | `module-catalog-widget`, `module-cms` |
| `module-hyperion-catalog-mode` | `module-authorization`, `module-quote`, `module-sales` |
| `module-hyperion-checkout` | `module-captcha`, `module-catalog-inventory`, `module-configurable-product`, `module-eav` |
| `module-hyperion-customer` | `module-eav` |
| `module-hyperion-image` | `module-email`; `module-catalog` at least 104.0.8, `module-media-storage` at least 100.4.7 |
| `module-hyperion-sample-data` | `module-store` |

`module-hyperion-core` no longer requires `module-re-captcha-ui`,
`module-review` and `module-wishlist`: it suggests them, and the catalog and
customer modules still require the last two. Without `Magento_ReCaptchaUi` no
storefront form shows a reCAPTCHA.

In-store pickup and delivery options are two new packages the theme suggests
and does not install: `magentofullstackdev/module-hyperion-store-pickup` and
`magentofullstackdev/module-hyperion-delivery`
([Delivery and in-store pickup](./delivery.md)).

### The version constraint

`composer update` alone stays on the betas: a constraint such as
`^0.9.0-beta.11` ends before 1.0. Write the new constraint for **every**
`magentofullstackdev/*` package that `composer.json` of your project names,
in one command, then update. For a project that requires the theme and the
sample data:

```bash
composer require --no-update \
    "magentofullstackdev/theme-hyperion:^1.0" \
    "magentofullstackdev/module-hyperion-sample-data:^1.0"
composer update "magentofullstackdev/*"
```

The packages require each other in exactly the same version, so one that
keeps the old constraint stops the whole update.

**A release candidate** is asked for by name: `^1.0.0-rc.1` in place of
`^1.0`. It also needs `"minimum-stability"` at `rc` or below (`beta` is
below, so a project that installs the betas needs no change) and
`"prefer-stable": true`. The constraint `^1.0.0-rc.1` moves to `1.0.0` and
to the later 1.x releases by itself.

`1.0.0` needs no `minimum-stability` for Hyperion. If you lowered it only for
the betas, set it back to `stable` once `composer.lock` names `1.0.0`.

A child theme with a `composer.json` of its own that requires
`magentofullstackdev/theme-hyperion` at `^0.9.0-beta.N` blocks the update too:
change it to `>=1.0.0 <2`, or to `>=1.0.0-rc.1 <2` for a candidate.

Then follow [The usual steps](#the-usual-steps) from the `rm` on, in maintenance mode.
`setup:di:compile` on an emptied `generated/` is not optional: constructors
changed in most betas, and with the old generated classes the storefront
answers an error.

### Database

| Since | Change |
|---|---|
| `0.9.0-beta.9` | product attribute `hyperion_available_from` ("Available From", in the group "Hyperion"), added by `module-hyperion-catalog` |
| `0.9.0-beta.9`, with `module-hyperion-delivery` | tables `hyperion_delivery_quote` and `hyperion_delivery_order`, product attribute `hyperion_handling_days` |
| `0.9.0-beta.5`, `0.9.0-beta.8`, `0.9.0-beta.9`, with `module-hyperion-sample-data` | data patches that create sample CMS blocks when they are missing, set a store name when there is none, and unlink the sample stylesheet of the media directory |

No table or column of `0.9.0-beta.1` was renamed or dropped. The tables of
the mega menu did not change.

### Varnish

The shipped VCL changed in `0.9.0-beta.5`, `0.9.0-beta.8` and
`0.9.0-beta.10`, and not since. A store that installed its VCL from
`0.9.0-beta.10` or later has nothing to do. The file names its revision
(`# hyperion-vcl-version: 1`); a copy without that line is older.

```bash
npx hyperion doctor --vcl /etc/varnish/default.vcl
```

says whether a deployed file is current. To carry your backend, ACLs and own
rules into the new file, let git merge them: take the file of the release you
installed it from, for example `0.9.0-beta.8`, as the common ancestor.

```bash
F=app/code/Magentofullstackdev/HyperionCore/etc/varnish/default.vcl
curl -fsS -o base.vcl "https://raw.githubusercontent.com/magentofullstackdev/hyperion/v0.9.0-beta.8/$F"
cp /etc/varnish/default.vcl merged.vcl
git merge-file merged.vcl base.vcl \
    vendor/magentofullstackdev/module-hyperion-core/etc/varnish/default.vcl
varnishd -C -f "$PWD/merged.vcl" > compile.log 2>&1 && echo "compiles"
```

`git merge-file` marks a conflict where you and the release changed the same
lines, and the last command compiles the result without starting anything
(`compile.log` holds the error when it does not). Install the merged file
only after both are clean.

What behaves differently from the VCL of `0.9.0-beta.1`:

- **Marketing parameters.** The list is much longer and a name is matched
  whole, with its whole value. `ie` and `origin` are no longer removed: they
  reach Magento and vary the cache object.
- **ESI** is parsed only in a response that carries `X-Esi: 1`, which
  Hyperion sets. Another application behind the same Varnish that uses ESI
  sends that header too.
- **Private fragments** (`minicart`, `header`, `review_product`) are passed
  with a store code in the URL as well.
- **PURGE** with more than one address in `X-Forwarded-For` answers 405. Send
  purges to Varnish directly, not through a proxy.
- **Debug headers** are answered only to the clients of the new
  `acl debug`. The shipped list holds the loopback address: empty it when the
  TLS proxy runs on the Varnish host, or every visitor counts as one.
- **Errors.** When a background refresh gets a 5xx or a 429, the stale object
  keeps being served. An answer that may not be cached is remembered for 120
  seconds; it was a day, plus three days of grace.
- **Health probe.** One good poll makes the backend healthy after a VCL load.
  It took about 10 seconds of 503 answers.
- **Varnish** 7.4 to 8 are the supported versions.

Two more points for a VCL or an edge rule of your own: the phone menu is a
fragment at `/hyperion/navigation/menu/device/mobile/` since
`0.9.0-beta.9`, beside the desktop one; and a menu with several hundred
subcategories may need larger header limits
([The two menu fragments](./varnish.md#the-two-menu-fragments)).

### Configuration

No configuration path of Hyperion was renamed and no Hyperion default
changed. Two core defaults did:

| Path | Before | Now | Since |
|---|---|---|---|
| `catalog/navigation/max_depth` | Hyperion set 4 | core's own default, 0. The top menu reads `hyperion/navigation/max_depth` (4) instead: set that one if you changed the depth of the menu | `0.9.0-beta.8` |
| `checkout/cart/configurable_product_image` | core's own default, the parent's image | `itself`: the cart shows the image of the chosen variant | `0.9.0-beta.6` |

New settings that are on when nobody touched them. A saved value of yours is
never overwritten; the column says how to keep the earlier behavior:

| What a visitor sees | Path | Default | To keep it as before | Since |
|---|---|---|---|---|
| A page without a typed meta description gets one made from its text | `hyperion/seo/meta_description_fallback` | 1 | 0 | `0.9.0-beta.3` |
| Content images are served in more widths | `hyperion_image/variants/enabled` | 1 (`640,960`) | 0 | `0.9.0-beta.3` |
| The cheapest shipping rate is preselected, not the first | `hyperion_checkout/shipping/preselect` | `cheapest` | `first` | `0.9.0-beta.6` |
| Typed checkout data is kept in the browser tab | `hyperion_checkout/general/persist_drafts` | 1 | 0, and check your privacy notice | `0.9.0-beta.6` |
| Badges on product tiles | `hyperion/catalog/tile_badges` | `new,sale` | empty | `0.9.0-beta.8` |
| Color dots and "Choose options" on configurable tiles | `hyperion/catalog/quick_add` | 1 | 0 | `0.9.0-beta.8` |
| No rating row on tiles on phones | `hyperion/catalog/tile_hide_rating_mobile` | 1 | 0 | `0.9.0-beta.8` |
| The header hides while scrolling down | `hyperion/design/header_autohide` and, on desktop, `hyperion/design/header_autohide_desktop` | 1 | 0 | `0.9.0-beta.8`, desktop `0.9.0-beta.9` |
| Cross-sell products in the mini-cart | `hyperion/cart/minicart_crosssell` | 1 | 0 | `0.9.0-beta.8` |
| Pages are fetched when the pointer rests on a link | `hyperion/performance/speculation_prefetch` | 1 | 0 | `0.9.0-beta.8` |
| The product image grows from the listing into the product page | `hyperion/performance/product_transition` | 1 | 0 | `0.9.0-beta.8` |
| The cart shows the cheapest estimated rate before a method is chosen | `hyperion/cart/show_shipping_estimate_row` | 1 | 0 | `0.9.0-beta.9` |
| At most 2 express buttons on the product page and in the mini-cart, 3 in the cart and above the checkout | `hyperion_checkout/express/max_buttons_*` | 2 or 3 | a higher number | `0.9.0-beta.10` |
| "Note for the courier" in the checkout, once `module-hyperion-delivery` is installed | `hyperion_delivery/note/enabled` | 1 | 0 | `0.9.0-beta.9` |

The rate limiter counts more requests: `hyperion/security/cart_estimate_limit`
(10 in 10 seconds), `cart_summary_limit` (20), `review_list_limit` (30),
`search_log_limit` (6) and `pickup_search_limit` (30, with
`module-hyperion-store-pickup`). 0 switches one off. Everything else that was
added is off or has no effect until it is set; every path is in
[Configuration](./configuration.md).

Payment methods deserve a look before the update:

- An active method that no Hyperion renderer serves is not shown at all
  since `0.9.0-beta.7`. `bin/magento hyperion:checkout:payments` lists what
  each store view hides.
- Braintree local payment methods, Venmo, ACH Direct Debit and the Braintree
  express buttons appear since `0.9.0-beta.10` wherever the Braintree
  settings already had them active. Place a test order with each method you
  keep.

### Routes

No storefront controller or URL was removed or renamed. New ones, for a
firewall or an edge rule that lists them:
`/hyperion/block/sizeguide`, `/hyperion/product/quickadd`,
`/hyperion/cart/summary`, `/hyperion/search/log` and the phone menu fragment
named above.

### Child themes

**1. The npm packages.** `hyperion create` wrote `^<version>` for
`@magentofullstackdev/hyperion-shared` and
`@magentofullstackdev/hyperion-theme` up to `0.9.0-beta.9`. A caret on a beta
never reaches 1.0. Write the range that newer scaffolds use, then install and
build again:

```json
"@magentofullstackdev/hyperion-shared": ">=1.0.0 <2",
"@magentofullstackdev/hyperion-theme": ">=1.0.0 <2"
```

For a candidate write `>=1.0.0-rc.1 <2`: npm resolves a pre-release only for
a range that names one of the same version, so the `>=0.9.0-beta.11 <2` of a
recent scaffold finds `1.0.0` but no candidate. While you are in the file,
raise `postcss-selector-parser` to 6.1.6 or later in `overrides`, and with
pnpm 11 or 12 add a `pnpm-workspace.yaml`
([What `create` writes](./child-themes.md#what-create-writes)).

**2. What your overrides miss.** After the update, in the child theme:

```bash
npx hyperion doctor
npx hyperion diff Magento_Catalog::product/view.phtml
```

`doctor` lists the attributes the parent's scripts read and your copies lost,
and the copies whose parent changed when they were made with
`hyperion override`. An older copy carries no record of where it came from:
run `diff` on each of them. For a theme from before `0.9.0-beta.8` it is
usually quicker to copy the product list, product view, header, layered
navigation, cart and mini-cart templates again and to put your changes back.

**3. Templates that are gone.** The parent rendered none of these when they
were removed, so an override can be deleted:

| Template | Removed in |
|---|---|
| `Magentofullstackdev_HyperionCustomer::account/menu.phtml`, `sidebar/compare.phtml`, `sidebar/wishlist.phtml` | `0.9.0-beta.7` |
| `Magento_Sales::reorder/sidebar.phtml` (now `Magentofullstackdev_HyperionCustomer::sidebar/reorder.phtml`) | `0.9.0-beta.7` |
| `Magento_Catalog::category/header.phtml`, `category/wrapper.phtml`, `product/list/related.phtml` | `0.9.0-beta.9` |
| `Magento_Cms::html/hero.phtml`, `Magento_LayeredNavigation::layer/view-sidebar.phtml` | `0.9.0-beta.9` |
| `Magento_Checkout::cart.phtml` | `0.9.0-beta.11` |

**4. Layout names that are gone.** Delete this one **before** the update: a
file under `Magento_Paypal/layout/override/theme/Magentofullstackdev/hyperion/`
named `hyperion_checkout_cart_fragment.xml` or `hyperion_checkout_minicart.xml`.
Magento refuses an override whose parent file does not exist, and every page
of the theme fails.

| Gone | Use | Since |
|---|---|---|
| `hyperion.paypal.product.buttons`, `hyperion.paypal.cart.buttons`, `hyperion.paypal.minicart.buttons` | `hyperion.express.product.slot`, `hyperion.express.cart.slot`, `hyperion.express.minicart.slot` for the buttons, `hyperion.paypal.product.message` and `hyperion.paypal.cart.message` for the Pay Later text | `0.9.0-beta.7` |
| handle `hyperion_catalog_product_addtocart`, block `hyperion.addtocart.response` | nothing: the handle was never loaded | `0.9.0-beta.8` |
| arguments or a template set on `hyperion.topmenu.mobile` | `hyperion.topmenu.mobile.inline`, its child | `0.9.0-beta.9` |
| `hyperion.express.checkout` addressed in the content container | the same name, now a child of `hyperion.checkout` | `0.9.0-beta.9` |

**5. Markup and tokens.** `#hyperion-add-to-cart-indicator`,
`#hyperion-checkout-place-order` and `data-hyperion-coupon-children` are gone,
and `data-hyperion-dob-format` is `data-hyperion-date-format`. The unused
components `<hyperion-checkout>`, `<hyperion-image-zoom>` and
`<hyperion-rating>` left with `--zoom-scale`, `--checkout-border-radius`,
`--checkout-section-gap` and `--rating-star-size`. No design token was
removed. Three have another value, for contrast and for the system font of
each platform; a child theme that sets them keeps its own:

| Token | `0.9.0-beta.1` | Now |
|---|---|---|
| `--color-secondary` | `100 116 139` | `71 85 105` |
| `--color-error-hover` | `220 38 38` | `185 28 28` |
| `--font-family-base` | `ui-sans-serif, system-ui, sans-serif` | a longer list with the same first two names |

A theme that restyled the borders of form fields through `--color-subtle` sets
`--color-field`. All tokens are in [Tokens](./tokens.md).

**6. Product images.** Listing tiles are 4:5 since `0.9.0-beta.8` (they
follow `category_page_grid`), and the theme added
`category_page_grid_240`, `category_page_grid_600` and
`hyperion_gallery_400`, `_600`, `_800` and `_1200`. Run
`bin/magento catalog:images:resize` once. To keep another ratio, set those
ids in your `etc/view.xml` first
([Product image ratios](./child-themes.md#product-image-ratios)).

### Extensions

The contract is final: `checkoutConfig.hyperion.extensionApi` and
`API_VERSION` of the testing kit read `1.0` (`1.0-beta` from `0.9.0-beta.7`
on), and what is promised is written down in
[API stability](./api-stability.md). The checkout compares the major only, so
an extension written for `0.9.0-beta.7` or later runs unchanged; code of
yours that compares the whole string compares the major instead. An extension
or a payment renderer from before `0.9.0-beta.7` used the earlier client side
registry, which is gone: rewrite it as an entry of the renderer pool
([Extending Hyperion](./extensions.md), and note 3 of `0.9.0-beta.7` for what
became what).

Added since the first contract, all optional: kits and `keepAcrossMethods`
for shipping extensions (`0.9.0-beta.9`), `VaultManagementPool` for stored
payment methods and more of the testing kit (`0.9.0-beta.10`),
`fallback_route`, `description`, `logo` and
`PaymentMethodOptionsProviderInterface` for payment entries
(`0.9.0-beta.11`).

Two things to check in PHP code:

- **`@api`.** The marks were reviewed for 1.0. Several pools and builders
  that carried one as a class keep it on fewer methods or not at all, because
  a module reaches them through `di.xml` and not by calling them. What you
  call or extend must be listed in [API stability](./api-stability.md); the
  rest may change in a minor release.
- **`fallback_route`** of a payment entry may not be the success page any
  more. The entry works without it, and the log names it.

### Going back

Prepare it before the update: a database backup, the `composer.json` and
`composer.lock` of the running release, the installed VCL, and the child
theme at the matching commit. To return, put the store in maintenance mode,
then:

1. Restore `composer.json` and `composer.lock` and run `composer install`.
   Published archives never change, so the old lock file installs the old
   release (one written before `0.9.0-beta.6` was published may stop at
   [a checksum](#the-checksum-verification-of-the-file-failed)).
2. Restore the database backup. Orders placed since the backup are lost with
   it, so decide quickly. Where that is not acceptable, keep the database:
   the tables, attributes and settings of the newer release stay in it,
   unused.
3. Install the old VCL and reload Varnish.
4. Empty `generated/`, then `setup:upgrade`, `setup:di:compile`,
   `setup:static-content:deploy -f` and `cache:flush`.
5. Restart php-fpm when needed, leave maintenance mode and ban Varnish, as in
   [The usual steps](#the-usual-steps).

### Notes by release

Every line below is a summary of the "Upgrade notes" of that release in
[CHANGELOG.md](../CHANGELOG.md), where the details and the exact names are.
Read the rows after the version you run. The releases before `0.9.0-beta.5`
had no upgrade notes; the settings they added are in the table above.

| Release | VCL | Database | What to act on |
|---|---|---|---|
| `0.9.0-beta.5` | new | sample data only | `magento/framework ^103.0.8`; `head.additional` prints again, so look at the page head once; cart prices follow the tax display settings; the wordmark prints the store name; `CartData` rows changed |
| `0.9.0-beta.6` | same | none | new required core modules; preselected shipping method; typed checkout data kept in the browser; the discount row shows rule labels; the checkout controller extends core's; `CartData` options are a list; cart templates to merge |
| `0.9.0-beta.7` | same | none | payment methods without a renderer are hidden; express button containers; the payment renderer contract; pools in `etc/frontend/di.xml` only; two PayPal layout files removed; core containers print again, so blocks of other modules may appear; masked guest cart API answers less about a customer |
| `0.9.0-beta.8` | new | sample data only | new image sizes; purge and debug rules; fragments render on their own handle; the cookie `hyperion_state` for your cookie notice; header, listing, product and cart templates to copy again; menu depth setting; image settings at default scope only |
| `0.9.0-beta.9` | same | tables and attributes | phone menu fragment and header limits; menu and checkout blocks moved; removed templates; order, success and estimator templates to merge; toast and form field markup; constructors |
| `0.9.0-beta.10` | new | none | Braintree methods that become visible; element `#hyperion-remembered-mobile` in the navigation drawer; message boxes, header grid and swatch roles; the left rail comes first in the markup; busy buttons use `aria-busy` |
| `0.9.0-beta.11` | same | none | element `#hyperion-sign-out-mobile` in the navigation drawer; the remembered visitor and pager templates; the footer keeps the id `hyperion-footer`; `postcss-selector-parser` in the child theme build |
| This release | same | none | `fallback_route` and the success page; generated meta descriptions; a price line per tax display; the API version string; `@api` marks; `pnpm-workspace.yaml` |

## "The checksum verification of the file failed"

Composer records the checksum of every archive in `composer.lock` and compares
it on each install. On a `magentofullstackdev/*` archive the error has one of
two causes:

- **A `composer.lock` written before `0.9.0-beta.6` was published.** The
  archives of the earlier releases were built again at that publication and
  got other checksums under the same addresses. `composer update --lock`
  writes the current checksums into the lock file without changing a version.
  Do it once on a development machine, commit the lock and deploy again. From
  `0.9.0-beta.7` on a published archive is never built again.
- **A damaged or foreign copy in Composer's local cache.** `composer
  clear-cache` empties it, and the next install downloads the archive again.

## The address of the Composer repository

Up to `0.9.0-beta.9` it was `https://magentofullstackdev.github.io/hyperion/`.
That address redirects to `https://repo.hyperionfront.dev/`, and Composer
follows the redirect for the index, the package metadata and the archives, so
a project that names the old address, and a `composer.lock` with the old
archive URLs, keep working. Switch when convenient:

```bash
composer config repositories.hyperion composer https://repo.hyperionfront.dev/
composer update --lock
```

The second command writes the new archive URLs into the lock file (same
archives, same checksums).
