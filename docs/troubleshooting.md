# Troubleshooting

This page starts from what you see on a store and leads to the cause. It is
written for a developer with shell access to the Magento host. What to set up
before opening a store is in [Production](./production.md), general questions
are in the [FAQ](./faq.md), and what Hyperion does not do is in
[Known limitations](./known-limitations.md).

## How to use this page

1. Run the doctor from the Magento root. It changes nothing, and every
   finding comes with its remedy:

   ```bash
   npx -p @magentofullstackdev/hyperion-theme hyperion doctor
   ```

2. Look for the symptom in the [index](#index) and run the check of that
   entry before you apply its fix.
3. Read the logs: `var/log/exception.log` and `var/log/system.log`, the
   files under `var/report/`, and the logs of the web server and of php-fpm.

The doctor needs Node 22 or later, and PHP on the same machine for the checks
that read the configuration (without it they answer `skipped`). It covers:

- the theme, its built files and their deployment, and the minification
  excludes;
- the page cache application, `http_cache_hosts`, the trusted proxies and,
  with `--vcl <file>`, the revision of your VCL;
- the checkout flag, shipping to multiple addresses, the image queue and the
  WebP files, the session concurrency, and scripts pasted into the design
  configuration;
- the child themes of the install.

It reads files and the configuration of the default scope. It sends no
request to the store, reads no log and does not look into a running Varnish,
nginx or php-fpm, so a clean report does not exclude the entries about those.
Every check is listed under
[Checking an install](./child-themes.md#checking-an-install).

In the commands below `shop.example.com` is your store, `<backend>` the host
and port of the web server behind Varnish, and `<varnish>` the host and port
of Varnish.

## Index

| Symptom | Entry |
|---|---|
| A page has no styles, or all of them | [A page without styles](#a-page-without-styles) |
| `/checkout` shows Magento's stock markup, or nothing | [The checkout is the stock one or stays empty](#the-checkout-is-the-stock-one-or-stays-empty) |
| An active payment method is not in the checkout | [A payment method is not shown](#a-payment-method-is-not-shown) |
| Every page answers 500 after an update | [HTTP 500 after an update](#http-500-after-an-update) |
| `setup:static-content:deploy` stops on a file it cannot copy | [The static content deploy fails](#the-static-content-deploy-fails) |
| A signed-in customer sees an empty cart or a guest header | [Customers see a guest page](#customers-see-a-guest-page) |
| 502 after a failed login, or in the admin | [HTTP 502 after a login or in the admin](#http-502-after-a-login-or-in-the-admin) |
| Every page answers 503 | [HTTP 503 on every page](#http-503-on-every-page) |
| Single requests of one session fail, often in the admin | [Requests of one session fail](#requests-of-one-session-fail) |
| A form is refused by reCAPTCHA | [reCAPTCHA refuses a form](#recaptcha-refuses-a-form) |
| Product images answer 404, or stay JPEG | [Product images are missing or stay JPEG](#product-images-are-missing-or-stay-jpeg) |
| No email arrives | [No email leaves the store](#no-email-leaves-the-store) |
| The admin asks for a second factor or a passkey | [The admin asks for a second factor](#the-admin-asks-for-a-second-factor) |
| `require is not defined`, `$ is not defined` | [A script needs RequireJS or jQuery](#a-script-needs-requirejs-or-jquery) |
| "Not registered handle ..." in an admin grid | [An admin grid lost its data source](#an-admin-grid-lost-its-data-source) |
| A change does not show on the storefront | [A change does not show](#a-change-does-not-show) |
| Visitors get HTTP 429 or 400 on listings and search | [HTTP 429 or 400 on listings and search](#http-429-or-400-on-listings-and-search) |
| Composer refuses to install or update | [Composer fails](#composer-fails) |
| "This payment method could not be loaded.", scripts that answer 404 | [Scripts are missing after a deploy](#scripts-are-missing-after-a-deploy) |

## Pages and checkout

### A page without styles

**Symptom.** The page has its content but no layout: unstyled links, lists
and forms.

**Cause.** One of two, told apart by how many pages are affected:

- *One page, usually of a feature you just enabled or a module you just
  installed.* The theme has no parent theme. A template of core or of a
  module that Hyperion does not override renders as its author wrote it, and
  no stylesheet of Luma is there to style it.
- *Every page.* The stylesheet the page names is not deployed, or the page
  is older than the deploy. The file names carry a hash that changes with
  every release: a page kept by a cache still asks for the old name.

**Check.** Read the name of the stylesheet from the page and ask for it:

```bash
curl -s https://shop.example.com/ | grep -o 'https[^"]*/assets/entry[^"]*\.css' | sort -u
curl -sI <the address it printed> | head -1
```

The second command prints a 200. When it does, the stylesheet is there and
the template is the cause. When it prints a 404, compare the name with the
one of the installed theme:

```bash
grep -o 'assets/entry[^"]*\.css' vendor/magentofullstackdev/theme-hyperion/web/manifest.json
```

The same name means that the file is not deployed. Another name means that
the page is an old copy from a cache. The doctor reports a missing deployment
as `static-deployed` and an incomplete package as `manifest`.

**Fix.**

- Not deployed: `bin/magento setup:static-content:deploy -f`, then
  `bin/magento cache:flush`.
- An old page: `bin/magento cache:flush`. When the old name stays, Varnish
  was not purged: see [A change does not show](#a-change-does-not-show).
- One template: look for the page in
  [Features without a Hyperion page](./known-limitations.md#features-without-a-hyperion-page).
  A template of a third-party module is styled in a child theme
  ([Child themes](./child-themes.md)). Open an issue when a core page is
  unstyled and not named there.

### The checkout is the stock one or stays empty

**Symptom.** `/checkout` shows Magento's own markup without a working form, or
a page that never gets past its loader.

**Cause.** The Hyperion checkout is off. `hyperion_checkout/general/enabled`
defaults to 0, and with 0 Magento renders its Knockout checkout, which needs
RequireJS and cannot run on this theme.

**Check.**

```bash
bin/magento config:show hyperion_checkout/general/enabled
bin/magento config:show --scope=stores --scope-code=<store view code> hyperion_checkout/general/enabled
```

`1` is on, `0` is off. An empty line means that nothing is set in that scope:
the default scope is then off, a store view follows its website and then the
default scope (`--scope=websites` with the website code asks for the
website). The doctor (`checkout-flag`) reads the default scope only.

**Fix.**

```bash
bin/magento config:set hyperion_checkout/general/enabled 1
bin/magento cache:flush
```

When the flag is on and the page stays empty, open the browser console: a
script that answers 404 is the entry
[Scripts are missing after a deploy](#scripts-are-missing-after-a-deploy).
Details: [Checkout](./checkout.md#enabling-it).

### A payment method is not shown

**Symptom.** A payment method is enabled in the admin and the checkout does
not list it, or says "No payment method is available for this order. Please
contact us."

**Cause.** The checkout shows a method only when something renders it. A
gateway whose extension brings a form for Magento's stock checkout has no
renderer here until an adapter or a module registers one. A method can also
be left out by its own rules (country, currency, order total), as in any
Magento checkout.

**Check.**

```bash
bin/magento hyperion:checkout:payments --store=<store view code>
```

It lists the active methods of the store view with a status: `supported`,
`no renderer` (hidden from shoppers) or `not offered in checkout`. The admin
shows the hidden ones as a system message and under Stores > Configuration >
Hyperion Theme > Checkout > Payment methods > Hidden payment methods.

**Fix.** For `no renderer`, install the adapter of the provider when there is
one ([Payment adapters](./checkout.md#payment-adapters)) or register a
renderer ([Payment renderers](./extensions.md#payment-renderers)). For
`supported`, check the method's own country, currency and total settings
against the cart. What was verified with which gateway is in
[Payment methods](./checkout.md#payment-methods).

## Updates and deploys

### HTTP 500 after an update

**Symptom.** After a `composer update` every page answers 500.
`var/log/exception.log`, a file under `var/report/` or the php-fpm log names a
constructor: "Too few arguments to function ...::__construct()", "Argument #3
must be of type ...", or "Unknown named parameter".

**Cause.** Old code runs next to new code, in one of two places:

- *`generated/`.* While `generated/metadata/global.php` exists, Magento
  reads the constructor arguments from the compiled files, in developer mode
  too. A class with a new constructor then gets the arguments of the old one.
- *opcache.* php-fpm keeps the compiled classes in memory. With
  `opcache.validate_timestamps=0` it never looks at the files again. With
  timestamps on it compares only the date of a file, and the packages of a
  distribution can all carry one fixed date: every file of the Mage-OS
  packages is dated 2022-02-22, so after an update of the platform php-fpm
  sees no change and runs the previous release.

**Check.** Run the same code on the command line, which does not share the
opcache of php-fpm:

```bash
bin/magento list > /dev/null
stat -c '%y' vendor/mage-os/framework/registration.php
```

When the first command stops with a constructor error, the generated code is
old. When it works, both causes are still possible, because the command line
does not build the classes that only the storefront uses: the fix below covers
both. The second command shows the date on a Mage-OS install.

**Fix.** Put the store in maintenance mode, compile on an empty directory,
then restart php-fpm (the service name depends on your distribution). The
first line writes the file `maintenance:enable` writes, because `bin/magento`
may not start yet:

```bash
touch var/.maintenance.flag
rm -rf generated/code generated/metadata
bin/magento setup:upgrade
bin/magento setup:di:compile
bin/magento cache:flush
sudo systemctl restart php8.4-fpm
bin/magento maintenance:disable
```

`setup:upgrade` changes the database: have a backup before an update of the
platform. Between the `rm` and the end of the compile the store cannot serve a
page in production mode. The whole sequence of an update is in
[Upgrading](./upgrading.md#the-usual-steps).

### The static content deploy fails

**Symptom.** `bin/magento setup:static-content:deploy` stops with `The file
or directory "..." cannot be copied to "..."` and a path under `pub/static`,
although nothing seems to be at that path.

**Cause.** A symbolic link whose target is gone. In developer mode Magento
publishes static files as links to their sources. When an update, a move of
the install or a switch from `app/code` to Composer packages takes the
sources away, the links stay. Magento does not count such a link as an
existing file, and the copy then follows it to a directory that is not there.

**Check.**

```bash
find pub/static -xtype l | head
```

It prints the links that point to nothing; a clean directory prints nothing.

**Fix.** Delete those links only, then deploy again:

```bash
find pub/static -xtype l -delete
bin/magento setup:static-content:deploy -f
```

The first command leaves regular files and working links alone. Do not empty
`pub/static` on a live store: pages have no styles until the deploy ends.

### Scripts are missing after a deploy

**Symptom.** Right after a deploy the console of an open page shows a 404 for
a file under `assets/`, and a control does nothing. In the checkout the
payment section says "This payment method could not be loaded."

**Cause.** The page was loaded before the deploy and asks for a script the
new build no longer has.

**What the theme does by itself.** It reloads such a page once per address
and browser tab, but not while the browser is offline and not when the
visitor has edited a field: a message appears instead. In the checkout "Try
again" asks for the payment code once more and, when it does not come, opens
the page again; what the shopper typed is put back
([Drafts](./checkout.md#drafts-typed-data-kept-in-the-browser)).

**Check.** Open the page in a new private window. When the error is gone, only
the open pages were affected. When it is still there, a cache serves pages of
the previous build, or the deploy is incomplete: run the check of
[A page without styles](#a-page-without-styles).

**Fix.** Nothing for the open pages. For the others, flush the page cache
after the static content is deployed, never before
([Deploy order and open pages](./production.md#deploy-order-and-open-pages)). "This payment method
could not be loaded." that stays in a fresh window comes from the method: a
blocked script of the gateway, or the module of an extension. The browser
console names the entry
([Loading and failure behavior](./extensions.md#loading-and-failure-behavior)).

### Composer fails

**Symptom.** One of two messages:

- "The checksum verification of the file failed" on a
  `magentofullstackdev/*` archive;
- a `magentofullstackdev/*` package that is not found, or found but "does
  not match your minimum-stability".

**Cause.** The first is a difference between the checksum in `composer.lock`
or an archive in Composer's cache and the published archive. The second is a
project without the Hyperion repository, or a beta release: the theme requires
its modules at the exact beta version, and a stability flag on the theme alone
does not reach them.

**Check.**

```bash
composer config repositories.hyperion
composer config minimum-stability
```

The first prints the repository with `https://repo.hyperionfront.dev/`, the
second `beta` while you install a beta.

**Fix.** For the checksum:
[The checksum verification of the file failed](./upgrading.md#the-checksum-verification-of-the-file-failed).
For the stability: the four commands of
[Install, Composer](./install.md#1-composer). `prefer-stable` belongs to them:
without it `minimum-stability beta` lets every other package move to a beta
too. The way from 0.9 to 1.0 is in
[Upgrading, 0.9 to 1.0](./upgrading.md#09-to-10).

## Caches, proxies and sessions

### Customers see a guest page

**Symptom.** A signed-in customer sees an empty cart, "Sign In" in the header
or a page without their data. Guests see nothing wrong.

**Cause.** One of three:

- *A custom page or fragment that prints session data and may be cached.*
  When no block of a page is marked `cacheable="false"`, Magento treats the
  page as public: it clears the customer session before the blocks render,
  and the page cache stores the result for everybody.
- *A CDN or proxy rule that stores HTML.* Hyperion's pages leave Varnish with
  `no-store` because only Varnish may keep them. A rule that ignores the
  header serves one visitor's page to the next.
- *A blocked header request.* A cached page carries the guest header; the
  customer's name, the counters and the cart arrive with one request to
  `/hyperion/header/state`. When a firewall or a rule of the CDN blocks or
  stores it, the header stays that of a guest.

**Check.** For a custom page, ask Varnish twice from the Varnish host:

```bash
curl -sI -H 'X-Magento-Debug: 1' -H 'Host: shop.example.com' \
    -H 'X-Forwarded-Proto: https' http://127.0.0.1:6081/<path> | grep -i x-magento-cache-debug
```

A page with session data must say `UNCACHEABLE`, never `HIT` (who may ask is
explained in [What to check](./varnish.md#what-to-check)). For the CDN and
the header request, ask through the public address:

```bash
curl -s -o /dev/null -D - https://shop.example.com/ | grep -i '^cache-control'
curl -s -o /dev/null -D - https://shop.example.com/hyperion/header/state | grep -iE '^(HTTP|cache-control)'
```

The first prints `no-store, no-cache, must-revalidate, max-age=0`, the second
a 200 and `private, no-store`. A header of the CDN that reports a hit on
either address is the fault.

**Fix.** Mark the block that prints session data in the layout file of that
page:

```xml
<block class="Magento\Framework\View\Element\Template"
       name="acme.account.summary"
       template="Acme_Module::summary.phtml"
       cacheable="false"/>
```

One such block takes the whole page out of the page cache. Never put it in
`default.xml`: every page of the store would become uncacheable. On the CDN,
cache `/static/` and `/media/` and pass everything else. Then flush the page
cache and purge the CDN, because the wrong copies are still stored. Test every
page with session data as a guest and as a customer.

### A change does not show

**Symptom.** A saved product, block or setting, or an edited template, does
not appear on the storefront.

**Cause.** The old version comes from a layer in front of the change: the
block or layout cache, Varnish, the opcache, or an index that has not run.

**Check.** Find the layer:

```bash
bin/magento indexer:status                               # "Reindex required", or a growing backlog
bin/magento config:show system/full_page_cache/caching_application   # 2 = Varnish, else the built-in cache
grep -A6 http_cache_hosts app/etc/env.php                # where Magento sends its purges
```

With Varnish, send a purge from the Magento host that matches nothing:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X PURGE \
    -H 'X-Magento-Tags-Pattern: hyperion_no_such_tag' http://<varnish>/
```

`200` means that Varnish accepts purges from this host. `405` means that the
address of the host is not in the `purge` ACL of the VCL, or that a proxy
stands in between. Magento does not look at the status of the answer, so a
refused purge leaves nothing in its logs; only a Varnish that cannot be
reached does ("resulted in error message").

**Fix.**

- No `http_cache_hosts`:
  `bin/magento setup:config:set --http-cache-hosts=<varnish>`, then
  `bin/magento cache:flush`.
- `405`: add the Magento host to the `purge` ACL and reload the VCL. Never
  add the proxy in front of Varnish ([The VCL](./varnish.md#the-vcl)).
- A template or a layout file:
  `bin/magento cache:clean layout block_html full_page`. With
  `opcache.validate_timestamps=0` restart php-fpm as well, because templates
  are PHP files. With HTML minification on, deploy the
  static content again: the minified copies are written by the deploy.
- An index: `bin/magento indexer:reindex`, and check that cron runs.
- A page that stays wrong after `cache:flush`, typically an error page that
  was stored with HTTP 200 and no cache tags while the backend was down: ban
  everything once from the Varnish host.

  ```bash
  varnishadm ban 'req.url ~ .'
  ```

  This empties the page cache: until it fills again every page is rendered by
  PHP. Do it outside the busy hours of a large store.

What purges what is described under [Invalidation](./varnish.md#invalidation).

### HTTP 502 after a login or in the admin

**Symptom.** `502 Bad Gateway` after a failed sign-in or on admin pages, while
the rest of the store works.

**Cause.** The response headers do not fit the buffer of nginx. Magento sends
a long `Content-Security-Policy` header and several cookies; the default
buffer of a proxied location is one memory page, usually 4 KB.

**Check.** In the error log of the nginx that answered 502:

```bash
grep 'upstream sent too big header' /var/log/nginx/error.log
```

**Fix.** Raise the buffers in every location that proxies to Varnish, then
reload nginx:

```nginx
proxy_buffer_size 32k;
proxy_buffers 8 32k;
proxy_busy_buffers_size 64k;
```

When the 502 stays, use the larger values of the sample named below. When the
line comes from the server that talks to php-fpm, the directives are
`fastcgi_buffer_size` and `fastcgi_buffers`, as in Magento's
`nginx.conf.sample`. A complete configuration ships with HyperionCore:
`etc/nginx/hyperion-edge.conf.sample` ([The VCL](./varnish.md#the-vcl)).

### HTTP 503 on every page

**Symptom.** Every page that is not cached answers 503, usually with the text
"Backend fetch failed".

**Cause.** Varnish considers the web server sick. The shipped VCL asks for
`/health_check.php` every 5 seconds and expects a 200 within 2 seconds. The
check fails *fast* when the script finds a fault, and *slowly* when PHP needs
longer than the 2 seconds.

A 503 page of Magento itself is another case: maintenance mode.

**Check.**

```bash
bin/magento maintenance:status
varnishadm backend.list                 # on the Varnish host: healthy or sick
curl -s -o /dev/null -w '%{http_code} %{time_total}\n' http://<backend>/health_check.php
```

| The last command prints | Meaning |
|---|---|
| `200` in a few hundredths of a second | the web server is well: compare the host and port of `backend default` in the VCL, and any firewall between the two |
| `500` at once | the script found a fault, see below |
| anything after 2 seconds or more | PHP is slow, or has no free worker, see below |

For a fast 500, look for the reason the script logs:

```bash
grep -hE 'MySQL connection failed|Cache configuration is invalid|Cache storage is not accessible' var/log/*.log | tail
```

When it prints nothing, Magento did not start at all: read the php-fpm log.

**Fix.**

- *"MySQL connection failed"*: the database is down, or its host name does
  not resolve from the PHP host.
- *"Cache storage is not accessible"*: the same for Redis or Valkey.
- *"Cache configuration is invalid"*: a cache frontend in `app/etc/env.php`
  has no `backend` or no `backend_options`, often `page_cache`. Give it both,
  also when Varnish keeps the pages ([The VCL](./varnish.md#the-vcl) has the
  command).
- *Slow*: run `time php pub/health_check.php` on the PHP host. When that is
  fast and the web request is slow, something acts on each request of php-fpm
  only. A common one is Xdebug that opens a debugger connection on every
  request to an `xdebug.client_host` that does not resolve: the lookup alone
  can take longer than the probe waits. Set a host that resolves, or
  `xdebug.mode=off`, and restart php-fpm. Xdebug has no place on a production
  host. When all php-fpm workers are busy, the log of the pool says that it
  reached `pm.max_children`.

Do not raise the timeout of the probe to hide a slow PHP: every page that is
not cached has the same delay.

### Requests of one session fail

**Symptom.** Some requests fail for one user while the store works for
everybody else, mostly on admin pages with several grids.

**Cause.** Sessions in Redis allow a limited number of requests of one session
to wait for each other (`max_concurrency`, 6 by default). Requests above it
are refused.

**Check.** The doctor reports `session-concurrency`, and the log has:

```bash
grep -h 'Redis session exceeded concurrent connections' var/log/*.log | tail
```

**Fix.** Raise the limit
([Session store](./production.md#session-store)):

```bash
bin/magento setup:config:set --session-save-redis-max-concurrency=24
```

### HTTP 429 or 400 on listings and search

**Symptom.** Visitors who browse normally read "You sent too many requests in
a short time", or a filtered category answers 400 with "Too many filters".

**Cause.**

- *429*: the anti-abuse shield counts requests per client address. Behind
  Varnish or a load balancer PHP sees the address of the proxy. Without
  `hyperion/security/trusted_proxies` the shield can only guess the visitor's
  address, and visitors can end up in one shared budget.
- *400*: the address activates more filters than
  `hyperion/catalog/max_active_filters` allows (5 by default).

**Check.** Ask which client a request is counted for, with the address PHP
sees (`REMOTE_ADDR`, normally Varnish) and two different visitors:

```bash
bin/magento hyperion:shield:whoami --peer=<varnish ip> --xff="203.0.113.10, <proxy ip>"
bin/magento hyperion:shield:whoami --peer=<varnish ip> --xff="203.0.113.20, <proxy ip>"
```

"Client key" must be the address of each visitor. The same key twice is the
fault. A refused filter request is logged in `var/log/system.log` as
"Hyperion filter guard: ... refused".

**Fix.** List the proxies, and only the proxies: an address in this list may
name any visitor it likes.

```bash
bin/magento config:set hyperion/security/trusted_proxies <varnish ip>,<proxy ip>
bin/magento cache:flush
```

Raise the filter limit when your shoppers really combine more filters. A
higher limit, or 0 for none, also lets crawlers walk more combinations; they
are better kept out as described under [Crawlers](./varnish.md#crawlers). All
limits: [Configuration](./configuration.md#hyperion-theme-hyperion).

## Forms, images and email

### reCAPTCHA refuses a form

**Symptom.** A protected form answers "Something went wrong with reCAPTCHA.
Please contact the store owner." or "reCAPTCHA verification failed." In the
checkout: "The security check could not be completed. Please try again."

**Cause.** Usually the keys: a key pair whose domain list does not hold the
domain of the store, or a key of one type entered under another. Magento has
a pair of its own for v3, v2 invisible and the v2 checkbox, and a key works
only for the type it was created for. Otherwise the browser could not reach
Google.

When Google's script does not load, a form of the theme is sent once without a
token, so that the visitor gets an answer: Magento refuses it with the
message above. The next attempt asks Google again. The checkout does not send
the request and shows its own message.

**Check.**

```bash
grep -h "reCAPTCHA '" var/log/system.log | tail
```

| The line ends with | Meaning |
|---|---|
| `Can not resolve reCAPTCHA parameter.` | the form arrived without a token: Google's script was blocked or failed, or the site key is of another type. The browser console has a line that starts with `[hyperion] reCAPTCHA` |
| `browser-error` | Google did not accept the token for this key. Magento has no text of its own for this code. Check the domains and the type of the key |
| `The secret parameter is invalid or malformed.` | the secret key is wrong |
| no line, and the visitor reads "reCAPTCHA verification failed." | v3 gave a score under the threshold |

**Fix.** In the reCAPTCHA console of Google, add every domain of the store to
the key, staging hosts included, and compare the type. In the admin, Stores >
Configuration > Security > Google reCAPTCHA Storefront, enter both keys of the
pair again under the group of that type, and select that type for the form.
For the score, lower "Minimum Score Threshold" in small steps: a lower value
lets more robots through. The forms of the checkout are in
[reCAPTCHA and CAPTCHA](./checkout.md#recaptcha-and-captcha).

### Product images are missing or stay JPEG

**Symptom.** Product images answer 404, or the page offers only JPEG files
although WebP is on.

**Cause.**

- *404*: a cached page names a resized file that is no longer in
  `pub/media/catalog/product/cache/`, for example because the directory was
  deleted by hand or not copied to a new host. A page that is rendered again
  writes its sizes again; a page from the cache does not.
- *Only JPEG*: the WebP and AVIF files are written later by the queue
  consumer `hyperion.image.convert`, which cron starts. Without cron, or with
  a consumer list in `app/etc/env.php` that leaves it out, they never appear.
  An image also stays JPEG until all its sizes have a WebP file, and where the
  WebP would be larger than the original.

**Check.**

```bash
curl -sI https://shop.example.com/media/catalog/product/cache/<path of the image> | head -1
ls pub/media/catalog/product/<path after the hash>            # the original
grep -A8 cron_consumers_runner app/etc/env.php                # no list, or one with hyperion.image.convert
bin/magento hyperion:image:convert --dry-run                  # counts the candidates, converts nothing
```

The doctor reports `consumers` and `image-companions`.

**Fix.**

- Write the sizes, then clean the page cache:
  `bin/magento catalog:images:resize` and `bin/magento cache:clean full_page`.
  On a large catalog the first command runs for a long time.
- Let the web server send a missing `/media/` file to `get.php`, which
  creates it: `try_files $uri $uri/ /get.php$is_args$args;` as in Magento's
  `nginx.conf.sample`.
- When the original is missing too, restore `pub/media/catalog/product` from
  the backup; no command brings it back.
- For WebP, run cron, add `hyperion.image.convert` to the consumer list, or
  convert once by hand:
  `bin/magento hyperion:image:convert --paths=catalog/product/cache`. It
  encodes in the foreground and uses the CPU of the host while it runs.

The settings are under [Images](./configuration.md#images-hyperion_image).

### No email leaves the store

**Symptom.** Order confirmations, password resets or the emails of the admin
do not arrive.

**Cause.** Magento sends through Symfony Mailer. With the default transport
(`sendmail`) it reads `sendmail_path` of PHP and accepts only a command with
`-bs` or `-t`. The helper commands of local mail catchers often have neither.

**Check.**

```bash
grep -hE 'Unsupported sendmail command flags|Transport error while sending email' var/log/*.log | tail
bin/magento config:show system/smtp/disable      # 1 = every email is switched off, empty = not set
bin/magento config:show sales_email/general/async_sending
```

The first message is the `sendmail_path`; the second is followed by the
answer of the mail server. With asynchronous sending on, order emails wait for
cron.

**Fix.** Use an SMTP server:

```bash
bin/magento config:set system/smtp/transport smtp
bin/magento config:set system/smtp/host <host>
bin/magento config:set system/smtp/port <port>
bin/magento cache:flush
```

User, password, authentication and encryption are in the same group, Stores >
Configuration > Advanced > System > Mail Sending Settings. A store that keeps
`sendmail` needs a `sendmail_path` such as `/usr/sbin/sendmail -t -i` in the
configuration of php-fpm and in that of the command line, which cron uses.
Emails that failed are not sent again by this change.

## Admin and custom code

### The admin asks for a second factor

**Symptom.** After the password the admin says that two-factor authentication
has to be configured, or asks for a code or a passkey the user no longer has.

**Cause.** `Magento_TwoFactorAuth` is part of Magento and of Mage-OS and
applies to every admin user. Mage-OS 4 adds `MageOS_PasskeyAuth`, which offers
a passkey as one more provider. The first setup goes through a link sent by
email, so a store that cannot send email locks its administrators out. A
passkey belongs to the host name of the admin: it does not work on a copy of
the store under another domain.

**Check.**

```bash
bin/magento module:status Magento_TwoFactorAuth
bin/magento security:tfa:providers
```

The second command lists the provider codes, such as `google` and, on
Mage-OS 4, `passkey`. When the configuration email does not arrive, see
[No email leaves the store](#no-email-leaves-the-store).

**Fix.** Reset the provider of the one user; the next login asks to set it up
again:

```bash
bin/magento security:tfa:reset <admin user name> <provider code>
```

On Mage-OS 4 `bin/magento security:tfa:passkey:reset-all` does this for the
passkeys of all admin users, after a confirmation: it is meant for a changed
admin domain. Which providers are offered is set in Stores > Configuration >
Security > 2FA. Keep the second factor on in production: it is what protects
the admin when a password leaks.

### A script needs RequireJS or jQuery

**Symptom.** The console says `require is not defined`, `define is not
defined`, `$ is not defined` or `jQuery is not defined`, or an element with
`data-mage-init` or `x-magento-init` does nothing and no error appears.

**Cause.** Hyperion loads neither RequireJS nor jQuery nor Knockout, and
nothing reads `data-mage-init` or `x-magento-init`. The markup comes from an
extension written for Luma, or from a snippet pasted into the configuration
or into CMS content.

**Check.** Look for it in the page, then for the module that prints it:

```bash
curl -s https://shop.example.com/<path> | grep -nE 'data-mage-init|x-magento-init|require\('
grep -rlE 'data-mage-init|x-magento-init|require\(' app/code vendor/<vendor> --include='*.phtml'
```

The doctor reports a script in the design configuration as `design-scripts`.

**Fix.** Do not add RequireJS or jQuery to the theme to make one script run.
A tracking script belongs in a Google Tag Manager container or a small module
([Third-party scripts](./third-party-scripts.md)). A widget needs an adapter:
a template override with a component of its own
([Extending Hyperion](./extensions.md)). A block that only prints such markup
is removed by name in a child theme
([Removing a head block](./child-themes.md#removing-a-head-block)). What to
expect of extensions in general:
[Third-party extensions](./known-limitations.md#third-party-extensions).

### An admin grid lost its data source

**Symptom.** After custom code was installed, the grids of core (customers,
orders, invoices) are empty or fail, and the log says "Not registered handle
customer_listing_data_source" or names another data source.

**Cause.** A module adds its own grid to
`Magento\Framework\View\Element\UiComponent\DataProvider\CollectionFactory` in
`etc/adminhtml/di.xml`, while core registers its grids in the global
`etc/di.xml`. The two scopes merge in different ways:

- *Within one scope* the `di.xml` files of all modules are merged as XML.
  Items with different names of the same array argument add up.
- *An area over the global scope* is merged per type by the name of the
  argument (`array_replace` in
  `Magento\Framework\ObjectManager\Config\Config::_mergeConfiguration()`).
  The other arguments of the type stay, but an array argument the area
  declares replaces the global one whole. The items of all other modules are
  gone in that area.

So one `<argument name="collections">` in an `adminhtml/di.xml` removes every
grid registered globally. The same happens to any type whose array argument
is declared globally by core and again in an area by a module.

**Check.**

```bash
grep -rl --include=di.xml 'DataProvider.CollectionFactory' app/code vendor | grep '/etc/adminhtml/'
bin/magento dev:di:info 'Magento\Framework\View\Element\UiComponent\DataProvider\CollectionFactory' adminhtml
```

Open every file the first command lists: an `<argument name="collections">`
under that type is the fault, a `<plugin>` alone (the Braintree module has
one) is harmless. The second command prints the `collections` argument as the
admin sees it: `customer_listing_data_source` and
`sales_order_grid_data_source` must be in it.

**Fix.** Move the item to the scope where core declares the argument, here the
`etc/di.xml` of the module:

```xml
<type name="Magento\Framework\View\Element\UiComponent\DataProvider\CollectionFactory">
    <arguments>
        <argument name="collections" xsi:type="array">
            <item name="acme_items_listing_data_source" xsi:type="string">Acme\Items\Model\ResourceModel\Item\Grid\Collection</item>
        </argument>
    </arguments>
</type>
```

Then `bin/magento cache:clean config`, and `bin/magento setup:di:compile` on a
compiled install. The rule works in both directions: the pools of the Hyperion
checkout are declared in `etc/frontend/di.xml`, and an entry in a global
`etc/di.xml` is lost there
([Rules common to every pool](./extensions.md#rules-common-to-every-pool)).

## When nothing here fits

Collect the output of `hyperion doctor --json`, the platform and PHP version,
the first error of `var/log/exception.log` and of the browser console, and
whether the page fails for guests, for customers or for both. Then compare
with [Known limitations](./known-limitations.md) and
[Compatibility](./compatibility.md), and open an issue on
[GitHub](https://github.com/magentofullstackdev/hyperion/issues). Remove
credentials, addresses and customer data from what you attach.
