# Shipping extensions: kits, pickup points and map adapters

An entry of `Magentofullstackdev\HyperionCheckout\Model\Shipping\ExtensionPool`
attaches an element to a shipping rate, under the rate list or in place of
the address. The entry keys, the events of the element and the save rules are
in [Extending Hyperion](./extensions.md#shipping-extensions); this page adds
what is built on them:

- the **kits**, first-party elements a module registers by name instead of
  writing its own;
- **`keepAcrossMethods`**, one element for every rate an entry matches;
- the **`pickup-points` kit** and the JSON endpoint a carrier writes for it;
- the **`delivery-date`** and **`delivery-note`** kits;
- the **map adapters** of the pickup lists;
- address checks (PO boxes, address verification) on the same API.

Published types: `frontend/packages/module-checkout/extension-api.d.ts`
(`@magentofullstackdev/hyperion-checkout/extension-api`). The contract is
API version `1.0-beta`: it may change before 1.0, and every change is listed
in the [changelog](../CHANGELOG.md).

## Kits

An entry may name a `kit` instead of `tag` and `module`: its element then
comes from the checkout bundle, as a chunk of its own that a store
downloads only when an entry uses it.

| Kit id | Element | Options type | What it is |
|---|---|---|---|
| `pickup-points` | `hc-pickup-points` | `PickupPointsKitOptions` | search, list, optional map and choice of a carrier's pickup points or lockers, from one JSON endpoint of the carrier |
| `delivery-date` | `hc-delivery-date` | `DeliveryDateKitOptions` | a delivery day and an optional time slot |
| `delivery-note` | `hc-delivery-note` | `DeliveryNoteKitOptions` | a plain text note for the courier and an optional "Leave in a safe place" box |

These three ids are public. A fourth id, `store-pickup`, is reserved for
`HyperionStorePickup` (in-store pickup of MSI); the element tags (`hc-*`) and
the chunk names are not public surface: style and test a kit through its
`data-*` hooks and its options, never its tag.

How a kit entry resolves:

- `kit` is one of the ids above. An entry with `kit` carries no `tag`,
  `module`, `internal` or `builtin` (an entry that declares both forms is
  dropped and logged); an unknown kit id drops the entry with one notice. A
  configuration that still names an unknown kit in the browser logs "names an
  unknown kit" and shows the load failure of the entry (with Retry when the
  entry is required).
- The static `options` of a kit entry are written in snake_case in `di.xml`
  and reach the element in camelCase (`override_address` becomes
  `overrideAddress`, `max_length` becomes `maxLength`; a key without a
  camelCase name is passed as written). What an `options_provider` returns is
  passed as it is: write it in camelCase.
- A list option (`search_by`, `point_types`) written in `di.xml` needs items
  named `0`, `1`, `2` in that order, or comes from the options provider:
  items with other names reach the browser as an object, which the kit
  ignores. A label of the browser (`labels`, a point type label) is already
  translated: return it from the options provider through `__()`.
- `match`, `slot`, `required`, `sort_order`, `options_provider`,
  `value_provider` and `phrases` work as for any entry. Kit phrases are
  English source text the kit translates itself; your entry adds none.

**Withdrawing an entry.** An options provider (or a value provider) that
throws `Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException`
says "this entry does not apply to this page" (the feature is off, the
carrier is inactive, the quote is virtual): the pool drops the entry
without logging. Any other exception drops it too and is logged.

```php
public function getOptions(\Magento\Quote\Api\Data\CartInterface $quote): array
{
    if (!$this->config->isLockerSearchEnabled((int) $quote->getStoreId())) {
        throw new \Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException('Locker search is off.');
    }
    return ['limit' => $this->config->getLockerLimit((int) $quote->getStoreId())];
}
```

## One element across rates

`static keepAcrossMethods` on the element class (optional, default false,
`ShippingExtensionElementClass` in `extension-api.d.ts`) is part of the
shipping extension contract, next to `static hyperionApi`. The checkout
reads it once the element's module has loaded.

