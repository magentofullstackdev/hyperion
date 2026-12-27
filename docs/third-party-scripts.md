# Third-party scripts

Where a script of another vendor (analytics, an advertising pixel, a chat
widget, a review badge) belongs in a Hyperion store, what Hyperion does for
it there, and what it costs when it comes in another way. The Google tag and
its settings are described in [Analytics and consent](./analytics.md).

## The short version

1. **A tag goes into a Google Tag Manager container** loaded by Hyperion
   (`hyperion/gtm/*`), or is the direct Google tag of Sales > Google API.
   That script is requested by the load policy, waits for the cookie consent,
   carries the nonce of the page and has its hosts in the policy.
2. **Hosts your tags talk to go into a small module** with a
   `csp_whitelist.xml` ([below](#allowing-the-hosts-of-your-tags)).
3. **Nothing is pasted** into Content > Design > Configuration > HTML Head >
   "Scripts and Style Sheets" or Footer > "Miscellaneous HTML". The admin
   and `npx hyperion doctor` warn when a script is found there.

## What reaches the page, and how

| Source | Printed | Load policy | Cookie consent | Checkout page |
|---|---|---|---|---|
| Google Tag Manager container (`hyperion/gtm/*`) | one script, requested by `<hyperion-gtag>` | `interaction` (default), `idle`, `immediate` | waits for Allow Cookies in the `basic` and `off` consent modes while Cookie Restriction Mode is on | loads; carries the page nonce |
| Direct Google tag (`google/gtag/*`) | the same element | the same | the same | loads; carries the page nonce |
| "Scripts and Style Sheets" (`design/head/includes`) | as typed, in `<head>` of every page | none: a script without `async` or `defer` blocks the first paint | none: it runs before the visitor is asked | an inline script is refused; an external one loads only from an allowed host |
| "Miscellaneous HTML" (`design/footer/absolute_footer`) | as typed, at the end of `<body>` of every page | none: it runs while the page loads | none | the same as above |
| CMS page, CMS block, PageBuilder HTML element | as typed, where the content is rendered | none | none | the same as above, where a block is placed there |
| A block of another module (`head.additional`, `before.body.end`) | as that module wrote it | that module's | that module's | by that module's own `csp_whitelist.xml`; a script that needs RequireJS never runs |

Two more facts:

- **htmx drops scripts from swapped content.** A `<script>` inside a
  fragment the page loads later (a listing page, the mini-cart, a CMS block
  swapped in) does not run. A script in CMS content runs only on a full page
  load.
- **The storefront policy is report-only by default, the checkout's is
  enforced.** Magento ships `csp/mode/storefront/report_only` = 1 and, for
  the checkout page (`storefront_checkout_index_index`), report-only off
  with inline scripts not allowed. A snippet that works on the home page can
  therefore be refused on the checkout page, where a conversion pixel is
  usually wanted.

## What Hyperion does for the container

- **When it loads.** The load policy (`hyperion/gtm/load_policy`): by default
  at the first sign of a visitor using the page, or after the page has been
  idle. Nothing of the container is requested while the page renders, so the
  tags do not compete with the first paint
  ([Loading](./analytics.md#loading)).
- **Consent.** With Cookie Restriction Mode on and the consent mode `basic`
  (default), nothing is requested from Google before Allow Cookies, and the
  Consent Mode v2 signals are pushed for the tags of the container
  ([Consent Mode v2](./analytics.md#consent-mode-v2)).
- **The policy.** The Google hosts are in `HyperionCore/etc/csp_whitelist.xml`;
  a custom script origin is added from the configuration.
- **The nonce.** The script element of the container (and of the direct
  Google tag) carries the nonce of the page when the page has one, as the
  checkout page does. Tag Manager gives the nonce of its own script to the
  scripts its tags add, so those are not refused for a missing nonce.

What stays yours, inside the container:

- **The hosts of your tags** (another vendor's pixel, its image and request
  hosts): the module below.
- **Custom JavaScript variables.** Tag Manager evaluates them with `eval`,
  which the checkout page does not allow: there they are `undefined`. Use a
  template of the Community Template Gallery or a custom template.
- **Custom HTML tags.** Their inline code depends on the nonce Tag Manager
  hands on. A tag that writes further inline scripts of its own, or inline
  event handler attributes, is still refused on the checkout page. Check
  every Custom HTML tag on the checkout page with the browser console open
  before publishing the container.
- **Firing a tag on the checkout page at all.** A tag that reads form fields
  or records the session has no place on a page where a card number is
  typed. Fire the purchase tags on the `purchase` event, which the success
  page sends.

## Allowing the hosts of your tags

Hosts are declared by a module, because the checkout page honors only what
modules declare. Three files, no PHP class:

`app/code/Acme/TagHosts/registration.php`

```php
<?php
declare(strict_types=1);

use Magento\Framework\Component\ComponentRegistrar;

ComponentRegistrar::register(ComponentRegistrar::MODULE, 'Acme_TagHosts', __DIR__);
```

`app/code/Acme/TagHosts/etc/module.xml`

```xml
<?xml version="1.0"?>
<config xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="urn:magento:framework:Module/etc/module.xsd">
    <module name="Acme_TagHosts">
        <sequence>
            <module name="Magento_Csp"/>
        </sequence>
    </module>
</config>
```

`app/code/Acme/TagHosts/etc/csp_whitelist.xml`

```xml
<?xml version="1.0"?>
<csp_whitelist xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="urn:magento:module:Magento_Csp:etc/csp_whitelist.xsd">
    <policies>
        <policy id="script-src">
            <values>
                <value id="acme_pixel_script" type="host">connect.pixel.example</value>
            </values>
        </policy>
        <policy id="img-src">
            <values>
                <value id="acme_pixel_image" type="host">www.pixel.example</value>
            </values>
        </policy>
        <policy id="connect-src">
            <values>
                <value id="acme_pixel_request" type="host">*.pixel.example</value>
            </values>
        </policy>
    </policies>
</csp_whitelist>
```

Then `bin/magento module:enable Acme_TagHosts && bin/magento setup:upgrade`
and a cache flush. Which hosts a vendor needs is in that vendor's own
Content Security Policy page; add `frame-src` for a tag that opens a frame.
The value ids are free names, unique per policy.

To see what a tag is refused before the storefront policy is enforced, open
the pages with the browser console: a report-only policy logs each violation
there without blocking it. `csp/mode/storefront/report_only` = 0 enforces
the policy on every storefront page; the Hyperion storefront itself runs
under the enforced policy.

## Why not the design configuration fields

"Scripts and Style Sheets" and "Miscellaneous HTML" print what is typed into
every page of the store view, the cached ones included:

- no cookie consent: the script runs before the visitor answered the notice,
  whatever Cookie Restriction Mode says;
- no load policy: a script in `<head>` without `async` or `defer` holds the
  first paint of every page until it is downloaded and run;
- no nonce: on the checkout page an inline script is refused, so the snippet
  silently does nothing exactly where the order is placed;
- no record: nothing lists what was pasted, by whom, for which store view.

A style sheet link, a verification `<meta>` tag or a `<link rel="preconnect">`
in "Scripts and Style Sheets" is fine: the warnings look for `<script` only.

**The warnings.** While one of the two fields holds a `<script` for a store
view, the admin shows a system message that names the field and the store
views (every store view is judged, whatever its theme; the message is shown
to roles that may edit the Hyperion Theme configuration), and
`npx hyperion doctor` reports the check `design-scripts` as a warning
([Checking an install](./child-themes.md#checking-an-install)). Neither
prints the content of the field, and neither changes it.

## A script that is not a tag

A widget that must render something (chat, reviews) and is not a tag of a
container is shipped by a module: a block that prints the vendor's element,
a script loaded as an ES module or with `async`, the hosts in that module's
`csp_whitelist.xml`, and a listener of `hyperion:cookie-consent` (or a read
of the cookie `user_allowed_save_cookie`) when the script sets cookies
([The cookie notice](./analytics.md#the-cookie-notice)). Inside the checkout
a payment or shipping element loads its SDK with `context.loadScript()`
([Extending Hyperion](./extensions.md#content-security-policy)).
