# Load scripts

[k6](https://grafana.com/docs/k6/) scripts for the two storefront endpoints that see the most requests:

| Script | Endpoint | What it answers |
|---|---|---|
| `listing-fragments.js` | `GET /hyperion/category/filter` | how many cached fragments Varnish serves, what an uncached one costs, whether the rate limiter holds |
| `header-state.js` | `GET /hyperion/header/state` | what the private header state costs per session, and for a client without cookies |

They are not part of the end-to-end suite and never run in CI: a load run occupies the store it runs against.

## Before a run

- Run them against a store of your own, on a machine of your own, with nothing else running on it. A host that is
  not `*.local`, `*.test`, `localhost` or a private address is refused unless you repeat its name in
  `PUBLIC_HOST`; get the consent of whoever runs it first (a hosting provider may treat the run as an attack).
- Use production mode, a deployed static content and a warm cache. A number from developer mode says nothing.
- One script at a time. Wait 10 seconds between two runs: the rate limiter counts per client address.

## Limits

The scripts refuse a setting above these values (`limits.js`):

| | Local host | Public host |
|---|---|---|
| Requests per second (`RATE`) | 300 | 10 |
| Users (`USERS`) | 50 | 5 |
| Length of a run, the ramp included | 5 minutes | 5 minutes |

A run stops by itself when more than 5% of the answers are server errors.

## Running

With a k6 binary, from this directory:

```bash
k6 run -e BASE_URL=https://shop.local listing-fragments.js
k6 run -e BASE_URL=https://shop.local -e MODE=cold listing-fragments.js
k6 run -e BASE_URL=https://shop.local header-state.js
k6 run -e BASE_URL=https://shop.local -e ARM=cookieless header-state.js
```

With Docker, on Linux:

```bash
docker run --rm --network host -v "$PWD:/load:ro" grafana/k6:2.4.0 run -e BASE_URL=https://shop.local /load/listing-fragments.js
```

`BASE_URL` has no default. Self-signed certificates are accepted. The header of each script lists its settings.
The exit code is 0 when every threshold holds.

## Reading the result

- `varnish_hits` needs the address of the machine that runs k6 in the `debug` access list of the VCL; without it
  Varnish does not name its verdict and the share is 0. Read `varnishstat -1 -f MAIN.cache_hit -f MAIN.cache_miss`
  before and after the run as well.
- `MODE=cold` starts from an empty listing cache: `varnishadm ban 'req.url ~ /hyperion/category/filter'` first.
  With the rate limiter on (the default) most answers are 429 with `Retry-After`: that is the result. To measure
  the origin instead, raise `hyperion/security/catalog_filter_limit` for the run, pass `SHIELD=off`, and put the
  setting back.
- `answers_429` above 0 with `MODE=cached` means that fragments reached PHP: the cache was not warm or does not
  hold them.
- `header-state.js` leaves one guest cart per user. Look for session lock errors in `var/log/` after the run, and
  for `max_children` in the log of php-fpm.