- **False or absent:** one element per rate the entry matches; each element
  gets only the value reported for its own rate. Right for a choice that
  belongs to one rate: a locker of one carrier service.
- **True:** ONE element for all the rates the entry matches. When the
  shopper selects another of them, the same element is kept (where it was in
  the `after-methods` and `replaces-address` slots, moved to the row of the
  new rate in `below-method`) and its `method` is set to the new rate. The
  value it reported stays the entry's value (validity and summary included)
  until it reports again, and the next shipping save carries it. The element
  decides what survives the new `method` and reports a new value when a
  choice no longer applies (a day the new method does not deliver on).
- While a selected rate does not match, the entry is inactive and its
  element keeps the method it last served; when a matching rate is selected
  again, the element gets back the value it last reported. The value is
  dropped only when no offered rate matches the entry.

Set it when the choice belongs to the delivery rather than to one rate: the
`delivery-date` and `delivery-note` kits declare it, so a day or a note
chosen under one method stays when the shopper picks another.

```js
class VendorDeliveryWindow extends HTMLElement {
    static hyperionApi = '1';
    static keepAcrossMethods = true;
}
```

## The pickup points kit

A carrier that delivers to pickup points or parcel lockers registers the
kit on its rate and writes one JSON controller; the kit brings the search,
the list, the optional map, the choice, the summary and the restore after a
reload.

```xml
<!-- app/code/Vendor/Locker/etc/frontend/di.xml -->
<type name="Magentofullstackdev\HyperionCheckout\Model\Shipping\ExtensionPool">
    <arguments>
        <argument name="extensions" xsi:type="array">
            <item name="vendor_locker" xsi:type="array">
                <item name="match" xsi:type="array">
                    <item name="carrier" xsi:type="string">vendorlocker</item>
                    <item name="method" xsi:type="string">*</item>
                </item>
                <item name="slot" xsi:type="string">below-method</item>
                <item name="kit" xsi:type="string">pickup-points</item>
                <item name="required" xsi:type="boolean">true</item>
                <item name="sort_order" xsi:type="number">10</item>
                <item name="options" xsi:type="array">
                    <item name="endpoint" xsi:type="string">vendorlocker/points/search</item>
                    <item name="attribute" xsi:type="string">vendor_locker_id</item>
                    <item name="target" xsi:type="string">address</item>
                    <item name="payload" xsi:type="string">id</item>
                    <item name="override_address" xsi:type="boolean">true</item>
                    <item name="search_by" xsi:type="array">
                        <item name="0" xsi:type="string">postcode</item>
                        <item name="1" xsi:type="string">geolocation</item>
                    </item>
                    <item name="limit" xsi:type="number">20</item>
                    <item name="map_adapter" xsi:type="string">vendor_leaflet</item>
                </item>
                <item name="value_provider" xsi:type="string">Vendor\Locker\Model\Hyperion\LockerValue</item>
            </item>
        </argument>
    </arguments>
</type>
```

### Options (`PickupPointsKitOptions`)

| Option (`di.xml`) | In the browser | Default | Meaning |
|---|---|---|---|
| `endpoint` | `endpoint` | required | the carrier's search controller, a storefront route path relative to the store base URL; an absolute URL or `//host` drops the entry |
| `attribute` | `attribute` | required | the extension attribute that carries the chosen point |
| `target` | `target` | `address` | `address`: `shipping_address.extension_attributes`; `information`: `addressInformation.extension_attributes` |
| `payload` | `payload` | `id` | `id`: the point id; `object`: `{ id, name, type }` |
| `override_address` | `overrideAddress` | false | the point's address replaces the typed one (the shopper's name and telephone stay) |
| `separate_billing` | `separateBilling` | false | with `overrideAddress`: the billing address is entered on its own. Set it on a store that declares a required billing field (`address_fields`): see the note under the table |
| `search_by` | `searchBy` | `postcode`, `city` | a string or a list of `postcode`, `city`, `geolocation`; `geolocation` adds "Use my location" |
| `point_types` | `pointTypes` | none | the types the shopper may filter by: `PickupPoint.type` codes, or `{ code, label }` |
| `limit` | `limit` | 20 | the most points one search shows, 1 to 50 |
| `labels` | `labels` | the kit's texts | `heading` and `select`: the carrier's own words for the list heading and the select button, already translated |
| `map_adapter` | `map` | no map | a code of `Model\Shipping\MapAdapterPool`, resolved by the server into `{ adapter, moduleUrl, options }`; `moduleUrl` null means no map |

