# Known limitations

What Hyperion does not do, and why. The storefront features of Magento Open
Source were checked one by one against the theme (187 of them), and what the
theme leaves out is on this page.

| Section | What it holds |
|---|---|
| [Deliberate limits](#deliberate-limits) | behavior that was chosen, or that belongs to the platform, with the reason |
| [Open items accepted for 1.0](#open-items-accepted-for-10) | small defects, and features that are built but not verified, with the reason they do not hold the release back |
| [Third-party extensions](#third-party-extensions) | what an extension needs to work here |

An entry names a release only when one is planned to change it. When a page
looks wrong and is not here, see [Troubleshooting](./troubleshooting.md) or
open an issue.

<a id="should-have-features-missing-for-10"></a>

## Deliberate limits

### Payment methods without a renderer

A method that no renderer serves is not shown to shoppers ([Methods without a
renderer](./extensions.md#methods-without-a-renderer)). A module can register
one for each method below.

- **Adobe Payment Services.** No renderer, no express buttons and no Pay Later
  message; stored cards can be listed and deleted. A renderer ships only when
  an order can be placed with it in a sandbox, and that was not possible yet.
  Planned for 1.1.
- **Apple Pay**, in the checkout, as an express button and in the account. It
  can only be verified on an Apple device. Planned after 1.1.
- **Hosted Pro, Payflow Pro, Payflow Link, Payflow Advanced and the billing
  agreement method of PayPal.** They are built on an embedded page of PayPal
  or on core's Knockout checkout. The image CAPTCHA form of Payflow Pro
  (`co-payment-form`) is not rendered either. The account pages list, show and
  cancel the billing agreements a customer has.
- **Pay Later messages of the Braintree module, and "Add Google Pay" on the
  Stored Payment Methods page.** The module draws both with RequireJS scripts.
  The messages of PayPal Express are supported, and a card or a PayPal account
  is added with Hyperion's own forms ([Checkout](./checkout.md#braintree)).
- **The ACH Direct Debit mandate is in English in every store view.** It is
  the legal text of the Braintree module, sent as it is shown.
- **Instant Purchase.** Core's button is a Knockout component and is not
  rendered.

### Features without a Hyperion page

- **Multishipping.** Core switches it on by default
  (`multishipping/options/checkout_multiple`), but its pages need RequireJS.
  The cart shows no link to them, and on a store view with the Hyperion theme
  a `/multishipping/checkout/*` address leads to the cart with a notice. A
  child theme that ships its own
  `Magento_Multishipping::checkout/addresses.phtml` gets the pages back;
  another theme of the same install keeps core's.
- **Canceling a guest order.** Core offers it to guests through GraphQL only,
  without a storefront page, and so does Hyperion. A signed-in customer
  cancels from the order pages when the store allows it.
- **Universal Analytics** (`Magento_GoogleAnalytics`) is not emitted: Google
  has switched the service off. GA4, Google Ads and Google Tag Manager are
  supported ([Analytics and consent](./analytics.md)).
- **The error pages of `pub/errors`** (the 404 of a missing file, the 503 of
  maintenance mode, the error report) keep Magento's skin. They run without
  the theme system: give them your design in `pub/errors/<skin>/` with a
  `pub/errors/local.xml`.
- **Core pages and features that are not on this page.** The theme has no
  parent, so a core template it does not override renders without CSS. Checked
  and found styled: home, category, product, quick and advanced search, login,
  register, forgot password, contact, guest order form and the guest order,
  invoice, shipment and refund tabs, cart, checkout, reviews list, single
  review, stored payment methods, print order / invoice / shipment / credit
  memo (customer and guest), tracking popup, Orders and Returns and Recently
  Viewed / Compared widgets, popular search terms, Email a Friend, the cart
  configure page, 404, enable-cookies, account pages, the RSS feed list
  (`/rss/`).
- **PayPal review page: no coupon form.** A discount code is entered in the
  cart, which the page links to.
- **File and image attributes of a customer or an address.** The registration,
  account edit and address forms render the visible, user-defined attributes
  assigned to the form (text, text area, date, yes / no, dropdown, multiple
  select, multiline). A file or image attribute is not rendered: it needs an
  upload step that these forms do not have. A system attribute the forms do
  not already show is left out too.
- **Home page styling** of the Luma sample content (`.home-main`,
  `.block-promo`, `.categories-menu`) is not part of the theme: the optional
  `HyperionSampleData` module ships it; a store with its own home page content
  styles it in a child theme.

### Persistent cart ("Remember Me")

The remembered visitor is a guest until they sign in, because the cookie
proves which browser it is and not who uses it.

A visitor the persistent cookie remembers, who is not signed in, checks out as
a guest on the remembered cart. For a cart that belongs to a customer, none of
the customer's email, name, date of birth or addresses reach that visitor
through the checkout page, the shipping estimator of the cart page, core's
GraphQL endpoint, or the guest cart reads of the web API over REST and SOAP
(`GET /V1/guest-carts/:cartId` and its `billing-address`,
`quoteGuestCartRepositoryV1Get`, `quoteGuestBillingAddressManagementV1Get`)
([Checkout](./checkout.md#persistent-shopping-cart)). Neither do the values
the customer stored for the shipping extensions (a note for the courier, a
delivery date, the name and telephone of a pickup collector: the extensions
reach the checkout with a null value), nor a destination the cart estimator
remembered in the browser, which is neither filled in nor stored until the
visitor enters one and is removed by the signed-out page.

What stays readable with the cart id is core's guest cart contract: the items,
quantities, prices, totals, shipping rates and payment methods of the cart,
its gift messages with their sender and recipient names (not the id of the
customer who wrote them) and, while a Payment Services payment is under way,
that payment's card summary (`GET /V1/guest-carts/:cartId/payment-order/:id`,
which also needs the PayPal order id of the payment).

The remembered visitor sees the cart as the customer left it: its items, its
gift messages, and totals whose shipping and tax were computed for the
customer's destination until the visitor enters one. Prices are those of the
customer's group until the order is placed, which is a guest's: a store with
group prices can charge more than the last page showed, as core's own guest
checkout on such a cart does. The account menu greets that visitor by the
customer's first name; core's `customer/section/load` still answers the full
name to that browser.

One case cannot be told apart: when the visitor types an address and leaves
the email empty, the cart does not record who typed it, and the customer who
signs in next finds that address in the checkout form.

- **A remembered visitor who selects a payment method.** With Persistent
  Shopping Cart on, a visitor who is only remembered (not signed in) and
  selects a payment method in the checkout makes Magento mark the customer's
  cart as a guest cart; Magento does not clear the mark when the customer
  signs in. While that cart lives, a saved address is refused at the shipping
  step ("Invalid customer address id"); an address typed in the form works.
  This is Magento behavior: the core checkout on a Luma store view answers the
  same.

### Checkout and cart behavior to know

- **An order placed in another tab** leaves the first tab on the cart page.
  When the same session orders in one tab while another tab still shows the
  checkout, the second tab finds the cart ordered and leaves for the success
  page; core shows that page once per order, so it sends the second tab on to
  the empty cart without a message.
- **An order whose outcome cannot be read** (the answer was lost and the cart
  cannot be read either) keeps Place Order locked and offers "Check again";
  the checkout keeps reading the cart for a minute and whenever the connection
  comes back, then waits for the shopper. It never sends the order a second
  time by itself.
- **An authorization of a failed order is voided only when the order was not
  saved.** When the order submission fails after the order row was written (an
  observer of the success event or the cart save threw), Hyperion leaves the
  order and its authorization alone and logs a warning; what happens next is
  the payment module's business (the Braintree module cancels such an order
  and voids it, core's offline and PayPal Express methods do nothing). A
  payment that was captured at once ("authorize and capture") is not refunded:
  the warning names the transaction. A PHP `Error` (not an `Exception`) inside
  the submission skips core's failure event, so nothing is voided. Adobe
  Payment Services methods are skipped, that module releases the authorization
  of its own failed orders. The observer acts through the payment method's own
  void command; it was exercised against a Braintree sandbox with a new card
  (guest and customer) and with a stored card, and not with PayPal Express or
  a Braintree wallet.
- **A gift message that cannot be saved holds the order back.** Place Order
  first saves every open edit and stops when one fails, so an order never
  loses a message without a word. The gift section says what failed; the order
  goes on once the message is saved or put back as it was.
- **Place Order on a phone stays in view only next to the payment section.**
  The bar is fixed to the bottom of the screen while the payment section is on
  it, not from the first step on, so it never covers the address form.
- **Google Pay needs a second press after an edit that was still saving.** A
  browser only lets the Google Pay sheet open inside the click itself, so the
  click cannot wait for pending saves: it saves them and says so, and the next
  click opens the sheet.
- **Google Pay stored cards.** A card stored through Google Pay
  (`braintree_googlepay_vault`) is ordered without a CVV step, as the
  Braintree module's own script does: such a card has no CVV to type. Unlike
  that script, the checkout runs 3D Secure on it under the store's rules and
  sends the device data, like for any other stored card. This path has not
  been verified against a sandbox.
- **A Braintree method without a client token is hidden.** With wrong or
  missing credentials the gateway gives no token, and the row could only fail
  after the shopper chose it. The reason is in the log of the Braintree
  module.
- **The payment methods of the first render** are the ones core offers for the
  addresses the cart holds then; for a signed-in customer that is the default
  billing address. The first answer of the server after the page has loaded
  corrects the list.
- **A single offered shipping rate is selected**, and among several the one
  `hyperion_checkout/shipping/preselect` names (the cheapest by default); a
  carrier's error rate is listed as a notice and never selected.
- **Typed checkout data is kept in the browser tab** (`sessionStorage`) while
  `hyperion_checkout/general/persist_drafts` is on, see
  [Checkout](./checkout.md#drafts-typed-data-kept-in-the-browser).
- **The Orders and Returns form keeps a refused lookup in the browser tab.**
  So that a refused lookup can show the typed values again, the form copies
  them (order number, last name, email or ZIP code) to `sessionStorage` under
  `hyperion-oar-lookup` when it is sent. The copy is read once, within ten
  minutes, by the form that follows a refusal, and removed by that form or by
  the order page a successful lookup opens. Nothing is stored without
  JavaScript, and nothing reaches the server but the lookup itself.
- **The typed address after a pickup point and a reload.** A shipping
  extension that puts a pickup point in place of the address writes the
  point's address to the cart. When the shopper reloads and then chooses a
  home delivery rate, the address typed before comes back only from the draft
  of the tab: with `persist_drafts` off the shopper types it again. Without a
  reload nothing is lost.
- **A delivery date or courier note and a reload in pickup mode.** A shipping
  save under a rate that offers no delivery options (in-store pickup, a method
  outside the date's method rows) deletes the stored delivery request. Without
  a reload the date and the note come back when the shopper returns to a
  delivery rate; after a reload while In-Store Pickup is selected they are
  gone and are chosen again.
- **The purchase order number is required** when the Purchase Order method is
  selected.
- **The cart estimator lists unavailable carriers as notices** (carrier title
  and the carrier's message), without a radio button.
- **The discount row names the price rules.** Next to the amount stands the
  description core gives the discount: the labels of the rules, or the coupon
  code when a rule has no label. Give a cart price rule a label written for
  shoppers.
- **Back and Forward reload.** htmx keeps no history snapshot, so Back across
  a listing change (filter, sort, page) or an account page is a full document
  request for the public URL, served from the edge cache when the page is
  cacheable. Back from a product page to a listing puts the tile of the
  product back at its place without loading the earlier pages again.
- **No back / forward cache.** Varnish sends every cacheable page to the
  browser as `no-store`, so browsers do not keep the pages in their back /
  forward cache and Back is always a new request. This was evaluated and kept:
  a page a browser keeps cannot be purged and does not know the vary cookie
  ([Varnish](./varnish.md#how-caching-works)).
- **Search engine outage.** While the engine is down the listing fragments and
  the search autocomplete answer a private "try again" response that nothing
  stores. The full category or search page still answers the platform's
  uncached error page while the engine is fully down.
- **Page past the end with remembered pagination.** With
  `catalog/frontend/remember_pagination` on, the clamp of the page number uses
  the largest "per page" value of both listing modes, so the last reachable
  page of a very large listing can be slightly lower than the engine would
  allow.
- **Add to Cart with "After Adding a Product Redirect to Shopping Cart".**
  With `checkout/cart/redirect_to_cart` on Yes, a successful htmx add answers
  with a redirect to the cart page, where the success message shows. That add
  dispatches no `hyperion_htmx_action_response` event; its GA4 `add_to_cart`
  is sent from the cart page, with the header state answer. An add that is
  only partly successful (the product added, a related product refused) stays
  on the page and shows the error message, as does a refused add. An add made
  by an express button of the product page (the PayPal button, any button that
  adds through `context.addCurrentProductToCart()`) is never redirected: it
  gets the answer of an ordinary add, and the button goes on with its own
  flow.
- **The cart coupon form reserves its message line.** While the form is open
  it keeps room for two lines of message on a phone and one line from the `sm`
  breakpoint; a longer message grows the form and moves the content below it.
- **A checkout order comment that core's validation refuses** (one that
  contains a `<script>` element) is caught before the order is sent: the
  comment field is marked invalid, takes the focus and shows "Your order
  comment could not be accepted. Remove any code from it and try again." Other
  text fields the web API refuses for the same reason are refused by the
  server; they keep core's sentence, which names the field, and the order is
  not placed.
- **No warning before a signed-in session ends in the checkout.** A customer
  whose session expires while the checkout is open gets a dialog that says so,
  keeps what was typed in that tab and offers "Sign in again"; nothing warns
  beforehand and nothing extends the session from the page. The limit is the
  store's cookie lifetime (Stores > Configuration > General > Web > Default
  Cookie Settings > Cookie Lifetime, `web/cookie/cookie_lifetime`, 3600
  seconds by default), counted from the last request. A store that must meet
  WCAG 2.2 success criterion 2.2.1 (Timing Adjustable) sets it above 72000
  seconds (the criterion exempts a limit longer than 20 hours) and makes sure
  the server keeps the session at least as long: a Redis session store takes
  its expiry from the same setting; with file sessions
  `session.gc_maxlifetime` of PHP (or `session/gc_maxlifetime` in
  `app/etc/env.php`) must not be shorter than the cookie lifetime.
- **An extension in a slot is never in the first frame.** The modules of the
  checkout extension pool load after the first render, so an element in a slot
  appears a moment later ([Checkout extensions and
  slots](./extensions.md#checkout-extensions-and-slots)).
- **Patterns of extension entries** are read by PCRE on the server and by the
  browser's `RegExp`. Syntax that only one of them knows is refused; a pattern
  both accept and read differently cannot be detected ([Rules common to every
  pool](./extensions.md#rules-common-to-every-pool)).

### Delivery and in-store pickup

See [Delivery and in-store pickup](./delivery.md).
- **Pickup is offered in the Lit checkout only.** Express flows that start
  outside the checkout (the buttons of the product page, the cart and the
  mini-cart) never offer the pickup.
- **Wallets in pickup mode.** PayPal Express and its Payflow edition, with
  their Pay Later buttons, are hidden while the order is collected in store
  when the PayPal review step is shown or shipping options are transferred to
  PayPal (`skip_order_review_step` 0, or `transfer_shipping_options` and
  `line_items_enabled` both on): their return can write a shipping address or
  choose another rate over the pickup. The express buttons above the checkout
  are hidden too. A third-party wallet with the same behavior is added through
  the `always` argument of `PickupRestrictions`.
- **The pickup search of SOAP and GraphQL is not rate limited** by Hyperion;
  only its REST route used by the checkout is
  ([Varnish](./varnish.md#how-caching-works)).
- **Pickup needs an address the store can accept.** A built-in address field
  the store requires and the pickup address cannot carry (Company, Fax, Name
  Prefix, Middle Name/Initial, Name Suffix, and the telephone in the `store`
  name mode when the pickup source has no phone and the address the shopper
  typed or chose has none either, since that mode draws no collector fields)
  makes pickup at that store unavailable: the shopper reads one sentence that
  names the fields. In the `collector` mode the Phone Number becomes required
  when the store requires a telephone and the source has none. Give every
  pickup source a phone number, and do not require Company or Fax while pickup
  is offered.
- **The store's name after a cart estimate.** An estimate in the cart on a
  cart collected in store turns it into a delivery to the posted destination.
  With "Name on the Pickup Address" set to `store`, the store's name stays on
  the shipping address as first name and "Store" as last name until the
  shopper edits the address in the checkout.
- **The delivery estimate is not a quote.** It is a store-wide promise from
  the dispatch calendar and two transit values: it knows nothing about the
  shopper's address or the carrier's rates, and its "today" and countdown
  follow the clock of the visitor's device.
- **Free shipping thresholds of cart price rules are not detected.** The free
  shipping line reads its own threshold or the Free Shipping carrier's
  minimum; a cart rule that grants free shipping above an amount is shown once
  it applies, but its amount is not read: set the threshold to it.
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
- **Pickup points kit: a refused address.** The kit for carriers that deliver
  to pickup points or parcel lockers (`kit` = `pickup-points`, see [Shipping
  extensions](./shipping-extensions.md#the-pickup-points-kit)) runs end to end
  in `pw-shipping-extensions.mjs` with a sample carrier, a sample endpoint and
  a fake map adapter; the Leaflet example adapter was never run against the
  library. A pickup point whose address Magento refuses (a city written with a
  slash on Magento 2.4.9, for example) cannot be used: the shipping section
  shows Magento's sentence, and the shopper chooses another point or another
  method.

### Listings, search and header

- **The search field opens from a button at every width.** The menu and the
  icons fill the header line on a desktop, and the open panel gives the field
  and its suggestions far more room than the line could. `Ctrl+K` or `Cmd+K`
  opens it from the keyboard.
- **Quick add serves configurable products only.** The dialog opens from the
  tile of a salable configurable product; other products that need a choice
  (bundle, grouped, required custom options) keep their link to the product
  page.
- **The quick add sheet on phones has a fixed height** (85% of the screen, at
  most 34rem), so the content scrolls inside it instead of moving the sheet;
  from 640 px it is a card that grows with its content.
- **Tile settings and cached pages.** Quick add, the badges, the phone rating
  row and the other tile settings are part of the block cache key of the
  listings and product widgets: a changed setting shows once the page cache is
  refreshed, without a block cache flush.
- **Search on phones.** The search field inside the phone menu drawer is a
  plain search form, without suggestions (the header search opens the combobox
  with suggestions on every width). Below 1024 px the suggestion panel lists
  the products without their Add to Cart buttons.
- **Wish list to cart.** The Add to Cart buttons of the wish list page and
  sidebar use core's flow: a form post to `wishlist/index/cart` that answers
  with a page redirect (the configure page for a product that needs options),
  not the in-place answer of the listing tiles.
- **Wish list sidebar.** The sidebar lists the three newest in-stock items of
  the wish list, while its count covers every item.
- **One tree per mega menu group.** A mega menu group is one tree: a store
  view can override titles, badges, targets and status, not the structure (see
  [Configuration](./configuration.md)).
- **Menu items that point at nothing yet.** A mega menu item that names a
  product SKU or a CMS identifier that does not exist yet cannot carry its
  cache tag: when the product or page is created, the menu shows it after the
  next builder save or when the menu fragment expires (an hour).
- **An expired session and the menu cache.** Like core, a stale
  `X-Magento-Vary` cookie after an expired session can store guest markup in a
  customer cache bucket of the menu; it can hide personalized items but never
  leaks them.
- **Search term counts of cached pages.** The popularity of a results page
  served from the page cache is counted by a request of the page's script
  (`hyperion/search/log`): at most once per client, store and term every 5
  minutes, and not for a visitor without JavaScript.

### Images

- **Remote storage.** With the media directory on remote storage (Amazon S3
  and compatible) no WebP or AVIF file is made and the pages print the
  original format: the conversion works on local files. One warning in the log
  says so. Let the CDN in front of the storage convert the images.
- **A payment logo that does not exist** answers 404 in the browser without a
  log line. The pool checks that the name is an image of a module and builds
  its address; it does not look for the file.

### Analytics

What [Analytics and consent](./analytics.md) does not cover:

- **Events not sent.** `add_to_wishlist` for a wish list add that a guest
  finishes after signing in (the add sends the guest to the sign-in page and
  core replays it there); `remove_from_cart` when a quantity is set to 0 in
  the cart form; quantity changes in the cart as add or remove events;
  `view_item_list` of product widgets (the home page, CMS blocks); `search` on
  the advanced search results page; promotion events, `refund` and enhanced
  conversions.
- **`view_search_results` comes from GA4.** The results page sends `search`
  only. `view_search_results` is the event a GA4 stream sends by itself when
  "Site search" is on in its enhanced measurement (the default); with that
  option off no `view_search_results` is recorded ([Analytics and
  consent](./analytics.md)).
- **`select_item` outside a listing.** The tiles of the related and upsell
  blocks on a product page send no `select_item` (their links sit inside the
  product page's own record). A tile outside a category or search grid (a
  product widget) sends `select_item` without `item_list_id` and
  `item_list_name`.
- **The `index` of a tile loaded by Load more** is its position in the page
  that loaded it, not in the whole list. Once a further page is appended, the
  tiles of the earlier appended pages (not those of the page the listing
  opened with) send `select_item` without an `index`, with the price of the
  tile's own product record.
- **Search terms** are the query as typed (trimmed, at most 100 characters),
  before the stop words of the store are removed.
- **Session events need the header state request.** `login`, `sign_up` and the
  `add_to_cart` of an add redirected to the cart arrive with the next
  `hyperion/header/state` answer; at most 10 wait in the session.
- **An event sent before the theme's script runs is lost.** The entry script
  keeps the `hyperion:gtag` events until the analytics element starts, but an
  inline script in the page runs before both. Dispatch after
  `DOMContentLoaded`.

<a id="other-notes"></a>

### Account, content and platform

- **Recently viewed on the account dashboard.** The history lives in the
  browser (`localStorage`), so the server cannot reserve space for the block:
  it renders nothing with an empty history and appears at the end of the
  dashboard content once the history is read, which can move the footer on a
  short dashboard.
- **Browsing lists are removed by the signed-out page only.** The recent
  searches and the recently viewed and compared products belong to the browser
  (`localStorage`), not to an account: a guest's lists persist like a
  customer's. They are removed when the browser shows the signed-out page, and
  stay when the session expires (the cookie lifetime, one hour by default),
  when core signs the customer out and opens the sign-in page instead (after a
  password or email change, a password reset, a locked account), when another
  module signs out without that page, and on the other hosts of store views
  that share a session across hosts (storage is per origin). A page already
  open in another tab keeps what it shows.
- **Colors and link texts of PageBuilder content are the editor's.** The body
  text color of the theme on a tinted row background can fall under the 4.5 :
  1 contrast ratio, so give the text of such a row a darker color in the
  editor; a link text such as "Read more" stays as it was written.
- **Content tables are a tab stop at every width.** The scroll region around a
  table of CMS or PageBuilder content is printed by the server, which does not
  know the window: the keyboard stops on it on a wide screen too, where
  nothing scrolls. A table marked `role="presentation"` is not wrapped.
- **A left rail that shows on a phone is read before the content it follows.**
  With a left rail the rail comes first in the markup, the order of the page
  from 768 px. Below 768 px the page keeps the main column on top. On a
  listing the filters are a drawer there, so nothing differs; a rail that
  stays in the page (a category set to "Static block only" with filters,
  widgets placed in the main sidebar of a CMS page) is drawn under the main
  column but the Tab key and a screen reader reach it first. The layout "2
  columns with right bar" keeps the main column first at every width.
- **Emails: tables without a class, and the admin preview.** The email plugin
  marks the layout tables it knows by their class (the lists are `di.xml`
  arguments of `HyperionCore\Model\Email\DocumentSemantics`). A layout table
  without a class is left as it is: some of core's own emails have such tables
  (wish list sharing, product alerts), and so may a custom template, where
  `role="presentation"` goes into the template itself. The language on
  `<html>` is the one of the store view the email is rendered for; the preview
  of the admin (Marketing > Email Templates) is rendered for the default store
  view, so it shows that view's language and the attributes only when that
  view uses the theme.
- **Catalog mode and the web API.** Catalog mode leaves the web API open by
  default: `/rest/V1/carts/mine/*`, `/rest/V1/guest-carts/*` and `/graphql`
  accept cart and order calls from a restricted customer group until "Apply to
  REST and GraphQL APIs" (`hyperion_catalog_mode/general/enforce_api`) is on.
  SOAP is not covered by that setting.
- **The rate limiter is not an exact quota.** It counts per client address
  without a lock, so a few requests can pass under heavy concurrency: it
  bounds a flood. Behind a proxy it needs `hyperion/security/trusted_proxies`;
  the unconfigured fallback is a best effort (see [Install](./install.md)).
- **Varnish and the cache tags of a large page.** Magento sends the cache tags
  of a page in one response header, and Varnish refuses a header above
  `http_resp_hdr_len` (8 KB by default). The pages of the theme stay far below
  it; a menu with several hundred subcategories may not. The tags are not
  merged into fewer ones, because a save would then clear more pages than it
  touches: raise the limit ([The two menu
  fragments](./varnish.md#the-two-menu-fragments)).
- **Without JavaScript** the storefront is readable and navigable (the header
  renders a plain search form and a link to the footer's category list inside
  `<noscript>`, the listings, product pages, login and account pages are
  server rendered), but a POST form on an edge cached page cannot succeed: the
  page carries the form key of the visitor it was rendered for, Hyperion
  repairs it from the cookie with JavaScript before a submit
  (`lib/form-key.js`), and without scripting core refuses the stale key and
  the redirect's message cookie is never shown. Add to Cart, wish list and
  compare therefore need JavaScript on a cached page (the product page says so
  in a `<noscript>` note); Luma on Varnish behaves the same. Checkout needs
  JavaScript in any case.

<a id="nice-to-have-gaps"></a>

## Open items accepted for 1.0

### Payment methods without a sandbox payment

Built, and never paid with in a sandbox from start to end:

- a PayPal account saved through Braintree, a Google Pay payment, a card
  stored through Google Pay, Venmo, ACH Direct Debit, and the Braintree local
  payment methods other than Bancontact and EPS;
- PayPal Express with `payflow_express`, and the form that starts a new
  billing agreement in the account.

Each needs an account, a device or an approval of the gateway that was not
available. The methods with a record are in the tables of
[Checkout](./checkout.md#payment-methods), with the platform and the date; a
gateway that is not named there has not been tested with this checkout. Place
a test order with every method before you offer it.

### Prices and taxes

- **Fixed Product Tax of a configurable product.** The product page and the
  listings show the FPT of the product itself; the lines do not follow the
  chosen variant.
- **Fixed Product Tax in cart line prices.** The line price includes the FPT
  when `tax/weee/display_sales` says so, like core, but core's per-child sum
  for dynamic bundles and its row rounding reconciliation are not reproduced.
- **Bundle options with both tax displays.** Option labels and the running
  total follow `tax/display/type` including or excluding tax; the "both"
  display shows one amount per option.

### Checkout

- **Cart answers that arrive out of order.** A cart answer that reaches the
  browser after the answer of a request the server handled later (two cart
  requests in flight at once, the first answer slower on its way back) can
  leave the totals and the status line, or the coupon form, as that older
  answer had them until the next cart answer or a reload. Answers that arrive
  in the order the server handled them keep the coupon form, what the shopper
  typed in it and the totals right.
- **The order comment and the newsletter opt-in are lost with PayPal
  Express**, and with a module's entry of type `redirect-before-order`. Both
  fields travel with the request that saves the payment and are used by the
  order created in that same request. PayPal's controller creates its order in
  a later one. Both fields are off by default; leave them off on a store whose
  shoppers pay this way.
- **The script of the shipping extensions does not arrive.** It is asked for a
  second time. After that the extensions are left out, and one that is
  required keeps Place Order closed with a sentence that says so: the order
  would miss what the carrier needs. A reload is the way out.
- **A rate limit answer that carries a CAPTCHA phrase** is shown at the
  CAPTCHA field, without the time to wait. Some versions of the platform
  refuse a wrong CAPTCHA with the status of the rate limiter, and the phrase
  is what tells the two apart.

### Accessibility

The claim, its scope and how it was evaluated are in
[Accessibility](./accessibility.md); the verdict per success criterion of WCAG
2.2 Level AA is in the [conformance
report](./accessibility-conformance-report.md). Two criteria are not fully
met:

- **2.2.1 Timing Adjustable: no warning before a signed-in session ends in the
  checkout.** Described under [Checkout and cart behavior to
  know](#checkout-and-cart-behavior-to-know), with the cookie lifetime that
  takes a store out of the limit.
- **3.3.8 Accessible Authentication: the image CAPTCHA.** Magento's image
  CAPTCHA (Stores > Configuration > Customers > Customer Configuration >
  CAPTCHA, off by default) asks the shopper to copy distorted characters. The
  theme styles it and gives it a "Reload" button, but a store that must meet
  the criterion leaves it off and protects its forms with an invisible
  reCAPTCHA type.

Not verified: a customer session that ends while a PayPal or Google Pay window
is open. The inside of the payment frames and windows, of reCAPTCHA and of
video players belongs to their vendors and was not evaluated.

Smaller points:

- After a comment is added to a return, a passkey is added or a payment method
  is stored, the page reloads and shows the new entry, without a sentence that
  confirms it after the reload.
- The short lines "loading" of a payment row and "saving" of a new card come
  and go with their text, so a screen reader may skip them. The result that
  follows is always announced or reachable.
- Two carousels with the same title on one page make two regions with the same
  name. Give each its own title.

### Languages and layout

- **Right to left is not verified.** Templates and stylesheets use logical
  properties (`ms-*`, `pe-*`, `start-*`, `text-start`), but no right to left
  store view has been tested, and the direction-aware behavior (the side a
  drawer opens from, the carousel and slider direction) still follows left to
  right.
- **"Order Total" in the order lists** is a phrase of Magento and not of
  Hyperion: it stays English in a locale without a Magento language pack.
- **Not measured:** the layout shift of the page that creates a return with
  the order already chosen, and of the passkey prompt of the account pages,
  both on Mage-OS 4 only.

### Platform defects

- **Products can drop out of the listings and the search on a stock of your
  own.** This is a defect of the platform's stock index, not of the theme, and
  in-store pickup needs such a stock. On a stock other than the Default Stock,
  the partial reindex that follows a shipment or a stock change takes every
  product that lists the changed one as related, up-sell or cross-sell for a
  grouped product, and deletes its row from the stock index. Seen on Magento
  2.4.9 with the admin action "Notify Order is Ready for Pickup" (every
  shipment takes the same code path): of two products in the order, the one
  that listed the other also lost its price index rows and its search
  documents, and was gone from the search, the suggestions and the listings.
  - Affected: Magento 2.4.9
    ([magento2#41268](https://github.com/magento/magento2/issues/41268)) and
    Mage-OS 3.6.0
    ([mageos-inventory#19](https://github.com/mage-os/mageos-inventory/issues/19)).
    Magento 2.4.8 is not, as far as the code shows: another class does this
    step there, and it filters by the grouped link type.
  - Fixed in Mage-OS 4.1.0, and on the development branch of Magento's
    [inventory repository](https://github.com/magento/inventory/commit/10bb41b5b27756c923d3c4ea76d7ddb6f526a299),
    in no Magento release yet.
  - Until then: a Composer patch that adds the missing condition
    (`sibling_link.link_type_id` is the grouped type) to
    `Indexer/SiblingProductsProvider.php` of
    `magento/module-inventory-grouped-product-indexer`, or a nightly
    `bin/magento indexer:reindex inventory catalog_product_price
    catalogsearch_fulltext`, which brings the products back.

## Third-party extensions

Extensions that ship a Knockout, RequireJS or jQuery storefront (payment
gateways, search overlays, sliders, pop-ups, GDPR tools) do not run on
Hyperion: there is no RequireJS and no `x-magento-init` / `data-mage-init`
processing. Each such extension needs a Hyperion adapter (a template override
plus a Lit component or HTMX wiring); the payment extensions of Stripe, Mollie
and Klarna have one ([Payment adapters](./checkout.md#payment-adapters)).
Server-side extensions (pricing, shipping, tax, ERP connectors, admin modules)
are unaffected. Payment methods without a renderer are not shown in the
checkout; a module can register one ([Extending
Hyperion](./extensions.md#payment-renderers)), and the checkout in developer
mode, `bin/magento hyperion:checkout:payments` and an admin message list what
is hidden.

Head output of other modules does render: the theme keeps `head.additional`
and removes by name only the core children that feed RequireJS. A third-party
head block therefore reaches the page as its module wrote it; a block that
only prints `x-magento-init` is inert here (nothing processes it) and is best
removed by name in a child theme ([Child
themes](./child-themes.md#removing-a-head-block)).

Mage-OS 4 ships modules with a storefront of their own. Hyperion has templates
for passkey sign-in (`MageOS_PasskeyAuth`), returns (`MageOS_RMA`), the FAQ
widget (`MageOS_Faq`), the variant links of the shopping feed
(`MageOS_ShoppingFeed`) and the stock visualizer
(`Magento_InventoryStockVisualizer`); `MageOS_Seo` is supported too: while its
options are on it owns Open Graph and the JSON-LD structured data, and
Hyperion prints neither
([Compatibility](./compatibility.md#mage-os-4-seo-module)). What those
templates leave out:

- **Stock visualizer.** The panel under the price prints the availability
  level the server resolved (a word, and one row per source in the level
  display with the per source scope). The parts the module drives with a
  script are not ported: exact quantities per source, the on demand check, the
  level of the selected variant of a configurable product and the maximum of a
  bundle. With one of those settings the panel still shows the level of the
  product as a whole.
- **Returns.** A guest cannot attach files (the module has no upload for
  guests). The comment form of a return needs JavaScript (the module's comment
  controller answers JSON only). A file removed from the form before the
  request is sent stays in the module's temporary directory until its own
  cleanup runs.
- **Passkeys.** The module ships its phrases in English only, so the passkey
  texts stay English on the other store views until a language pack translates
  them. A passkey sign-in in the checkout reloads the page as the customer; an
  address typed before it is not carried over.
- **Shopping feed.** A variant link preselects the options of a configurable
  product (the fragment form and the query by attribute id). The module's
  microdata block and its preselection of the custom options of a simple
  product are not rendered: the product is described by JSON-LD.
