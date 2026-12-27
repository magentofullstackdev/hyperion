# Analytics and consent

Hyperion sends Google Analytics 4 and Google Ads events without RequireJS,
either straight to the Google tag or through a Google Tag Manager container,
under Google Consent Mode v2 when the store asks visitors for their cookie
consent. Core's `Magento_GoogleGtag` head blocks need RequireJS and are
removed by name; Hyperion reads their settings itself. One element,
`<hyperion-gtag>` (block `hyperion.gtag`, template
`Magentofullstackdev_HyperionCore::html/gtag.phtml`, printed near the top of
`<body>` on every page), owns `window.dataLayer` and `window.gtag`, pushes
the events and requests Google's script. Nothing is printed while neither
mode is configured.

## Two modes

| Mode | Configured in | What the page loads | Events in the data layer |
|---|---|---|---|
| Direct Google tag | Stores > Configuration > Sales > Google API: `google/gtag/analytics4/active` + `measurement_id`, `google/gtag/adwords/active` + `conversion_id` + `conversion_label` | `https://www.googletagmanager.com/gtag/js?id=<measurement or Ads id>` | `gtag('js', ...)`, one `gtag('config', <id>)` per id (no parameters), then `gtag('event', name, payload)`; a `purchase` also sends the Ads `conversion` (`send_to` = conversion id / label, value, currency, transaction id) |
| Google Tag Manager container | Stores > Configuration > Hyperion Theme > Hyperion Theme > Google Tag Manager (`hyperion/gtm/*`, below) | `<script origin>/gtm.js?id=GTM-...` | no `js` and no `config` entry; ecommerce events as `{ecommerce: null}` followed by `{event: name, ecommerce: payload}`; `login`, `sign_up` and `search` flat as `{event: name, ...payload}` |

**The container wins.** When the container mode is on with a valid container
ID, the page loads the container ONLY: no measurement ID, no Google Ads ID
and no Ads label is printed or sent from `google/gtag/*`, even when those
settings are on. One tag, never both. Configure the GA4 tag, its event tags
and the Google Ads conversion inside the container.

## Google Tag Manager settings

Section Hyperion Theme, group Google Tag Manager. Scope: default, website,
store view.

| Field | Path | Default | Meaning |
|---|---|---|---|
| Enable Google Tag Manager | `hyperion/gtm/enabled` | 0 | Loads the container in place of the direct Google tag. |
| Container ID | `hyperion/gtm/container_id` | (empty) | The ID of a web container, `GTM-` followed by at least four uppercase letters or digits (`GTM-AB12CD3`). The admin refuses another value and trims spaces; a stored value that is not valid keeps the container mode off (logged as a warning, without the value). |
| Script Origin | `hyperion/gtm/script_origin` | `https://www.googletagmanager.com` | Only for a server-side tagging domain: an `https` address with the host name only (`https://gtm.example.com`), no port, path, query or fragment; a trailing slash is dropped, scheme and host are lowercased. Empty means the default. |
| Load Policy | `hyperion/gtm/load_policy` | `interaction` | When the Google script is requested: `interaction`, `idle` or `immediate` (see "Loading"). Also governs the direct Google tag. |
| Consent Mode | `hyperion/gtm/consent_mode` | `basic` | `off`, `basic` or `advanced` (see "Consent Mode v2"). Also governs the direct Google tag. Acts only while Cookie Restriction Mode is on. |
| Container Frame for Visitors without JavaScript | `hyperion/gtm/noscript_iframe` | 0 | Prints the container's `<noscript>` frame (see below). |

**What the container does itself.** In the container mode Hyperion sends
neither the `config` entries of the direct mode nor the Google Ads
`conversion` of a purchase. Add to the container a Google tag with your
measurement ID, GA4 event tags on the custom events of the table below (the
ecommerce ones read the `ecommerce` object of the data layer), and the
Google Ads conversion tag on `purchase`.

