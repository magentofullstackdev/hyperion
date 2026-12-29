# Varnish and caching

Hyperion is designed for Magento's full page cache in Varnish mode. The
reference VCL ships in
`app/code/Magentofullstackdev/HyperionCore/etc/varnish/default.vcl`
(`vendor/magentofullstackdev/module-hyperion-core/etc/varnish/default.vcl`
after a Composer install). It is based on the VCL Magento generates for
Varnish and extended for Hyperion's edge composition. The VCL is `vcl 4.1`
and uses only `std`; its header states the supported line, Varnish 7.4 to 8,
and its test suite passes on Varnish 7.4, 7.6, 7.7 and 8.0 (see
[Tests](#tests) and [Compatibility](./compatibility.md)); 6.0 LTS is
untested.

## How caching works

- **Varnish caches HTML, browsers never do.** Every cacheable page and
  fragment leaves Varnish with `Cache-Control: no-store, no-cache,
  must-revalidate, max-age=0`, `Pragma: no-cache` and `Expires: -1` (only
  responses marked `private` and `/media/`, `/static/` are exempt). Varnish
  keeps its own copy for the TTL Magento sends, so a BAN takes effect for
  every visitor at once and no browser or downstream proxy holds a stale page
  or a page rendered for another customer group. This is a decision, and it
  has a cost: because of `no-store`, browsers do not keep the pages in their
  back / forward cache, so Back and Forward request the page again (served
  by Varnish when it is cacheable; a listing puts the visitor's position
  back). See [Known limitations](./known-limitations.md#checkout-and-cart-behavior-to-know).
- **`X-Magento-Vary`** is part of the cache key (`vcl_hash`), so currency,
  customer group and login state get their own cache entries, exactly like
  core. The cookie is read the way PHP reads it: only a cookie of that exact
  name, at the start of the `Cookie` header or after a `;` (a longer name
  such as `zX-Magento-Vary` or a value that contains the text selects no
  variation). A cacheable answer leaves Varnish without its `Set-Cookie`
  headers, and an answer that sets the vary cookie for a request that had
  none is not stored; a `private` answer is delivered with its `Set-Cookie`,
  so a private fragment may renew the vary cookie. Hyperion's own
  controllers set the store and currency context, so the vary cookie
  survives the header state request.
- **The two menus are ESI fragments.** The VCL advertises
  `Surrogate-Capability: varnish=ESI/1.0` to the backend on every request;
  `HyperionCore\Block\EsiFragment` then emits `<esi:include>` for the desktop
  menu (`/hyperion/navigation/menu`) and for the phone menu drawer
  (`/hyperion/navigation/menu/device/mobile/`), each with its own TTL
  (3600 s) and `X-Magento-Tags` ([The two menu fragments](#the-two-menu-fragments)).
  Without Varnish the same blocks render the menus inline. The header the
  client sends is overwritten by the VCL, so a visitor cannot ask the origin
  for an ESI response.
- **Session state is one request.** Cached pages carry the guest header
  and empty placeholders for the wishlist / compare counts, mini-cart count
  and the Login as Customer banner. When a session marker cookie exists
  (`private_content_version`, `persistent_shopping_cart`, a non-empty
  `mage-messages`, `hyperion_state`) the header issues a single `hx-get` to
  `/hyperion/header/state`, answered `private, no-store`, and every fragment
  comes back as an out-of-band swap; a visitor without one gets no request
  and no session cookie. Nothing session-bound is ever stored in Varnish.
- **Public fragments** (`/hyperion/navigation/menu` and its `device/mobile/` form, `/hyperion/category/filter`,
  `/hyperion/catalog/search`, `/hyperion/search/suggest`, the quick add
  dialog `/hyperion/product/quickadd` and the size guide
  `/hyperion/block/sizeguide`) contain no session data, are registered in
  `PublicRouteRegistry`, and are cached with the TTL their `Cache-Control`
  carries (the search suggestions for an hour, keyed by the normalized query
  and the `X-Magento-Vary` cookie). Their `Set-Cookie` headers are stripped by
  the VCL.
- **Private fragments** (`/hyperion/minicart/fragment`, the mini-cart drawer
  body, `/hyperion/header/state` and the review list
  `/hyperion/review_product/listajax`) are passed straight to the backend,
  like `/customer` and `/checkout`, also with a store code in front of the
  path (`/default/hyperion/header/state`) and with `/pub/` in front.
- **Query string sorting** (`std.querysort`): `?color=49&size=168` and
  `?size=168&color=49` are one cache object, so filter permutations cannot
  multiply the cache entries of a category page.
- **A degraded response is never stored.** When a price cannot be rendered
  or the search engine does not answer, the request is marked degraded: the
  page or fragment leaves PHP as private, the listing fragments and the
  search suggestions answer a "try again" message, and neither Varnish, the
  block cache nor the suggest cache keeps it. The full category or search
  page with the engine fully down still answers the platform's uncached
  error page.
- **Web API calls are not cached.** `POST` requests are passed, and Magento
  answers its REST routes uncacheable. This covers core's pickup location
  search of the in-store pickup checkout
  (`POST /rest/<store>/V1/inventory/in-store-pickup/pickup-locations/`): its
  answer depends on the cart, and with core's `google` distance provider a
  new search term can be a paid call to Google. Hyperion limits that route
  on its REST path only (rate limit group `pickup_search`,
  `hyperion/security/pickup_search_limit`, 30 per 10 seconds and client, 0
  disables it); the same service through SOAP or GraphQL
  (`pickupLocations`) is not limited by Hyperion. Block or limit those paths
  at the edge when the store does not use them, and consider an edge limit
  for the REST route too ([Delivery](./delivery.md#the-search-route-and-rate-limiting)
  has an nginx example).
- **ESI parsing** is enabled only for responses flagged `X-Esi: 1`, which
  `EsiMarkerPlugin` sets on every frontend response whose body holds
  `<esi:include` (core's ttl blocks included); stock Magento parses any text
  response. Another application behind the same Varnish that emits
  `<esi:include>` must send the header too. By default a failed include
  inserts the fragment's error body into the page. With
  `-p feature=+esi_include_onerror` (Varnish 7.3 and later) a failed include
  marked `onerror="continue"` (Hyperion's) is left out, but a failed include
  without it (core's ttl blocks) ends the page where it stands: enable it
  only on stores without such blocks.

## The VCL

Three places are marked `ADAPT` in the file: two need editing before use, the
third (the debug ACL) only when another host must read the cache verdict.

**Revision.** The line `# hyperion-vcl-version:` at the top of the file is
raised with every change to it. Keep it in your copy: `hyperion doctor --vcl
<your file>` then tells when the shipped VCL has moved on.

**Backend.** `backend default` ships with the example values `web` / `8080`
(the service name and port of a docker compose stack). Set the host and port
of the web server that runs Magento. The health probe hits
`/health_check.php` every 5 s (window 10, threshold 5) and leaves `.initial`
at Varnish's default, so one good poll after a start or a VCL load marks the
backend healthy; a probe that starts further below the threshold answers 503
for several seconds after every reload.

`/health_check.php` answers 500, and every page then 503, when the database
or a cache backend cannot be reached, and also when a cache frontend of
`app/etc/env.php` has no `backend` or no `backend_options` (an entry that
holds only an `id_prefix` is accepted). Mage-OS 4.0 writes such an
entry for `page_cache` when `setup:install` runs without `--page-cache`
(only the `igbinary` serializer). Give the page cache a backend even though
Varnish caches the pages, for example
`bin/magento setup:config:set --page-cache=redis --page-cache-redis-server=<host> --page-cache-redis-db=1`,
then check that `curl -s -o /dev/null -w '%{http_code}' http://<backend>/health_check.php`
prints 200.

**Purge ACL.** The `purge` ACL decides who may send `PURGE` (a cache BAN).
It ships as:

```vcl
acl purge {
    "localhost";
    "127.0.0.1";
    # ADAPT: your Magento hosts, for example:
    # "192.0.2.10";
}
```

List only the hosts that run Magento (PHP), one address per line. Never add
a whole private range and never add the TLS proxy or load balancer in front
of Varnish: requests relayed by it carry its address, which would let any
visitor wipe the cache with `PURGE` plus `X-Magento-Tags-Pattern: .*`. Also
reject the method at the edge; for nginx:

```nginx
if ($request_method = PURGE) { return 405; }
```

With that rule a `PURGE` sent through the public host answers 405 while
purges from Magento (`cache:flush`, `cache:clean full_page`, product save)
still reach Varnish. The VCL also refuses, before the ACL check and with a
405, a `PURGE` whose `X-Forwarded-For` holds a list: a proxy relayed it
(Varnish appends its peer to the header), so a proxy running on a host of
the ACL cannot pass a visitor's purge. Magento sends its purges directly;
a setup that relays them through a proxy sends them to Varnish directly
instead.

**Debug ACL.** The `debug` ACL (`localhost` and `127.0.0.1` as shipped)
decides who gets a debug exchange: for its clients an `X-Magento-Debug`
request header reaches Magento and the response carries the cache verdict
(see "What to check"); for everyone else Varnish removes the header in
`vcl_recv`. The ACL sees Varnish's peer: behind a TLS terminator or a load
balancer every visitor has that proxy's address, so listing it opens the
debug headers to everyone. Ask Varnish directly from a listed host
instead, or run Magento in developer mode on a non-public copy. When the
TLS terminator runs on the Varnish host itself, it connects from the
loopback address, which the shipped ACL lists: empty the ACL there (an
empty ACL matches nobody) and read the verdict with `varnishlog` instead.
The
"Cache Debug Token" setting (`hyperion/security/debug_token`) is only a
reference value to note next to that list; neither Varnish nor PHP checks
it.

Give every `location` that proxies to Varnish response buffers above
nginx's default (one memory page, usually 4k): a Magento response carries
a `Content-Security-Policy` header of about 4 KB plus the session, form
key and message cookies, and a failed login or an admin page answers
`502 Bad Gateway` ("upstream sent too big header") with the default.
Magento's own `nginx.conf.sample` raises the FastCGI buffers for the same
reason; the TLS edge needs the proxy equivalent:

```nginx
proxy_buffer_size 32k;
proxy_buffers 8 32k;
proxy_busy_buffers_size 64k;
```

A complete nginx configuration with these rules in place ships next to the
VCL: `HyperionCore/etc/nginx/hyperion-edge.conf.sample` (in the Composer
package, under `vendor/magentofullstackdev/module-hyperion-core/etc/nginx/`).
It holds the TLS edge (HTTP/2, `PURGE` refused, proxy buffers on every
proxied location, a rate limited location for the customer sign in and
password reset posts) and the backend server block Varnish talks to
(`/media/` misses routed to `get.php`). The lines to adapt are listed in
its header. The end-to-end stack of the repository renders its web server
from this file, so the sample is exercised by every nightly run.

Magento side:

```bash
bin/magento config:set system/full_page_cache/caching_application 2
bin/magento setup:config:set --http-cache-hosts=<varnish host>:<port>
bin/magento cache:flush
```

`http-cache-hosts` is where Magento sends its `PURGE` requests.

Other behavior worth knowing: objects have a grace of 3 days (`beresp.grace`),
but `vcl_hit` serves an expired object for at most 300 s past its TTL while
the backend is healthy (the next request fetches a fresh copy); the whole
grace is used only while the health probe marks the backend sick, the same
shape as Magento's own VCL. A background refresh of a stale object that
the backend answers with a 5xx or a 429 (the rate limiter) is abandoned, so
the stale copy keeps being served within those limits instead of being
replaced by the error; a foreground miss answered with an error is
delivered as it is. An uncacheable answer (an error, a redirect, a
`private` response, the HTTP 400 of the listing filter limit) leaves only a
marker that lives 120 s, with no grace and no keep: Magento's VCL keeps such
a marker for a day plus the grace, and each one holds the response headers in memory,
so a crawler that walks filter combinations can fill Varnish's transient
storage with several gigabytes. Marketing query parameters are stripped from the
URL before hashing, matched as whole parameter names after a `?` or `&`
(a parameter whose name only ends with a listed one, such as `shop_gclid`, is
kept) and removed with their whole value, so a campaign link shares the
cache object of the plain URL: `gad_source`, `gad_campaignid`, `gbraid`,
`wbraid`, `_gl`, `_ga`, `dclid`, `gclsrc`, `srsltid`, `msclkid`, `gclid`,
`ttclid`, `twclid`, `li_fat_id`, `igshid`, `epik`, `yclid`, `cx`, `_kx`,
`_ke`, `cof`, `siteurl`, `zanpid`, `fbclid`, `_branch_match_id`, `campid`,
`ceneo_cid`, `clickId`, `customid`, `dm_i`, `ef_id`, `pcrid`,
`redirect_mongo_id`, `redirect_log_mongo_id`, `s_kwcid`, `sb_referer_host`,
`ScCid`, `tduid`, the families `mc_*`, `utm_*`, `_bta_*`, `gdf*`, `hsa_*`,
`mtm_*`, `matomo_*`, `pk_*`, `piwik_*`, `snrai_*`, `trk_*` (the prefix plus
lowercase letters) and `mk` plus exactly three lowercase letters (`mkwid`).
That is the default list of Mage-OS 4.1 plus `gad_campaignid`, `ttclid`,
`twclid`, `li_fat_id` and `yclid`; names are case sensitive. `ie` and
`origin`, which the VCL of Magento 2.4.9 strips, are passed through like any
other parameter, as Mage-OS 4.1 does: they name an input encoding and an
application parameter, not a campaign. The PHP side reads the same list
(`HyperionCore\Model\Http\MarketingParameters`, kept in step with the VCL by
a unit test), so these parameters never count against the filter guard or
the rate limiter. A store that runs a copy of the VCL regenerates it from the
shipped file after an upgrade that changes the list. Server
identification headers (`Server`, `X-Powered-By`, `Via`, `X-Varnish`,
`X-Magento-Tags`, `X-Esi`, `Link`) are removed on delivery, and so are the Hyperion markers (`X-Hyperion-Fragment`, `X-Hyperion-Edge-Cache`, `X-Hyperion-Suggest-Cache`) and `X-Magento-Cache-Control`, unless the exchange is a debug one: the origin flagged the response `X-Magento-Debug: 1` (Magento developer mode) or a client of the `debug` ACL sent an `X-Magento-Debug` request header; the `X-Magento-Cache-Debug` verdict (and the `Grace` header of a hit) is only set on such an exchange. `Age` stays (stripping it changed the browsers' freshness arithmetic for assets and cost a layout shift on warm reloads). A visitor therefore learns
neither which URLs are Hyperion fragments nor whether an object was a hit;
the e2e scripts under `frontend/e2e/` send the request header to verify the
cache layers, so the address Varnish sees for them must be in the `debug`
ACL.

## What to check

```bash
# On the Varnish host (a client of the shipped debug ACL), port of Varnish:
curl -sI -H 'X-Magento-Debug: 1' -H 'Host: your-store.example' \
    -H 'X-Forwarded-Proto: https' http://127.0.0.1:6081/ | grep -i x-magento-cache-debug
```

Ask Varnish from a client of the `debug` ACL: a request through the TLS
terminator reaches Varnish with the terminator's address, which the shipped
ACL does not list unless the terminator runs on the Varnish host. Without the `X-Magento-Debug` request header, or from any
other address, the verdict is only delivered when Magento runs in developer
mode.

| Value | Meaning |
|---|---|
| `MISS` | fetched from Magento and stored; the next request should be a `HIT` |
| `HIT` | served by Varnish |
| `UNCACHEABLE` | not stored: session pages (`/customer`, `/checkout`, cart), private fragments, POST responses, pages with a `cacheable="false"` block, error responses |

Expected: home, category, product and CMS pages `MISS` then `HIT`; cart,
checkout, account pages and `/hyperion/header/state` `UNCACHEABLE`. Check
session-bound behavior both as a guest and as a logged-in customer; a page
that looks right for guests can still be wrong for customers.

If the backend has been unavailable (deployment in progress) and Varnish
stored an error page rendered with HTTP 200 and no tags, `cache:flush`
cannot remove it: ban everything once from the Varnish host
(`varnishadm ban 'req.url ~ .'`).

Behind Varnish PHP's peer is the Varnish address, so tell the anti-abuse
shield which proxies may set `X-Forwarded-For`
(`hyperion/security/trusted_proxies`: Varnish and the TLS terminator). While
the list is empty the rate limiter keys its budget on the proxy address plus
the forwarded address left after skipping the proxy itself, the literal IPs
of `http_cache_hosts` and at most one more hop in the proxy's /24 (IPv6: /64),
and a public peer is taken as the client with the header ignored. That
fallback guesses the topology: two undeclared hops share one bucket, and a
private client talking straight to an exposed Varnish can choose its bucket
with a forged prefix. Set the list in production; see
[Configuration](./configuration.md).

## Invalidation

- Every cacheable response carries `X-Magento-Tags` (`cat_p_<id>`,
  `cat_c_<id>`, `cms_p_<id>`, ...). A `PURGE` with `X-Magento-Tags-Pattern`
  bans every object whose tags match the pattern.
- The listing fragments (`/hyperion/category/filter`,
  `/hyperion/catalog/search`) carry the identities of the list block, so the
  category's product tag (`cat_c_p_<id>`) is among them next to the product
  tags (at most 1000 `cat_p_<id>` per response): a change of the category's
  products purges the fragments with the page.
- Core's `clean_cache_by_tags` path (the `Magento_CacheInvalidate` observer)
  purges on product, category and CMS saves, including repository saves from
  imports and API writes, and on `cache:clean full_page`. Hyperion sends its
  own tags down the same path (the mega menu on a menu save, the search
  suggestions below); it never purges by any other route.
- The search suggestions (`/hyperion/search/suggest`) carry
  `HYPERION_SEARCH_SUGGEST` next to the product and category tags they show.
  That tag is cleaned in the application cache and in Varnish whenever the
  `catalogsearch_fulltext` indexer runs (a product save in "Update on Save",
  the cron in "Update by Schedule", `indexer:reindex`), when a category is
  saved or deleted, and when the Hyperion Search configuration is saved: a
  query that was answered before a product existed shows it after the
  reindex.
- Image conversion (`HyperionImage`) invalidates by product tag: at the end
  of a consumer run or of `hyperion:image:convert` the converted files are
  mapped back to their products and only `cat_p_<id>` is cleaned
  (`hyperion_image/general/invalidate_on_batch_end`, default 1). Images that
  belong to no product are picked up when the page expires. The cache is
  never flushed as a whole by a background job.
- The menu tags (categories, the products and CMS content shown in a mega
  menu, the menu group) are on the two menu fragments only, never on the
  pages that include them; the footer tags every page with the few
  categories and pages it shows itself. See [The two menu fragments](#the-two-menu-fragments).
- Product pages carry `hyperion_delivery_estimate` while `HyperionDelivery`
  is installed (the estimate under Add to Cart, also while it is off): a save
  of its configuration section (Hyperion Theme > Delivery) purges the product
  pages through that tag, because the estimate payload prints the dispatch
  calendar.

### The two menu fragments

| Fragment | Address | Block of the page | Content |
|---|---|---|---|
| desktop menu | `/hyperion/navigation/menu` (or `.../device/desktop/`) | `hyperion.topmenu` | the top bar with its panels and flyouts |
| phone menu | `/hyperion/navigation/menu/device/mobile/` | `hyperion.topmenu.mobile` (the menu is its child `hyperion.topmenu.mobile.inline`) | the drawer accordion |

The device is a path segment, so it is part of the cache key; any other
device answers 404, private. Both answer `public, s-maxage=3600` with the
identities of the tree as `X-Magento-Tags`, and both are registered in
`PublicRouteRegistry`. A custom VCL or an edge rule that names the menu
fragment (to pass it, to give it another TTL, to exclude it from a CDN) must
cover both addresses (earlier releases rendered the phone menu inside every page).

What purges them (through core's `clean_cache_by_tags` path, as for pages):

- a category save, move or delete (`cat_c`, `cat_c_<id>`);
- a product save of a product shown in a mega menu item (`cat_p_<id>`),
  whatever changed: the cached pages are not purged by the menu;
- a save of a CMS block or page shown in the menu;
- a mega menu save, move, reorder, import or delete in the builder (the
  group tags; the builder's batch writes clean them explicitly), which also
  cleans the built trees of `HyperionMegaMenu\Model\Cache\TreeCache` (the
  `block_html` cache type, one hour, per group, store view, customer group,
  device, sign-in state and vary string). An item whose target is disabled
  still tags the menu, so it comes back when its target does. A menu that
  failed to build is never stored, in Varnish or in the tree cache.

The cached pages carry no menu tag, but the footer printed in every page
tags it with what the footer shows (`HyperionNavigation\Block\Footer`): the
bare category tag `cat_c` (sent when a category is added, deleted or taken
into or out of the menu), `cat_c_<id>` of the top level categories it lists
(at most four), the CMS block tags of its about block
(`hyperion-footer-about`), and the CMS page tags of its privacy and terms
pages. Those saves purge every cached page.

A SKU or a CMS identifier in a menu item that does not exist yet cannot be
tagged: the menu picks it up at the next builder save or when the fragment
expires.

**Header size.** Each tag costs about 7 bytes plus the digits of its id
(11 bytes with four digit ids). Varnish refuses a backend response whose
headers exceed `http_resp_hdr_len` (8 KB by default): a menu fragment with
several hundred live subcategories (about 700 tags with four digit ids)
reaches it and the include fails. Rule of thumb: count one tag per category,
product and CMS item the menu shows plus a few for the group; above about
500 start Varnish with larger limits, as the end-to-end stack of the
repository does:

```
varnishd ... -p http_resp_hdr_len=65536 -p http_resp_size=98304
```

`http_resp_size` must stay above `http_resp_hdr_len` (it holds the headers
and the start of the body). The pages themselves stay well below the
default (about 5.5 KB of headers) because they no longer carry the menu tags.

**Without Varnish** (the built-in cache, or no full page cache) the two
menus render inline and their tags are on the page, as in core. The
fragment routes keep the kernel's cache headers with the built-in cache and
answer `private, no-store` with the full page cache off. The next section
lists everything that differs on the built-in cache.

## Running without Varnish

Varnish is the setup Hyperion is built and tested for. It also runs on
Magento's built-in page cache (Stores > Configuration > Advanced > System >
Full Page Cache > Caching Application: Built-in Cache), which a small store
or a staging install may prefer. Every page and every flow works: the whole
battery of [Compatibility](./compatibility.md#built-in-page-cache) passed on
it. What is different, as measured on Magento Open Source 2.4.9:

- **No ESI, so the menus are part of every page.** The desktop menu and the
  drawer menu render inline, and their cache tags (the menu group, its
  categories, a linked product, the promo block) are on every page instead
  of on two fragments. A change of the menu, or a save of a category or
  product the menu shows, therefore invalidates every cached page of the
  store view, not two fragments. The block cache still keeps the menu HTML,
  so a page that is rebuilt does not rebuild the menu.
- **Each value of a marketing parameter is a cache entry of its own.** The
  VCL removes the parameters listed under [The VCL](#the-vcl) from the cache
  key; nothing does that in front of the built-in cache, and on Magento
  2.4.9 two addresses that differ only in the value of `gclid`, `fbclid`,
  `utm_source` or `srsltid` were stored twice (eleven parameters were
  tried, all the same). A visitor who arrives from an ad
  or a newsletter gets a page built for that click. The filter guard and the
  rate limiter still ignore these parameters.
- **The order of the query parameters does not matter** there either: the
  built-in cache sorts them, as the VCL does.
- **A hit is answered by PHP.** On the test install (developer mode, the
  page cache in Redis, requests from the same machine) the first byte of a
  cached home, category or product page came after 36 to 45 ms (the median
  of 40 requests each), against 6 to 10 ms from Varnish. Lighthouse scored
  the four pages of [Compatibility](./compatibility.md#built-in-page-cache)
  within one point of the run behind Varnish. On a
  hit Magento also starts a session and sends its cookie to a visitor who
  had none (core's form key plugin runs before the page cache), so a crawler
  without cookies starts a new session with every hit; behind Varnish a hit
  reaches neither PHP nor the session storage.
- **No grace.** While the backend is down Varnish keeps answering from its
  cache for up to three days; the built-in cache is inside the backend.
- **Response headers are the web server's.** The VCL removes `Server`,
  `X-Powered-By` and the Hyperion markers (`X-Hyperion-Fragment`,
  `X-Hyperion-Edge-Cache`, `X-Hyperion-Suggest-Cache`); without it they
  reach the browser unless the web server or `expose_php` hides them.
  `X-Magento-Tags` and the cache verdict are sent in developer mode only,
  by Magento itself.
- **What stays the same.** HTML is never stored by the browser (`no-store`,
  set by Magento here and by the VCL there). The public fragments are
  stored by the built-in cache for the lifetime they declare (checked on
  the search suggestions, a listing fragment and the two menu addresses);
  the header state request and every session page are not. The search
  suggestions keep their two layers: the page cache, one entry per spelling
  of the query, and the suggest cache behind it.

The end-to-end scripts are told about such a store with
`HYPERION_E2E_NO_EDGE=1` ([Development](./development.md#end-to-end-suite)).

## A CDN in front of Varnish

A content delivery network (CDN) in front of the TLS edge and Varnish is not
part of the test runs. What follows comes from the shipped VCL, the nginx
sample and the code that reads the client address.

- **It may cache `/static/` and `/media/`.** The VCL exempts both from the
  `no-store` it writes on everything else, and the backend block of
  `hyperion-edge.conf.sample` sends their images, styles, scripts and fonts
  with `Cache-Control: public` and a lifetime of one year. The addresses
  under `/static/` change with every deploy, because Magento signs them with
  a version. An image replaced under the same name in `/media/` does not get
  a new address, and Magento's `PURGE` goes to `http_cache_hosts` only: purge
  that address at the CDN.
- **It must not cache HTML.** Every page and public fragment leaves Varnish
  with `no-store`, and a CDN that follows the response headers stores none of
  them. A "cache everything" rule overrides that header. The CDN does not
  know the `X-Magento-Vary` cookie, so it would serve one currency, one
  customer group and one login state to everybody, and no purge of Magento
  would reach the copy. Do not write such a rule for `/hyperion/` either: the
  cart drawer and the header state are private answers under that prefix.
- **Do not take Varnish out and leave the CDN in its place.** While Varnish
  is the caching application PHP sends the public fragments as
  `public, max-age=<ttl>, s-maxage=<ttl>`, and it is the VCL that turns this
  into `no-store`. A CDN connected to PHP would store those fragments without
  the vary cookie in the key.
- **Its addresses are proxies.** The rate limiter reads `X-Forwarded-For`
  from the right and takes the first address that is not in
  `hyperion/security/trusted_proxies`. Add the address ranges the CDN
  publishes, IPv4 and IPv6, next to Varnish and the TLS terminator. Without
  them the first unknown address is the CDN's, and all shoppers behind one
  CDN address share one budget. Hyperion reads no other client address
  header. Check with
  `bin/magento hyperion:shield:whoami --peer=<varnish ip> --xff="<shopper ip>, <cdn ip>, <edge ip>"`:
  "Client key" must be the shopper's address.
- **The limits of nginx see the CDN too.** The sign-in limit of the sample is
  keyed on `$binary_remote_addr`, which is the CDN's address for every
  shopper. Let the real IP module of nginx restore the client address, with
  one `set_real_ip_from` line per CDN range, never a range that covers
  everybody, and `real_ip_header` set to the header the CDN writes.
- **`PURGE` stays refused at the origin edge.** Keep
  `if ($request_method = PURGE) { return 405; }` in every proxied location of
  your own nginx, whatever the CDN does with the method.
- **Close the origin to everybody else.** Accept connections to the TLS edge
  only from the ranges of the CDN. A request that goes around the CDN skips
  whatever you filter there. The nginx sample appends the address of its peer
  to `X-Forwarded-For`, so such a request still counts under its real
  address; an edge that passes a client address header on without checking
  who sent it lets the request choose its address.
- **The CDN talks HTTPS to the origin.** The sample answers plain HTTP with a
  redirect to HTTPS, so a CDN that connects on port 80 gets that redirect for
  every page.

## Fastly

Fastly as the page cache is not supported and not tested. The shipped VCL is
`vcl 4.1` for Varnish and cannot be loaded there: Fastly runs a VCL dialect
of its own, which the Fastly module for Magento (`fastly/magento2`) uploads
from its snippets. This section describes what the Hyperion code does with
that module, read from the source of its version 1.2.252, not from a run.

- **The menus render inline.** The Fastly module stores its own caching
  application (value 42) and a plugin of it reports Varnish to the rest of
  Magento. `HyperionCore\Block\EsiFragment` therefore finds the caching
  application it asks for, but it also needs the request header
  `Surrogate-Capability` with `ESI/1.0`, and no VCL snippet of the module
  sends it. The block then prints its inline child, so both menus are part of
  every page, with the consequence described under
  [Running without Varnish](#running-without-varnish): a change of the menu
  invalidates every cached page that carries its tags.
- **The public fragments are sent as cacheable** (`public`, `s-maxage`),
  because the reported caching application is Varnish.
- **`hyperion doctor` reads the stored value**, not the reported one: it calls
  the setup a built-in page cache, and `http-cache-hosts` and
  `trusted-proxies` answer that they are not needed.

The module's snippets sort the query string, vary HTML on `X-Magento-Vary`
and remove `Set-Cookie` from cached answers, as the shipped VCL does. These
behaviors of the shipped VCL are missing there and would need snippets of
your own:

| Behavior of the shipped VCL | With the Fastly module |
|---|---|
| `Surrogate-Capability` on every request, so the menus are ESI fragments | not sent |
| `no-store` to the browser on every page and fragment | only on answers that carry `X-Magento-Tags` |
| private fragments passed by address | passed only because their `Cache-Control` says `private` |
| the marketing parameter list of [The VCL](#the-vcl) | a shorter default list, extended in the module's configuration |
| a background refresh answered with a 429 keeps the stale copy | stale copies are kept for 5xx answers only |
| `X-Hyperion-Fragment`, `X-Hyperion-Edge-Cache` and `X-Hyperion-Suggest-Cache` removed for visitors | not removed |

The rate limiter behind Fastly, the purge of the fragments by tag and the
checkout were not tried.

## Crawlers

A crawler that walks every sort order and filter combination of a catalog
makes each URL a cache miss. Two tools work together: `robots.txt`, which
well-behaved crawlers follow, and a rate limit at the edge for the rest.

What Hyperion already does on listings (settings in
[Configuration](./configuration.md)): unknown query parameters are dropped
before the layer runs; a category page with no filter or one filter keeps
the store's default robots directive (Content > Design > Configuration >
Search Engine Robots > Default Robots); a category or search results page
with two or more filters is served with `X-Robots-Tag: noindex, nofollow`
and the matching robots meta tag; above `hyperion/catalog/max_active_filters`
(default 5) the request answers HTTP 400 with `noindex`. Category pages with
filters count against `hyperion/security/catalog_filter_limit` (25 per 10
seconds and client).

Magento serves `robots.txt` from the admin (Content > Design > Configuration,
the row of the website or store view that owns the host, Search Engine
Robots > Edit custom instruction of robots.txt File), unless a `robots.txt`
file in `pub/` is served by the web server first. A starting point:

```text
User-agent: *
# Sort order, direction, page size, grid / list mode: the same products again
Disallow: /*?product_list_
Disallow: /*&product_list_
# Store switch parameters
Disallow: /*?___
Disallow: /*&___
# Session areas and actions
Disallow: /checkout/
Disallow: /multishipping/
Disallow: /customer/
Disallow: /sales/
Disallow: /wishlist/
Disallow: /downloadable/
Disallow: /newsletter/
Disallow: /productalert/
Disallow: /sendfriend/
Disallow: /catalog/product_compare/
Disallow: /catalogsearch/
Disallow: /stores/store/
Disallow: /directory/currency/
Disallow: /paypal/
Disallow: /braintree/
Disallow: /vault/
# Storefront fragments and actions
Disallow: /hyperion/

# Your sitemap (Marketing > SEO & Search > Site Map)
Sitemap: https://shop.example.com/sitemap.xml
```

What stays crawlable: the home page, category, product and CMS pages, their
images, `/static/` and `/media/` (never block those: crawlers render the page
with them), filter links and pagination. Pagination (`?p=2`) is left open on
purpose: the pager, "Load more" and "Load previous" are plain links to the
public `?p=` URL, so products on later pages stay reachable, and a paged
listing keeps the default robots directive like page 1. Filter parameters
are left open too, so crawlers can read the `noindex` of the two-filter pages; a
`Disallow` would hide that directive, and a blocked URL can still appear in
results, without its content, when other pages link to it. A store that
wants no filtered listing crawled at all adds a pair of lines per attribute
code (`Disallow: /*?color=` and `Disallow: /*&color=`; the built-in filters
are `cat` and `price`). Core's product review pages (`/review/`) are public
content and are not in the list. With store codes in the URLs, repeat each
path rule with the code in front (`Disallow: /default/checkout/`).

Everything under `/hyperion/` is a fragment or an action, never a page: the
menus reach the page through ESI from Varnish (inline without it), the header
state is requested only with a session cookie, and the listing, suggestion,
quick add, size guide and review list fragments load after the visitor acts
(the first page of reviews is part of the product page). Blocking the prefix
hides nothing a crawler needs to see a page.

`robots.txt` is advisory. For crawlers that announce themselves but ignore it
or crawl too fast, limit them at the TLS edge, keyed on the user agent so that
ordinary visitors (whose key is empty, which nginx does not count) are never
limited. The values are placeholders; tune them against your access log:

```nginx
# http level, next to the other limit_req_zone lines
map $http_user_agent $crawler_ua {
    default "";
    "~*(Googlebot|bingbot|Applebot|DuckDuckBot)" "";   # not limited
    "~*(bot|crawl|spider|slurp|scrapy|python-requests|Go-http-client|wget)" $http_user_agent;
}
map $uri $crawler_key {
    default $crawler_ua;
    "~^/(static|media)/" "";
    "/robots.txt" "";
}
limit_req_zone $crawler_key zone=crawlers:10m rate=30r/m;

# server block of the TLS edge: the location that proxies to Varnish
location / {
    if ($request_method = PURGE) { return 405; }
    limit_req zone=crawlers burst=20 nodelay;
    limit_req_status 429;
    error_page 429 @crawler_limited;
    proxy_pass http://hyperion_varnish;
}
location @crawler_limited {
    default_type text/plain;
    add_header Retry-After 60 always;
    return 429 "Too many requests\n";
}
```

The regular expressions of a `map` are tested in order, so the exempt names
come first. Each announced user agent string gets one budget, whatever the
number of addresses it uses; above it the crawler gets HTTP 429 with
`Retry-After`. Put the limit in front of Varnish, as here
(`hyperion-edge.conf.sample`), so a refused request never reaches the cache.
Between Varnish and PHP the 429 would be a backend answer, handled as
[The VCL](#the-vcl) describes (a foreground miss delivers it and leaves a
120 s marker). A client with a browser user agent, or one that claims an
exempt name, is not caught by this key; Hyperion's own rate limiter (per
client address, Anti-Abuse Shield in [Configuration](./configuration.md))
still covers the search and filter routes.

### Deep filtered URLs without a cookie

One kind of traffic passes both the crawler limit above and Hyperion's own
rate limiter: a large pool of addresses that sends one request each, with the
user agent of an ordinary browser, to listing URLs with many filter
parameters. Every combination is a new URL, so Varnish has no copy and PHP
builds each page. A limit per address counts to one, a limit per user agent
would hit real visitors, and up to `hyperion/catalog/max_active_filters`
filters the request is valid.

What such a client usually lacks is a cookie. The recipe below asks for one:
a request with three or more query parameters and without a marker cookie is
answered with a small page that sets the cookie and reloads itself after two
seconds. It is a recipe to adapt, not a feature: neither the shipped VCL nor
`hyperion-edge.conf.sample` contains it, and no test run of a release covers
it. Check the syntax (`nginx -t`, `varnishd -C -f <file>`) and try it on a
staging copy first.

**Which cookie.** No cookie of the storefront can be the marker. A cacheable
page leaves Varnish without `Set-Cookie`, so a first visitor gets none from
it. `form_key` is written later by the theme's script, `hyperion_state` only
at sign-in or when a cart exists, and `X-Magento-Vary` only for a visitor
whose currency, customer group or login state differs from the default. The
edge therefore sets a cookie of its own, here `listing_gate=1`, on the
answers to visitors who do not have it. It holds no identifier. Varnish
ignores it for the cache key. List it in the cookie policy of the store.

**Who gets what:**

- A visitor who has seen any page of the store has the cookie and notices
  nothing.
- A visitor whose first page is a deep filtered link (a shared URL) may see
  the small page once; the reload carries the cookie and shows the listing.
- A visitor who blocks cookies sees the small page again after each reload,
  so it carries a link to the home page. Listings with fewer parameters work
  for this visitor.
- A search engine without cookies gets the 429 on those URLs. Category pages
  with two or more filters are served with `noindex, nofollow`, so no page
  meant for the index is lost, but the crawler does not get to read that
  directive. The user agent list in both forms exempts the crawlers you
  name. A user agent is only a claim: where that matters, exempt the address
  ranges the search engine publishes instead.
- A client that keeps cookies, or that sends `listing_gate=1` from the first
  request, passes. The recipe is a filter for one shape of traffic, not a
  proof that a browser is asking.

**What counts.** Every query parameter except marketing parameters: filters,
sort order, page size and page number. An ad link with three `utm_*`
parameters is not deep, and adding one to a deep URL does not take it out.
Change `{3}` to move the threshold. The exempt paths are a starting point:
add every address that another system calls with several parameters and
without a cookie (payment notifications, feeds, an ERP). The listing
fragments under `/hyperion/` are exempt because the page that requests them
has already set the cookie; Hyperion's rate limiter covers them per client.

**nginx**, at the TLS edge. Requests without the cookie share one budget, and
the small page is served only above it, so without a flood hardly anybody sees it:

```nginx
# http level
map $args $gate_args {
    default "";
    "~(?:(?:^|&)(?!(?:utm_[a-z]+|gclid|gbraid|wbraid|gad_source|gad_campaignid|srsltid|msclkid|fbclid|ttclid|li_fat_id|mc_[a-z]+)=)[^&]+(?:&(?:utm_[a-z]+|gclid|gbraid|wbraid|gad_source|gad_campaignid|srsltid|msclkid|fbclid|ttclid|li_fat_id|mc_[a-z]+)=[^&]*)*){3}" "deep";
}
map $uri $gate_page {
    default $gate_args;
    "~^/(?:[a-z0-9_]+/)?(?:static|media|rest|graphql|hyperion|checkout|customer|sales|wishlist|stores|paypal|braintree)(?:/|$)" "";
}
map $http_user_agent $gate_agent {
    default $gate_page;
    "~*(Googlebot|bingbot|Applebot|DuckDuckBot)" "";
}
map $cookie_listing_gate $gate_key {
    default $gate_agent;
    "1" "";
}
map "$cookie_listing_gate:$uri" $gate_cookie {
    default "listing_gate=1; Path=/; Max-Age=2592000; Secure; SameSite=Lax";
    "~^1:" "";
    "~^[^:]*:/(?:static|media)/" "";
}
# One bucket for all requests that carry the key; an empty key is not counted.
limit_req_zone $gate_key zone=listing_gate:1m rate=30r/m;

# server block of the TLS edge: the location that proxies to Varnish
location / {
    if ($request_method = PURGE) { return 405; }
    limit_req zone=listing_gate burst=10 nodelay;
    limit_req_status 429;
    limit_req_log_level warn;
    error_page 429 @listing_gate;
    # A header with an empty value is not sent.
    add_header Set-Cookie $gate_cookie always;
    proxy_pass http://hyperion_varnish;
}
location @listing_gate {
    default_type text/html;
    add_header Set-Cookie $gate_cookie always;
    add_header Retry-After 2 always;
    add_header Cache-Control "no-store" always;
    return 429 '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>One moment</title></head><body><p>One moment, the page is loading. If it does not, allow cookies or go to the <a href="/">home page</a>.</p></body></html>';
}
```

- An `add_header` in a location ends the inheritance of the ones above it:
  repeat there what the server block adds (`Strict-Transport-Security`, for
  example).
- To use it together with the crawler limit, put both `limit_req` lines into
  the one `location /`. A location has one `error_page 429`, so the target
  must serve both cases: keep `@listing_gate`, put its last three
  `add_header` lines and its `return` into `if ($gate_key) { ... }`, and let
  the crawler's `Retry-After` and text follow it (sent as `text/html` then).
- Only refusals of nginx itself reach the named location. A 429 of
  Hyperion's rate limiter passes through unchanged, because nginx leaves the
  answers of the proxied server alone (`proxy_intercept_errors` is off by
  default).
- `limit_req_log_level warn` keeps the refusals out of an error log at the
  default level. Count them as 429 in the access log.

**VCL**, for a store without nginx at the edge. `default.vcl` uses only
`std`, which has no rate limit, so this form has no budget: every request
that matches gets the small page. Load it while a flood runs, or accept that
each first visitor of a deep link waits two seconds. Save it as a file of
its own and include it in your copy of `default.vcl` after `import std;` and
before the first `sub vcl_recv`: Varnish runs subroutines of the same name
in the order of the file, and the shipped `vcl_recv` always returns.

```vcl
sub vcl_recv {
    std.collect(req.http.Cookie);
    if ((req.method == "GET" || req.method == "HEAD")
        && req.esi_level == 0
        && req.http.Cookie !~ "(^|;\s*)listing_gate=1(;|$)"
        && req.http.User-Agent !~ "(?i)(Googlebot|bingbot|Applebot|DuckDuckBot)"
        && req.url !~ "^/([a-z0-9_]+/)?(static|media|rest|graphql|hyperion|checkout|customer|sales|wishlist|stores|paypal|braintree)(/|\?|$)"
        && req.url ~ "(?:[?&](?!(?:utm_[a-z]+|gclid|gbraid|wbraid|gad_source|gad_campaignid|srsltid|msclkid|fbclid|ttclid|li_fat_id|mc_[a-z]+)=)[^?&]+(?:&(?:utm_[a-z]+|gclid|gbraid|wbraid|gad_source|gad_campaignid|srsltid|msclkid|fbclid|ttclid|li_fat_id|mc_[a-z]+)=[^&]*)*){3}") {
        return (synth(429, "Listing gate"));
    }
}

sub vcl_synth {
    if (resp.status == 429 && resp.reason == "Listing gate") {
        set resp.reason = "Too Many Requests";
        set resp.http.Content-Type = "text/html; charset=utf-8";
        set resp.http.Cache-Control = "no-store";
        set resp.http.Retry-After = "2";
        set resp.http.Set-Cookie = "listing_gate=1; Path=/; Max-Age=2592000; Secure; SameSite=Lax";
        set resp.body = {"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>One moment</title></head><body><p>One moment, the page is loading. If it does not, allow cookies or go to the <a href="/">home page</a>.</p></body></html>"};
        return (deliver);
    }
}

sub vcl_deliver {
    # Never over a cookie Magento sets: this would replace it.
    if (req.esi_level == 0 && !resp.http.Set-Cookie
        && req.http.Cookie !~ "(^|;\s*)listing_gate=1(;|$)"
        && req.url !~ "^/(pub/)?(media|static)/") {
        set resp.http.Set-Cookie = "listing_gate=1; Path=/; Max-Age=2592000; Secure; SameSite=Lax";
    }
}
```

`Secure` keeps the cookie off plain HTTP: remove it only on a test host
without TLS. The text of the page is English; replace it with the language of
the store.

## Tests

The VCL ships with a `varnishtest` suite in `etc/varnish/tests/` (part of
the Composer package). `tests/run.sh` renders two copies of `default.vcl`
into a temporary directory (one with the example backend host replaced by
`127.0.0.1`, checked with `varnishd -C`; one without the `backend` block,
which each case includes next to its own test servers) and runs every
`tests/*.vtc`. The cases never carry a copy of the VCL, and the ACLs stay as
shipped: a case that needs a client outside them talks to Varnish through
the PROXY protocol. It needs `varnishd` and `varnishtest`, for example the
official image, from the repository root:

```bash
docker run --rm -v "$PWD/app/code/Magentofullstackdev/HyperionCore/etc/varnish:/vcl:ro" \
    --entrypoint sh varnish:7.7 /vcl/tests/run.sh
```

Arguments ending in `.vtc` select cases; any other argument goes to
`varnishtest` (`-v` for the full log, `-j 4` to run in parallel). The exit
code is `varnishtest`'s. The cases:

| Case | What it checks |
|---|---|
| `01-vary-cookie-hash` | each `X-Magento-Vary` value is a cache object of its own |
| `02-set-cookie` | `Set-Cookie` leaves cacheable answers; an answer that sets a new vary cookie is not stored |
| `03-private-routes` | session routes and private fragments are passed (with a store code too), public fragments are cached |
| `04-query-normalization` | marketing parameters are stripped as whole names and the query string is sorted |
| `05-purge` | `PURGE` bans by tag only for the `purge` ACL and only when sent directly |
| `06-debug-exchange` | the cache verdict and the internal markers reach debug exchanges only |
| `07-esi` | only responses flagged `X-Esi` are parsed for ESI includes |
| `08-grace` | expired objects are served in grace, a failed background refresh keeps them |
| `09-browser-cache` | cacheable HTML and fragments leave Varnish as `no-store` |
| `10-surrogate-capability` | `Surrogate-Capability` comes from Varnish, never from the client |
| `11-object-lifetime` | uncacheable answers leave a 120 s marker, cached pages keep their TTL and grace |
| `12-private-vary-cookie` | a private answer keeps its vary cookie, a cacheable one loses it |
| `13-vary-cookie-name` | only a cookie named exactly `X-Magento-Vary` selects a cache variation |

The script reads the `default.vcl` next to `tests/` and expects the shipped
`backend default` block (host `web`): it stops with a message when that
block was changed, so run it on the shipped file, not on your adapted copy.

CI runs the suite on every push and pull request on Varnish 7.7, 8 and 9 (the
`vcl` job of `.github/workflows/php.yml`); the versions a store may run are in
[Compatibility](./compatibility.md#declared-requirements). A change of the VCL comes with a
new or updated case.
