# Known limitations

State of 0.9.0-beta.10: 187 native storefront features of Magento Open
Source were checked one by one against the theme, and the list below is
what is left.
Every default-configuration flow exercised by the end-to-end suite works
(guest and customer journeys, every product type, orders, account pages),
with the explicit exceptions documented below: multishipping is enabled by
core but only reachable by URL and renders core markup. What follows is
the long tail. Items are grouped by how they affect a store.

Payment sign-off perimeter: only the methods with a record in the "Payment
methods" and "Braintree" tables of `docs/checkout.md` were verified live:
the offline methods, PayPal Express in a sandbox (on a platform that is now
in the "Previously tested" table of `docs/compatibility.md`), and the
Braintree card with 3D Secure, the stored card, Braintree PayPal and the
local payment methods Bancontact and EPS
against a Braintree sandbox on Magento 2.4.9. Saving a PayPal account
through Braintree, a Google Pay payment, a card stored through Google Pay,
Venmo, ACH Direct Debit and the other local payment methods are
implemented and have no completed sandbox payment. There is no
general sign-off on 3D Secure for other gateways, wallets, Payment Services
or the remaining PayPal variants; a gateway not named there has not been
tested with this checkout.

## Not available (planned, architecture exists)

- **Multishipping checkout.** Core enables it by default
  (`multishipping/options/checkout_multiple`), but the entry link lives in a
  cart container the theme removes. On a store view that runs the Hyperion
  theme a `/multishipping/checkout/*` address opened directly leads to the
  cart with a notice; another theme of the same install keeps core's pages.
  A server-rendered HTMX rebuild is planned.

## Should-have features missing for 1.0

