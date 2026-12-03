# Upgrading

How to move a store from one Hyperion release to the next. The upgrade notes
of every release are at the end of its section in
[CHANGELOG.md](../CHANGELOG.md): each section opens them with four lines
(VCL or nginx change, schema or data patch, configuration default change,
child theme contract change) followed by the details.

## The usual steps

```bash
composer update "magentofullstackdev/*"
bin/magento setup:upgrade
bin/magento setup:di:compile
bin/magento setup:static-content:deploy -f
bin/magento cache:flush
```

Then ban Varnish (`varnishadm "ban req.url ~ ."`) and, when the release
notes say the VCL changed, install the new `default.vcl` with your backend
and ACLs (see [Varnish](./varnish.md)).

## "The checksum verification of the file failed"

Composer records the checksum of every archive in `composer.lock`. The
Hyperion Composer repository never changes an archive it has published, so
this error means the archive in the local Composer cache and the one in the
repository differ: an archive of an early beta that was rebuilt before the
repository kept its published archives, or a cache filled from another
source. Clear the cache and let Composer read the archives again:

```bash
composer clear-cache
composer update "magentofullstackdev/*"
```

When the error comes from `composer install` on a lock file that must not
change (a deploy), refresh the recorded checksums once on a development
machine with `composer update --lock`, commit the lock and deploy again.