**Order of the entries.** The container's `{'gtm.start': <time>, event:
'gtm.js'}` entry is pushed when the container script is requested, so the
events the page queued before that moment (the `view_item` of a product
page, for example) sit earlier in the data layer. The container processes
the data layer in order: tags that fire on those events run before the
tags of the Initialization and Page View triggers.

**Content Security Policy.** `HyperionCore/etc/csp_whitelist.xml` allows the
Google hosts the tag and the default container talk to:
`www.googletagmanager.com`, `*.google-analytics.com`,
`*.analytics.google.com`, `*.g.doubleclick.net` and `www.google.com` in
`script-src`, `img-src` and `connect-src`, and `www.googletagmanager.com` in
`frame-src`. A custom script origin is added from the configuration to every
storefront response's policy (a rendered page, a page served by the built-in
full page cache, an uncacheable page): `script-src` and `connect-src`, plus
`frame-src` while the noscript frame is printed. The collector is
`HyperionCore\Model\Gtm\CspPolicyCollector`, item `hyperion_gtm_script_origin`
of core's `Magento\Csp\Model\CompositePolicyCollector` (global `etc/di.xml`);
nothing is added for the default origin, while the container mode is off, or
outside the storefront. Hosts that the tags of your container load (another
vendor's pixel) go into a `csp_whitelist.xml` of your own module, as for any
Magento module ([Third-party scripts](./third-party-scripts.md#allowing-the-hosts-of-your-tags)).
Whether the policy is enforced or report-only is the store's own CSP
configuration. The script element Hyperion adds for the container or the
Google tag carries the nonce of the page when the page has one (the checkout
page), and Tag Manager hands that nonce on to the scripts its tags add.

**The noscript frame.** With "Container Frame for Visitors without
JavaScript" on, the page prints
`<noscript><iframe src="<script origin>/ns.html?id=GTM-..." hidden title="Google Tag Manager"></iframe></noscript>`
(no inline style). It is never printed while Cookie Restriction Mode is on,
because a frame loads before any consent can be given, nor in the direct
mode.

## Loading

The element's chunk is lazy, and Google's script is requested by the load
policy:

| Load policy | Google's script is requested |
|---|---|
| `interaction` (default) | at the first sign of a visitor using the page (a pointer move or press, a touch, a key, a wheel or scroll, a focus move; a page already scrolled counts), or on the idle path below, whichever comes first |
| `idle` | on the idle path only: after the window `load` event, 4 seconds, then an idle moment of the browser (at most 2 seconds more) |
| `immediate` | when the element starts, right after the page is activated |

A page the browser prerenders or prefetches is no page view yet: nothing is
queued, pushed or loaded until it is shown. Events printed before the script
arrives wait in the data layer. `window.gtag` and `window.dataLayer` exist
from the start in both modes, so a script of yours, or a consent platform,
can call `window.gtag('consent', ...)` at any time.

## Consent Mode v2

The consent part acts only while Cookie Restriction Mode is on
(Stores > Configuration > General > Web > Default Cookie Settings,
`web/cookie/cookie_restriction`): the element then carries
`consent-required` and reads the consent cookie of the cookie notice,
`user_allowed_save_cookie`, a JSON object keyed by website id. A cookie that
names another website grants nothing. With the restriction off, no consent
entry is pushed in any mode and the script loads by the load policy.

With the restriction on:

| Consent mode | First data layer entries | Before the visitor answers | After Allow Cookies | After Decline |
|---|---|---|---|---|
| `basic` (default) | the default, all four signals denied | nothing loads from Google | the update to granted, and the script at once | nothing loads; the signals stay denied |
| `advanced` | the default, all four signals denied | the script loads by the load policy, with every signal denied | the update to granted (and the script at once if it was not there yet) | the script loads by the load policy; the signals stay denied |
| `off` | no consent entry | nothing loads from Google | the script at once, no consent entry | nothing loads |

The default is `gtag('consent', 'default', {ad_storage, ad_user_data,
ad_personalization, analytics_storage: 'denied', wait_for_update: 500})`
and the update `gtag('consent', 'update', {...: 'granted'})`, once per page.
A visitor who allowed cookies on an earlier page gets the default and the
update at once, and the script by the load policy. When the consent cookie
stops naming the website after the granted update was pushed in the same
page view (a Decline on a notice that was still showing, or a consent
platform that removed the cookie and dispatched `hyperion:cookie-consent`),
the element pushes one update with the four signals denied; a Google script
already on the page stays until the next page view and follows the signals.
Use `off` when a consent platform of your own sends the consent signals:
Hyperion then withholds the script until the cookie notice is accepted and
pushes no consent entry, also after a withdrawal (your platform reads
`detail.granted === false` of the event, or the cookie).

### The cookie notice

The notice (`Magento_Cookie::html/notices.phtml`, `lib/cookie-notice.js`)
renders on every page while Cookie Restriction Mode is on (pages stay
cacheable) and shows two buttons of equal weight, Decline first, then Allow
Cookies, in the same order at every width.

- **Allow Cookies** writes `user_allowed_save_cookie` with the shape core
  writes (`{"<website id>":1}`, URL encoded, `path=/`, lifetime
  `web/cookie/cookie_restriction_lifetime`), removes a decline cookie left by
  an earlier answer and dispatches `hyperion:cookie-consent` on `document`
  with the stored value as its `detail`.
- **Decline** writes `hyperion_cookie_declined=1`, a session cookie
  (`path=/`, `secure` on https, `SameSite=Lax`), withdraws a consent given
  earlier (in another tab, for example: the website leaves the consent
  cookie, which is removed when no website is left in it) and dispatches
  `hyperion:cookie-consent` with `detail: { granted: false }`. The notice
  stays closed until the browser session ends. A Decline is never read as
  consent. The withdrawal reaches the cookie the notice itself writes
  (host only, `path=/`); a consent cookie that another storefront on the
  same host wrote with its own domain or path is not removed.
- A page restored from the browser's back/forward cache, and a
  prerendered page when it is activated, read the two cookies again: a
  notice answered meanwhile on another page is hidden, and a focus that was
  inside it goes where it goes after an answer given on the page (below). An
  Allow found that way dispatches `hyperion:cookie-consent` once, so the
  Google tag of the restored page starts without a new page view; a Decline
  dispatches nothing.

Showing the notice moves no focus, and while it shows the page keeps room
for it at the bottom, so a focused control is scrolled above it. When
the answered button had the focus (a keyboard answer, and a click in a
browser that focuses a clicked button), the focus goes back, without
scrolling, to the control that had it before, otherwise to the page
heading (the first `h1` of the main content, a visually hidden one
included).

**A consent platform** can listen to `hyperion:cookie-consent` (it fires
after both buttons, and for an Allow found on a restored page), or dispatch
it after it wrote `user_allowed_save_cookie` for the website:
`<hyperion-gtag>` reads the cookie again on the event and does not read its
`detail`. A child theme that overrides `Magento_Cookie::html/notices.phtml`
keeps `[data-hyperion-cookie-notice]`, `[data-hyperion-cookie-allow]`, and
adds a `[data-hyperion-cookie-decline]` button to offer Decline (without it
the notice accepts only).

## Events

The storefront sends 14 GA4 events, plus the Google Ads conversion of a
purchase in the direct mode. No event carries `user_id` or an email
address. Events printed into a cached page are the same for every visitor
of that URL; events about the visitor's own session travel in private
answers only.

| Event | Sent from | Payload |
|---|---|---|
| `view_item` | the product page (cached page) | `currency`, `value`, `items` (one product: `item_id` = SKU, `item_name`, `price`, `quantity` 1) |
| `view_item_list` | category and search listings, the first page and every page appended by Load more (cached page and listing fragments) | `item_list_id`, `item_list_name`, `items` with `index` |
| `select_item` | a click on any link of a product tile (the image, the name, the reviews), not on its buttons (Add to Cart, wish list, compare) | the list keys of the grid's `view_item_list` record and the tile's item (see "Known gaps") |
| `search` | the search results page, with and without results (cached page) | `search_term`: the query as typed, trimmed, at most 100 characters |
| `add_to_wishlist` | a wish list add of a signed-in customer from a product page or a tile, and a successful "Move to Wish List" in the cart (the htmx answers) | `currency`, `value`, `items` (one product) |
| `add_to_cart` | a successful htmx Add to Cart (tiles, the product page, the quick add dialog, product widgets, search suggestions); with "After Adding a Product Redirect to Shopping Cart" on, from the cart page (see below) | `currency`, `value`, `items`: the cart line this add created or increased and the quantity this add put in the cart (never the line total); an add that puts several lines in the cart (a grouped product) reports every line with its own quantity |
| `remove_from_cart` | Remove on the cart page and in the mini-cart (the htmx answer, only when the line is gone) | the removed line and its quantity |
| `view_cart` | the cart page, once per page render (block `hyperion.cart.gtag`, `cacheable="false"`, in the module layout `checkout_cart_index.xml`); never in the answers of a quantity, coupon or estimate change | `currency`, `value` (grand total), `items`, `coupon` when one is applied |
| `begin_checkout` | the Lit checkout page | the same shape as `view_cart` |
| `add_shipping_info` | the Lit checkout, after a confirmed shipping save whose method differs from the last one reported in the page view (in-store pickup included; also the save the checkout makes by itself when it opens on an address without a chosen rate), nothing for an address edit that keeps a method already reported; a method the cart already held when the checkout opened is reported at the latest right before the first `add_payment_info` of the page view (a payment choice or the order attempt), so the two always arrive in that order | the `begin_checkout` payload plus `shipping_tier` ("Carrier title - Method title", one title when the other is empty, `carrier_method` codes when no title is known) |
| `add_payment_info` | the Lit checkout, once per payment method code per page view: on a choice in the payment list (saved card rows included), or at the first order attempt for a method never chosen in the list; never when the page restores a choice | the `begin_checkout` payload plus `payment_type` (the method code) |
| `purchase` | the success page, for the last real order of the session | `transaction_id`, `value`, `tax`, `shipping`, `currency`, `items`, `coupon` when one was used |
| `login` | the first page view after a sign-in on the storefront (the next header state answer) | `method`: `Magento` |
| `sign_up` | the first page view after a registration, instead of `login` | `method`: `Magento` |

Not counted as a sign-in: a token login of the web API and an
administrator's "Login as Customer", which sends no `login` event. A
sign-in made inside the checkout reports `login` with the next checkout page
view.

**Prices hidden by a minimum advertised price.** A product whose page hides
its price behind MAP (`Magento_Msrp`) has no `price` in its item and no
`value` in `view_item`, `view_item_list`, `select_item` and
`add_to_wishlist`. Events built from a cart line or an order (`add_to_cart`,
`remove_from_cart`, `view_cart`, the checkout events, `purchase`) keep their
prices: they are the shopper's own cart, in a private answer.

**Events that cross a redirect.** `login`, `sign_up` and the `add_to_cart`
of an add answered with the redirect to the cart are queued in the visitor's
session (key `hyperion_gtag_pending`, at most 10 entries, the oldest dropped
first, `HyperionCore\Model\Gtm\PendingEvents`) and delivered by the next
`hyperion/header/state` answer (observer
`hyperion_core_append_pending_gtag_events` on
`hyperion_header_state_render_after`), which is private and never stored.
The first answer that reads the queue empties it: with two tabs, the tab
that asks first gets the event. While analytics is off the queue is emptied
without rendering. No page template and no cached block reads it.

## Extension points

**The record markup.** An event is a hidden element with two attributes,
never a `<script>` (htmx runs with `allowScriptTags` off and drops scripts
from swapped content):

```html
<span data-hyperion-gtag-event="view_promotion" data-hyperion-gtag-payload="{&quot;items&quot;:[...]}" hidden></span>
```

The name is a GA4 event name (lowercase letters, digits and underscores,
starting with a letter, at most 40 characters), the payload the JSON of an
object. `<hyperion-gtag>` reads every record of the page once, at start and
after every htmx swap; a record with an empty payload is skipped. Print one
only while `HyperionCore\ViewModel\GoogleGtag::isEnabled()` is true, and
encode the payload with `GoogleGtag::toJson()` (invalid UTF-8 becomes the
replacement character; a payload that cannot be encoded gives an empty
string, which prints no record). A record printed into a cached page is the
same for every visitor: never put session data there.

**An htmx answer.** An answer adds its records out of band to the sink
`#hyperion-gtag-events` with `beforeend`, so a record the element has not
read yet is never replaced:

