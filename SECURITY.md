# Security policy

## Supported versions

| Hyperion | Security fixes |
|---|---|
| 0.9.x (beta) | the latest published beta only: a fix ships in the next beta |

| Platform | Tier | Covered by security fixes |
|---|---|---|
| Magento Open Source 2.4.9, Mage-OS 4.0 | 1 | yes: verified on every release |
| Magento Open Source 2.4.8, Mage-OS 3.6 | 2 | yes: smoke tested per release candidate |

The tiers and the PHP versions are those of
[docs/compatibility.md](./docs/compatibility.md).

## Reporting a vulnerability

Please do not open a public issue for security problems. Send a report to
the maintainer through GitHub's private vulnerability reporting on this
repository (Security tab, "Report a vulnerability").

- Acknowledgement within 5 working days.
- Within 30 days of the acknowledgement: a released fix, or a disclosed plan
  with a date when a fix needs longer.
- Fixes are announced through a GitHub Security Advisory of this repository
  and under a `### Security` heading of the release in `CHANGELOG.md`, and
  credited unless you prefer otherwise.

## Scope

- Everything under `app/` and `frontend/` of this repository, including the
  shipped Varnish VCL (`HyperionCore/etc/varnish/default.vcl`) and the nginx
  sample (`HyperionCore/etc/nginx/hyperion-edge.conf.sample`): a cache or
  purge rule that leaks one visitor's data to another, or lets a visitor
  purge or poison the cache, is a vulnerability.
- The public demo store at `https://demo.hyperionfront.dev`, for problems in
  Hyperion code it runs. Do not run load tests, automated scanners or
  denial of service attempts against it, and do not access other visitors'
  data.
- Magento itself, Mage-OS and third-party extensions are out of scope;
  report those upstream.

## Notes for reviewers

- Hyperion controllers implement `ActionInterface` directly. Magento's
  `FrontController` runs its request validators (form key / CSRF on
  frontend POST requests, the secret key in the admin) for every action
  before `execute()`, not only for `AbstractAction` subclasses, so the POST
  endpoints of the modules are covered without a per-controller check.
- The npm workspace under `frontend/` is a build and test toolchain; nothing
  of it ships to a store except the compiled assets. `pnpm audit --prod`
  must be clean on every release; advisories in test-only packages are
  evaluated per release and recorded in the changelog.