1. Persistent cart ("Remember Me"): a visitor the persistent cookie
   remembers, who is not signed in, checks out as a guest on the remembered
   cart. For a cart that belongs to
   a customer, none of the customer's email, name, date of birth or
   addresses reach that visitor through the checkout page, the shipping
   estimator of the cart page, core's GraphQL endpoint, or the guest cart
   reads of the web API over REST and SOAP (`GET /V1/guest-carts/:cartId`
   and its `billing-address`, `quoteGuestCartRepositoryV1Get`,
   `quoteGuestBillingAddressManagementV1Get`)
   ([Checkout](./checkout.md#persistent-shopping-cart)). Neither do the
   values the customer stored for the shipping extensions (a note for the
   courier, a delivery date, the name and telephone of a pickup collector:
   the extensions reach the checkout with a null value), nor a destination
   the cart estimator remembered in the browser, which is neither filled in
   nor stored until the visitor enters one and is removed by the signed out
   page. What stays readable
   with the cart id is core's guest cart contract: the items, quantities,
   prices, totals, shipping rates and payment methods of the cart, its gift
   messages with their sender and recipient names (not the id of the customer
   who wrote them) and, while a Payment Services payment is under way, that payment's card
   summary (`GET /V1/guest-carts/:cartId/payment-order/:id`, which also
   needs the PayPal order id of the payment). The remembered visitor sees
   the cart as the customer left it: its items, its gift messages, and
   totals whose shipping and tax were computed for the customer's
   destination until the visitor enters one. Prices are those of the
   customer's group until the order is placed, which is a guest's: a store
   with group prices can charge more than the last page showed, as core's own
   guest checkout on such a cart does. The account menu greets that
   visitor by the customer's first name; core's `customer/section/load`
   still answers the full name to that browser. One case cannot be told
   apart: when the visitor types an address and leaves the email empty, the
   cart does not record who typed it, and the customer who signs in next
   finds that address in the checkout form.
2. Braintree: Apple Pay (checkout, express buttons, account), the Pay Later
   messages of the Braintree module, "Add Google Pay" on the saved payment
   methods page. The Braintree PayPal button of the product page replaces
   the cart, as on the module's own storefront. ACH Direct Debit shows its
   mandate in English in every store view. What is implemented without a
   sandbox record is marked in the table of
   [Checkout](./checkout.md#braintree).
3. Payment Services (Adobe): no renderer, no express buttons, no Pay Later
   message, stored cards list / delete only.
4. Remaining PayPal methods: Hosted Pro, Payflow Pro / Link / Advanced,
   billing agreement method (the account pages list, show and cancel the
   agreements of a customer; the form that starts a new one hands over to
   core's PayPal wizard and has no completed sandbox record). The image
   CAPTCHA form of Payflow Pro (`co-payment-form`) is not rendered either:
   Payflow Pro has no renderer.
5. Google Analytics: GA4 and Google Ads run through `google/gtag/*` or a
   Google Tag Manager container ([Analytics and consent](./analytics.md));
   the legacy Universal Analytics module (`Magento_GoogleAnalytics`) is not
   emitted. The events the storefront does not send are listed under
   [Analytics](#analytics).

## Nice-to-have gaps

The Fixed Product Tax
(FPT / Weee) lines of a configurable product following the variant picked
(the product page and the listings show the FPT of the product itself),
instant purchase, `payflow_express` live verification, PayPal review page without a
coupon form.

- **Custom customer and address attributes.** The registration, account
  edit and address forms render the visible, user-defined attributes
  assigned to the form (text, text area, date, yes / no, dropdown, multiple
  select, multiline). File and image attributes are not rendered, and
  neither is a system attribute the forms do not already show.
- **Fixed Product Tax in cart line prices.** The line price includes the
  FPT when `tax/weee/display_sales` says so, like core, but core's per-child
  sum for dynamic bundles and its row rounding reconciliation are not
  reproduced.
- **Bundle options with both tax displays.** Option labels and the running
  total follow `tax/display/type` including or excluding tax; the "both"
  display shows one amount per option.
- **Right to left is not verified.** Templates and stylesheets use logical
  properties (`ms-*`, `pe-*`, `start-*`, `text-start`), but no right to left
  store view has been tested, and the direction-aware behavior (the side a
  drawer opens from, the carousel and slider direction) still follows left
  to right.
- **Home page styling** of the Luma sample content (`.home-main`,
  `.block-promo`, `.categories-menu`) is not part of the theme: the optional
  `HyperionSampleData` module ships it; a store with its own home page
  content styles it in a child theme.

## Pages that render core markup without styling

Reachable only with the named feature in use. "Works" means the page
functions without JavaScript.

| Page | Reached from | Works |
|---|---|---|
| Hosted Pro / Payflow iframe pages | unreachable (methods not offered) | n/a |
| Braintree "add Google Pay / Apple Pay" forms on Stored Payment Methods | Braintree installed | removed (Knockout); the stored tokens still list, and a card or a PayPal account is added with Hyperion's own forms ([Checkout](./checkout.md#braintree)). A module can add its own way to store a payment method ([Vault management entries](./payment-renderers.md#vault-management-entries)) |

Pages checked and found fully styled: home, category, product, quick and
advanced search, login, register, forgot password, contact, guest order
form and the guest order, invoice, shipment and refund tabs, cart, checkout,
reviews list, single review, stored payment methods,
print order / invoice / shipment / credit memo (customer and guest),
tracking popup, Orders and Returns and Recently Viewed / Compared widgets,
popular search terms, Email a Friend, the cart configure page, 404,
enable-cookies, account pages, the RSS feed list (`/rss/`).

## Third-party extensions

Extensions that ship a Knockout, RequireJS or jQuery storefront (payment
gateways, search overlays, sliders, pop-ups, GDPR tools) do not run on
Hyperion: there is no RequireJS and no `x-magento-init` / `data-mage-init`
processing. Each such extension needs a Hyperion adapter (a template
override plus a Lit component or HTMX wiring). Server-side extensions
(pricing, shipping, tax, ERP connectors, admin modules) are unaffected.
Payment methods without a renderer are not shown in the checkout; a
module can register one ([Extending Hyperion](./extensions.md#payment-renderers)),
and the checkout in developer mode, `bin/magento hyperion:checkout:payments`
and an admin message list what is hidden.

Head output of other modules does render: the theme keeps `head.additional`
and removes by name only the core children that feed RequireJS. A
third-party head block therefore reaches the page as its module wrote it; a
block that only prints `x-magento-init` is inert here (nothing processes it)
and is best removed by name in a child theme
([Child themes](./child-themes.md#removing-a-head-block)).

Mage-OS 4 ships modules with a storefront of their own. Hyperion has
templates for passkey sign-in (`MageOS_PasskeyAuth`), returns
(`MageOS_RMA`), the FAQ widget (`MageOS_Faq`), the variant links of the
shopping feed (`MageOS_ShoppingFeed`) and the stock visualizer
(`Magento_InventoryStockVisualizer`); `MageOS_Seo` is supported too: while
its options are on it owns Open Graph and the JSON-LD structured data, and
Hyperion prints neither
([Compatibility](./compatibility.md#mage-os-4-seo-module)). What those
templates leave out:

- **Stock visualizer.** The panel under the price prints the availability
  level the server resolved (a word, and one row per source in the level
  display with the per source scope). The parts the module drives with a
  script are not ported: exact quantities per source, the on demand check,
  the level of the selected variant of a configurable product and the
  maximum of a bundle. With one of those settings the panel still shows the
  level of the product as a whole.
- **Returns.** A guest cannot attach files (the module has no upload for
  guests). The comment form of a return needs JavaScript (the module's
  comment controller answers JSON only). A file removed from the form before
  the request is sent stays in the module's temporary directory until its
  own cleanup runs.
- **Passkeys.** The module ships its phrases in English only, so the
  passkey texts stay English on the other store views until a language pack
  translates them. A passkey sign-in in the checkout reloads the page as the
  customer; an address typed before it is not carried over.
- **Shopping feed.** A variant link preselects the options of a configurable
  product (the fragment form and the query by attribute id). The module's
  microdata block and its preselection of the custom options of a simple
  product are not rendered: the product is described by JSON-LD.

## Delivery and in-store pickup

See [Delivery and in-store pickup](./delivery.md).

- **Pickup is offered in the Lit checkout only.** Multishipping (core
  markup, see above) and express flows that start outside the checkout (the
  buttons of the product page, the cart and the mini-cart) never offer the
  pickup.
- **Wallets in pickup mode.** PayPal Express and its Payflow edition, with
  their Pay Later buttons, are hidden while the order is collected in store
  when the PayPal review step is shown or shipping options are transferred
  to PayPal (`skip_order_review_step` 0, or `transfer_shipping_options` and
  `line_items_enabled` both on): their return can write a shipping address
  or choose another rate over the pickup. The express buttons above the
  checkout are hidden too. A third-party wallet with the same behavior is
  added through the `always` argument of `PickupRestrictions`.
- **The pickup search of SOAP and GraphQL is not rate limited** by
  Hyperion; only its REST route used by the checkout is
  ([Varnish](./varnish.md#how-caching-works)).
- **Pickup needs an address the store can accept.** A built-in address
  field the store requires and the pickup address cannot carry (Company,
  Fax, Name Prefix, Middle Name/Initial, Name Suffix, and the telephone in
  the `store` name mode when the pickup source has no phone and the address
  the shopper typed or chose has none either, since that mode draws no
  collector fields) makes pickup at that store unavailable: the shopper reads one sentence that names the
  fields. In the `collector` mode the Phone Number becomes required when the
  store requires a telephone and the source has none. Give every pickup
  source a phone number, and do not require Company or Fax while pickup is
  offered.
- **The store's name after a cart estimate.** An estimate in the cart on a
  cart collected in store turns it into a delivery to the posted
  destination. With "Name on the Pickup Address" set to `store`, the
  store's name stays on the shipping address as first name and "Store" as
  last name until the shopper edits the address in the checkout.
- **A shipped product can drop out of the search on a pickup stock (a
  defect of the platform's stock index, not of the theme).** In-store pickup
  needs a custom stock, and on a stock other than the Default Stock the
  partial stock reindex that follows a shipment reads every product link as
  a grouped product link. Seen with the admin action "Notify Order is Ready
  for Pickup" (every shipment takes the same code path): when the order
  holds two products and one of them lists the other as related, up-sell or
  cross-sell, the listing product loses its row in the stock index and, in
  the same request, its price index rows and its search documents. It
  disappears from the search, the suggestions and the listings, also with
  the indexers on schedule. Seen on Magento 2.4.9 (Inventory Management
  1.2.9, `magento/module-inventory-grouped-product-indexer` 1.2.7).
  Mage-OS 4.1.0 fixes it upstream: its sibling query reads grouped product
  links only, and the same partial reindex, replayed there with up-sell
  links to the shipped products, removed no row of the stock index. Magento 2.4.8 and Mage-OS 3.6 were not checked. Where the defect
  is present the product comes back with
  `bin/magento indexer:reindex inventory catalog_product_price
  catalogsearch_fulltext`; a nightly run of that command is a workable
  guard until the platform fixes its sibling query
  (`Indexer/SiblingProductsProvider.php` of that module has no link type
  filter on Magento 2.4.9).
- **The delivery estimate is not a quote.** It is a store-wide promise from
  the dispatch calendar and two transit values: it knows nothing about the
  shopper's address or the carrier's rates, and its "today" and countdown
  follow the clock of the visitor's device.
- **Free shipping thresholds of cart price rules are not detected.** The
  free shipping line reads its own threshold or the Free Shipping carrier's
  minimum; a cart rule that grants free shipping above an amount is shown
  once it applies, but its amount is not read: set the threshold to it.
- **"Only N left" can be stale** for the lifetime of the cached page: a
  quantity change inside "in stock" purges nothing, and neither does the
  passing of a preorder date.
- **A date or attribute set through core's mass attribute update** (Update
  Attributes of the product grid) reaches the variant notices of a
  configurable product only after core's used products cache is renewed (a
  save of the product).
- **"Delivery Date Required" is enforced in the checkout only.** Orders
  created in the admin, by an integration or by a wallet flow that starts
  outside the checkout are not refused without a date.
- **No slot capacity and no surcharge.** Time slots have no limit of orders
  per slot and no price of their own; a date or slot never changes the
  shipping price.
- **Pickup points kit: a refused address.** The kit for
  carriers that deliver to pickup points or parcel lockers (`kit` =
  `pickup-points`, see [Shipping extensions](./shipping-extensions.md#the-pickup-points-kit))
  runs end to end in `pw-shipping-extensions.mjs` with a sample carrier, a
  sample endpoint and a fake map adapter; the Leaflet example adapter was
  never run against the library. A pickup point whose address Magento
  refuses (a city written with a slash on Magento 2.4.9, for example) cannot
  be used: the shipping section shows Magento's sentence, and the shopper
  chooses another point or another method.

## Checkout and cart behavior to know

- **An order placed in another tab** leaves the first tab on the cart page.
  When the same session orders in one tab while another tab still shows the
  checkout, the second tab finds the cart ordered and leaves for the success
  page; core shows that page once per order, so it sends the second tab on
  to the empty cart without a message.
- **An order whose outcome cannot be read** (the answer was lost and the
  cart cannot be read either) keeps Place Order locked and offers "Check
  again"; the checkout keeps reading the cart for a minute and whenever the
  connection comes back, then waits for the shopper. It never sends the
  order a second time by itself.
- **An authorization of a failed order is voided only when the order was
  not saved.** When the order submission fails after the order row was
  written (an observer of the success event or the cart save threw),
  Hyperion leaves the order and its authorization alone and logs a warning;
  what happens next is the payment module's business (the Braintree module
  cancels such an order and voids it, core's offline and PayPal Express
  methods do nothing). A payment that was captured at once ("authorize and
  capture") is not refunded: the warning names the transaction. A PHP
  `Error` (not an `Exception`) inside the submission skips core's failure
  event, so nothing is voided. Adobe Payment Services methods are skipped,
  that module releases the authorization of its own failed orders. The
  observer acts through the payment method's own void command; it was
  exercised against a Braintree sandbox with a new card (guest and
  customer) and with a stored card, and not with PayPal Express or a
  Braintree wallet.
- **Google Pay needs a second press after an edit that was still saving.**
  A browser only lets the Google Pay sheet open inside the click itself, so
  the click cannot wait for pending saves: it saves them and says so, and
  the next click opens the sheet.
- **Google Pay stored cards and CVV.** A card stored through Google Pay
  (`braintree_googlepay_vault`) is ordered without a CVV step, as the
  Braintree module's own script does. This path has not been verified
  against a sandbox.
- **A single offered shipping rate is selected**, and among several the one
  `hyperion_checkout/shipping/preselect` names (the cheapest by default); a
  carrier's error rate is listed as a notice and never selected.
- **Typed checkout data is kept in the browser tab** (`sessionStorage`)
  while `hyperion_checkout/general/persist_drafts` is on, see
  [Checkout](./checkout.md#drafts-typed-data-kept-in-the-browser).
- **The Orders and Returns form keeps a refused lookup in the browser tab.**
  So that a refused lookup can show the typed values again, the form copies
  them (order number, last name, email or ZIP code) to `sessionStorage`
  under `hyperion-oar-lookup` when it is sent. The copy is read once, within
  ten minutes, by the form that follows a refusal, and removed by that form
  or by the order page a successful lookup opens. Nothing is stored without
  JavaScript, and nothing reaches the server but the lookup itself.
- **The typed address after a pickup point and a reload.** A shipping
  extension that puts a pickup point in place of the address writes the
  point's address to the cart. When the shopper reloads and then chooses a
  home delivery rate, the address typed before comes back only from the
  draft of the tab: with `persist_drafts` off the shopper types it again.
  Without a reload nothing is lost.
- **A delivery date or courier note and a reload in pickup mode.** A
  shipping save under a rate that offers no delivery options (in-store
  pickup, a method outside the date's method rows) deletes the stored
  delivery request. Without a reload the date and the note come back when
  the shopper returns to a delivery rate; after a reload while In-Store
  Pickup is selected they are gone and are chosen again.
- **The purchase order number is required** when the Purchase Order method
  is selected.
- **The cart estimator lists unavailable carriers as notices** (carrier
  title and the carrier's message), without a radio button.
- **Back and Forward reload.** htmx keeps no history snapshot, so Back
  across a listing change (filter, sort, page) or an account page is a full
  document request for the public URL, served from the edge cache when the
  page is cacheable. Back from a product page to a listing puts the tile of
  the product back at its place without loading the earlier pages again.
- **No back / forward cache.** Varnish sends every cacheable page to the
  browser as `no-store`, so browsers do not keep the pages in their back /
  forward cache and Back is always a new request. This was evaluated and
  kept: a page a browser keeps cannot be purged and does not know the vary
  cookie ([Varnish](./varnish.md#how-caching-works)).
- **Search engine outage.** While the engine is down the listing fragments
  and the search autocomplete answer a private "try again" response that
  nothing stores. The full category or search page still answers the
  platform's uncached error page while the engine is fully down.
- **Page past the end with remembered pagination.** With
  `catalog/frontend/remember_pagination` on, the clamp of the page number
  uses the largest "per page" value of both listing modes, so the last
  reachable page of a very large listing can be slightly lower than the
  engine would allow.

- **Add to Cart with "After Adding a Product Redirect to Shopping Cart".**
  With `checkout/cart/redirect_to_cart` on Yes, a successful htmx add
  answers with a redirect to the cart page, where the success message
  shows. That add dispatches no `hyperion_htmx_action_response` event; its
  GA4 `add_to_cart` is sent from the cart page, with the header state
  answer. An add that is only partly
  successful (the product added, a related product refused) stays on the
  page and shows the error message, as does a refused add. An add made by
  an express button of the product page (the PayPal button, any button that
  adds through `context.addCurrentProductToCart()`) is never redirected: it
  gets the answer of an ordinary add, and the button goes on with its own
  flow.
- **The cart coupon form reserves its message line.** While the form is
  open it keeps room for two lines of message on a phone and one line from
  the `sm` breakpoint; a longer message grows the form and moves the
  content below it.
- **Cart answers that arrive out of order.** A cart answer that reaches the
  browser after the answer of a request the server handled later (two cart
  requests in flight at once, the first answer slower on its way back) can
  leave the totals and the status line, or the coupon form, as that older
  answer had them until the next cart answer or a reload. Answers that
  arrive in the order the server handled them keep the coupon form, what
  the shopper typed in it and the totals right.
- **A checkout order comment that core's validation refuses** (one that
  contains a `<script>` element) is caught before the order is sent: the
  comment field is marked invalid, takes the focus and shows "Your order
  comment could not be accepted. Remove any code from it and try again."
  Other text fields the web API refuses for the same reason are refused by
  the server; they keep core's sentence, which names the field, and the
  order is not placed.
- **A remembered visitor who selects a payment method.** With Persistent
  Shopping Cart on, a visitor who is only remembered (not signed in) and
  selects a payment method in the checkout makes Magento mark the
  customer's cart as a guest cart; Magento does not clear the mark when the
  customer signs in. While that cart lives, a saved address is refused at
  the shipping step ("Invalid customer address id"); an address typed in
  the form works. This is Magento behavior: the core checkout on a Luma
  store view answers the same.
- **No warning before a signed-in session ends in the checkout.** A
  customer whose session expires while the checkout is open gets a dialog
  that says so, keeps what was typed in that tab and offers "Sign in
  again"; nothing warns beforehand and nothing extends the session from
  the page. The limit is the store's cookie lifetime (Stores >
  Configuration > General > Web > Default Cookie Settings > Cookie
  Lifetime, `web/cookie/cookie_lifetime`, 3600 seconds by default), counted
  from the last request. A store that must meet WCAG 2.2 success criterion
  2.2.1 (Timing Adjustable) sets it above 72000 seconds (the criterion
  exempts a limit longer than 20 hours) and makes sure the server keeps the
  session at least as long: a Redis session store takes its expiry from the
  same setting; with file sessions `session.gc_maxlifetime` of PHP (or
  `session/gc_maxlifetime` in `app/etc/env.php`) must not be shorter than
  the cookie lifetime.

## Analytics

What [Analytics and consent](./analytics.md) does not cover:

- **Events not sent.** `add_to_wishlist` for "Move to Wish List" in the
  cart, and for a wish list add that a guest finishes after signing in (the
  add sends the guest to the sign-in page and core replays it there);
  `remove_from_cart` when a quantity is set to 0 in the cart form; quantity
  changes in the cart as add or remove events; `view_item_list` of product
  widgets (the home page, CMS blocks); `search` on the advanced search
  results page; promotion events, `refund` and enhanced conversions.
- **`view_search_results` comes from GA4.** The results page sends `search`
  only. `view_search_results` is the event a GA4 stream sends by itself
  when "Site search" is on in its enhanced measurement (the default); with
  that option off no `view_search_results` is recorded
  ([Analytics and consent](./analytics.md)).
- **`select_item` outside a listing.** The tiles of the related and upsell
  blocks on a product page send no `select_item` (their links sit inside
  the product page's own record). A tile outside a category or search grid
  (a product widget) sends `select_item` without `item_list_id` and
  `item_list_name`.
- **The `index` of a tile loaded by Load more** is its position in the page
  that loaded it, not in the whole list. Once a further page is appended,
  the tiles of the earlier appended pages (not those of the page the
  listing opened with) send `select_item` without an `index`, with the
  price of the tile's own product record.
- **Search terms** are the query as typed (trimmed, at most 100
  characters), before the stop words of the store are removed.
- **Session events need the header state request.** `login`, `sign_up` and
  the `add_to_cart` of an add redirected to the cart arrive with the next
  `hyperion/header/state` answer; at most 10 wait in the session.

## Accessibility

The claim, its scope and how it was evaluated are in
[Accessibility](./accessibility.md); the verdict per success criterion of
WCAG 2.2 Level AA is in the
[conformance report](./accessibility-conformance-report.md). Three criteria
are not fully met:

- **2.2.1 Timing Adjustable: no warning before a signed-in session ends in
  the checkout.** Described under
  [Checkout and cart behavior to know](#checkout-and-cart-behavior-to-know),
  with the cookie lifetime that takes a store out of the limit.
- **2.2.1 and 3.3.1 Error Identification: required checkbox groups of
  product options.** Add to Cart with none of the boxes chosen is answered
  by a message that closes after 8 seconds and does not name the group
  (below, under Other notes).
- **3.3.8 Accessible Authentication: the image CAPTCHA.** Magento's image
  CAPTCHA (Stores > Configuration > Customers > Customer Configuration >
  CAPTCHA, off by default) asks the shopper to copy distorted characters.
  The theme styles it and gives it a "Reload" button, but a store that must
  meet the criterion leaves it off and protects its forms with an invisible
  reCAPTCHA type.

Not verified: a customer session that ends while a PayPal or Google Pay
window is open. The inside of the payment frames and windows, of reCAPTCHA
and of video players belongs to their vendors and was not evaluated.

## Other notes

- **Quick add serves configurable products only.** The dialog opens from the
  tile of a salable configurable product; other products that need a choice
  (bundle, grouped, required custom options) keep their link to the product
  page.
- **The quick add sheet on phones has a fixed height** (85% of the screen,
  at most 34rem), so the content scrolls inside it instead of moving the
  sheet; from 640 px it is a card that grows with its content.
- **Tile settings and cached pages.** Quick add, the badges, the phone
  rating row and the other tile settings are part of the block cache key of
  the listings and product widgets: a changed setting shows once the page
  cache is refreshed, without a block cache flush.
- **Search on phones.** The search field inside the phone menu drawer is a
  plain search form, without suggestions (the header search opens the
  combobox with suggestions on every width). Below 1024 px the suggestion
  panel lists the products without their Add to Cart buttons.
- **Wish list to cart.** The Add to Cart buttons of the wish list page and
  sidebar use core's flow: a form post to `wishlist/index/cart` that answers
  with a page redirect (the configure page for a product that needs
  options), not the in-place answer of the listing tiles.
- **Wish list sidebar.** The sidebar lists the three newest in-stock items
  of the wish list, while its count covers every item.
- **Recently viewed on the account dashboard.** The history lives in the
  browser (`localStorage`), so the server cannot reserve space for the
  block: it renders nothing with an empty history and appears at the end
  of the dashboard content once the history is read, which can move the
  footer on a short dashboard.
- **Browsing lists are removed by the signed-out page only.** The recent
  searches and the recently viewed and compared products belong to the
  browser (`localStorage`), not to an account: a guest's lists persist like
  a customer's. They are removed when the browser shows the signed-out page, and
  stay when the session expires (the cookie lifetime, one hour by default),
  when core signs the customer out and opens the sign-in page instead
  (after a password or email change, a password reset, a locked account),
  when another module signs out without that page, and on the other hosts
  of store views that share a session across hosts (storage is per
  origin). A page already open in another tab keeps what it shows.
- **Colors and link texts of PageBuilder content are the editor's.** The
  body text color of the theme on a tinted row background can fall under
  the 4.5 : 1 contrast ratio, so give the text of such a row a darker color
  in the editor; a link text such as "Read more" stays as it was written.
- **Content tables are a tab stop at every width.** The scroll region
  around a table of CMS or PageBuilder content is printed by the server,
  which does not know the window: the keyboard stops on it on a wide screen
  too, where nothing scrolls. A table marked `role="presentation"` is not
  wrapped.
- **A left rail that shows on a phone is read before the content it
  follows.** With a left rail the rail comes first in the markup, the order
  of the page from 768 px. Below 768 px the page keeps the main column on
  top. On a listing the filters are a drawer there, so nothing differs; a
  rail that stays in the page (a category set to "Static block only" with
  filters, widgets placed in the main sidebar of a CMS page) is drawn under
  the main column but the Tab key and a screen reader reach it first. The
  layout "2 columns with right bar" keeps the main column first at every
  width.
- **Emails: tables without a class, and the admin preview.** The email
  plugin marks the layout tables it knows by their class (the lists are
  `di.xml` arguments of `HyperionCore\Model\Email\DocumentSemantics`). A
  layout table without a class is left as it is: some of core's own emails
  have such tables (wish list sharing, product alerts), and so may a custom
  template, where `role="presentation"` goes into the template itself. The
  language on `<html>` is the one of the store view the email is rendered
  for; the preview of the admin (Marketing > Email Templates) is rendered
  for the default store view, so it shows that view's language and the
  attributes only when that view uses the theme.
- **Required checkbox groups of product options** are checked by the
  server: Add to Cart with none of the boxes chosen is answered with the
  message of the toast, and the focus stays on the button. Required text,
  select and radio options and grouped quantities are checked in the page.

- Catalog mode leaves the web API open by default: `/rest/V1/carts/mine/*`, `/rest/V1/guest-carts/*` and `/graphql` accept cart and order calls from a restricted customer group until "Apply to REST and GraphQL APIs" (`hyperion_catalog_mode/general/enforce_api`) is on. SOAP is not covered by that setting.

- The rate limiter counts per client address without a lock, so a few requests can pass under heavy concurrency: it bounds a flood, it is not an exact quota. Behind a proxy it needs `hyperion/security/trusted_proxies`; the unconfigured fallback is a best effort (see [Install](./install.md)).
- A mega menu group is one tree: a store view can override titles, badges, targets and status, not the structure (see [Configuration](./configuration.md)).
- A mega menu item that names a product SKU or a CMS identifier that does not exist yet cannot carry its cache tag: when the product or page is created, the menu shows it after the next builder save or when the menu fragment expires (an hour).
- Like core, a stale `X-Magento-Vary` cookie after an expired session can store guest markup in a customer cache bucket of the menu; it can hide personalized items but never leaks them.
- Search term popularity of a results page served from the page cache is counted by a request of the page's script (`hyperion/search/log`): at most once per client, store and term every 5 minutes, and not for a visitor without JavaScript.
- Without JavaScript the storefront is readable and navigable (the header
  renders a plain search form and a link to the footer's category list
  inside `<noscript>`,
  the listings, product pages, login and account pages are server rendered),
  but a POST form on an edge cached page cannot succeed: the page carries
  the form key of the visitor it was rendered for, Hyperion repairs it from
  the cookie with JavaScript before a submit (`lib/form-key.js`), and without
  scripting core refuses the stale key and the redirect's message cookie is
  never shown. Add to Cart, wish list and compare therefore need JavaScript
  on a cached page (the product page says so in a `<noscript>` note); Luma
  on Varnish behaves the same. Checkout needs JavaScript in any case.
- The theme has no parent, so any core template that is not overridden
  renders without CSS. When a page looks unstyled after enabling a feature,
  check this list first and open an issue if it is not here.
