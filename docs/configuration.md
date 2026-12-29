# Configuration

Hyperion adds one tab, "Hyperion Theme", to Stores > Configuration with five
sections: Hyperion Theme, Catalog Mode, Checkout, Images and Search, and a
sixth, Delivery, while the optional `HyperionDelivery` module is installed.
The optional `HyperionStorePickup` module adds a group to the Checkout
section and a field to the Anti-Abuse Shield. Every field is listed below
with its path for `bin/magento config:set <path> <value>`. The second part of
this page lists the core Magento settings Hyperion reads and that change what
the storefront shows.

## Hyperion Theme (`hyperion`)

ACL resource `Magentofullstackdev_HyperionCore::config`. Scope: default,
website, store view.

| Group | Field | Path | Default | Meaning |
|---|---|---|---|---|
| Catalog | Add to Cart from Listing Page | `hyperion/catalog/add_to_cart_from_listing` | 1 | 1 renders the Add to Cart button (and, for configurables, the quick add link or the inline swatch picker, see "Quick add on product tiles") on the product tiles of category listings, search results and product widgets. 0 removes the button from the tiles; they only link to the product page, which keeps its own button. Flush the page cache after changing it. |
| Catalog | Maximum Active Filters per Request | `hyperion/catalog/max_active_filters` | 5 | Category pages, the layered navigation fragment and search results refuse a request that activates more filter attributes than this (HTTP 400, `noindex`): combinatorial filter URLs are a bot pattern, not a shopper's. Query parameters that are neither a filterable attribute, `cat`, `price`, nor a toolbar / marketing parameter (`p`, `q`, `product_list_*`, and the marketing list the Varnish VCL strips: `utm_*`, `gclid`, `fbclid`, ...) are always dropped from the request before the layer runs. Toolbar values are validated too, see "Listing URLs" below. A category page with two or more filters is served with `X-Robots-Tag: noindex, nofollow` and the matching robots meta tag; the grid fragment hands the directive of the pushed URL to the page as an HTMX trigger (`hyperion:listing-robots`), so the meta follows the filters applied in place. 0 disables the limit. |
| Catalog | Infinite Scroll | `hyperion/catalog/infinite_scroll` | `disabled` | How category listings and search results load the next pages. `disabled`: the pager. `button`: a "Load more" link under the products appends the next page in place (a real link to `?p=N+1`, so crawlers and visitors without JavaScript still paginate), with a status line "Showing X of Y products" announced to screen readers; the keyboard focus moves to the new link. `scroll`: the next page loads by itself when the visitor reaches the end of the products. Every category can override the value in its Display Settings (attribute `hyperion_infinite_scroll`, store view scope, "Please select" = follow the configuration); the search results page follows the configuration only. Each appended page replaces the address with its own URL (`?p=N`), so a reload or a shared link opens that page, which then shows a "Load previous products" link above the tiles. Flush the page cache after changing it. |
| Catalog | Automatic Loads Before the Button | `hyperion/catalog/infinite_scroll_auto_pages` | 3 | In the `scroll` mode, after this many pages loaded on scroll the "Load more" link stops loading by itself and waits for a click, so the footer stays reachable. Counted from the page the listing was opened at (`?p=3` with 2 loads pages 4 and 5 by itself). 0 loads every page automatically. |
| Catalog | Quick add on product tiles | `hyperion/catalog/quick_add` | 1 | While "Add to Cart from Listing Page" is on, a configurable tile shows up to five color dots (links to the product page with that color selected) and a "Choose options" link that opens the quick add dialog instead of the option pickers on the tile. 0 restores the pickers. Flush the page cache after changing it. |
| Catalog | Product tile badges | `hyperion/catalog/tile_badges` | `new,sale` | Multiselect, at most two badges per tile: `new` (inside the product's Set Product as New dates), `sale` (the discount in percent), `low_stock` ("Only N left" under `cataloginventory/options/stock_threshold_qty`; it reads the stock of every tile). Empty shows no badge. Flush the page cache after changing it. |
| Catalog | Hide Reviews on Product Tiles on Phones | `hyperion/catalog/tile_hide_rating_mobile` | 1 | Below 768 px listing tiles leave out their rating row; the product page and the quick add dialog keep it. Refresh the page cache after changing it. |
| Catalog | Size guide CMS block | `hyperion/catalog/size_guide_block` | `hyperion_size_guide` | Identifier of the CMS block the "Size guide" button of a configurable product page with swatches opens (served by `/hyperion/block/sizeguide`). The button shows only while an enabled block with this identifier exists for the store view; empty hides it. |
| Catalog | Backorder Notice Without Customer Notification | `hyperion/catalog/show_backorder_notice` | 0 | A product with nothing left on hand whose Backorders setting is "Allow Qty Below 0 and Notify Customer" always shows "Available on backorder" on the product page and for the chosen variant; 1 shows it for "Allow Qty Below 0" too. Not part of the block cache key: refresh the Blocks HTML output and Page Cache types after changing it ([Delivery](./delivery.md#stock-wording-on-the-product-page)). |
| Cart | Open the mini-cart after adding a product | `hyperion/cart/open_minicart_after_add` | 0 | 1 opens the mini-cart drawer after a successful Add to Cart instead of showing the confirmation toast. |
| Cart | Show cross-sell products in the mini-cart | `hyperion/cart/minicart_crosssell` | 1 | Up to three cross-sell products of the cart items, rendered when the mini-cart opens (block `hyperion.minicart.crosssell`). |
| Cart | Show the free shipping progress | `hyperion/cart/free_shipping_bar` | 0 | Default and website scope. A line with a progress bar in the cart summary and the mini-cart: the amount still missing for free shipping, or that the cart ships free ([Delivery](./delivery.md#free-shipping-line)). |
| Cart | Free shipping threshold | `hyperion/cart/free_shipping_threshold` | (empty) | Default and website scope. In the base currency. Empty: the minimum order amount of the Free Shipping carrier while that carrier is enabled. Cart price rules that grant free shipping are not read for a threshold. |
| Cart | Amount compared with the threshold | `hyperion/cart/free_shipping_basis` | `auto` | Default and website scope. `excl` (subtotal after discounts), `incl` (with tax) or `auto` (follows "Include Tax to Amount" of the Free Shipping carrier). |
| Cart | Apply the cheapest rate of a cart estimate | `hyperion/cart/estimate_autoselect_cheapest` | 0 | Default and website scope. When the shopper estimates shipping in the cart without choosing a method, the cheapest rate is applied, so the totals include it. |
| Cart | Show the cheapest shipping rate in the cart totals | `hyperion/cart/show_shipping_estimate_row` | 1 | Default and website scope. While no shipping method is chosen, the cart totals show the cheapest rate already estimated as "Shipping from", not added to the total ("Order Total (shipping not included)"). 0: they say that shipping and taxes are calculated at checkout. |
| Design | Hide the header while scrolling down on phones and tablets | `hyperion/design/header_autohide` | 1 | Below 1024 px the sticky header slides out of view while the page scrolls down and comes back on the first scroll up. 0 keeps it visible. Flush the page cache after changing it. |
| Design | Hide the header while scrolling down on desktop | `hyperion/design/header_autohide_desktop` | 1 | The same from 1024 px. The header stays while the account menu, the search panel or a panel of the menu is open. 0 keeps it visible. Flush the page cache after changing it. |
| Navigation | Category Menu Depth | `hyperion/navigation/max_depth` | 4 | Category levels the top menu and the phone menu show, counted from the top level categories; 0 shows every level. A menu built in Content > Menu sets its own depth per item. Replaces core's `catalog/navigation/max_depth`, which Hyperion no longer sets or reads. Flush the page cache and the block cache after changing it. |
| SEO | Generate a missing meta description | `hyperion/seo/meta_description_fallback` | 1 | A category, product or CMS page (home included) whose meta description is empty gets one made from its own text: the category description, the product short description (or description), the CMS content; tags, scripts and `{{...}}` directives removed, entities decoded, cut at a word boundary within 160 characters. The order is: the value typed in the admin, the text of the page, the store default of Content > Design > Configuration > HTML Head (for a page without text). The `<title>` needs no fallback: core already builds it from the entity name when the meta title is empty. |
| SEO | Brand Attribute Code | `hyperion/seo/brand_attribute` | (empty) | Product attribute whose value is the `brand` of the product JSON-LD (for example `manufacturer`). Empty: no brand. |
| SEO | GTIN Attribute Code | `hyperion/seo/gtin_attribute` | (empty) | Product attribute that holds the GTIN (EAN, UPC, ISBN); printed as `gtin` only when the value is 8 to 14 digits. Empty: no GTIN. |
| SEO | Return Window in Days | `hyperion/seo/return_days` | (empty) | Adds a `hasMerchantReturnPolicy` to the offers: a number of days, or 0 for "no returns". Empty: no return policy. |
| SEO | Return Fees | `hyperion/seo/return_fees` | (empty) | `free` or `customer` (paid by the customer), published with the return window. |
| SEO | Shipping Rate for Structured Data | `hyperion/seo/shipping_rate` | (empty) | Standard shipping cost in the base currency (converted to the display currency of the page), published as `shippingDetails` together with the country below. Not read from the carriers. Both fields set, or no shipping details. |
| SEO | Shipping Country for Structured Data | `hyperion/seo/shipping_country` | (empty) | Destination country of the shipping rate; also the country of the return policy (the store's default country otherwise). |
| Performance | Prefetch Pages on Hover | `hyperion/performance/speculation_prefetch` | 1 | Prints speculation rules that let Chromium browsers fetch a same-origin page while the pointer rests on its link. Checkout, account, wish list, compare, search, the store and currency switchers, payment and Hyperion fragment routes, links with a form key or a store switch parameter and links marked as actions (`data-post`, `hx-get`, `hx-post`, `rel="nofollow"`, `download`, `target="_blank"`, `data-hyperion-no-prefetch`) are never prefetched. Other browsers ignore the rules. |
| Performance | Prerender Pages on Hover | `hyperion/performance/speculation_prerender` | 0 | Experimental: the same links are rendered in the background, scripts included; analytics and the header state request wait until the page is shown. Measure the Varnish load and the analytics before enabling it. |
| Performance | Animate the Product Image from Listings to the Product Page | `hyperion/performance/product_transition` | 1 | In browsers with cross-document view transitions the tile image grows into the product gallery on the way to the product page. Nothing moves under reduced motion. |
| Anti-Abuse Shield | Rate Limit Search and Filter Requests | `hyperion/security/rate_limit_enabled` | 1 | Counts the requests that reach PHP (a Varnish HIT is free) per client address in 10 second windows and answers HTTP 429 with `Retry-After: 10` above the limits below. |
| Anti-Abuse Shield | Search Requests per 10 Seconds | `hyperion/security/search_suggest_limit` | 30 | Budget of one client for `hyperion/search/suggest` and, counted separately, for the search results page. 0 disables the limit. |
| Anti-Abuse Shield | Search Popularity Requests per 10 Seconds | `hyperion/security/search_log_limit` | 6 | Budget of one client for the request that counts the term of a search results page served from the page cache (`hyperion/search/log`, one per results page view, the rate limit group `search_log`). A term is counted once per client and store every 5 minutes. 0 disables the limit. |
| Anti-Abuse Shield | Filter Requests per 10 Seconds | `hyperion/security/catalog_filter_limit` | 25 | Budget of one client for `hyperion/category/filter` and for category pages that carry filter or unknown parameters. 0 disables the limit. |
| Anti-Abuse Shield | Cart Estimate Requests per 10 Seconds | `hyperion/security/cart_estimate_limit` | 10 | Budget of one client for the shipping estimate of the cart page (`hyperion/cart/estimate`, the rate limit group `cart_estimate`): every estimate asks the carriers. Above it the route answers HTTP 429 with `Retry-After`. 0 disables the limit. The field and its default are declared by `HyperionCheckout`, which owns the route; it shows in this group while "Rate Limit Search and Filter Requests" is on, and that switch governs it too. |
| Anti-Abuse Shield | Cart Summary Requests per 10 Seconds | `hyperion/security/cart_summary_limit` | 20 | Budget of one client for the cart summary that express buttons read (`hyperion/cart/summary`, the rate limit group `cart_summary`). Above it the route answers HTTP 429 with `Retry-After`. 0 disables the limit. Declared by `HyperionCheckout` like the field above, shown while "Rate Limit Search and Filter Requests" is on, and governed by that switch too. |
| Anti-Abuse Shield | Pickup Store Searches per 10 Seconds | `hyperion/security/pickup_search_limit` | 30 | Declared by the optional `HyperionStorePickup`, shown while "Rate Limit Search and Filter Requests" is on. Budget of one client for the pickup location search of the checkout (`/V1/inventory/in-store-pickup/pickup-locations`, REST only, the rate limit group `pickup_search`). 0 disables the limit ([Delivery](./delivery.md#the-search-route-and-rate-limiting)). |
| Anti-Abuse Shield | Review List Requests per 10 Seconds | `hyperion/security/review_list_limit` | 30 | Budget of one client for the review list pages the product page loads (`/hyperion/review_product/listajax`, the rate limit group `review_list`). 0 disables the limit. |
| Anti-Abuse Shield | Trusted Proxy Addresses | `hyperion/security/trusted_proxies` | (empty) | Default scope only. The reverse proxies in front of PHP (Varnish, the TLS terminator), as addresses or CIDR ranges (`192.0.2.0/24`, `2001:db8::/64`), one per line or comma separated; addresses are compared in binary form (an IPv4 mapped IPv6 address equals its IPv4 address) and a port suffix in `X-Forwarded-For` is ignored. The client address is then the rightmost `X-Forwarded-For` entry that is not a proxy. Leave empty when PHP sees the clients directly (a public peer): the header is then ignored. Left empty behind a proxy on a private network, the budget is keyed by the proxy address plus the forwarded address left after skipping the literal IPs of `http_cache_hosts` and at most one more hop in the proxy's subnet: a best effort that guesses the topology, so set this list in production. IPv6 clients share one budget per /64 network. `bin/magento hyperion:shield:whoami --peer=<REMOTE_ADDR> [--xff="<X-Forwarded-For>"]` prints the client key a request would get (read only). |
| Anti-Abuse Shield | Cache Debug Token | `hyperion/security/debug_token` | (empty) | Default scope only. A reference value documented next to the `debug` ACL of the Hyperion VCL ([Varnish](./varnish.md#the-vcl)); Varnish decides by that ACL and PHP does not read the value. |
| Footer | Terms & Conditions CMS Page Identifier | `hyperion/footer/terms_cms_identifier` | `terms-and-conditions` | Identifier of the CMS page linked as Terms of Service in the footer. The link is omitted when the page does not exist or is inactive. `setup:upgrade` creates the default page as a placeholder when no page with that identifier exists (data patch `HyperionNavigation\Setup\Patch\Data\CreateTermsPage`): edit its content or point the setting to your own page. |
| Footer | Privacy Policy CMS Page Identifier | `hyperion/footer/privacy_cms_identifier` | `privacy-policy-cookie-restriction-mode` | Identifier of the CMS page linked as Privacy Policy in the footer (the default is the page the Luma sample data creates). |
| Google Tag Manager | Enable Google Tag Manager | `hyperion/gtm/enabled` | 0 | Loads a Tag Manager container in place of the Google tag of Sales > Google API. **The container wins:** while it is on with a valid ID, no measurement ID, Google Ads ID or label of `google/gtag/*` is printed or sent; configure the GA4 tag and the Ads conversion inside the container ([Analytics and consent](./analytics.md)). |
| Google Tag Manager | Container ID | `hyperion/gtm/container_id` | (empty) | `GTM-` followed by at least four uppercase letters or digits; another value is refused on save, and without a valid ID the container stays off. |
| Google Tag Manager | Script Origin | `hyperion/gtm/script_origin` | `https://www.googletagmanager.com` | Only for a server-side tagging domain: an `https` address with the host name only (no port, path, query or fragment). Empty means the default. A custom origin is added to the storefront's Content Security Policy (`script-src`, `connect-src`, and `frame-src` with the frame below) from the configuration. |
| Google Tag Manager | Load Policy | `hyperion/gtm/load_policy` | `interaction` | When the Google script is requested: `interaction` (the first sign of a visitor using the page, else the idle moment), `idle` (after the window `load` event, 4 seconds and an idle moment of the browser) or `immediate` (with the page). Also for the direct Google tag. |
| Google Tag Manager | Consent Mode | `hyperion/gtm/consent_mode` | `basic` | Google Consent Mode v2 while Cookie Restriction Mode is on, also for the direct Google tag. `basic`: nothing loads from Google before the visitor allows cookies; `advanced`: the script loads by the load policy with every consent signal denied until then; `off`: no consent signal (your own consent platform sends them), the script still waits for Allow Cookies. |
| Google Tag Manager | Container Frame for Visitors without JavaScript | `hyperion/gtm/noscript_iframe` | 0 | Prints the container's `<noscript>` frame; never while Cookie Restriction Mode is on (the frame loads before any consent). |

The SEO fields from Brand Attribute Code on feed the product JSON-LD of the
product page; they print nothing while the structured data of `MageOS_Seo`
is on. The SEO, Design, Performance and Google Tag Manager settings change
the markup of cached pages: flush the page cache after changing them.

The module also changes core defaults in its `config.xml`:
`dev/js/minify_exclude/hyperion_build` /
`dev/css/minify_exclude/hyperion_build`, which keep Magento's minification
away from the build output ([Minification](./production.md#minification)).
It no longer sets core's `catalog/navigation/max_depth`: the menu depth is
`hyperion/navigation/max_depth` above.

### Listing URLs

Category and search URLs are normalized before the layer runs, so a crafted
or outdated URL cannot ask the engine for something the store does not
offer:

| Parameter | Accepted values | Otherwise |
|---|---|---|
| `product_list_order` | a sort order of the catalog configuration (the attributes "Used for Sorting in Product Listing", `position`) or `relevance` | dropped (the default sort applies). A sort order that only a plugin on the toolbar block adds is dropped too: register it through the catalog configuration |
| `product_list_dir` | `asc`, `desc` | dropped |
| `product_list_mode` | `grid`, `list` | dropped |
| `product_list_limit` | one of the "Products per Page on Grid / List Allowed Values" of the mode, or `all` when `catalog/frontend/list_allow_all` is on | dropped |
| `p` | a page inside the engine's result window (10000 results) for the page size in effect | clamped; a page past the end renders a message with a link, never an error |

A category request that needed this normalization counts against
`hyperion/security/catalog_filter_limit`, like a request with unknown
parameters; marketing parameters never count. Sort, direction, mode, page
size, the pager and "Load more" keep the active layered navigation filters.

### Footer and brand

There is no setting for the brand text: the header and footer wordmark and
the accessible name of the logo link ("<name> Home") use Stores >
Configuration > General > Store Information > Store Name, then the store
group name, the website name, and finally the host of the base URL. An
uploaded logo (Content > Design > Configuration > Header) replaces the
wordmark in the header.

**Announcement bar.** A CMS block with the identifier `hyperion_announcement`
(Content > Blocks, enabled and assigned to the store view) prints as one line
above the header and scrolls away with the page. No module creates it: add it
when you need it. Without the block, or while it is disabled, nothing is
printed. A child theme that never wants the bar removes the block
`hyperion.header.announcement.block` by name
([Overriding layouts](./child-themes.md#overriding-templates-and-layouts)).

The paragraph under the footer logo is the optional CMS block with the
identifier `hyperion-footer-about` (active, assigned to the store view);
without it nothing is printed there (the optional `HyperionSampleData`
module creates it with a sample sentence). The Customer service column lists the
four designed links (contact, orders and returns, privacy, terms) followed
by the links modules add to core's `footer_links` block (Advanced Search,
Search Terms when `catalog/seo/search_terms` is on, RSS when
`rss/config/active` is on); see [Child themes](./child-themes.md#footer-links)
to remove or add one.

## Catalog Mode (`hyperion_catalog_mode`)

Module `Magentofullstackdev_HyperionCatalogMode`, ACL resource
`Magentofullstackdev_HyperionCatalogMode::config`. Scope: default, website,
store view. Catalog mode turns the store into a browsable catalog for
everybody who is not in an allowed customer group: prices stay visible,
buying does not.

| Group | Field | Path | Default | Meaning |
|---|---|---|---|---|
| General | Enable Catalog Mode | `hyperion_catalog_mode/general/enabled` | 0 | Master switch. |
| General | Allowed Customer Groups | `hyperion_catalog_mode/general/allowed_customer_groups` | (empty) | Multiselect of every customer group including NOT LOGGED IN; comma-separated ids on the CLI (`0,1,2`). Only these groups may buy. Leave NOT LOGGED IN out to require a login before buying; with no group selected nobody can buy. |
| General | Apply to REST and GraphQL APIs | `hyperion_catalog_mode/general/enforce_api` | 0 | Default and website scope. Also refuses cart additions and orders sent through REST and GraphQL for a group that may not buy. Integrations and admin tokens are never restricted. |

For a restricted visitor the theme does not render: the Add to Cart form on
the product page (a short notice takes its place: "Please log in to purchase
items." for guests, "Your account is not allowed to purchase items." for
customers), the Add to Cart buttons on category, search and widget tiles, on
the compare page and the wishlist pages, the PayPal buttons, the reorder
links and the form of the Recently Ordered sidebar (account pages only), and
the mini-cart in the header. The
storefront routes `checkout/*` (cart, cart actions, checkout, success page),
`multishipping/*`, the Hyperion mini-cart and cart fragment endpoints, the
requests that fill the cart another way (wish list and shared wish list to
cart, `sales/order/reorder`, `sales/guest/reorder`, instant purchase) and the
actions of the PayPal, Braintree and Payment Services modules a shopper calls
to pay or to store a card answer with a redirect to the login page (guests) or the
account dashboard (customers) and the same message; HTMX requests get it as
an `HX-Redirect` header. Everything else (wishlist, compare, account,
reviews, product alerts, deleting a stored payment method) keeps working. The
addresses a payment service calls itself (webhooks, shipping callbacks,
instant payment notifications, the Apple Pay domain file) and the pages a
hosted payment form returns to are never guarded. An order a restricted group
submits on the storefront by any other path is refused before it is saved.

The decision is made per request from the customer group and is part of
the page cache variation (`X-Magento-Vary` carries the group of logged-in
customers), so cached pages are correct per group. Flush the page cache
after changing these settings.

The web API (`/rest/V1/carts/mine/*`, `/rest/V1/guest-carts/*`, `/graphql`)
is not guarded by default. With "Apply to REST and GraphQL APIs" on, adding
to a cart and placing an order are refused there too (REST answers 401 with
the same message, GraphQL an error of category `graphql-authorization`): a
customer is judged by the group of the account, a call without a token as NOT
LOGGED IN. SOAP is not covered.

Other modules can add their own rule without touching a template:
implement `Magentofullstackdev\HyperionCore\Model\Purchase\RestrictionInterface`
and register it on `Magentofullstackdev\HyperionCore\Model\Purchase\Availability`
(argument `restrictions`) in `etc/frontend/di.xml`; templates read the
result through the `Purchase` view model. See [Development](./development.md).

## Search (`hyperion_search`)

Module `Magentofullstackdev_HyperionSearch`, ACL resource
`Magentofullstackdev_HyperionSearch::config`. Scope: default, website, store
view. The module serves the header autocomplete (`hyperion/search/suggest`)
and tunes the engine queries of the search results page; it needs
Elasticsearch or OpenSearch (the only engines of Magento 2.4.4+). The dropdown
has two columns from 1024px (a sidebar with the shopper's recent searches,
the popular search terms and the matching categories with their path; a
product column with the engine's total, a "View All (+N)" link for the
products it does not show and a four-column product grid) and stacks
vertically below that width, where the same products render as a compact
list. The typed query is bold wherever it occurs. The recent searches come
from the browser's `localStorage` (the last five terms the shopper submitted,
clicked or landed on, per store path), so the fragment stays public and
identical for every visitor; the signed-out page removes them
([Known limitations](./known-limitations.md#other-notes)).

| Group | Field | Path | Default | Meaning |
|---|---|---|---|---|
| Relevance | Typo Tolerance (Fuzziness) | `hyperion_search/general/fuzziness` | `auto` | `off`, `auto`, `1` or `2`: the edit distance the engine allows on the text fields ("jost dufle" still finds "Joust Duffle Bag"). AUTO allows one edit for words of 3 to 5 characters and two above; the first character must match. Quoted phrases stay exact. |
| Relevance | Minimum Query Length for Typo Tolerance | `hyperion_search/general/fuzzy_min_query_length` | 4 | Shorter queries are matched exactly. |
| Relevance | SKU Match Weight | `hyperion_search/general/sku_boost` | 3 | Multiplier on the relevance of exact and partial SKU matches. 1 keeps the engine's weights. |
| Relevance | Promoted SKUs | `hyperion_search/general/promoted_skus` | (empty) | Comma separated SKUs boosted to the top of the search results they match (never added to results they do not match). |
| Relevance | Promoted SKU Weight | `hyperion_search/general/promoted_boost` | 100 | Relevance multiplier of the promoted products (selected by product id, so it works whatever the analyzer of the SKU field). |
| Relevance | Stop Words | `hyperion_search/general/stop_words` | (empty) | Comma or space separated words removed from the query before it runs; the query is left untouched when only stop words remain. Per store view. |
| Relevance | Fallback on Zero Results | `hyperion_search/general/zero_results_fallback` | 1 | A search with no result shows the products of the engine's spelling suggestion ("did you mean", needs the core "Enable Search Suggestions" setting) or, for a multi-word query, of the longest word that matches; the matching categories (one query over all the words, shallowest first, at most four); and the top-level categories. |
| Zero Results | Maximum Fallback Terms | `hyperion_search/zero_results/max_candidates` | 4 | How many terms the fallback tries at most: the spelling suggestions of the engine first (at most two), then the longest words of the query. Each term is one engine request. The fallback is cached in the application cache for an hour per store, vary string and query, under the tag `HYPERION_SEARCH_SUGGEST`. |
| Autocomplete | Products | `hyperion_search/suggest/products` | 4 | Products in the dropdown (search engine results, best first); four fill one row of the desktop grid. 0 hides the section. |
| Autocomplete | Popular Search Terms | `hyperion_search/suggest/terms` | 4 | Search terms of the store that start with the query, with their result counts. 0 hides the section. |
| Autocomplete | Categories | `hyperion_search/suggest/categories` | 3 | Active categories whose name matches the query, with their path. 0 hides the section. |

The suggestions are public: Varnish keeps a fragment for an hour per
normalized query and `X-Magento-Vary` cookie, the application cache keeps the
rendered HTML for the same hour, and both are purged by the tags of the
products and categories they show. Both also carry the tag
`HYPERION_SEARCH_SUGGEST`, which is cleaned (application cache and Varnish)
every time the `catalogsearch_fulltext` indexer runs (a product save in
"Update on Save", the cron in "Update by Schedule", `indexer:reindex`), when a
category is saved or deleted, and when this configuration section is saved,
so a cached answer never outlives the index it was computed from. Only an
answer that shows at least one term, category or product is kept in the
application cache; an empty one lives at the edge only. The store's stop
words are removed from the query before the cache key, the engine query,
the highlight and the View All link. The product ids of the promoted SKUs
are resolved once and kept in the configuration cache (tag
`HYPERION_SEARCH_PROMOTED`, cleaned by a save of this section, a category
save or delete, every fulltext index run and a clean of the configuration
cache); every id travels in every search query, so keep the list to a few
hundred SKUs.

Search term popularity: core counts a term when PHP renders its results
page. A results page served from the page cache sends one
`POST hyperion/search/log` from its script (marker
`data-hyperion-search-beacon`), which counts the term once per client, store
and term every 5 minutes and keeps the result count the page was rendered
with; its budget is `hyperion/security/search_log_limit` above.

## Mega Menu (Content > Menu > Menu Management)

Module `Magentofullstackdev_HyperionMegaMenu`, ACL resources
`Magentofullstackdev_HyperionMegaMenu::menu` / `::group`. There is no system
configuration: the menus are built in **Content > Menu > Menu
Management**. Without a group the header shows the category tree, exactly as
before. The header picks the active group of the website and the device with
the highest priority; any group can also be placed on a page with the
"Hyperion Mega Menu" widget (parameters: group, device) or a layout block
(`Magentofullstackdev\HyperionMegaMenu\Block\Menu` with a `group_identifier`
argument).

| Where | Setting | Meaning |
|---|---|---|
| Group | Identifier | `main_navigation` is the usual header menu; any identifier works, the header takes the first active group that matches the website and the device (highest priority first). |
| Group | Menu Type | `Horizontal mega menu` (root items with a dropdown width of 2 or more open a full width 12 column panel), `Horizontal list with dropdowns`, `Vertical list` (for the widget and the footer). |
| Group | Websites, Devices, Priority | Where the group applies; `Devices` lets one group serve the desktop bar and another the mobile drawer. |
| Group | Root Category for the import | "Import from Categories" in the builder creates category items from this subtree (the default store's root when empty), keeping the hierarchy, at most four levels deep, in one transaction (a failure keeps nothing). The items get an empty title, so the menu shows each store view's live category name and follows renames (clearing the title of an item imported by an earlier release does the same). A category that already has a category item in the group, imported or added by hand, is skipped and its subcategories go under that item, so it can run again. |
| Item | Link type | Category, product (SKU), CMS page, CMS block (prints its content as a panel column), custom URL (`{storeurl}path`, a relative path, or an absolute URL), home, a label without link, and the system links (sign in, create an account, my account, cart, wish list, contact). Sign in and create an account are hidden for a signed in customer. |
| Item | Live subcategories | A category item renders its live subcategories (one to three levels, active and shown in the menu) after the items you add by hand: no import to repeat when the catalog changes. A subcategory you already added by hand is not listed twice: the item keeps its own title, badge and width and gains the live levels below it. |
| Item | Dropdown | On a root item of a mega menu group, 2 to 12 opens a full width panel whose sub-items are the columns (their own width, 3 of 12 when 0); "Panel in the site container" keeps the panel content as wide as the page container. |
| Item | Badge, color | `NEW`, `SALE`, `-20%` next to the title in the primary, danger, success, warning or neutral tone of the theme. |
| Item | Customer groups, Store views | Limit the item to customer groups and to store views (none selected = everybody, everywhere). An item created in a store view scope belongs to that store view. |
| Item | Open in, nofollow, CSS class | The anchor attributes. A save refuses a title or a target longer than 255 characters, a badge longer than 64 and a CSS class longer than 255. |
| Store view scope | Use Default Value | In a store view the builder edits the title, the badge, the target, the status and the order of a shared item behind "Use Default Value" checkboxes (one row per item and store view, no copies of the tree); the structure is edited in Default Config. |

The built tree is cached for an hour in the Blocks HTML output cache type
per group, store view, customer group, device, sign-in state and vary
string (`HyperionMegaMenu\Model\Cache\TreeCache`); the rendered menu is the
two menu fragments at Varnish (`/hyperion/navigation/menu` and its
`device/mobile/` form, [Varnish](./varnish.md#the-two-menu-fragments)). Both
are tagged with the group, the categories, the products, the pages and the
blocks the menu shows: saving any of them, or anything in the builder,
purges them; the menu itself purges no page. The footer of every page
carries tags of its own (`HyperionNavigation\Block\Footer`): a category
added, deleted or taken into or out of the menu, a save of one of the top
level categories the footer lists (at most four), a save of its about
block (`hyperion-footer-about`) and a save of its privacy or terms page
purge every cached page. A category item whose category lies outside the store view's root
category is not shown. The SKU of a product item and the identifier of a
CMS page item are matched without regard to letter case. A menu that failed
to build is never cached.

## Checkout (`hyperion_checkout`)

ACL resource `Magentofullstackdev_HyperionCheckout::config`. Scope: default,
website, store view. Groups: General, Shipping, Payment methods (default
scope only), Order Comment, Newsletter Opt-in and, with the optional
`HyperionStorePickup`, In-Store Pickup. The module also adds two fields to
the Anti-Abuse Shield group of the Hyperion Theme section, both listed
there: `hyperion/security/cart_estimate_limit` and
`hyperion/security/cart_summary_limit`, and the five Cart fields of the free
shipping line and the cart estimate.

| Group | Field | Path | Default | Meaning |
|---|---|---|---|---|
| General | Enable Lit Checkout | `hyperion_checkout/general/enabled` | 0 | 1 renders the Hyperion Lit single-page checkout on `/checkout`; 0 renders the stock Knockout checkout, which does not work on the Hyperion theme (it needs RequireJS). Flush the cache after changing it. |
| General | Keep Typed Checkout Data in the Browser | `hyperion_checkout/general/persist_drafts` | 1 | 1 keeps what the shopper typed in the checkout (email of a guest, addresses, selected methods, an unsent coupon code and gift message) in the `sessionStorage` of the browser tab, so a reload, a sign-in or an expired session does not lose it; cleared after the order and 60 minutes after its last change. Never a password, payment data or a CAPTCHA answer. 0 writes nothing. What is stored and the privacy note: [Checkout](./checkout.md#drafts-typed-data-kept-in-the-browser). |
| Shipping | Address fields that change shipping rates | `hyperion_checkout/shipping/rate_fields` | `country_id,region,postcode` | Multiselect. The checkout asks the carriers for rates again only when one of these fields changes. Country, state and postcode always count, whatever is selected; add City (`city`) and Street Address (`street`) for carriers that rate by them. An edit of any other field (a name, a telephone number) saves the address without asking for rates. |
| Shipping | Preselected shipping method | `hyperion_checkout/shipping/preselect` | `cheapest` | Which rate is selected for a shopper who has not chosen one when several are offered: `cheapest` (the lowest price including tax, the first one on a tie), `first` (the first method listed, the carriers' sort order) or `none` (the shopper chooses; Place Order names the missing method). A single offered method is always selected, and a method the shopper or the cart already chose is kept while it is offered. |
| Payment methods | Hidden payment methods | (none, read only) | | The active payment methods that no checkout renderer serves, per store view, with the time of the last check. They are not shown to shoppers ([Extending Hyperion](./extensions.md#methods-without-a-renderer)); `bin/magento hyperion:checkout:payments` checks again. |
| Order Comment | Let Shoppers Add a Comment | `hyperion_checkout/order_comment/enabled` | 0 | A comment field above Place Order; the comment goes to the order history, visible to the customer ([Checkout](./checkout.md#order-comment-and-newsletter-opt-in)). |
| Order Comment | Maximum Length | `hyperion_checkout/order_comment/max_length` | 500 | 1 to 5000 characters. |
| Newsletter Opt-in | Offer the Newsletter at Checkout | `hyperion_checkout/newsletter/enabled` | 0 | A newsletter checkbox in the contact step; needs `Magento_Newsletter`. Guests see it only when guest subscription is allowed, subscribed customers never. |
| Newsletter Opt-in | Ticked by Default | `hyperion_checkout/newsletter/checked_by_default` | 0 | A box ticked in advance is not valid consent under the GDPR. |
| Express Buttons | Most Buttons on the Product Page | `hyperion_checkout/express/max_buttons_product` | 2 | The first available buttons are shown in their sort order and the page reserves the height of those only. 0 shows none ([details](./payment-renderers.md#how-many-express-buttons-a-placement-shows)). |
| Express Buttons | Most Buttons in the Cart | `hyperion_checkout/express/max_buttons_cart` | 3 | As above. |
| Express Buttons | Most Buttons in the Mini-Cart | `hyperion_checkout/express/max_buttons_minicart` | 2 | As above. |
| Express Buttons | Most Buttons at the Top of the Checkout | `hyperion_checkout/express/max_buttons_checkout_top` | 3 | As above. |
| In-Store Pickup | Offer In-Store Pickup in the Checkout | `hyperion_checkout/store_pickup/enabled` | 1 | Website scope. Shows the choice between delivery and pickup while core's In-Store Pickup Delivery carrier is active (`carriers/instore/active`, off in core). 0 shows no pickup at all. Needs `HyperionStorePickup` ([Delivery](./delivery.md#in-store-pickup)). |
| In-Store Pickup | Stores per Search | `hyperion_checkout/store_pickup/search_limit` | 20 | Website scope, 1 to 50. |
| In-Store Pickup | Name on the Pickup Address | `hyperion_checkout/store_pickup/name_on_address` | `collector` | Website scope. `collector`: the name and telephone of the person who collects the order stay on the order's shipping address; `store`: the store's name, as core does. |
| In-Store Pickup | Show Availability per Store | `hyperion_checkout/store_pickup/show_availability` | 1 | Website scope. Each store says whether it holds every item of the cart. |
| In-Store Pickup | Map | `hyperion_checkout/store_pickup/map_adapter` | `none` | Website scope. A map adapter registered in `MapAdapterPool` ([Shipping extensions](./shipping-extensions.md#map-adapters)); `none` lists the stores without a map. |
| In-Store Pickup | Directions Link | `hyperion_checkout/store_pickup/directions_url` | an OpenStreetMap URL | Store view scope. `{lat}` and `{lng}` are replaced; empty hides the link. |
| In-Store Pickup | Distance Unit | `hyperion_checkout/store_pickup/distance_unit` | `auto` | Store view scope. `auto` (miles for English (United States) and English (United Kingdom), kilometers otherwise), `km`, `mi`. |

## Delivery (`hyperion_delivery`)

Module `Magentofullstackdev_HyperionDelivery` (optional), ACL resource
`Magentofullstackdev_HyperionDelivery::config`. What each setting does, with
examples: [Delivery and in-store pickup](./delivery.md#delivery-options).

| Group | Field | Path | Default | Scope |
|---|---|---|---|---|
| Dispatch Calendar | Order Cutoff | `hyperion_delivery/calendar/cutoff` | `14:00` | default, website |
| Dispatch Calendar | Handling Days | `hyperion_delivery/calendar/handling_days` | 1 (0 to 60) | default, website |
| Dispatch Calendar | Dispatch Weekdays | `hyperion_delivery/calendar/dispatch_weekdays` | `1,2,3,4,5` | default, website |
| Dispatch Calendar | Delivery Weekdays | `hyperion_delivery/calendar/delivery_weekdays` | `1,2,3,4,5` | default, website |
| Dispatch Calendar | Holidays | `hyperion_delivery/calendar/holidays` | (empty; `YYYY-MM-DD` or yearly `MM-DD`, one per line) | default, website |
| Delivery Date in the Checkout | Enable Delivery Date | `hyperion_delivery/date/enabled` | 0 | default, website |
| Delivery Date in the Checkout | Delivery Date Required | `hyperion_delivery/date/required` | 0 | default, website |
| Delivery Date in the Checkout | First Selectable Day | `hyperion_delivery/date/first_day_offset` | 1 (0 to 60) | default, website |
| Delivery Date in the Checkout | Selectable Days | `hyperion_delivery/date/horizon_days` | 14 (1 to 60) | default, website |
| Delivery Date in the Checkout | Shipping Methods | `hyperion_delivery/date/methods` | (no rows: every method but the in-store pickup) | default, website |
| Time Slots | Enable Time Slots | `hyperion_delivery/slots/enabled` | 0 | default, website |
| Time Slots | Slots | `hyperion_delivery/slots/rows` | (no rows) | default, website, store view |
| Note for the Courier | Enable Courier Note | `hyperion_delivery/note/enabled` | **1** | default, website |
| Note for the Courier | Maximum Length | `hyperion_delivery/note/max_length` | 250 (1 to 500) | default, website |
| Note for the Courier | Field Label | `hyperion_delivery/note/label` | (empty: "Note for the courier") | default, website, store view |
| Note for the Courier | Offer "Leave in a Safe Place" | `hyperion_delivery/note/leave_safe` | 0 | default, website |
| Delivery Estimate on the Product Page | Enable Delivery Estimate | `hyperion_delivery/estimate/enabled` | 0 | default, website, store view |
| Delivery Estimate on the Product Page | Fastest Transit | `hyperion_delivery/estimate/transit_min` | 1 | default, website |
| Delivery Estimate on the Product Page | Slowest Transit | `hyperion_delivery/estimate/transit_max` | 2 | default, website |
| Delivery Estimate on the Product Page | Show the Order Countdown | `hyperion_delivery/estimate/show_countdown` | 1 | default, website, store view |
| Delivery Estimate on the Product Page | Extra Handling Days for Backorders | `hyperion_delivery/estimate/backorder_extra_days` | 0 | default, website |

Saving the section purges the product pages (tag `hyperion_delivery_estimate`)
and cleans the block cache. The product attribute "Handling Days"
(`hyperion_handling_days`, Hyperion group, global) replaces the calendar's
handling days for one product.

## Images (`hyperion_image`)

ACL resource `Magentofullstackdev_HyperionImage::config`. The module writes a
`.webp` and optionally an `.avif` file next to every catalog image it
converts and the theme emits `<picture>` elements with the new sources; the
JPG / PNG stays the fallback (a `<source>` is only emitted when the companion
file exists, browsers do not fall back from a 404 inside `<picture>`).

Local images inside CMS blocks and pages get the same `<picture>` wrap,
`width` / `height` from the file when they carry neither, and the first
content image of the page (the hero banner of a landing page, usually the
largest contentful paint) gets `fetchpriority="high"` so the browser
requests it before the stylesheet and the module preloads; an image with
`loading="lazy"` or its own `fetchpriority` is left alone.

Content images also get resized variants: for every width of the
"Responsive variants" setting that is smaller than the source, a WebP (and
AVIF when enabled) file is written next to the full size companion
(`banner.jpg.w640.webp`), and the `<source>` carries them as `srcset` with
width descriptors plus `sizes="(min-width: <width>px) <width>px, 100vw"`,
so a phone downloads a banner cut to its own width. The variants follow the
companions everywhere: the conversion modes, the render time safety net,
`hyperion:image:convert` (also `--force` and the stale check). Catalog
images are not involved, their caches are already cut per template.

A conversion is triggered in three places, all honoring the conversion mode
below: when Magento's image helper writes a cache file during a render
(`Product\Image::saveFile`, the path every product image of the theme takes),
when core's resize service writes the cache files (`bin/magento
catalog:images:resize`, the product save in the admin, the
`media.storage.catalog.image.resize` consumer, `get.php`), and
as a safety net when a template finds no companion for an image it renders:
the conversion is then scheduled once per file and day (a flag in the
application cache, tag `HYPERION_IMAGE`) so the next render carries the
`<source>`. A file that already has its companions is never scheduled again.

| Group | Field | Path | Default | Scope | Meaning |
|---|---|---|---|---|---|
| General | Enable WebP/AVIF generation | `hyperion_image/general/enabled` | 1 | default, website | Master switch for the conversion. For this switch and the WebP / AVIF `enabled` switches, the default value decides what is converted, the website value whether that website prints the `<source>` tags. The other pipeline settings are read at default scope only (a website value is ignored). |
| General | Conversion mode | `hyperion_image/general/conversion_mode` | `queue` | default | `queue`: WebP / AVIF are generated by the cron-started consumer `hyperion.image.convert`; the JPG is served immediately as fallback. `sync`: generated while the JPG cache is built; adds 100-300 ms to the first render of each image, only for environments without cron. |
| General | Invalidate affected product pages after a batch | `hyperion_image/general/invalidate_on_batch_end` | 1 | default | At the end of a consumer run or of the CLI command, the cache tags (`cat_p_<id>`) of the products whose images were converted are cleaned, so their cached pages re-render with the new `<source>` tags. Only those products are invalidated; the cache is never flushed as a whole. Images without a product (category, WYSIWYG) are picked up when the cached page expires. With 0, pages pick up the new formats when their cache lifetime ends or the product is saved. |
| General | Maximum source image size (pixels) | `hyperion_image/general/max_pixels` | 40000000 | default | Images above this many pixels (width x height) are not converted: the encoders read the header only (`getimagesize`, `Imagick::pingImage`) and refuse the source before decoding it, so a small file that declares a huge canvas cannot exhaust the memory of the consumer. 0 disables the limit. |
| WebP | Enable WebP | `hyperion_image/webp/enabled` | 1 | default, website | |
| WebP | WebP quality (1-100) | `hyperion_image/webp/quality` | 82 | default | Recommended 80-85; visible artifacts under 70. |
| WebP | Skip if larger than original | `hyperion_image/webp/skip_if_larger` | 1 | default | Discards a WebP that is larger than the source (happens with very small images). |
| AVIF | Enable AVIF | `hyperion_image/avif/enabled` | 0 | default, website | About 30 % smaller than WebP, but encoding is 3-10x slower (CPU). Recommended for static catalogs only. |
| AVIF | AVIF quality (1-100) | `hyperion_image/avif/quality` | 75 | default | |
| AVIF | Skip if larger than original | `hyperion_image/avif/skip_if_larger` | 1 | default | |
| Responsive variants | Resized variants of content images | `hyperion_image/variants/enabled` | 1 | default | Writes the resized WebP / AVIF variants of the images under `media/wysiwyg` and emits `srcset` / `sizes` on the `<picture>` sources. |
| Responsive variants | Variant widths (pixels) | `hyperion_image/variants/widths` | `640,960` | default | Comma separated; a width is only generated when the source is wider. |
| Encoder | Encoder preference | `hyperion_image/encoder/preference` | `auto` | default | `auto` uses Imagick when installed and falls back to GD; `imagick` and `gd` force one encoder (diagnostics). |

Bulk conversion of existing media:

```bash
bin/magento hyperion:image:convert [--dry-run] [--force] [--paths=catalog/product/cache,catalog/category,wysiwyg]
```

`--dry-run` reports the candidate count, `--force` re-converts even when
companion files exist, `--paths` overrides the three default roots (relative
to `pub/media/`). It encodes synchronously, whatever the conversion mode, and
invalidates the cache tags of the affected products at the end: the one-off to
run on a store whose product image cache predates the module, or after
`catalog:images:resize` when you do not want to wait for the consumer. The
queue consumer needs no configuration: it exits after 5 s idle and cron
restarts it when new messages arrive; `bin/magento queue:consumers:start
hyperion.image.convert` drains it by hand.

## Core settings Hyperion reads

These are standard Magento settings. Hyperion honors them with its own
templates, so they behave as documented by Magento unless a note below says
otherwise.

| Area | Path(s) | Notes |
|---|---|---|
| Checkout guests | `checkout/options/guest_checkout`, `catalog/downloadable/disable_guest_checkout` | The Hyperion checkout controller extends core's and lets it run, so core's guards and the plugins of other modules on core's checkout controller apply. A guest who may not check out is sent to the login page with a notice and returns to the checkout after signing in (core sends to the cart). |
| Cart line image | `checkout/cart/configurable_product_image`, `checkout/cart/grouped_product_image` | Stores > Configuration > Sales > Checkout > Shopping Cart. Hyperion changes the default of "Configurable Product Image" to "Product Thumbnail Itself" (`itself`; core's default is `parent`): the cart, the mini-cart and the checkout summary show the image of the selected variant, or the parent's when the variant has none. Set it to "Parent Product Thumbnail" to get core's behavior back. |
| Minimum order amount | `sales/minimum_order/active`, `amount`, `include_discount_amount`, `tax_including`, `description`, `error_message` | Honored in the cart, the mini-cart and the checkout. While the total is below the amount the summary card of the cart shows the store's message, the checkout links of the cart and of the mini-cart are disabled and the express buttons are left out; a quantity or coupon change that crosses the amount updates the state without a reload. A direct visit to `/checkout` returns to the cart with the reason as a notice. Inside the checkout the rule is evaluated again from every totals answer, so a coupon that takes the total below the amount closes Place Order with the reason. Quote errors (an item out of stock) block the same way. |
| Totals order | `sales/totals_sort/*` | The cart summary lists the totals the quote collected in this order, including totals of third party modules (a plain row with the total's title and value). The checkout summary lists the same rows in the default order of that setting; a store that reorders the totals sees the new order in the cart only. |
| State / region | `general/region/state_required`, `general/region/display_all` | The checkout address form requires a state for the countries of `state_required` (the address is not complete and no rates are asked without it) and shows the field for other countries only when `display_all` is on; a hidden state is never sent. |
| Top destinations | `general/country/destinations` | Listed first in the country select of the checkout address form. |
| Store notices | `design/head/demonotice`, `web/browser_capabilities/javascript`, `web/browser_capabilities/local_storage` | The demo store notice and the "JavaScript disabled" notice render as styled bars above the header. The local storage notice is not rendered: core's version is a RequireJS script. |
| Cookie restriction | `web/cookie/cookie_restriction`, `web/cookie/cookie_restriction_lifetime` | The notice banner is rendered on every page (pages stay cacheable) and shown until the shopper answers it with Allow Cookies or Decline; the consent cookie `user_allowed_save_cookie` has the same shape as core's, Decline writes the session cookie `hyperion_cookie_declined`, and both dispatch `hyperion:cookie-consent`. The Google tag or container waits for this consent ([Analytics and consent](./analytics.md#consent-mode-v2)). |
| Shipping policy | `shipping/shipping_policy/enable_shipping_policy`, `shipping_policy_content` | The shipping step shows a "See our shipping policy" button that opens the text in a dialog. |
| Fixed Product Tax | `tax/weee/*` | FPT lines per item in the mini-cart, the cart and the checkout summary, plus an FPT totals row when `tax/weee/include_in_subtotal` is off. The cart line prices include the FPT when `tax/weee/display_sales` is "Including FPT only" or "Including FPT and FPT description", like core. On the product page (`tax/weee/display`) and in the listings (`tax/weee/display_list`) the price box shows the FPT lines and the final price of the four display modes under the amount (core's price adjustment markup, styled by the theme). The FPT lines of a configurable product do not follow the variant picked. |
| Cart tax display | `tax/cart_display/price` | Each cart line prints its unit price and row total including tax, excluding tax, or both (an "Excl. Tax" line under the amount), so the lines add up to the subtotal in the same display; the mini-cart row total follows the same setting. |
| Catalog tax display | `tax/display/type` | Product widget tiles and cart cross-sells take their price from the product's price info and follow the setting, with the excluding amount beside the price in the "both" display. Bundle option prices and the "Price as configured" total follow including / excluding tax. |
| Cart count | `checkout/cart_link/use_qty` | The header count is the sum of the quantities (decimals kept) or the number of lines, as in core. |
| Decimal quantities and increments | per-product "Qty Uses Decimals", `cataloginventory/item_options/*` | The quantity inputs of the cart and the mini-cart carry the product's `min`, `max` and `step` and accept decimal quantities. |
| VAT number on address forms | `customer/create_account/vat_frontend_visibility` | The address book form and the registration address render `vat_id`. |
| Cart estimator | `general/country/default`, shipping origin and carriers, `tax/display/shipping` | "Estimate Shipping and Tax" in the cart summary: destination + rates, the chosen rate is applied to the quote (`hyperion/cart/estimate`). Rates are shown in the display currency, including or excluding tax (or both) as `tax/display/shipping` says. A carrier that answers with an error (`showmethod` on) is listed as a notice with its message and cannot be selected. A logged-in customer whose quote has no destination yet gets the rates of the default shipping address when the panel is opened, not on page load. A virtual cart has no estimator. Rate limited by `hyperion/security/cart_estimate_limit`. |
| Move to wishlist | `wishlist/general/active` | Logged-in customers get "Move to Wishlist" on every cart line (core's `wishlist/index/fromcart`, HTMX-enhanced). The switch also governs every other wish list control, see "Core options the theme follows" below. |
| Open Graph | none on Magento (always on) | Product pages carry `og:type`, `og:title`, `og:description`, `og:url`, `og:image`, `og:site_name`, `product:price:amount`, `product:price:currency` and `product:availability`, appended to the head by `HyperionCatalog` (core's `opengraph.general` block is removed by the theme). On Mage-OS 4.0 with `MageOS_Seo` and its Open Graph option on (`mageos_seo_general/og_tags/enabled`), that module emits the tags instead and Hyperion none ([Compatibility](./compatibility.md#mage-os-4-seo-module)). |
| Stock notices and quantity rules | `cataloginventory/options/stock_threshold_qty`, `cataloginventory/item_options/min_sale_qty`, `max_sale_qty`, `enable_qty_increments`, `qty_increments` (and the per-product values) | "Only N left" on simple, virtual and downloadable product pages within the threshold, and on configurable product pages for the chosen variant (the swatch config carries the notices of the children within the threshold); "%1 is available to buy in increments of %2"; the quantity input carries `min`, `max` and `step`. |
| Product video | `catalog/product_video/*` is not read | Video entries of the media gallery (YouTube, Vimeo) get a play overlay on their thumbnail; the stage plays them in a privacy-enhanced iframe (youtube-nocookie.com, player.vimeo.com) only while the slide is selected. The API key setting is used by the admin only. |
| Remember Category Pagination | `catalog/frontend/remember_pagination` | Applies to the sort, filter, page size and mode swaps of category and search pages, not only to full page loads: the remembered values enter the cache variation of every Hyperion answer, and a fragment answer that changes a remembered value is private. |
| Reviews | `catalog/review/active` | Turns off the tile ratings, the "Be the first to review this product" link of a tile without reviews, the review tab and the `aggregateRating` / `review` of the product JSON-LD. |
| Pagination | `design/pagination/pagination_frame`, `pagination_frame_skip` | The pager shows the frame of pages, first and last page links and, with a frame skip, jump links. |
| Product image ratios | the image ids of the theme's `etc/view.xml` | There is no admin setting for the image ratio: the image box of the tiles (`category_page_grid`, with `category_page_grid_240` and `category_page_grid_600`), of the quick add dialog, of the related, upsell and cross-sell cards, of the wish list and compare cards, of the cart lines and of the gallery stage (`hyperion_gallery_400` to `hyperion_gallery_1200`) takes the ratio of the `width` and `height` of its image id. The ratios 1:1, 4:5, 3:4, 2:3, 3:2, 4:3 and 16:9 get a box class; any other ratio is held by the image's own `width` and `height`. Images are never cropped. A child theme changes the ratio in its `etc/view.xml` (the ids of one place together) and runs `bin/magento catalog:images:resize` ([Install](./upgrading.md#the-usual-steps)). |
| Listing mode | `catalog/frontend/list_mode`, `grid_per_page_values`, `list_per_page_values`, `grid_per_page`, `list_per_page` | Grid / list switch in the toolbar (an htmx fragment swap on categories and search results); `product_list_mode` is part of the listing block cache key. The list layout shows the short description. |
| MSRP on configurable products | see MSRP / MAP below | Picking a variant whose MAP hides the price updates the struck MSRP and the "Click for price" dialog, never the visible price. |
| Google Analytics 4 / Google Ads | `google/gtag/analytics4/active`, `measurement_id`, `google/gtag/adwords/active`, `conversion_id`, `conversion_label` | Read directly (core's `Magento_GoogleGtag` head blocks are RequireJS only and removed by name). `<hyperion-gtag>` owns the dataLayer, loads gtag.js by the load policy and the consent mode of `hyperion/gtm/*` and sends 14 GA4 events plus the Ads `conversion` of the purchase (`send_to` = conversion id / label). Ignored while the Google Tag Manager container is on. Nothing is emitted while both features and the container are off ([Analytics and consent](./analytics.md)). |
| Recently viewed / compared widgets | widget instance parameters (`page_size`, `show_attributes`, `show_buttons`, template grid / list / sidebar) | Core's "Recently Viewed Products" and "Recently Compared Products" widgets render `<hyperion-recently-viewed>`, fed by the browser's localStorage history (`hyperion_recently_viewed` / `hyperion_recently_compared`, per store and currency, 20 entries) that product page views and compare clicks write and the signed-out page removes ([Known limitations](./known-limitations.md#other-notes)). Of `catalog/recently_products/*` only the lifetimes are read (`recently_viewed_lifetime`, `recently_compared_lifetime`, in seconds, core default 1000): an older record leaves the widget; a record older than an hour shows no price. |
| Wishlist and compare sidebars | `wishlist/general/active` + `wishlist/general/show_in_sidebar` for the wishlist (compare has no switch, as in core) | The sidebars follow the page layout like Luma's: on 2columns-left both rails are on the left, the sidebars under the filters; 2columns-right mirrors it; 3columns puts the filters left and the sidebars right; on a 1column category page they are a row of cards under the inline filter bar; on the account pages they sit under the account menu. They render on the category, search result and account pages only (like Luma): the home page, CMS pages, sign in, register and contact pages show none. They render from the header-state fragments, so cached pages show the visitor's own lists without an extra request; Remove is HTMX, Add to Cart / Clear All are plain POSTs. A disabled feature renders nothing, and the rail collapses while both lists are empty. |
| Order view | `payment/banktransfer/instructions`, `payment/checkmo/payable_to`, `mailing_address`, purchase order number, comment visibility | The customer, guest and print order pages show the payment method with its instructions / details, and the order view the status comments marked "Visible on Storefront". |
| Gift options | `sales/gift_options/allow_order`, `sales/gift_options/allow_items`, per-product `gift_message_available` | Gift messages are edited in the cart (order level and per item) and inside the Lit checkout (`<checkout-gift-message>`, saved through core's gift message web API), and shown on the order pages. Requires `Magento_GiftMessage` (optional module). |
| MSRP / MAP | `sales/msrp/enabled`, `sales/msrp/display_price_type`, per-product `msrp` and `msrp_display_actual_price_type` | Struck MSRP on tiles and product pages; "on gesture" opens a "Click for price" dialog with the product's own add-to-cart form; "in cart" / "before order confirm" show core's message instead of the price. The cart always shows the real price. Configurable products: a variant with MAP keeps its price hidden when picked (struck MSRP and dialog updated). A product or variant whose price MAP hides publishes no price either: no offer in the product JSON-LD, no `product:price:*` Open Graph tags, no price in the client side product record (`data-hyperion-product-meta`, wish list sidebar, search suggestions, recently viewed), no `price` or `value` in the GA4 product events (`view_item`, `view_item_list`, `select_item`, `add_to_wishlist`; cart and order events keep the cart price). Requires `Magento_Msrp` (optional module). |
| PayPal Express | `payment/paypal_express/active`, `payment/paypal_express/in_context`, smart button and Pay Later settings | All values come from core's `SmartButtonConfig`, `SdkUrl` and `PayLaterConfig`, so every admin setting (button style, placements, Pay Later `*_display` values, `buyer_country`) applies. `in_context = 1` renders the smart button in the checkout; `in_context = 0` uses the redirect flow (completion not verified). Requires `Magento_Paypal` (optional module). |
| PayPal Hosted Pro | `payment/hosted_pro/active`, `payment/hosted_pro/display_ec` | With Hosted Pro active and `display_ec = 0`, core hides `paypal_express` from the checkout (`Express::canUseCheckout()`). Set `display_ec = 1` to offer PayPal Express next to Hosted Pro. Hosted Pro itself has no renderer and is not shown to shoppers. |
| Inline sign-in at the checkout | `checkout/options/enable_guest_checkout_login` | Core answers the email availability check only when this is Yes; with the default No the checkout sends no availability request and never offers the inline sign-in. With Yes, an email that belongs to an account shows a notice with a "Sign in" control under the field, and the password form opens on a click ([Checkout](./checkout.md#inline-sign-in)). |
| Persistent Shopping Cart | `persistent/options/*` | "Remember Me" on the sign-in and registration pages and in the inline sign-in of the checkout; a remembered visitor is greeted in the account menu ("Welcome back, ...", "Not you?") and checks out as a guest ([Checkout](./checkout.md#persistent-shopping-cart)). On Magento 2.4.9 the remembered state needs "Clear Persistence on Sign Out" (`logout_clear`) set to No. Requires `Magento_Persistent` (optional module). |
| PayPal billing agreements | `payment/paypal_billing_agreement/active` | When active, Pay Later messages render without an amount (core rule). Turn it off to get amounts. The billing agreement payment method has no renderer. With PayPal Express active, the account menu links "Billing Agreements" while this method is on for the store view, or while the customer already has an agreement. |
| Braintree | `payment/braintree/active`, `payment/braintree_cc_vault/active`, `payment/braintree/verify_3dsecure`, merchant id, public / private key | Card (hosted fields), vault, 3D Secure, PayPal, Google Pay, local payment methods, Venmo and ACH Direct Debit have renderers; which of them have a sandbox record is in the Braintree table of [Checkout](./checkout.md#braintree). The switches of the express buttons are listed [there](./checkout.md#braintree-express-buttons). When you set the keys from the CLI, use the structure path so they are stored encrypted, for example `bin/magento config:set payment/braintree_section/braintree/braintree_required/private_key <value>`. Setting the plain config path (`payment/braintree/private_key`) stores the value in clear text. |
| Order cancellation | `sales/cancellation/enabled`, reasons list | Hyperion renders its own dialog on the order view, the order history and the dashboard; the button is hidden when shipments exist. Requires `Magento_OrderCancellation` (optional module). |
| Login as Customer | `login_as_customer/general/enabled`, `store_view_manual_choice_enabled` | The "You are connected as ..." banner rides the single header state request, so cached pages show it only for impersonated sessions. Requires `Magento_LoginAsCustomer` (optional module). |
| Name prefix / suffix / middle name | `customer/address/prefix_show`, `prefix_options`, `middlename_show`, `suffix_show`, `suffix_options` | Applied on the registration form, the address book and the Lit checkout address form (select when options are configured, free text otherwise; `req` makes the field required). |
| Address fields | `customer/address/company_show`, `telephone_show`, `fax_show`, `street_lines`, `customer/create_account/vat_frontend_visibility` | Honored on the address forms, VAT number included. Custom attributes: a `customer_form_address_user_attributes` (address) or `customer_form_user_attributes` (registration, account edit) child block is rendered when a module schedules one; without it Hyperion prints the visible, user-defined attributes of the form itself ([Extending Hyperion](./extensions.md#custom-customer-and-address-attributes), [Known limitations](./known-limitations.md#features-without-a-hyperion-page)). |
| Registration address fields | layout argument, not a config path | Core has no admin setting for address fields on the registration form. Enable them in a child theme or module with a layout update on the `customer_account_create` handle: `<referenceBlock name="customer_form_register"><arguments><argument name="show_address_fields" xsi:type="boolean">true</argument></arguments></referenceBlock>`. |
| Currency | `currency/options/allow`, `currency/options/default` | The currency switcher is in the footer. The page cache varies on currency (Hyperion sets the store and currency context for its own controllers and includes it in its block cache keys). |
| Store switcher | layout argument `scope` on block `hyperion.footer.store_switcher` | `group` (core semantics: store groups of the current website), `website` (every view of the website, one section per group) or `all` (every active view of every website, one section per website). The theme sets `all`, which already lists every store view, so core's language switcher (`Magento_Store::switch/languages.phtml`) is not rendered. The quote does not follow across websites (core behavior). |
| Top menu depth | `catalog/navigation/max_depth` is not read | The menus read `hyperion/navigation/max_depth` (see above); core's value applies to core code only. |
| PageBuilder maps | `cms/pagebuilder/google_maps_api_key`, `cms/pagebuilder/google_maps_style` | Read by the map renderer; without a key a keyless Google embed of the first location is shown instead of core's error box. |
| reCAPTCHA | `recaptcha_frontend/type_for/*`, `recaptcha_frontend/type_recaptcha_v3/*`, `type_invisible/*`, `type_recaptcha/*` | Core's backend modules are used untouched; the type and site key are read for every protected form of the theme. In the checkout the forms `place_order`, `coupon_code`, `customer_login` and (with the Braintree module) `braintree` work with reCAPTCHA v3, v2 invisible and v2 checkbox; the cart coupon form carries `coupon_code`. Matrix and recommendation (prefer v3): [Checkout](./checkout.md#recaptcha-and-captcha). |
| Image CAPTCHA | `customer/captcha/enable`, `customer/captcha/forms`, `mode`, `failed_attempts_login` and the other `customer/captcha/*` values | The forms Login (`user_login`), Applying coupon code (`sales_rule_coupon_request`) and Checkout/Placing Order (`payment_processing_request`) are honored in the checkout (inline sign-in, coupon, Place Order) and the coupon form of the cart: the image and the field show while Magento requires an answer, a new image follows every attempt. Requires `Magento_Captcha` (a dependency of `HyperionCheckout`). |
| Full page cache | `system/full_page_cache/caching_application`, `http_cache_hosts` in `env.php` | See [Varnish](./varnish.md). |

### Core options the theme follows

Store options whose storefront effect the theme renders itself. Header,
footer, category and product page output depends on store configuration
only, so flush the page cache and the block cache after a change.

| Option path | What core does with it | What Hyperion does |
|---|---|---|
| `checkout/cart/redirect_to_cart` | Opens the cart after Add to Cart | Followed by the htmx Add to Cart answers (tiles, product page, product widgets, search suggestions). With the core default No the add shows the toast and updates the mini-cart in place; with Yes a successful add opens the cart page, where the success message shows and its GA4 `add_to_cart` is sent. An add made by an express button of the product page is never redirected. An add with an error keeps the toast ([Known limitations](./known-limitations.md#checkout-and-cart-behavior-to-know)). Wish list to cart, the compare page and reorder are core forms and follow core's own handling. |
| `customer/password/minimum_password_length`, `customer/password/required_character_classes_number` | Password rules | The registration and account edit forms show the rules under the password field ("Minimum length: N characters." and, when classes are required, core's sentence about them); the field carries `minlength`. The reset password form already did. |
| `customer/password/autocomplete_on_storefront` | Lets browsers fill the login form or not | Not followed: the sign in, registration and password fields always print their tokens (`username`, `current-password`, `new-password`), which WCAG 2.2 success criterion 1.3.5 asks for. |
| `design/header/logo_width`, `design/header/logo_height` | Width and height of the header logo image | Read as the aspect ratio of the logo: the header and the footer draw the logo 40 px high, with the width that keeps the configured ratio (300 x 60 is drawn 200 x 40), and print that box as `width` / `height`, so nothing moves when the image loads. Without both values the box is 140 x 40. |
| `catalog/layered_navigation/display_product_count` | Shows the number of products next to each filter option | Followed in the filter lists and the swatch chips, on the page and in the listing fragments. |
| `cataloginventory/options/display_product_stock_status` | Shows "In stock" / "Out of stock" on the product page | Followed by the stock row of the product page. An unavailable product says "Out of stock" once: in the stock row, or where the Add to Cart button would be when the row is off. The "Only N left" and variant notices keep following their own threshold, as in core. |
| `catalog/search/max_query_length` | Truncates longer queries | The header search fields carry it as `maxlength`. |
| `wishlist/general/active` | Turns the wish list on or off | The header icon and count, the phone drawer link and the account menu entry follow it, like the tiles, the product page, the cart and the sidebars. |
| `newsletter/general/active` | Turns the newsletter on or off | The newsletter column of the footer (heading, text and form) follows it. |
| `contact/contact/enabled` | Turns the contact page on or off | The footer "Contact us" link follows it. |
| `rss/config/active`, `rss/catalog/category`, `rss/order/status` | RSS feeds and their links | With RSS on, a top-level category with its feed on shows core's "Subscribe to RSS Feed" link next to its title, and the order pages of a signed-in customer link the order status feed ("Subscribe to Order Status") among the order actions (never on the guest order pages). The feed list at `/rss/` is styled, with one section per group of feeds. |
| `sales/reorder/allow` | Reorder links and the "Recently Ordered" sidebar | Followed by the reorder links of the order pages and by the Recently Ordered sidebar, which is on the account pages only (in the account sidebar from the `lg` breakpoint), for a signed-in customer: up to five products of the latest orders, with a form that adds the ticked ones to the cart. |
| `tax/sales_display/price` | Order item prices including tax, excluding tax or both | The order, invoice, credit memo and print pages (customer and guest) render core's price markup; with "both" each amount carries its "Incl. Tax" / "Excl. Tax" label. |
| `tax/weee/display_sales` | Fixed Product Tax lines of the order items | The order and print pages show the FPT lines of an item expanded under its price (core's detail toggle needs RequireJS). |
| `customer/create_account/vat_frontend_visibility` | Shows the VAT number on the address forms | Followed, see "VAT number on address forms" above. |
| `customer/captcha/forms` (coupon, place order) | Image CAPTCHA on the coupon form and on Place Order | Followed, see "Image CAPTCHA" above. |
| `tax/cart_display/price`, `tax/display/type` | Cart and catalog prices including tax, excluding tax or both | Followed, see "Cart tax display" and "Catalog tax display" above. |

### Core options the theme does not read

These core options have no effect on a Hyperion storefront. Core still
applies whatever it does on the server side.

| Option path | What core does with it | What Hyperion does instead |
|---|---|---|
| `catalog/search/min_query_length` | Answers a shorter query on the results page with a notice | Not enforced in the browser: core still applies it on the server and shows its notice on the results page. The search fields keep a two character minimum, the same as the suggestions. |
| `wishlist/wishlist_link/use_qty` | The wish list link counts quantities or items | The header wish list badge counts items. |
| `checkout/sidebar/display`, `checkout/sidebar/count`, `checkout/sidebar/max_items_display_count` | Mini-cart on or off, and how many items it lists | The mini-cart is always available to shoppers who can buy and lists every item. |
| `checkout/cart/number_items_to_display_pager` | Pages the cart item list | The cart lists every item. |
| `checkout/cart/enable_clear_shopping_cart` | A "Clear Shopping Cart" button | No such button; items are removed one by one. |
| `checkout/options/display_billing_address_on` | Billing address on the payment method or on the payment page | The checkout has one billing address section ([Checkout](./checkout.md#billing-address)). |
| `checkout/options/max_items_display_count` | Items listed in the checkout summary | The summary lists every item. |
| `sales/identity/logo_html` | A separate logo for the HTML print pages | The print pages show the header logo (Content > Design > Configuration > Header). |
| `design/pagination/anchor_text_for_previous`, `anchor_text_for_next` | Pager arrow texts | The pager uses its own arrow labels ("Previous page", "Next page"). |
| `design/header/welcome` | Welcome text in the header | The account menu, and the navigation drawer on small screens, show "Signed in as" and the customer name. |
| `design/footer/report_bugs` | A "Report a Bug" link | Not shown. |
| `web/browser_capabilities/cookies`, `web/browser_capabilities/local_storage` | Notices when cookies or local storage are off | Not shown (the JavaScript notice is). |
| `general/store_information/*` (except the name) | Store contact details for emails and widgets | The store name is the brand name of the header and the footer; phone, address and hours are not printed. |
| `catalog/search/search_suggestion_*`, `catalog/search/search_recommendations_*` | Spelling suggestions and related searches of the engine on the results page | The header suggestions have their own settings (see Search above); the results page uses the spelling suggestion only for a search with no result. |
| `catalog/custom_options/use_calendar`, `date_fields_order`, `time_format` | Calendar widget and field order of the date options of a product | Native date and time inputs; their order follows the browser's locale. |

## Languages

Hyperion ships its own strings in thirteen locales: `en_US` (the source), `it_IT`, `de_DE`, `fr_FR`, `es_ES`, `pt_PT`, `nl_NL`, `pl_PL`, `ro_RO`, `uk_UA`, `nb_NO`, `sv_SE` and `da_DK`. The catalogs live in `i18n/<locale>.csv` of the theme (storefront templates) and of every module that has strings of its own (the checkout app, the mega menu admin, the search and image settings). They cover only the phrases Hyperion adds; everything Magento itself prints (Add to Cart, the account pages, the checkout steps' core labels, admin menus) comes from a Magento language pack for that locale, which you install separately as usual (for example the Mageplaza or community packs on Packagist). A store view with `general/locale/code` set to one of these locales therefore reads fully translated once both are in place; a child theme adds or overrides strings with its own `i18n/<locale>.csv`.

The English catalogs are the source of truth: `bin/magento i18n:collect-phrases` over `app/code/Magentofullstackdev` and the theme, minus the phrases any core `en_US.csv` already lists, is exactly their content. Keep that rule when adding strings, then translate the new rows in every locale file.

