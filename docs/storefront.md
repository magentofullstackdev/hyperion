# How the storefront behaves

What the theme does on its own once it is assigned: listings, tiles, the
product page, search, the header, motion and the performance rules behind
them. Settings are named by their configuration path; their scope, default
and admin label are in [Configuration](./configuration.md). Template
contracts for overrides are in [Child themes](./child-themes.md).

## Listings

Category pages and search results share one listing: the same toolbar, the
same tile template and the same fragment endpoints
(`hyperion/category/filter`, `hyperion/catalog/search`).

**Filters.** From 768 px (`md`) the layered navigation is the rail beside the
grid, as in core. With a left rail (the page layouts "2 columns with left
bar" and "3 columns") it comes before the main column in the markup, so the
Tab key and a screen reader reach it before the products, and its first stop
is "Skip to product list", shown while it has the focus. Below 768 px it is a drawer
(`<hyperion-dropdown id="hyperion-filter-drawer" drawer-below="md">`) opened
from a sticky Filter and Sort bar (`Magento_Catalog::product/list/filter-bar.phtml`)
that also carries the sort select and a row of active filter chips. A filter
chosen in the open drawer updates the grid behind it; the footer's "Show N
products" button closes the drawer, returns the focus to the Filters button
and scrolls to the top of the results. Without JavaScript the Filters and
"Show N products" buttons are hidden and the layered navigation is part of
the page. Category pages with the page layout "1 column" or "Empty" show the filters as an
inline row above the grid.

**Sort, page size, grid and list.** Every toolbar, pager and filter control is
a plain link or form that htmx turns into a fragment request: only the grid
and the layered navigation are swapped. The fragment answer names the PUBLIC
listing URL (`HX-Push-Url`), so the address bar always shows a URL that opens
the same state as a full page, and Back and Forward reload that URL (htmx
keeps no history snapshot). The listing controls share one request queue: a
newer sort, filter or page request replaces the one in flight. One visually
hidden status line (`[data-hyperion-listing-status]`) announces the new count
after each swap.

**Loading modes.** `hyperion/catalog/infinite_scroll` picks one of three, and
a category can override it in its Display Settings:

| Mode | What the shopper sees |
|---|---|
| Disabled | the pager, with first and last page links and jump links (core's "Pagination Frame Skip") |
| Load more button | a "Load more" link under the products that appends the next page |
| Automatic on scroll | the next page is appended when the end of the products comes into view; after `hyperion/catalog/infinite_scroll_auto_pages` automatic loads (counted from the page the listing was opened at) the Load more link takes over, so the footer stays reachable; 0 never stops |

While more pages are appended the address is replaced with the URL of the
last appended page, so a reload or a shared link opens page N. A listing
opened at page N shows a "Load previous products" link above the tiles: it
inserts the page before without moving the products in view, and the status
line names the range ("Showing 13 to 36 of 50 products").

**Back from a product.** A click on a tile records the listing URL, the
product and the position of its tile in `sessionStorage`
(`hyperion_listing_return`, one record per tab). When Back reloads that
listing, the tile is put back at the same distance from the top of the
window, without fetching the earlier pages again. Pages are not kept in the
browser's back / forward cache (the edge sends `no-store` to the browser),
so this restore is what the shopper sees; see
[Known limitations](./known-limitations.md).

**Remembered toolbar values.** With core's "Remember Category Pagination"
(`catalog/frontend/remember_pagination`) on, the sort, direction, page size
and mode a shopper chose apply to the fragment swaps of category and search
pages too. Each remembered combination is one more variation of the page
cache, and a fragment answer that changes a remembered value is private.
With the setting off (the default) the toolbar state lives in the URL only.

## Product tiles

One template, `Magento_Catalog::product/list/tile.phtml`, renders the tiles
of category and search grids and of the CatalogWidget product lists.

| Part | Behavior |
|---|---|
| Image | the ratio of the `category_page_grid` image id of the theme's `etc/view.xml` (4:5 by default), with `category_page_grid_240` and `category_page_grid_600` as the other `srcset` candidates; the whole image is shown, never cropped. With a mouse a grid tile of a category shows the product's second gallery image on hover (requested on the first hover only); touch screens never swap |
| Badges | at most two on the image, from `hyperion/catalog/tile_badges`: "New" inside the product's "Set Product as New" dates, the discount in percent, and "Only N left" for low stock (not selected by default) |
| Wish list and compare | icon buttons on the image (compare from `md`); their filled state on a cached page comes from the header state answer |
| Rating | stars and the review count; a product without reviews prints "Be the first to review this product", linked to its review form, while reviews are on. Below 768 px the row is left out while `hyperion/catalog/tile_hide_rating_mobile` is Yes (the default) |
| Color dots | up to five, for configurable products with quick add on: each opens the product page with that color selected; with a mouse a dot shows its variant image |
| Add to Cart | while `hyperion/catalog/add_to_cart_from_listing` is on: a direct form for a product that needs no choice, a "Choose options" link otherwise |

Every tile keeps the same row heights whether a rating, dots or badges exist,
so the rows of a grid line up and nothing moves when the page settles.

**The Add to Cart button** has three states in the same box: its label, the
busy text ("Adding to cart...") while the request runs, and "Added" for a
moment after a successful add. The same button is used on the product page,
its phone bar and the quick add dialog. A second press while the first
request runs is dropped.

**Quick add.** With `hyperion/catalog/quick_add` on (the default) and Add to
Cart from listings on, the "Choose options" link of a salable
configurable product opens a dialog in place: a card from 640 px, a bottom sheet on
phones. It lists every option of the product, preselects the option a
filtered listing already chose, keeps the image ratio of the tile and adds to
the cart without leaving the listing. A refused or failed add is reported in
the dialog's own line under the button. The link stays a real link to the
product page: a modified click (new tab), a page without JavaScript or a
script chunk that fails to load opens the product page. With quick add off,
the tile shows the option pickers instead.

## Product page

**Gallery.** A 4:5 stage built from the image ids `hyperion_gallery_400`,
`hyperion_gallery_600`, `hyperion_gallery_800` and `hyperion_gallery_1200`
(the theme's `etc/view.xml`; each picture is framed into the box, never
cropped), with a `sizes` value that follows the real column at every
breakpoint. The first image is the server's own image, painted before any
script. Only the active image and its two neighbors are downloaded; the
others load when they become a neighbor. Thumbnails show from `md`, dots
below it. The hover zoom appears only for a precise pointer and requests the
large image (`product_page_image_large`) on the first hover. The lightbox
(PhotoSwipe, loaded on first use) adds one history entry, so Back closes it.
With two or more images the scroll track is the gallery's one tab stop:
arrow keys, Home and End move through the images. A change of image is
announced ("Image 2 of 5"), in the page and in the lightbox.

**Swatches.** Each attribute is a labeled radio group (`role="radiogroup"`,
`aria-required`) whose options are buttons with `role="radio"` and
`aria-checked`, so a screen reader passes the arrow keys to it. One tab stop
per group: the arrow keys, Home and End move the focus without choosing,
Space and Enter choose; an option the other picks rule out stays reachable
with `aria-disabled`. A missing option is reported under its group before the
form is sent. Links of the
form `#<attributeId>=<optionId>` or `?<attributeCode>=<optionId>` preselect
options.

**Phone add bar.** Below 768 px a bar with the product name, the price and an
Add to Cart button (block `hyperion.product.sticky_atc`) slides in once the
main button leaves the screen. A hidden bar is not focusable; without
JavaScript it never shows.

**Size guide and buy box.** Configurable products with swatches show a "Size
guide" button under the options when the CMS block named in
`hyperion/catalog/size_guide_block` exists (default `hyperion_size_guide`;
an empty value hides the button); it opens in a dialog, served by the edge
cached `/hyperion/block/sizeguide`. An enabled CMS block with the identifier
`hyperion_pdp_buybox` shows under the Add to Cart button of every product
page. Saving either block purges the product pages.

**Availability.** The stock pill of the product page and the notice of the
chosen variant say "In Stock", "Only N left" (within
`cataloginventory/options/stock_threshold_qty`), "Available on backorder",
"Preorder: available from <date>" (product attribute "Available From",
`hyperion_available_from`, a date after today in the store's time zone) or
"Out of stock". With MSI the count is the salable quantity, reservations of
open orders included. The quantity field follows a product sold in decimal
quantities (step "any" or the quantity increment, a decimal keypad on
phones). Details and cache behavior: [Delivery](./delivery.md#stock-wording-on-the-product-page).

**Delivery estimate.** With the optional `HyperionDelivery` module and
`hyperion_delivery/estimate/enabled` on, a line under Add to Cart says
"Order within 2 h 15 min for delivery between ... and ...", computed in the
store's time zone from rules printed into the cached page; before its
script runs it shows a sentence without dates ([Delivery](./delivery.md#delivery-estimate-on-the-product-page)).

**Tabs.** The detail tabs are tabs from 768 px and an accordion below
(`<hyperion-tabs accordion-below="md">`); closed panels are
`hidden="until-found"`, so find in page and anchor links reach their content.

**Structured data.** JSON-LD only, no microdata:

| Document | Where |
|---|---|
| `Product`, or `ProductGroup` with up to 50 salable variants | every product page; `aggregateRating` and the 10 newest approved reviews while reviews are on |
| `BreadcrumbList` | every page with at least two breadcrumbs |
| `Organization` | every page, from Stores > Configuration > General > Store Information and the header logo |
| `WebSite` with a `SearchAction` | the home page |

The offer price is the price of the cached context (guests and crawlers see
the NOT LOGGED IN price). Brand, GTIN, shipping details and the return policy
come from the `hyperion/seo/*` fields (`brand_attribute`, `gtin_attribute`,
`shipping_rate` with `shipping_country`, `return_days`, `return_fees`), all
empty by default. One source per page: while the module `MageOS_Seo` is
enabled with its structured data on (`mageos_seo_general/structured_data/enabled`),
Hyperion prints none of these documents. Another SEO extension is not
detected: remove its documents or Hyperion's to keep one of each.

**Image transition.** In browsers with cross-document view transitions the
tile image grows into the product image on the way from a listing or a
product widget to the product page (`hyperion/performance/product_transition`,
Yes). Nothing moves under reduced motion, for a new tab, for a tile out of
view or while the quick add dialog is open.

## Search

The header search field is an ARIA combobox: the arrow keys move through the
suggestions while the focus stays in the field, Enter opens the active one
(or submits the search), Escape closes the panel and returns the focus to the
toggle. Ctrl or Cmd+K opens it unless the focus is in a field. Nothing is
requested for fewer than two characters, an answer already received on the
page is shown again without a request, and fast typing aborts the older
request.

| State | What the panel shows |
|---|---|
| Empty field (instant panel) | recent searches (with "Clear recent searches") and recently viewed products from the browser, popular terms and top categories from one edge cached request per page view |
| Typed query | products from the search engine with their Add to Cart or Select Options control (from 1024 px), popular terms and categories with their path; the controls of the cards follow the list of suggestions in the Tab order |

Below 1024 px (`lg`) the open panel is a sheet that covers the screen, with a
close button; the page behind it does not scroll and is inert. The sheet
lists the same suggestions as the desktop panel, without the Add to Cart and
Select Options controls of the product cards
([Known limitations](./known-limitations.md#other-notes)). Search tuning (typo tolerance, SKU
boosts, stop words, zero results) is in [Configuration](./configuration.md).

## Header, navigation and cart

**Autohide.** The header slides away while the page scrolls down and comes
back on any scroll up. Two settings, both Yes by default: phones and tablets,
below 1024 px (`hyperion/design/header_autohide`), and desktop, from 1024 px
(`hyperion/design/header_autohide_desktop`). The header carries
`data-hyperion-header-autohide` with the widths that are on (`mobile`,
`desktop` or both). It never hides while a drawer, the search panel, the
account menu or a panel of the desktop menu is open, while a control of the
header holds the keyboard focus (`:focus-visible`) or under reduced motion.
Focus that a tap left on a control, like the toggle of a drawer that was
closed, does not hold it.

**Drawers.** The phone menu, the filter drawer and the mini-cart have a title
and a close button, move the focus to their first control (never a text
field, which would raise the phone keyboard), make the rest of the page inert
and lock its scroll, and close on Escape, the backdrop or the close button.
The focus returns to the control that opened them.

**Menu.** The desktop menu (category tree or mega menu) opens with hover
intent: moving to another root item waits a moment, and an open panel stays
for 250 ms after the pointer leaves, so a diagonal move reaches it. On
keyboard and touch a root item with children opens from the small toggle
button next to its link (shown when it has the focus, and always on a device
without hover): Tab goes from a root link to its toggle and on to the next
root link, Enter or Space on the toggle opens or closes the panel and keeps
the focus there, Arrow Down opens it and moves to its first link, Escape
inside the panel closes it and returns the focus to the toggle (inside a
nested flyout it closes only that flyout), and Tab out of the panel closes
it. The focus alone opens nothing. On a touch screen a tap on a root link
follows the link, a tap on the toggle opens the panel. The root item of the
current page, or of the category above it, is underlined. CMS block items of a mega menu panel (a promotional image)
show their images in a 4:3 frame, loaded lazily. In the phone menu a
category with children opens with a "Shop all" link to the category itself.
The phone menu and the desktop menu are two edge cached fragments
([Varnish](./varnish.md#the-two-menu-fragments)); a menu item whose category
lies outside the store view's root category is not shown. Without
JavaScript the header links to the category list of the footer.

**Mini-cart.** The drawer fetches its content when the shopper hovers or
opens it (the express buttons inside load only once it is open), shows up to three
cross-sell products of the cart items (`hyperion/cart/minicart_crosssell`,
Yes), follows cart changes made in another tab and shows "We could not load
your cart." with "Try again" when its content fails. A visitor without a
session cookie triggers no request. A successful add shows a toast with a
"View cart" link, or opens the mini-cart instead with
`hyperion/cart/open_minicart_after_add`.

**Toasts and errors.** One toast placeholder per page (`#hyperion-notification`)
reports the result of an action: success, a refusal of the store (out of
stock, a missing option) and a failed request (network, server error, rate
limit, an expired session after a tab was left open). A toast shown while a
modal dialog is open moves into the dialog so it can be read and used. Two
places report their own failures instead of the toast: the quick add dialog
(the line under its button) and the checkout (the status of the section that
failed).

## Motion

Durations and curves are tokens of `@magentofullstackdev/hyperion-shared`
(`tokens/motion.css`), with Tailwind utilities of the same names
(`duration-fast`, `ease-out`, and so on):

| Token | Value | Used for |
|---|---|---|
| `--hyperion-motion-instant` | 80 ms | press feedback, hover color |
| `--hyperion-motion-fast` | 120 ms | fades, htmx swaps, the page cross-fade, small state changes |
| `--hyperion-motion-base` | 200 ms | menus, popovers, toasts, dialogs, accordions, drawer exits, the image transition |
| `--hyperion-motion-slow` | 320 ms | drawers and sheets entering, the lightbox |
| `--hyperion-ease-standard`, `-out`, `-in` | curves | moves, entries, exits |
| `--hyperion-ease-drawer` | curve | the drawers' entry, a spring-like curve that overshoots by less than 2% |

The patterns: an exit uses the next shorter duration than its entry with the
ease-in curve; pages cross-fade (cross-document view transitions, no
setting: a browser without them navigates as before); swapped content fades
in and the product grid dims while its next state loads; toasts, dialogs and
the search panel fade and rise; buttons scale slightly while pressed. Under
`prefers-reduced-motion: reduce` every duration token is 0.01 ms, view
transitions do not run and the hover and press scales are neutralized. The
only motion setting in the admin is the product image transition above.

## Performance

**Critical CSS.** The home and CMS pages, category and search results and the
product page inline a critical sheet built from the templates of their fold
and load the theme stylesheet without blocking; other pages link it
synchronously. How the sheets are built and checked:
[Development](./development.md#critical-css-per-page-type).

**Header state.** Pages are cached at the edge with the guest header. The
session state (account menu, counters, the cart badge, wish list and compare
membership) arrives in ONE request to `hyperion/header/state`, and only when
a session marker cookie exists (`private_content_version`,
`persistent_shopping_cart`, a non-empty `mage-messages`, `hyperion_state`). A
visitor without one sends no request and receives no session cookie. The
request runs again after a back / forward cache restore, after a cart change
in another tab and when a tab becomes visible after its markers changed.
Below 1024 px, where the header has no account menu, the same answer fills two
boxes of the navigation drawer. The one above its quick links
(`#hyperion-remembered-mobile`) holds "Signed in as" with the name of a
signed-in customer, or the greeting of a [remembered
visitor](./checkout.md#persistent-shopping-cart); the one below them
(`#hyperion-sign-out-mobile`) holds the "Sign Out" button of a signed-in
customer. Both are empty for a guest. Every answer sets them again, so they are
emptied after a sign-out in another tab.

**Fragments.** Listing swaps, the menu, the suggestions and the other
`/hyperion/*` fragments render on a layout of their own handle only, without
the page layout and the `default` handle, so a fragment costs a fraction of
a page render. Public fragments are cached at the edge with the cache tags
of what they show ([Varnish and caching](./varnish.md)).

**Speculation rules.** In Chromium browsers same-origin links are prefetched
on hover or pointer down (`hyperion/performance/speculation_prefetch`, Yes)
and, behind a separate flag, prerendered
(`hyperion/performance/speculation_prerender`, No). Excluded: the session
and action routes (checkout, customer account, wish list, compare, orders,
search, the store and currency switchers, the payment and fragment routes),
logout, links with a form key, a store switch parameter or an encoded return
URL, and links marked `data-hyperion-no-prefetch`, `hx-get`, `hx-post`,
`data-post`, `rel="nofollow"`, `download` or `target="_blank"`. A
prerendered page sends nothing to the server or to analytics before it is
shown.

**Scripts.** The head preloads the entry and the chunks it imports
statically, nothing else. Component chunks are requested
when their element is in the page, when the shopper shows intent (the search,
the size guide, the quick add link) or, for the header drawers and the toast,
on every page once the stylesheet applies; small components and shared code
are bundled into four chunk groups (`header`, `lists`, `express`,
`product-bar`). A cold first load of the sample pages (analytics, reCAPTCHA
and express buttons off) requests 7 scripts on the home page, 11 on a
category, 14 on a product page and 5 on an empty cart. Third-party scripts
(PayPal, reCAPTCHA, Braintree, Google Maps, gtag.js) never load with the
page: they wait for a first interaction, an idle moment after the page load
(gtag.js and the Tag Manager container, unless the load policy is
`immediate`, [Analytics and consent](./analytics.md#loading)) or their
element nearing the screen.

**Budgets.** `node e2e/pw-perf.mjs <baseUrl> --assert` (from `frontend/`)
loads the home page, a category, the search results, a product page and the
empty cart cold and fails when a page goes over its limit:

| Measure | Limit |
|---|---|
| Script requests, cold first load | home 10, category 14, product 18, cart 8 |
| Document size, uncompressed | category and search 350,000 B, product 260,000 B |
| Entry chunk and its static imports, gzip (with `--manifest <theme web/manifest.json>`) | 18,819 B |

Explicit pages are written `role=/path` (`category=/gear/bags.html`);
`--json <file>` writes the result. Layout shift has its own gate,
`pw-cls.mjs` ([Development](./development.md#layout-shifts-and-motion)).
