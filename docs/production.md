# Production checklist

What to set before a store on Hyperion opens, why it matters here, and how
to check it. [Install](./install.md) comes first: this page starts from a
store that runs the theme. Every command runs from the Magento root unless
the text names another host; `shop.example.com` and the addresses are
placeholders.

`hyperion doctor` checks part of this list and changes nothing:

```bash
npx -p @magentofullstackdev/hyperion-theme hyperion doctor
```

It needs Node and PHP on the same machine and a Magento that boots; without
PHP the checks that need the configuration answer `skipped`. It reads the
configuration of the default scope, so a website or store view with its own
value is not covered. The table names the check of each item, "none" where
doctor looks at nothing. The rest of its checks are in
[Checking an install](./child-themes.md#checking-an-install); two of them
belong to a launch as well: `multishipping` (a core checkout without Hyperion
pages) and `design-scripts` (scripts pasted into the design configuration).

| Item | Doctor check | Section |
|---|---|---|
| Production mode | none | [Production mode](#production-mode) |
| Static content for every theme and locale | `static-deployed` | [Static content](#static-content) |
| JS and CSS minification | `minify` | [Minification](#minification) |
| HTML minification | none | [Minification](#minification) |
| Child theme build | `child-build`, `version-drift`, `stale-overrides` | [Minification](#minification) |
| Lit checkout on | `checkout-flag` | [The checkout](#the-checkout) |
| Product images resized and converted | `image-companions` | [Product images](#product-images) |
| Cron and queue consumers | `consumers` | [Cron and queue consumers](#cron-and-queue-consumers) |
| Session store concurrency | `session-concurrency` | [Session store](#session-store) |
| Varnish as the page cache, purges | `caching-application`, `http-cache-hosts` | [Varnish](#varnish) |
| VCL backend and ACLs | none | [Varnish](#varnish) |
| VCL revision | `vcl-version` | [Varnish](#varnish) |
| `PURGE` refused at the edge | none | [The nginx edge](#the-nginx-edge) |
| Proxy buffers, HTTP/2, compression | none | [The nginx edge](#the-nginx-edge) |
| Trusted proxies | `trusted-proxies` | [Trusted proxies](#trusted-proxies) |
| `robots.txt` and crawler limits | none | [Crawlers](#crawlers) |
| Store name or logo | none | [Store name or logo](#store-name-or-logo) |
| Mail transport | none | [Mail](#mail) |
| Warm cache | none | [Cache warm-up](#cache-warm-up) |
| Deploy order | none | [Deploy order and open pages](#deploy-order-and-open-pages) |
| Monitoring | none | [What to monitor](#what-to-monitor) |

## Production mode

```bash
bin/magento deploy:mode:set production
```

The command also compiles and deploys the static content. A pipeline that
does this itself passes `--skip-compilation` and runs `setup:di:compile` and
`setup:static-content:deploy` as its own steps. The build output of the theme
and of the checkout is committed, so a deploy only publishes files: no Node
is needed on the server.

Why: in developer mode Magento marks its answers for debugging, and the VCL
then delivers the cache verdict and Hyperion's internal headers to every
visitor.

Check: `bin/magento deploy:mode:show` names `production`. Doctor has no
check for the mode; `static-deployed` only takes it into account.

## Static content

```bash
bin/magento setup:static-content:deploy -f
```

Without options this deploys every theme. With `--theme` only the named
themes and their parents are deployed, so a pipeline that uses it names the
Hyperion theme, every child theme a store view uses and the admin theme:

```bash
bin/magento setup:static-content:deploy -f \
    --theme Magentofullstackdev/hyperion --theme Vendor/Child \
    --theme Magento/backend en_US it_IT
```

Mage-OS sets an admin theme of its own by default: name
`MageOS/m137-admin-theme` there instead of `Magento/backend`, which is its
parent. The locales at the end apply to every named theme, so list those of
the store views and those of the admin users. Without the admin theme the
admin has no styles and no scripts.

Why: in production mode a missing file is by default not published on
request, and a locale that was forgotten is a store view without styles and scripts.

Check: `pub/static/frontend/<Vendor>/<theme>/` holds one directory per locale
in use. `static-deployed` compares the entry script, its stylesheets and htmx
with the parent's manifest in every locale directory it finds, for the
parent and the child themes, and is an error in production mode when no
locale is deployed at all. It does not know which locales your store views
use: a locale that was never deployed next to one that was is not reported.

## Minification

**JS and CSS minification are supported** (`dev/js/minify_files`,
`dev/css/minify_files`). The theme and checkout bundles are already minified
by Vite and import each other by file name, so Magento must neither rewrite
nor rename them. `HyperionCore` ships two exclude defaults:

- `dev/js/minify_exclude/hyperion_build` =
  `/assets/[^/]+[.-][A-Za-z0-9_-]{8}\.js$`
- `dev/css/minify_exclude/hyperion_build` =
  `/assets/[^/]+[.-][A-Za-z0-9_-]{8}\.css$`

They match every hashed file directly under an `assets/` directory
(`name.<hash>.js`, `name-<hash>.js` and the `.css` twins: the theme's and the
checkout's output). Everything else is minified by Magento as usual,
including the email stylesheets (`css/email.css`, `css/email-inline.css`) and
the mega menu admin files. The two values are configuration defaults, not
admin fields: `bin/magento config:set` refuses the path, an override goes
through `app/etc/env.php` / `config.php` or an environment variable. Redeploy
the static content after switching minification on or off.

Check: `minify` is an error when minification is on and no exclude pattern
names `/assets/`.

**HTML minification is supported** (`dev/template/minify_html`). Magento's
template minifier joins a template into one line, so no Hyperion template
carries a PHP heredoc or nowdoc block: the inline scripts are built from
single-line strings and print the same JavaScript with the option on or off.
A child theme or a module that adds templates must follow the same rule, and
must not put `//` inside a PHP string of a template (an XPath such as
`'.//a'`, a protocol-relative URL): the minifier takes it for a line comment
and cuts the line, so the template no longer parses (write `descendant::a`
instead). Redeploy the static content and flush the cache after switching it
(the minified templates live under `var/view_preprocessed`). Doctor does not
look at this setting: open one page of every type after the switch.

**Child themes.** A theme scaffolded with this release is covered by the same
excludes; one scaffolded before `0.9.0-beta.5` may need three lines in its
`vite.config.js`, see [Child themes](./child-themes.md#minification). The
entry files of a child theme are still processed by Magento's minifier, so
check the storefront once after the first production deploy. Run
`npm run build` before the deploy: `child-build` warns when the build is
missing or older than the sources, `version-drift` when the npm packages are
not of the installed Hyperion version, `stale-overrides` when a parent
template changed under a recorded override.

## The checkout

```bash
bin/magento config:set hyperion_checkout/general/enabled 1
```

Why: the flag defaults to 0, and then `/checkout` renders the stock Knockout
checkout, which depends on RequireJS and does not work on Hyperion.

Check: `bin/magento config:show hyperion_checkout/general/enabled` prints 1,
and an order goes through as a guest and as a logged-in customer with every
payment method you offer. `checkout-flag` reads the flag in the default scope
only and places no order. Details: [Checkout](./checkout.md).

## Product images

```bash
bin/magento catalog:images:resize
bin/magento hyperion:image:convert --paths=catalog/product/cache
```

The first command writes every size of the theme's `etc/view.xml`, the second
the WebP companions (and AVIF when enabled) of those files in one synchronous
pass. In the default `queue` mode the second is optional: the resize also
queues the files for the `hyperion.image.convert` consumer.

Why: a size that does not exist is resized during the render of the first
page that needs it, a few hundred milliseconds for each gallery size. An
image without a companion is served as JPEG or PNG until the consumer has run.
Do this before you warm the cache: a finished conversion invalidates the
cached pages of the products it converted.

Check: `image-companions` takes up to 50 files from
`pub/media/catalog/product/cache/` and warns when fewer than half have a
`.webp` next to them. It looks at no AVIF file, no category image and no
CMS image, and it cannot tell that a size was never written. Details:
[Install](./install.md#3b-warm-the-product-image-cache-optional) and
[Configuration](./configuration.md#images-hyperion_image).

## Cron and queue consumers

```bash
bin/magento cron:install
```

Magento's job `consumers_runner` (cron group `consumers`, every minute)
starts the queue consumers with `queue:consumers:start`, by default only when
their queue holds messages. Two of them matter for the images of Hyperion:

| Consumer | Works on | Queue connection |
|---|---|---|
| `hyperion.image.convert` | WebP / AVIF files, then the cache tags of the converted products | always the database (`db`), also with a message broker in `env.php` |
| `media.storage.catalog.image.resize` | the sizes queued by `catalog:images:resize --async` | the default connection of the install |

`hyperion.image.convert` exits after 5 seconds without a message, and the
next cron run starts it again when there is work. It cleans the cache tags at
the end of a run, so a product page shows the new formats after the consumer
has finished, not image by image.

In `app/etc/env.php` two keys of `cron_consumers_runner` can keep the
consumer from starting: `cron_run` set to `false` (cron starts none, a
process manager must), and a `consumers` list that does not name it (an empty
list allows all). On a store without cron set
`hyperion_image/general/conversion_mode` to `sync`.

Check that the job runs:

```sql
SELECT status, COUNT(*), MAX(executed_at) FROM cron_schedule
WHERE job_code = 'consumers_runner' GROUP BY status;
```

A `success` row from the last minutes is what you want. `consumers` warns
when the `consumers` list leaves `hyperion.image.convert` out and when 10,000
or more of its messages wait. It does not read `cron_run`, does not see
whether cron runs, and does not look at the resize consumer.

## Session store

The storefront header sends at most one session-bound request per page
(`hyperion/header/state`, only for a visitor who has a session). That is
within the stock Redis session `max_concurrency` of 6, but the admin exceeds
it on grid-heavy pages. On the test installs `max_concurrency` was raised to
24:

```bash
bin/magento setup:config:set --session-save-redis-max-concurrency=24
```

Sessions saved as `valkey` (Magento 2.4.9, Mage-OS) have an option of their
own: `--session-save-valkey-max-concurrency=24`.

Why: requests of one session wait for each other on the session lock, and
above the limit a request fails instead of waiting.

Check: `grep max_concurrency app/etc/env.php` prints the value.
`session-concurrency` warns under 12 for a session store named `redis` or
`valkey`; any other store passes unchecked.

## Varnish

Follow [Varnish and caching](./varnish.md#the-vcl) for the file itself. Before
the launch:

- **Backend**: `backend default` names the web server that runs Magento, and
  `/health_check.php` answers 200 there. `varnishadm backend.list` shows it
  healthy.
- **Purge ACL**: only the hosts that run PHP, one address per line, never a
  range and never the proxy in front of Varnish.
- **Debug ACL**: empty when the TLS terminator runs on the Varnish host.
  Otherwise every visitor arrives from the loopback address the shipped ACL
  lists and can ask for the cache verdict.
- **Header limits**: a menu with more than about 500 tags needs a larger
  `http_resp_hdr_len` ([Header size](./varnish.md#the-two-menu-fragments)).
- **Magento side**: `system/full_page_cache/caching_application` is 2 and
  `http_cache_hosts` names Varnish.

Why: the menus are ESI fragments only behind this VCL, and without
`http_cache_hosts` a product save leaves the old page in Varnish.

Check, from the host that runs Magento:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X PURGE \
    -H 'X-Magento-Tags-Pattern: launch_check_matches_nothing' http://<varnish host>:<port>/
```

200 means Magento may purge; 405 means its address is not in the purge ACL.
The pattern matches no tag, so nothing is removed. From outside, on a store in
production mode, this prints nothing:

```bash
curl -s -o /dev/null -D - -H 'X-Magento-Debug: 1' https://shop.example.com/ \
    | grep -i x-magento-cache-debug
```

`caching-application` and `http-cache-hosts` read the two Magento settings and
never talk to Varnish. `vcl-version` compares the line
`# hyperion-vcl-version:` of the file you pass with the shipped one
(`hyperion doctor --vcl /etc/varnish/default.vcl`) and is skipped without
`--vcl`; it does not read your backend or your ACLs. How to read the cache
verdict of a page: [What to check](./varnish.md#what-to-check).

Behind a CDN or on Fastly, read
[A CDN in front of Varnish](./varnish.md#a-cdn-in-front-of-varnish) and
[Fastly](./varnish.md#fastly).

## The nginx edge

`HyperionCore/etc/nginx/hyperion-edge.conf.sample` is a complete
configuration with the rules below; its header lists the lines to adapt.
Doctor checks none of them. `nginx -T` prints the configuration in effect.

**`PURGE` is refused** in every location that proxies to Varnish:

```nginx
if ($request_method = PURGE) { return 405; }
```

Without it a proxy on a host of the purge ACL relays the method with an
address the ACL accepts. The VCL refuses a relayed `PURGE` too, so read the
body of the answer to see which of the two spoke:

```bash
curl -s -X PURGE https://shop.example.com/
```

A page with "405 Not Allowed" comes from nginx. "Method not allowed" comes
from Varnish: the rule is missing at the edge.

**Response buffers** in every location that proxies to Varnish, or in the
server block around them:

```nginx
proxy_buffer_size 32k;
proxy_buffers 8 32k;
proxy_busy_buffers_size 64k;
```

These values are enough for core's headers; the sample sets larger ones
(`128k`, `4 256k` and `256k`), which leave room for more. Magento sends large response headers (a content security policy of about
4 KB plus cookies). With nginx's default a failed login or an admin page
answers 502 ("upstream sent too big header"). Check: sign in with a wrong
password. The page shows the error message, not a 502.

**HTTP/2** is on in the sample's TLS server (`http2 on`). The storefront loads
its components as separate small files, which HTTP/2 sends over one
connection. Check:

```bash
curl -sI --http2 -o /dev/null -w '%{http_version}\n' https://shop.example.com/
```

prints 2. The sample does not configure HTTP/3.

**Compression** happens behind the edge: the sample's backend server
compresses with gzip, and the VCL compresses `text` answers and scripts that
arrive uncompressed. The sample's TLS server has no `gzip` lines and nothing in
it sets up Brotli. Check:

```bash
curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' https://shop.example.com/ \
    | grep -i content-encoding
```

prints `content-encoding: gzip`. Repeat it with the address of a script under
`/static/`.

## Trusted proxies

```bash
bin/magento config:set hyperion/security/trusted_proxies <varnish ip>,<proxy ip>
```

Why: behind Varnish PHP sees the address of the proxy. The rate limiter needs
this list to tell shoppers apart; without it, it guesses the topology, and in
a setup it does not recognize many shoppers share one budget and get HTTP 429.

Check with the address PHP sees (Varnish) and the header a shopper's request
arrives with:

```bash
bin/magento hyperion:shield:whoami --peer=10.0.0.5 --xff="198.51.100.7, 10.0.0.4"
```

With `10.0.0.4,10.0.0.5` in the list, "Client key" is `198.51.100.7`.
`trusted-proxies` only sees that the list is not empty, not that the
addresses are right. A private proxy missing from a list that is set is
logged as a warning in `var/log/system.log` ("Hyperion client address: the
peer ..."), at most once in ten minutes. The rules are in
[Varnish](./varnish.md#what-to-check), the limits in
[Configuration](./configuration.md#hyperion-theme-hyperion) (Anti-Abuse
Shield).

## Crawlers

Set the `robots.txt` rules for the listing parameters, the session areas and
the `/hyperion/` routes, and an nginx limit for crawlers that announce
themselves: [Crawlers](./varnish.md#crawlers) has both.

Why: every sort order and filter combination is a URL of its own, so a crawler
that walks them all misses the cache on each request.

Check: `curl -s https://shop.example.com/robots.txt` prints your rules (a
`robots.txt` file in `pub/` wins over the one of the admin).

Neither stops a flood of single requests from many addresses. The recipe for
that case is in
[Deep filtered URLs without a cookie](./varnish.md#deep-filtered-urls-without-a-cookie).
Read it before you need it.

## Store name or logo

```bash
bin/magento config:set general/store_information/name "Your Store"
```

Why: the header and footer wordmark print Stores > Configuration > General >
Store Information > Store Name, then the store group name, the website name,
the host. Without a store name a new install shows a group name such as "Main
Website Store". A logo uploaded in Content > Design > Configuration > Header
replaces the wordmark in the header.

Check: look at the header and the footer of every store view.

## Mail

Every supported platform uses Symfony Mailer, which rejects the
`sendmail_path` helper scripts that local stacks (MailHog, Mailpit) often
configure ("Unsupported sendmail command flags"). Configure an SMTP transport
instead:

```bash
bin/magento config:set system/smtp/transport smtp
bin/magento config:set system/smtp/host mail.example.com
bin/magento config:set system/smtp/port 587
```

This is a platform behavior, not a Hyperion one, but order emails are the
first place where it shows. Check: request a password reset and place a test
order, and read both messages in a real mailbox.

## Cache warm-up

After a flush, a ban or a deploy every page is a miss. A miss is rendered by
PHP with the database and, on listings, the search engine, and a product
image size that does not exist yet is resized during that render. A hit
reaches none of them. Many visitors on an empty cache are therefore the
heaviest load the store sees.

What there is to fill:

- **The two menu fragments** (desktop and phone,
  [The two menu fragments](./varnish.md#the-two-menu-fragments)). Every page
  includes both, and they expire after an hour on their own. The first page
  requested in a store view fetches them.
- **One copy per variation.** The `X-Magento-Vary` cookie is part of the cache
  key: currency, customer group and login state each have their own copy of
  every page and of the menus. A request without cookies fills the copy of a
  guest with the default settings, the one most first visitors get. The others
  fill with their first visitor.
- **One copy per URL.** Filters and sort orders are URLs of their own. Leave
  them out.

Order: the images first ([Product images](#product-images)), then the home
page of every store view, the top level categories, and the category, product
and CMS pages your access log shows most. A sitemap is a good list (a large
store has a sitemap index: run this on each file it names):

```bash
curl -s https://shop.example.com/sitemap.xml | grep -oP '<loc>\K[^<]+' \
    | xargs -P 2 -n 1 curl -s -o /dev/null -w '%{http_code} %{url_effective}\n'
```

Request the public HTTPS address, not Varnish directly: the host and the
forwarded protocol are part of the cache key. Send `GET` requests, and keep the
number of parallel requests well below the number of PHP workers. Every line
should start with 200. The second request of a page is then a `HIT`
([What to check](./varnish.md#what-to-check)).

## Deploy order and open pages

In maintenance mode: deploy the code, empty `generated/`, then run
`setup:upgrade`, `setup:di:compile` and `setup:static-content:deploy` in that
order. Flush the caches, leave maintenance mode and ban Varnish, so no cached
page names the assets of the previous build. Warm the cache last. The commands
are in [The usual steps](./upgrading.md#the-usual-steps). Between the emptied
`generated/` and the end of the static content deploy the store cannot render
a page in production mode: a pipeline that builds the release in a directory
of its own and then switches to it avoids that gap.

A visitor whose page was loaded before the deploy may still ask for a script
of the previous build. The theme then reloads that page once, never over a
form field the visitor has edited
([Pages open during a deploy](./upgrading.md#pages-open-during-a-deploy)).
What a release asks for beyond these steps is in [Upgrading](./upgrading.md),
for the first stable release in [0.9 to 1.0](./upgrading.md#09-to-10).

Check: open the home page after the deploy with the browser's network panel.
No file under `/static/` answers 404.

## What to monitor

**The Varnish cache.** On the Varnish host:

```bash
varnishstat -1 -f MAIN.cache_hit -f MAIN.cache_miss \
    -f MAIN.cache_hitpass -f MAIN.cache_hitmiss -f MAIN.s_pass
```

| Counter | Meaning with the shipped VCL |
|---|---|
| `MAIN.cache_hit` | answered from the cache |
| `MAIN.cache_miss` | fetched from Magento |
| `MAIN.cache_hitmiss` | the URL carried the 120 s marker of an uncacheable answer (an error, a redirect, a private answer) and was fetched again |
| `MAIN.cache_hitpass` | stays at 0: the VCL never creates such an object |
| `MAIN.s_pass` | passed by rule: cart, checkout and account pages, private fragments, every `POST`, `/static/` and `/media/` |

The counters run since the start of Varnish: compare two readings, not the
totals. Misses that rise without a deploy or a flush point to a crawler, a
flood or a purge that runs too often. A rising `cache_hitmiss` points to
pages that should be cacheable and are not, or to a client that repeats
refused URLs.

**Backend health.** `varnishadm backend.list` shows the result of the health
probe. While the backend is sick Varnish serves expired copies for up to three
days, so the storefront can look fine while the cart fails. Alert on this, not
on the home page.

**Refused requests.** Count the status codes at the edge. For the combined log
format:

```bash
awk '{ n[$9]++ } END { for (s in n) print s, n[s] }' /var/log/nginx/access.log | sort
```

- **429** comes from Hyperion's rate limiter or from a limit of your nginx.
  Many from one address is the limiter at work. Many from many ordinary
  visitors means that the trusted proxies are wrong or a limit is too low. The
  rate limiter writes no log line for a refusal, so the access log is the
  place to count.
- **400** on listing URLs is the filter limit
  (`hyperion/catalog/max_active_filters`). Each refusal is also a line
  "Hyperion filter guard: ... refused" in `var/log/system.log`.
- **502** at the edge means the proxy buffers
  ([The nginx edge](#the-nginx-edge)), **503** a sick backend with no copy to
  serve.

**The image queue.** The messages of `hyperion.image.convert` are always in the
database (add your table prefix):

```sql
SELECT s.status, COUNT(*) FROM queue_message_status s
JOIN queue_message m ON m.id = s.message_id
WHERE m.topic_name = 'hyperion.image.convert' GROUP BY s.status;
```

2 is new, 3 in progress, 5 waiting for a retry, 6 failed. The sum of 2, 3 and
5 is what `consumers` of `hyperion doctor` counts. It rises after an import
or a resize and should fall with every cron run; a number that only grows
means cron or the consumer does not run. Drain it by hand with
`bin/magento queue:consumers:start hyperion.image.convert`.

**Logs.** Hyperion has no log file of its own. It writes through Magento's
logger: entries that carry an exception go to `var/log/exception.log`, all
others from the level `info` up to `var/log/system.log`. Most messages start
with "Hyperion":

```bash
grep -h 'Hyperion' var/log/system.log var/log/exception.log | tail -n 50
```

When something looks wrong, start with
[Troubleshooting](./troubleshooting.md), the [FAQ](./faq.md) and
[Known limitations](./known-limitations.md).
