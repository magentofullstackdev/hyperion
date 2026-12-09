# Delivery and in-store pickup

Two optional modules add delivery features to the Hyperion checkout and
storefront. Neither is required by the theme: install them with Composer when
you want them ([Install](./install.md#optional-delivery-packages)).

| Package | Module | What it adds |
|---|---|---|
| `magentofullstackdev/module-hyperion-store-pickup` | `Magentofullstackdev_HyperionStorePickup` | in-store pickup of Magento's Multi-Source Inventory (MSI) in the Lit checkout, the pickup card on the success page and the order pages |
| `magentofullstackdev/module-hyperion-delivery` | `Magentofullstackdev_HyperionDelivery` | a delivery date, a time slot and a note for the courier in the checkout, kept on the order (admin order view, emails, order pages, REST), and a delivery estimate on the product page |

The free shipping line of the cart and the stock wording of the product page
are part of the suite itself (`HyperionCheckout`, `HyperionCatalog`) and are
described at the end of this page. Carriers that deliver to a pickup point
or a parcel locker use the `pickup-points` kit of the checkout:
[Shipping extensions](./shipping-extensions.md).

Every setting below is listed with its path in
[Configuration](./configuration.md#delivery-hyperion_delivery).

## In-store pickup

`HyperionStorePickup` puts core's In-Store Pickup Delivery carrier
(`instore` / `pickup`) into the Lit checkout. The shopper chooses between
"Ship it" and "Pick up in store" above the address step; in pickup mode the
address step becomes a store search and the order's shipping address is the
store's.

### Prerequisites in the admin

The module reads core's inventory data and changes none of it:

1. **MSI** with its in-store pickup modules enabled (`Magento_InventoryInStorePickup*`,
   required by the package).
2. **A custom source that is a pickup location**: Stores > Inventory >
   Sources, a source with "Use as Pickup Location" on, a complete address and,
   for distance sorting, its latitude and longitude. The default source
   cannot be a pickup location.
3. **A custom stock** for the website that holds that source (Stores >
   Inventory > Stocks). The default stock only knows the default source.
4. **Source items**: the products the store hands out are assigned to the
   pickup source with a quantity.
5. **The carrier**: Stores > Configuration > Sales > Delivery Methods >
   In-Store Pickup Delivery, `carriers/instore/active` = Yes (off in core by
   default), with its price, title and search radius
   (`carriers/instore/search_radius`).
6. **A distance provider** for the search by postcode or city
   (`magento/module-inventory-distance-based-source-selection`, suggested by
   the package): Stores > Configuration > Catalog > Inventory > Distance
   Provider for Distance Based SSA
   (`cataloginventory/source_selection_distance_based/provider`). Core's
   default is `google`, which calls the Google Maps API for every new search
   term. The `offline` provider is the recommendation: it works from the
   GeoNames postcodes imported once per country with
   `bin/magento inventory-geonames:import <country codes>` (for example
   `bin/magento inventory-geonames:import us gb it`) and costs nothing per
   search.

Then check Stores > Configuration > Hyperion Theme > Checkout > In-Store
Pickup: "Offer In-Store Pickup in the Checkout" is Yes by default, so the
choice shows as soon as the carrier is active.

### Settings

Group `hyperion_checkout/store_pickup` (Hyperion Theme > Checkout >
In-Store Pickup):

| Field | Path | Default | Scope | Meaning |
|---|---|---|---|---|
| Offer In-Store Pickup in the Checkout | `enabled` | 1 | website | With No the checkout shows no pickup at all. With Yes the choice shows while the carrier is active and core says pickup is available for the cart. |
| Stores per Search | `search_limit` | 20 | website | How many locations one search lists, 1 to 50. |
| Name on the Pickup Address | `name_on_address` | `collector` | website | `collector`: the person who collects the order (first name, last name, telephone asked in the pickup step) stays on the order's shipping address. `store`: the address carries the store's name, as core's checkout does. |
| Show Availability per Store | `show_availability` | 1 | website | Each store says whether it holds every item of the cart in the quantity ordered. |
| Map | `map_adapter` | `none` | website | A map adapter a module registered in `Model\Shipping\MapAdapterPool`; `none` lists the stores without a map ([Shipping extensions](./shipping-extensions.md#map-adapters)). |
| Directions Link | `directions_url` | an OpenStreetMap URL | store view | The "Get directions" link of a store with coordinates; `{lat}` and `{lng}` are replaced. Empty hides the link. |
| Distance Unit | `distance_unit` | `auto` | store view | `auto` (miles for the English (United States) and English (United Kingdom) locales, kilometers otherwise), `km` or `mi`. |

One more field joins the Anti-Abuse Shield group of the Hyperion Theme
section: "Pickup Store Searches per 10 Seconds"
(`hyperion/security/pickup_search_limit`, 30, rate limit group
`pickup_search`, 0 disables it), below.

Core settings it reads: `carriers/instore/*` and
`advanced/in_store_pickup_api/search_term_delimiter`.

### What the shopper sees

- The delivery mode control ("Ship it" / "Pick up in store", with the
  pickup price or "Free") shows when the in-store pickup entry is available
  for the cart, or when the cart already is a pickup cart. While the store
  cannot serve the cart, the pickup segment is disabled and only the way back
  is offered.
- In pickup mode the shipping address and the rate list give way to the
  store step: who collects the order (not in `store` mode), a search field,
  "Show stores without all items", the map button when a map adapter is set,
  one status line and the stores as a radio group with "Collect here".
- Who collects the order: First Name and Last Name are required; the Phone
  Number is optional, unless the store requires a telephone on addresses
  (`customer/address/telephone_show`) and the chosen store has no phone of
  its own, then it is required (a missing telephone otherwise falls back to
  the store's). A built-in address field the store requires and the pickup
  address cannot carry (Company, Fax, Name Prefix, Middle Name/Initial, Name
  Suffix, and the telephone too in `store` mode when neither the store nor
  the address the shopper typed or chose has one) makes pickup at that store
  unavailable: the shopper reads one sentence
  that names the fields, and the order cannot be placed with that store.
  Give every pickup source a phone number, and do not require Company or
  Fax while pickup is offered.
- The first search uses the postcode and the country of the delivery address
  the shopper had; with no term, the first render lists every location when
  there are at most "Stores per Search" of them. Typing searches 350 ms after
  the last key from 3 characters, Enter or Search at once (an empty field
  lists all). One search runs at a time; answers are kept for the page per
  term, country, filter and cart (20 at most). "Use my location" lists the
  stores by straight-line distance within the carrier's search radius. A term
  that finds nothing while the full list is not empty shows the full list
  with a note: the distance search of the store cannot resolve it (no
  distance provider, or no GeoNames data for that country).
- The chosen store shows as a card ("Pick up at") with "Change store" and,
  when the location has a description, "Opening hours and information": open
  for a store the shopper chooses on the page, collapsed when the checkout
  restores a store saved on the quote (a reload or a return to the checkout),
  so the page does not move after the first paint.
- The billing address is always entered on its own in pickup mode (no "same
  as shipping").
- Going back to "Ship it" puts back the address, the saved address and the
  rate the shopper had; a second visit to pickup shows the store chosen
  before. Leaving pickup with an incomplete delivery address keeps the cart a
  pickup cart on the server until the address is complete: a reload in the
  meantime starts in pickup mode.
- The shipping estimator of the cart page never offers the pickup rate. An
  estimate there on a cart collected in store makes it a delivery cart of
  the posted destination: the pickup method, the pickup location and the
  store's street and city leave the shipping address before the cart is
  saved, and the checkout opens in "Ship it" mode.
- When core refuses the store at the shipping save or at the order (the store
  can no longer fulfill the cart), the search opens again with that sentence.
- After the order, the success page says that an order and pick-up
  confirmation follows by email and shows the store card; the customer and guest order pages, the
  invoice, shipment and credit memo tabs and the print pages show the store
  card in place of the shipping address.

### The search route and rate limiting

The checkout searches with core's anonymous web API route
`POST /rest/<store>/V1/inventory/in-store-pickup/pickup-locations/` (core
also declares it for `GET`), sending the leaf SKUs of the cart with their
quantities. Magento 2.4.8 (`magento/module-inventory-in-store-pickup-api`
1.1.4) declares that search for `GET` only, so the module declares the
`POST` route itself in its `etc/webapi.xml`, identical to the one of
Magento 2.4.9; where core declares it too, the two merge into one route.
Varnish passes it (a `POST` is never cached, and Magento answers
web API requests uncacheable), and nothing Hyperion adds stores the answer.
The module enriches the answer: `extension_attributes.hyperion_distance_km`
when the request names an area, `hyperion_availability` (`all`, `partial`,
`none`) and `hyperion_unavailable_skus` when quantities were sent and the
availability setting is on (request key
`productsInfo[].extensionAttributes.hyperionQty`). The route is anonymous,
so the availability answers anyone, for any SKU and quantity sent, whether
each source covers it: repeated requests within the request limit below can
narrow down the quantity a source holds. A store that does not want to
disclose that sets "Show Availability per Store"
(`hyperion_checkout/store_pickup/show_availability`) to No.

The route is anonymous in core and, with the `google` distance provider,
every new search term can be a paid call to Google. Hyperion limits it on
the REST path only: `HyperionStorePickup\Plugin\Webapi\RateLimitPickupLocations`
(area `webapi_rest`) counts requests to that route per client address in
10 second windows (group `pickup_search`, `hyperion/security/pickup_search_limit`,
30) and answers HTTP 429 with `Retry-After`. Core calls the same service
while it collects rates and totals; those calls are not counted. The same
service reached through SOAP or through GraphQL (`pickupLocations`) is not
limited by Hyperion: block those paths at the edge if your store does not
use them, or limit them there.

A store on the `google` provider should also limit the route at the edge,
in addition to the built-in limiter. For nginx, next to the zone of the
shipped sample (`HyperionCore/etc/nginx/hyperion-edge.conf.sample`):

```nginx
# http {} level
limit_req_zone $binary_remote_addr zone=hyperion_pickup:10m rate=60r/m;

# in the TLS server block, before "location /"
location ~* ^/(?:index\.php/)?rest/(?:[a-z0-9_]+/)?(?:all/)?V1/inventory/in-store-pickup/pickup-locations/?$ {
    if ($request_method = PURGE) { return 405; }
    limit_req zone=hyperion_pickup burst=20 nodelay;
    proxy_pass http://hyperion_varnish;
}
```

Size the rate to the searches one shopper makes (a typed term searches once
per pause) and keep the client address real behind the proxy
(`hyperion/security/trusted_proxies`, [Varnish](./varnish.md#what-to-check)).

### Payment methods in pickup mode

A wallet whose return path can write a shipping address or choose another
rate would replace the pickup address or the pickup method. So, while the
order is collected in store:

- PayPal Express (`paypal_express`) and its Payflow edition
  (`payflow_express`), each with its Pay Later button (`paypal_express_bml`,
  `payflow_express_bml`), are not offered when the PayPal review step is
  shown (`payment/paypal_express/skip_order_review_step` = 0, which both
  read) or when the method transfers its shipping options to PayPal
  (`payment/<code>/transfer_shipping_options` and
  `payment/<code>/line_items_enabled` both 1). With the review step skipped
  and no shipping options transferred they stay.
- The express buttons above the checkout (placement `checkout-top`) are
  hidden.
- An integrator blocks more codes in pickup mode with the `always`
  argument of `Magentofullstackdev\HyperionStorePickup\Model\Payment\PickupRestrictions`
  (a list of payment method codes, empty by default):

  ```xml
  <type name="Magentofullstackdev\HyperionStorePickup\Model\Payment\PickupRestrictions">
      <arguments>
          <argument name="always" xsi:type="array">
              <item name="vendor_wallet" xsi:type="string">vendor_wallet</item>
          </argument>
      </arguments>
  </type>
  ```

  Declare it in `etc/frontend/di.xml` (the options of the checkout entry are
  built in the frontend area).

Express buttons on the product page, the cart and the mini-cart start a
flow outside the checkout and never offer pickup.

### Mixed and virtual carts

A cart with only virtual or downloadable products has no shipping step and
offers no pickup. A cart that also holds items that ship can be collected
like any other: core's carrier decides whether pickup is available for the
cart, and the availability per store counts the leaf SKUs of every line
(the children of a configurable or bundle line). The delivery date and the
courier note are never offered for the pickup rate, and an order collected
in store carries no delivery request.

## Pickup points and lockers

A carrier that delivers to its own pickup points or parcel lockers
registers the `pickup-points` kit with a JSON endpoint of its own; the kit
brings the search, the list, the optional map, the choice and the summary.
See [Shipping extensions](./shipping-extensions.md#the-pickup-points-kit).

## Delivery options

`HyperionDelivery` registers the `delivery-date` and `delivery-note` kits in
the shipping extension pool (`etc/frontend/di.xml`) for every carrier except
the in-store pickup (`match` carrier `/(?!instore$).*/`), under the rate
list. Section `hyperion_delivery` (Hyperion Theme > Delivery, ACL resource
`Magentofullstackdev_HyperionDelivery::config`).

### Dispatch calendar

Shared by the delivery date of the checkout and the estimate of the product
page. Times are in the time zone of the store view
(`general/locale/timezone`).

| Field | Path | Default | Meaning |
|---|---|---|---|
| Order Cutoff | `hyperion_delivery/calendar/cutoff` | `14:00` | 24-hour time. An order placed on a dispatch day before it is handled that day. |
| Handling Days | `hyperion_delivery/calendar/handling_days` | 1 | Dispatch days between the order and the dispatch, 0 to 60. The product attribute "Handling Days" (`hyperion_handling_days`) replaces it for one product. |
| Dispatch Weekdays | `hyperion_delivery/calendar/dispatch_weekdays` | `1,2,3,4,5` | ISO weekdays, 1 Monday to 7 Sunday. |
| Delivery Weekdays | `hyperion_delivery/calendar/delivery_weekdays` | `1,2,3,4,5` | Days the carrier delivers. |
| Holidays | `hyperion_delivery/calendar/holidays` | (empty) | No dispatch and no delivery on these days. |

**Holiday syntax.** One date per line: `YYYY-MM-DD` for a single day,
`MM-DD` for a day that repeats every year. Blank lines are ignored; any
other line is refused when the section is saved.

```
12-25
12-26
01-01
2027-04-05
```

### Delivery date and time slots

| Field | Path | Default | Meaning |
|---|---|---|---|
| Enable Delivery Date | `hyperion_delivery/date/enabled` | 0 | A choice of delivery day under the shipping methods. |
| Delivery Date Required | `hyperion_delivery/date/required` | 0 | The order cannot be placed in the checkout until a day is chosen (see below). |
| First Selectable Day | `hyperion_delivery/date/first_day_offset` | 1 | Delivery days after the dispatch day for the first day offered. |
| Selectable Days | `hyperion_delivery/date/horizon_days` | 14 | 1 to 60. Up to 14 days show as a select, more as a date field. |
| Shipping Methods | `hyperion_delivery/date/methods` | (empty) | Empty: every method except the in-store pickup offers a date with the values above. With rows, only the matching methods do, each with its own values (an empty cell takes the value above). A method is `carrier_method` (`flatrate_flatrate`); `*` matches any run of characters (`tablerate_*`); letter case is ignored. |
| Enable Time Slots | `hyperion_delivery/slots/enabled` | 0 | A time slot for the chosen day: radio buttons up to 4 slots, a select above. Needs the delivery date. |
| Slots | `hyperion_delivery/slots/rows` | (none) | Rows of code, label, start time, end time, weekdays and methods. Code: a letter, then 1 to 63 letters, digits or `_` (kept on the order); a row with another code is dropped. Label: as the shopper reads it (set the rows on a store view to translate them). Start time and End time: `HH:MM`. Weekdays: ISO numbers, comma separated, empty for every delivery day. Methods: `carrier_method` patterns, empty for every method. |

### Note for the courier

| Field | Path | Default | Meaning |
|---|---|---|---|
| Enable Courier Note | `hyperion_delivery/note/enabled` | **1** | A plain text note under the shipping methods. On by default as soon as the module is installed; never offered for the in-store pickup. |
| Maximum Length | `hyperion_delivery/note/max_length` | 250 | 1 to 500 characters. |
| Field Label | `hyperion_delivery/note/label` | (empty) | Empty: "Note for the courier", translated. Store view scope. |
| Offer "Leave in a Safe Place" | `hyperion_delivery/note/leave_safe` | 0 | A checkbox next to the note. |

The note is plain text. The field refuses HTML before anything is saved: a
`<` followed later by a `>`, or `<script` or `<style` in any letter case,
shows "The note cannot contain HTML tags. Remove the characters < and >
around words." at the field, marks it invalid and holds the order until the
note is corrected. The server applies the same rule to every shipping save.

### How the choice is saved

The two kits report four scalar extension attributes of the shipping
information (`Magento\Checkout\Api\Data\ShippingInformationInterface`):
`hyperion_delivery_date` (`YYYY-MM-DD`), `hyperion_delivery_slot` (a time
slot code), `hyperion_courier_note` and `hyperion_leave_safe`. A plugin on
`ShippingInformationManagement::saveAddressInformation` (global area)
validates them and stores them in `hyperion_delivery_quote`; a value the
shopper could not have chosen (a date outside the selectable days of the
method, an unknown slot, a slot of another weekday or method, HTML or an
over-long note) refuses the whole save with a translated message. A save
without preferences (a method that offers none, the pickup, cleared fields)
deletes the row. A value for a kit that is switched off is ignored.

Both kits keep one element across the rates they match
(`keepAcrossMethods`, [Shipping extensions](./shipping-extensions.md#one-element-across-rates)):
a day or a note chosen under one method stays when the shopper selects
another method that offers it.

When the order is placed, the row is copied to `hyperion_delivery_order`
(event `sales_model_service_quote_submit_success`). A date that can no
longer be chosen (the cart sat past it) is dropped with its slot; an order
collected in store, or one with no shipping method, gets no row.

**Where "required" is enforced.** A plugin on core's customer and guest
payment information services (the calls the Lit checkout places orders
with) refuses an order without a date while the date is required, the
method offers dates and at least one day is selectable. Orders created in
the admin, by an integration, or by a wallet flow that starts outside the
checkout (an express button on the product page, the cart or the
mini-cart) are not refused.

### Where the request shows

- **Admin**: the order view shows the delivery request in its own block.
- **REST and PHP**: `extension_attributes.hyperion_delivery` of the order
  repository and of `GET /V1/orders/:id`
  (`Magentofullstackdev\HyperionDelivery\Api\Data\DeliveryOptionsInterface`:
  `delivery_date`, `slot_code`, `slot_label`, `courier_note`, `leave_safe`).
- **Storefront**: one line on the success page, and the request under the
  shipping method on the customer and guest order pages and the print pages
  (theme template `Magento_Sales::order/info/delivery.phtml`).
- **Emails**: the stock order confirmation email (`order_new` and
  `order_new_guest`) shows the request under the shipping method with no
  template change. The module fills core's own `shipping_msg` variable with
  one plain text line in the language and date format of the order's store
  view, for example "Requested delivery: Thursday 14 November, 9:00 to
  12:00. Note for the courier: Ring twice. The package can be left in a
  safe place." When another extension already sets `shipping_msg`, its text
  is kept and the delivery line follows it. For a richer table, or for the
  shipment email (whose stock template prints no such line), add this under
  the shipping method block of your order or shipment email template:

  ```
  {{var hyperion_delivery_html|raw}}
  ```

  The plain variables `hyperion_delivery_date`, `hyperion_delivery_slot`,
  `hyperion_courier_note` and `hyperion_leave_safe` are available too. The
  theme ships no email template: edit the templates in Marketing > Email
  Templates.

## Delivery estimate on the product page

`<hyperion-delivery-estimate>` under Add to Cart (block
`hyperion.delivery.estimate` in `hyperion.product.info.after_addtocart`):
"Order within 2 h 15 min for delivery between Thursday, December 10 and
Friday, December 11", or "Order now for delivery on ..." once today's cutoff
has passed.

| Field | Path | Default | Meaning |
|---|---|---|---|
| Enable Delivery Estimate | `hyperion_delivery/estimate/enabled` | 0 | Store view scope. |
| Fastest Transit | `hyperion_delivery/estimate/transit_min` | 1 | Delivery days after the dispatch day. |
| Slowest Transit | `hyperion_delivery/estimate/transit_max` | 2 | Never below the fastest. |
| Show the Order Countdown | `hyperion_delivery/estimate/show_countdown` | 1 | "Order within ..." while an order today is still dispatched today. |
| Extra Handling Days for Backorders | `hyperion_delivery/estimate/backorder_extra_days` | 0 | Added to the handling days of a product on back order. |

**What it promises.** A store-wide promise computed from the dispatch
calendar and the two transit values, for the store's usual destination: it
is not a quote of a carrier, knows nothing about the shopper's address and
is not checked against the rates. A product on back order adds the extra
days; a product on preorder (`hyperion_available_from` in the future) starts
from that date. Nothing is printed for a virtual, downloadable, out of stock
or unsalable product. A configurable product follows the chosen variant
(its own back order or preorder dates).

**Time zone.** The server prints rules, not dates: the time zone of the
store view, the cutoff, the handling days, the weekdays, the holidays of the
next 400 days and the transit days (`data-estimate`). The script computes
today and the dates in the store's time zone, never the visitor's, so two
visitors in different time zones read the same dates. The same algorithm
runs in PHP (`HyperionDelivery\Model\Calendar`) for the checkout's
selectable days.

**Device clock.** "Today" and the countdown come from the clock of the
visitor's device. A device whose clock is wrong shows dates for its own
idea of now. The countdown ticks once a minute while today's cutoff is
ahead; after the cutoff the sentence is computed again at the next midnight
of the store's time zone, so a page left open shows the dates of the new
day. Both timers pause while the tab is hidden. Before the script runs (or
without it) the element shows a sentence that is true at any time:
"Delivery in 1 to 2 working days after dispatch".

**Cache behavior.** The block is part of the cached product page and holds
nothing session bound, so the page stays cacheable at the edge. Every
product page carries the tag `hyperion_delivery_estimate` (also while the
estimate is off, so switching it on reaches the cached pages): saving the
Delivery section purges the product pages through that tag and cleans the
block cache, whose product view entry does not carry it. A page cached for
hours stays right because its payload holds rules; a holiday more than
400 days ahead reaches the page at its next render.

## Free shipping line

`HyperionCheckout` adds a line with a progress bar to the cart summary
(block `hyperion.cart.free_shipping` in `hyperion.cart.totals.before`) and
to the mini-cart footer (`hyperion.minicart.free_shipping`): the amount
still missing for free shipping, or that the cart ships free. Settings in
the Cart group of the Hyperion Theme section, website scope:

| Field | Path | Default | Meaning |
|---|---|---|---|
| Show the free shipping progress | `hyperion/cart/free_shipping_bar` | 0 | |
| Free shipping threshold | `hyperion/cart/free_shipping_threshold` | (empty) | In the base currency. |
| Amount compared with the threshold | `hyperion/cart/free_shipping_basis` | `auto` | `auto`, `excl`, `incl`. |

**Threshold resolution.** The threshold is the configured value when it is a
number above 0; otherwise the minimum order amount of core's Free Shipping
carrier while that carrier is active (the line is then off for a
destination the carrier does not serve); otherwise there is no line.

**Base currency.** The threshold and the compared amount are both in the
base currency, which is what the Free Shipping carrier compares: the
subtotal after discounts (including tax when
`tax/calculation/price_includes_tax` is on), or that subtotal plus tax with
the basis `incl` (`auto` follows the carrier's "Include Tax to Amount").
The missing amount is shown converted to the currency of the cart.

**Cart price rules.** A cart price rule that grants free shipping makes the
line say the cart ships free once it applies, and so does an applied method
that costs nothing. A threshold written in a cart price rule's conditions
is not read: set the threshold field to the same amount.

## Stock wording on the product page

`HyperionCatalog` reads the salable quantity of MSI when it is installed
(reservations of open orders included) and the legacy stock item
otherwise. The availability pill of the product page and the notice of the
chosen variant say one of:

| State | When | Text |
|---|---|---|
| low | a stock threshold is set (`cataloginventory/options/stock_threshold_qty`) and what is left is above 0 and within it | "Only N left" |
| backorder | backorders are allowed and nothing is left on hand | "Available on backorder": always for "Allow Qty Below 0 and Notify Customer", and for "Allow Qty Below 0" too while `hyperion/catalog/show_backorder_notice` is Yes (default No) |
| preorder | the product attribute "Available From" (`hyperion_available_from`, a date in the Hyperion attribute group, created by `setup:upgrade` for every store) is after today in the store time zone | "Preorder: available from <date>" |

**Staleness.** A change of stock status (in stock, out of stock) purges the
product's tag. A change of quantity or of reservations inside "in stock"
purges nothing, so "Only N left" can be stale for the life of the cached
page (the product block cache, 1800 s, plus the edge TTL). When a preorder
date passes nothing purges the page either: it can say "Preorder" until the
page expires. `hyperion/catalog/show_backorder_notice` is not part of the
block cache key: refresh the Blocks HTML output and Page Cache types after a
change.
