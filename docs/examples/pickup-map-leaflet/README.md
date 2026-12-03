# Pickup map adapter for Leaflet

An open reference implementation of the pickup map adapter interface
(`PickupMapAdapter` in `@magentofullstackdev/hyperion-checkout/extension-api`).
It draws the points of the `pickup-points` kit and of in-store pickup on a
[Leaflet](https://leafletjs.com/) map with the tiles of a provider you
choose.

It is an example to copy into a module of your own: it is not part of any
Hyperion package, no build output contains it, and nothing in Hyperion
imports it. A store without a registered map adapter shows the list of
points only.

## How the checkout uses an adapter

- The checkout prints one "Show map" button under the search. Before that
  button is pressed nothing is imported, fetched, preconnected or
  prefetched: no Leaflet, no tile, no font.
- The press imports the adapter module (it must be served from the store's
  own origin or from one of the static origins the checkout allows), calls
  its default export, a factory, and calls `mount(container, init)` in a box
  of fixed height (20rem). `init` carries the points that have coordinates,
  the store locale, the `options` of the adapter and `onSelect(id)`.
- `update(points)` follows every change of the points or of the chosen
  point, `destroy()` runs when the map is hidden or removed.
- A failed import, or a `mount()` that throws or does not settle within
  10 s, shows "The map could not be loaded." and leaves the list usable.
- The list stays the accessible way to choose a point. Unless an adapter
  declares `accessible: true`, its box is hidden from assistive technology
  and its controls are taken out of the tab order. This adapter does not
  declare it.

## Ship it in a module

1. Copy `adapter.js` to your module, for example
   `app/code/Vendor/PickupMap/view/frontend/web/js/leaflet-adapter.js`.
2. Give the adapter its options with a class implementing
   `Magentofullstackdev\HyperionCheckout\Api\MapAdapterOptionsInterface`.
   The options are printed into the checkout page: never put a server
   secret there.

   ```php
   <?php
   declare(strict_types=1);

   namespace Vendor\PickupMap\Model;

   use Magentofullstackdev\HyperionCheckout\Api\MapAdapterOptionsInterface;

   class LeafletOptions implements MapAdapterOptionsInterface
   {
       public function getOptions(): array
       {
           return [
               'scriptUrl' => 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
               'stylesheetUrl' => 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
               // Copy the hashes of the version you load from Leaflet's download page.
               'scriptIntegrity' => 'sha256-...',
               'stylesheetIntegrity' => 'sha256-...',
               'tileUrl' => 'https://tiles.example.com/{z}/{x}/{y}.png',
               'attribution' => '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
               'maxZoom' => 19,
           ];
       }
   }
   ```

3. Register the adapter in `MapAdapterPool`, in your module's
   `etc/frontend/di.xml`. The item name is the code you choose the adapter
   by (snake_case; `none` is reserved).

   ```xml
   <type name="Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool">
       <arguments>
           <argument name="adapters" xsi:type="array">
               <item name="vendor_leaflet" xsi:type="array">
                   <item name="label" xsi:type="string" translate="true">OpenStreetMap (Leaflet)</item>
                   <item name="module" xsi:type="string">Vendor_PickupMap::js/leaflet-adapter.js</item>
                   <item name="options" xsi:type="object">Vendor\PickupMap\Model\LeafletOptions</item>
               </item>
           </argument>
       </arguments>
   </type>
   ```

4. Choose it. For a carrier's `pickup-points` entry of
   `Model\Shipping\ExtensionPool`, add the option `map_adapter` with the code
   (`<item name="map_adapter" xsi:type="string">vendor_leaflet</item>`); the
   server resolves it into the kit's `map` option. For in-store pickup,
   select the adapter in the in-store pickup settings of the checkout.

5. Allow the hosts in the Content Security Policy with your module's
   `etc/csp_whitelist.xml`. List the host of Leaflet's files (none when you
   serve them from your own static files) and the host of the tiles:

   ```xml
   <?xml version="1.0"?>
   <csp_whitelist xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                  xsi:noNamespaceSchemaLocation="urn:magento:module:Magento_Csp:etc/csp_whitelist.xsd">
       <policies>
           <policy id="script-src">
               <values>
                   <value id="vendor-leaflet-script" type="host">https://unpkg.com</value>
               </values>
           </policy>
           <policy id="style-src">
               <values>
                   <value id="vendor-leaflet-style" type="host">https://unpkg.com</value>
               </values>
           </policy>
           <policy id="img-src">
               <values>
                   <value id="vendor-leaflet-tiles" type="host">https://tiles.example.com</value>
               </values>
           </policy>
           <policy id="connect-src">
               <values>
                   <value id="vendor-leaflet-tiles-connect" type="host">https://tiles.example.com</value>
               </values>
           </policy>
       </policies>
   </csp_whitelist>
   ```

   Leaflet draws raster tiles as images (`img-src`); `connect-src` covers
   providers and plugins that fetch tiles or styles. Leaflet's stylesheet
   points at its marker and layer images on the host it comes from: this
   adapter draws its points as vector circles and does not need them.

## Options

| Option | Required | Meaning |
|---|---|---|
| `scriptUrl` | yes | URL of `leaflet.js` |
| `stylesheetUrl` | yes | URL of `leaflet.css` |
| `scriptIntegrity`, `stylesheetIntegrity` | no | Subresource Integrity hashes; when set the files load with `crossorigin="anonymous"` |
| `tileUrl` | yes | the tile template of your provider, `{z}`, `{x}`, `{y}` (and `{s}` when it uses subdomains) |
| `attribution` | as your provider requires | HTML from your own configuration, printed by Leaflet as HTML |
| `maxZoom` | no | 19 by default |
| `color`, `selectedColor` | no | stroke and fill of the points, `#2563eb` and `#b91c1c` by default |

Point names come from a carrier's endpoint and are untrusted: the adapter
sets them as text only (the tooltip is a DOM node, never an HTML string).

## Tile provider

Every tile provider has a usage policy; read it before you go live. The
tile servers of the OpenStreetMap Foundation (`tile.openstreetmap.org`) are
run by volunteers for light use: their
[tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
asks for a valid attribution and forbids heavy use, and a busy store should
use a commercial provider or tiles of its own. Whatever the provider, show
the attribution it requires (the `attribution` option), and check whether it
needs an API key in the tile URL: such a key is visible in the page, so use
one the provider restricts to your domain.