With `override_address`, the point's address is checked for the built-in
fields the store requires and is never asked the fields the store declares
through `address_fields`
([Address fields](./extensions.md#address-fields)): a point carries none of
them. While `separate_billing` is off and "My billing and shipping address
are the same" stays ticked, the point's address is the billing address too,
and the billing copy is checked with the declared billing fields: on a
store with a required one, Place Order stays closed and asks for a billing
address until the shopper unticks the box and enters one. Set
`separate_billing` on a store that declares a required billing field.

The address the kit sends is built from the point: `name` becomes the
Company line and `address` the street, city, postcode, region and country,
while the shopper's first name, last name and telephone stay. The name, the
street lines, the city, the postcode and the region each go out on one line,
without control characters, invisible format characters (direction marks,
zero width joiners), `<` and `>`, and cut to what Magento accepts and
the quote stores (255 characters for the name, for the street lines together
and for the region, 100 for the city, 20 for the postcode); the country code
and the point's `id` are sent as the endpoint answered them. The address
never has more street lines than the store allows ("Number of Lines in a
Street Address", two by default): the lines over that number are joined to
the last allowed one with a comma. The `id` is
the carrier's identity of the point, so it is never cleaned: a point whose
`id` holds a control character, a lone surrogate, `<` or `>`, or whose
country code is not two letters, is not offered. The list, the
card and the order summary show the point as the endpoint answered it. A point whose street, city or postcode is empty after
this cleaning is not offered (it is dropped like a point without them).
With `payload` `object`, the `name` and `type` of the payload are cleaned
the same way. Magento checks this
address like one the shopper typed, and a refusal shows Magento's own
sentence in the shipping section until the shopper chooses another point or
another method. Magento 2.4.9 and Mage-OS 3.6 and 4.0, for example, accept
in a `city` only letters, digits, spaces and `- _ ' . , & ( )`
(`Biel/Bienne` is refused when the shipping step is saved): answer city
names the platform accepts.

### The endpoint contract

```
GET <endpoint>?q=&country=&lat=&lng=&type=&limit=&carrier=&method=&cart=
200 { "points": [ ... ], "total": 14 }
```

The kit calls it through `context.storefront()`
([Calling a controller of your module](./extensions.md#calling-a-controller-of-your-module)):
same origin, `X-Requested-With: XMLHttpRequest`, the query in that order and
with those names.

| Parameter | Value |
|---|---|
| `q` | the term, trimmed; empty for a search by position |
| `country` | the country of the shipping address (ISO 3166-1 alpha-2) |
| `lat`, `lng` | the browser's position for "Use my location", rounded to 6 decimals; empty otherwise |
| `type` | the point type filter, empty for every type |
| `limit` | the `limit` option, 1 to 50 |
| `carrier`, `method` | the carrier and method code of the selected rate |
| `cart` | the masked cart id of a guest; empty for a signed-in customer (read the cart from the session) |

A point of `points`:

| Key | Required | Meaning |
|---|---|---|
| `id` | yes | a string of at most 64 characters, unique in the answer |
| `name` | yes | plain text; with `override_address` also the Company line of the shipping address |
| `address` | yes | `street` (a string or a list of lines), `city`, `postcode`, `country_id` required; `region`, `region_id` optional |
| `type` | no | a type code (the filter of `point_types`) |
| `lat`, `lng` | no | numbers; a point without both is listed but not drawn on a map |
| `distance_m` | no | distance in meters; computed in the browser from `lat` / `lng` for a search by position when missing, and the list is then sorted by distance |
| `opening_hours` | no | a list of `{ "day": 1..7, "open": "HH:MM", "close": "HH:MM" }` or `{ "day": n, "closed": true }`; day 1 is Monday; local times of the point; a `close` not after `open` runs past midnight |
| `opening_hours_text` | no | plain text, shown when the structured hours are missing |
| `always_open` | no | `true` for a locker open around the clock |
| `features` | no | a list of plain text strings |
| `available` | no | `false`: listed, not selectable; true when absent |
| `unavailable_note` | no | plain text, why the point cannot be chosen |
| `phone`, `note` | no | plain text |

The kit parses this answer into the `PickupPoint` type of `extension-api.d.ts`,
the shape the point components receive: the same data in camelCase
(`distanceM`, `openingHours`, `openingHoursText`, `alwaysOpen`,
`unavailableNote`) and the street always a list of lines. Write the endpoint
in snake_case as above, never in the shape of that type. A day of
`opening_hours` marked `closed` reads "Closed all day" in the week table.

The rules of the kit:

- **The answer is untrusted.** A point without `id`, `name` or one of the
  four required address fields is dropped (one `console.warn` per answer);
  duplicates are dropped; at most 50 points are kept; an unknown key is
  ignored; a field of the wrong type is left out. Every string renders as
  text: no HTML from the endpoint is ever parsed.
- **Failures.** A non-2xx answer, or JSON without a `points` list, shows "We
  could not load the pickup points. Try again." To show a sentence of your
  own, answer 200 with `{ "message": "<at most 300 characters>" }` and no
  `points`.
- **Search.** From 3 characters, 350 ms after the last key; Enter and Search
  search at once. One request at a time (a newer search aborts the older), at
  most 10 seconds. The last 20 answers are kept per term (trimmed, case
  insensitive), country, position, type and method.
- **Choice.** With `overrideAddress` the kit reports
  `hyperion-shipping:address-override` first, then `hyperion-shipping:data`
  (`{ [target]: { [attribute]: id or object }, summary: { label, lines },
  state: { point } }`) and `hyperion-shipping:valid`. Before a choice it
  reports `:invalid` ("Choose a pickup point."), and `validate()` focuses the
  search field.
- **Summary.** The label and the lines of `summary` show under the shipping
  row of the order summary as one line that never wraps (cut when it does
  not fit, the whole text in its `title`); the page skeleton reserves that
  line when the quote already holds a value.
- **Restore.** From `value.state.point` without a request, or from an id
  that the value provider returns under the target attribute (the card then
  shows the id and Change). Your value provider returns what the quote holds
  (`Api\ShippingExtensionValueProviderInterface`). With `overrideAddress`
  and a `match` on the entry, return the point with its `address` (a
  `country_id` at least): the page then starts on the read-only card of the
  address the quote ships to, the page skeleton draws that card, and the
  billing address follows `separateBilling`. The reload adds no request of
  its own when the point's address is the one the cart holds. A value
  without the point's address starts the address step on the form.
- **Your side.** Declare the attribute on
  `Magento\Quote\Api\Data\AddressInterface` (target `address`) or on
  `Magento\Checkout\Api\Data\ShippingInformationInterface` (target
  `information`) in `etc/extension_attributes.xml`, validate it and store
  it in a plugin on `ShippingInformationManagement::saveAddressInformation`
  declared in the global `etc/di.xml` (the checkout saves through REST), and
  copy it to the order.
- **Opening hours and distances.** Hours are the point's local times;
  distances are kilometers in the data and shown in the unit of the store.

### Rate limiting the endpoint

The endpoint answers every visitor and may call a carrier API that charges
per request. Give it a budget of the Hyperion rate limiter (Anti-Abuse
Shield): a group mapped to a configuration path, and the full action name
of your controller (the route `id` of `routes.xml`, not its `frontName`, then
the controller and the action, joined by underscores, in lower case) mapped
to the group, both in `etc/frontend/di.xml`:

```xml
<type name="Magentofullstackdev\HyperionCore\Plugin\Framework\App\Action\RateLimitPlugin">
    <arguments>
        <argument name="routes" xsi:type="array">
            <item name="vendorlocker_points_search" xsi:type="string">vendor_locker_search</item>
        </argument>
    </arguments>
</type>
<type name="Magentofullstackdev\HyperionCore\Model\Security\RateLimiter">
    <arguments>
        <argument name="groups" xsi:type="array">
            <item name="vendor_locker_search" xsi:type="string">vendor_locker/security/search_limit</item>
        </argument>
    </arguments>
</type>
```

with a default in your `etc/config.xml` (requests per 10 seconds and client,
0 for no limit):

```xml
<default>
    <vendor_locker>
        <security>
            <search_limit>30</search_limit>
        </security>
    </vendor_locker>
</default>
```

Above the budget the route answers HTTP 429 with `Retry-After`, which the
kit shows as its load failure. The limiter keys on the client address
(`hyperion/security/trusted_proxies` behind a proxy) and is switched off with
the rest of the shield by `hyperion/security/rate_limit_enabled`. In-store
pickup does the same for its own route with the group `pickup_search`
([Delivery](./delivery.md#the-search-route-and-rate-limiting)), and
`dev/modules/Magentofullstackdev/HyperionSampleExtension` for its sample
endpoint (`hyperion_sample_points`).

Do not register the endpoint in `PublicRouteRegistry` when its answer
depends on the cart: Varnish would share it between visitors.

## The delivery date and courier note kits

Two building blocks for any carrier or delivery module. Both declare
`keepAcrossMethods`, report their keys under `information`
(`addressInformation.extension_attributes`) and restore from their value.

**`delivery-date`** (`DeliveryDateKitOptions`, usually from an options
provider):

| Option | Meaning |
|---|---|
| `required` | a date must be chosen before the order can be placed |
| `days` | the selectable dates, `{ date: "YYYY-MM-DD", methods: ["carrier_method", ...] or null }` |
| `slots` | `{ code, label, weekdays: [1..7] or null, methods: [...] or null }`; empty for no slot |

Up to 14 days render as a select, more as a date field; up to 4 time slots
of a day render as radio buttons, more as a select. A day or a
slot the newly selected method does not offer is cleared and reported again.

**`delivery-note`** (`DeliveryNoteKitOptions`, static options in snake_case):

| Option (`di.xml`) | In the browser | Meaning |
|---|---|---|
| `max_length` | `maxLength` | the most characters, 500 when absent |
| `label` | `label` | the field label, already translated; null or empty for the kit's own |
| `leave_safe` | `leaveSafe` | offer the "Leave in a safe place" box |

The note saves 500 ms after the last keystroke, on blur, and at once when
the box changes. It refuses HTML at the field (a `<` followed by a `>`, or
`<script` / `<style`): it reports `hyperion-shipping:invalid`, marks the
field invalid with the message under it (`[data-delivery-note-error]`) and
holds the order through `validate()` until the note is corrected.

The keys each kit reports, and the server side that checks and stores them,
are those of the reference implementation below.

## Map adapters

The `pickup-points` kit and in-store pickup show a "Show map" button when a
map adapter is set. Nothing of the map is imported, fetched or preconnected
before that button is pressed; the list stays the accessible way to choose.

Register an adapter in `Model\Shipping\MapAdapterPool` (`etc/frontend/di.xml`):

```xml
<type name="Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool">
    <arguments>
        <argument name="adapters" xsi:type="array">
            <item name="vendor_leaflet" xsi:type="array">
                <item name="label" xsi:type="string" translate="true">OpenStreetMap</item>
                <item name="module" xsi:type="string">Vendor_Maps::js/leaflet-adapter.js</item>
                <item name="options" xsi:type="object">Vendor\Maps\Model\LeafletOptions</item>
            </item>
        </argument>
    </arguments>
</type>
```

- The item name is the code a setting or the `map_adapter` kit option
  stores: snake_case, `none` is reserved. The pool is empty by default.
- `module` (required) is an asset id like the `module` of a pool entry;
  `label` shows in the admin selects (the in-store pickup "Map" setting);
  `options` names an object implementing
  `Magentofullstackdev\HyperionCheckout\Api\MapAdapterOptionsInterface`,
  whose array reaches the adapter as `init.options` (a tile URL, an
  attribution, a key meant for the browser).
- An invalid item is dropped and logged once. An unknown code, a module URL
  that cannot be resolved or an options provider that throws give no map
  for that page.

The module's default export is a factory, `() => PickupMapAdapter`:

```ts
interface PickupMapAdapter {
    readonly accessible?: boolean;
    mount(container: HTMLElement, init: {
        points: readonly PickupMapPoint[]; locale: string;
        options: Readonly<Record<string, unknown>>; onSelect: (id: string) => void;
    }): Promise<void> | void;
    update(points: readonly PickupMapPoint[]): void;
    destroy(): void;
}
```

`mount()` runs in a box of 20rem and has 10 seconds to settle; a failed
import or mount shows "The map could not be loaded." and leaves the list
usable. Only points with numeric coordinates are passed. Unless the adapter
declares `accessible: true`, its box is hidden from assistive technology and
out of the tab order.

A complete adapter drawn with Leaflet, its module wiring and the Content
Security Policy entries it needs (`etc/csp_whitelist.xml`: `script-src` and
`style-src` for the host of Leaflet's files, `img-src` and `connect-src` for
the tile host) are in
[`docs/examples/pickup-map-leaflet/`](./examples/pickup-map-leaflet/README.md).
It is an example to copy, not part of any package.

## Reference implementation

`HyperionDelivery` uses only this public API, like a third-party module
would:

- the two kit entries in
  [`app/code/Magentofullstackdev/HyperionDelivery/etc/frontend/di.xml`](../app/code/Magentofullstackdev/HyperionDelivery/etc/frontend/di.xml)
  (`match` carrier `/(?!instore$).*/`, slot `after-methods`);
- the options providers
  [`Model/Checkout/DateOptions.php`](../app/code/Magentofullstackdev/HyperionDelivery/Model/Checkout/DateOptions.php)
  and [`Model/Checkout/NoteOptions.php`](../app/code/Magentofullstackdev/HyperionDelivery/Model/Checkout/NoteOptions.php)
  (each withdraws its entry with `SkipExtensionException` when its setting is
  off) and the value providers `DateValue.php` and `NoteValue.php` next to
  them;
- the extension attributes in
  [`etc/extension_attributes.xml`](../app/code/Magentofullstackdev/HyperionDelivery/etc/extension_attributes.xml),
  the save plugin and the order copy in the global
  [`etc/di.xml`](../app/code/Magentofullstackdev/HyperionDelivery/etc/di.xml)
  and `etc/events.xml`.

`HyperionStorePickup` (the reserved `store-pickup` kit, slot
`replaces-address`) shows the same pattern with an address override.
Settings and behavior of both: [Delivery and in-store pickup](./delivery.md).

## PO boxes and address verification

PO box rules, address verification services and custom address validation
are built on this API: an element in the `replaces-address` or
`after-methods` slot reads the address, reports `hyperion-shipping:invalid`
with a translated message to hold the save, and a generic checkout extension
can block Place Order with `registerGate()`
([Checkout extensions](./extensions.md#checkout-extensions-and-slots)).
`HyperionSampleExtension` (`dev/modules/`) shows the pattern.

Saved addresses are estimated through `estimate-shipping-methods`
(guest-carts or carts/mine) with the full address and its
`customer_address_id`. `estimate-shipping-methods-by-address-id` is never
called, so an extension that plugs only
`ShippingMethodManagementInterface::estimateByAddressId()` is not reached by
the checkout: plug `estimateByExtendedAddress()` too.
