---
name: Compatibility report
about: Hyperion on a platform, PHP, Varnish or extension combination (works or not)
labels: compatibility
---

**Platform**
- Magento Open Source / Mage-OS version:
- PHP version:
- Database and search engine (MariaDB / MySQL, OpenSearch versions):
- Varnish version (or the built-in full page cache):
- Hyperion version:
- Install path (Composer repository, path repository, copied):
- Mode (developer / production, JS / CSS / HTML minification on or off):

**Result of the end-to-end suite**
`node frontend/e2e/pw-suite.mjs https://your-store.example/` (see docs/development.md):
- passed / failed checks:
- failing check titles (copy the lines):

**Extensions with a storefront part**

**Anything that does not work** (pages, steps, `var/log/exception.log` lines)