```html
<div id="hyperion-gtag-events" hx-swap-oob="beforeend"><span data-hyperion-gtag-event="..." data-hyperion-gtag-payload="..." hidden></span></div>
```

`HyperionCore\Model\Gtm\EventRecord` builds both (`render($name, $payload)`,
`renderOutOfBand($records)`; an empty string for a refused name or a payload
that cannot be encoded, logged). An observer of
`hyperion_htmx_action_response` or `hyperion_header_state_render_after`
appends the out of band part to `additional_html`
([Extending Hyperion](./extensions.md#events-of-the-storefront)). The sink
exists only while analytics is configured. An event that must survive a
redirect goes through `PendingEvents::push($name, $payload)`.

**A client module.** A script sends an event with a document event:

```js
document.dispatchEvent(new CustomEvent('hyperion:gtag', {
    detail: { name: 'view_promotion', payload: { items: [] } },
}));
```

`detail.name` must be a non-empty string and `detail.payload` a plain
object; anything else is ignored. An event dispatched after the theme's
entry script ran and before `<hyperion-gtag>` started is kept and sent once
at its start. The Lit checkout sends
`add_shipping_info` and `add_payment_info` this way, from the
`begin_checkout` record of the page (without that record it sends nothing).

**`search` and `view_search_results`.** The storefront sends `search`,
GA4's recommended event, and never `view_search_results`: a GA4 web stream
with enhanced measurement ("Site search", on by default) sends that one by
itself for a page whose address carries the `q` parameter, which is the
storefront's search parameter. Sending it from the storefront as well would
count every results page twice.

## Known gaps

What the storefront does not send is listed in
[Known limitations](./known-limitations.md#analytics).
