#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# Builds and drives the end-to-end stack of compose.yaml: Mage-OS 4.2 with the
# Luma sample data and Hyperion installed from this checkout.
#
# Usage: .github/e2e/bootstrap.sh <command> [argument]
#   cold          the whole cold path: prepare, the PHP image, up, base, hyperion
#   warm          start from the prebuilt image (HYPERION_CI_PHP_IMAGE): prepare,
#                 up, restore the database dump of the image, hyperion
#   prepare       write .work/: a self-signed certificate, nginx.conf rendered
#                 from HyperionCore/etc/nginx/hyperion-edge.conf.sample and
#                 default.vcl rendered from HyperionCore/etc/varnish/default.vcl
#   image         build the PHP image (hyperion-ci-php:8.5) from ./php
#   up            start the services and wait for the storefront dependencies
#   base          create the Mage-OS project, install it with the sample data
#                 and the store settings that do not need Hyperion (the web
#                 server stays stopped until `hyperion` is done)
#   hyperion      install Hyperion from the checkout, the optional modules
#                 included (copies, like a Composer install from a repository),
#                 configure it, compile, deploy
#   sample-styles check that the pages leave out the stylesheet link of the
#                 Luma sample data while the configuration still holds it (part
#                 of `cold`: a later setup:upgrade takes the link out of the
#                 configuration, and a warm start runs one)
#   package <tag> dump the database, archive the application tree and build the
#                 prebuilt image <tag> from ./app (run after `hyperion`)
#   restock       top up the sample products earlier runs sold out
#   magento <args...>  run bin/magento in php-fpm
#   down          stop the stack and remove its volumes
#
# Environment: HYPERION_CI_MAGEOS (Composer constraint of the Mage-OS project,
# default 4.2.*), HYPERION_CI_PHP_IMAGE (php-fpm image, see compose.yaml),
# HYPERION_CI_HTTPS_PORT (HTTPS port published on 127.0.0.1, default 443; the
# store URL has no port, so a browser and the scripts need 443, another port
# only serves the curl check).
#
# The store answers https://hyperion-ci.test/. Point the name at the published
# port: an /etc/hosts line on a CI runner, or, for the e2e scripts,
#   PW_HOST_RESOLVER="MAP hyperion-ci.test 127.0.0.1" node frontend/e2e/pw-suite.mjs https://hyperion-ci.test/
# No reCAPTCHA keys exist in this stack: the scripts run directly.
set -euo pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
WORK="$HERE/.work"
HOST=hyperion-ci.test
MAGEOS=${HYPERION_CI_MAGEOS:-4.2.*}
CORE="$ROOT/app/code/Magentofullstackdev/HyperionCore/etc"

# Static addresses of compose.yaml.
WEB_IP=172.31.249.4
PHP_IP=172.31.249.5
VARNISH_IP=172.31.249.10

ADMIN_USER=ci-admin
ADMIN_PASSWORD=CiAdmin-12345

compose() { docker compose --project-directory "$HERE" -f "$HERE/compose.yaml" "$@"; }
# A command in php-fpm as www-data, from the Magento root.
php_run() { compose exec -T -u www-data php-fpm bash -c "cd /var/www/html && $1" < /dev/null; }
magento() { php_run "bin/magento $*"; }
sql() {
    # shellcheck disable=SC2016 # expanded by the shell of the db container
    compose exec -T db sh -c 'mariadb -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE" -N -e "$1"' sh "$1" < /dev/null
}
step() { printf '\n== %s (%s)\n' "$1" "$(date -u +%H:%M:%S)"; }

# Replaces one exact line of a file and fails unless it was found exactly once.
replace_line() {
    local file=$1 old=$2 new=$3 count
    count=$(grep -cxF -- "$old" "$file" || true)
    if [ "$count" != 1 ]; then
        echo "bootstrap: expected one line '$old' in $file, found $count" >&2
        exit 1
    fi
    OLD=$old NEW=$new awk '$0 == ENVIRON["OLD"] { print ENVIRON["NEW"]; next } { print }' "$file" > "$file.tmp"
    mv "$file.tmp" "$file"
}

cmd_prepare() {
    step prepare
    mkdir -p "$WORK/tls"
    if [ ! -s "$WORK/tls/$HOST.crt" ]; then
        openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$HOST" \
            -addext "subjectAltName=DNS:$HOST" \
            -keyout "$WORK/tls/$HOST.key" -out "$WORK/tls/$HOST.crt" 2> /dev/null
        chmod 644 "$WORK/tls/$HOST.key"
    fi

    # nginx: the shipped sample with the stack's names and addresses, without
    # its comments. The container has no IPv6, so the [::] listeners go.
    local conf="$WORK/nginx.conf"
    sed -e '/^[[:space:]]*#/d' \
        -e "s/shop\.example\.com/$HOST/g" \
        -e 's#/var/www/magento#/var/www/html#g' \
        -e "s/127\.0\.0\.1:6081/$VARNISH_IP:80/" \
        -e "s/127\.0\.0\.1:9000/$PHP_IP:9000/" \
        -e 's/listen 127\.0\.0\.1:8080;/listen 8080;/' \
        -e '/listen \[::\]/d' \
        "$CORE/nginx/hyperion-edge.conf.sample" > "$conf"
    if grep -qE 'shop\.example\.com|/var/www/magento|127\.0\.0\.1:(6081|9000|8080)' "$conf"; then
        echo "bootstrap: the nginx sample changed shape, update the rendering in $0" >&2
        exit 1
    fi

    # Varnish: the shipped VCL with the backend host and the two ACLs filled
    # in (php-fpm sends the purges; web is the peer of every browser).
    local vcl="$WORK/default.vcl"
    cp "$CORE/varnish/default.vcl" "$vcl"
    replace_line "$vcl" '    .host = "web";' "    .host = \"$WEB_IP\";"
    replace_line "$vcl" '    # "192.0.2.10";' "    \"$PHP_IP\";"
    replace_line "$vcl" '    # "192.0.2.20";' "    \"$WEB_IP\";"
    echo "written: $conf, $vcl, $WORK/tls/"
}

cmd_image() {
    step "image hyperion-ci-php:8.5"
    docker build -t hyperion-ci-php:8.5 "$HERE/php"
}

cmd_up() {
    step up
    compose up -d --wait db opensearch cache mailpit php-fpm
    compose up -d varnish web
}

# The health probe of Varnish runs PHP every 5 seconds, and a request that
# finds no generated classes writes them again: it can fill a directory while
# a Composer or Magento command removes it ("Directory not empty"). No web
# server, no request: base and hyperion stop it first, and hyperion starts it
# again once the compiled code and the static files are in place.
stop_web() { compose stop web; }

cmd_base() {
    step "create-project mage-os/project-community-edition:$MAGEOS"
    if php_run 'test -f composer.json'; then
        echo "bootstrap: /var/www/html already holds a project; run 'down' first" >&2
        exit 1
    fi
    stop_web
    php_run "composer create-project --no-interaction --no-progress --repository-url=https://repo.mage-os.org/ 'mage-os/project-community-edition:$MAGEOS' ."

    step setup:install
    # A page cache backend even though Varnish caches the pages: without one,
    # Mage-OS writes a page_cache entry that has a serializer and no backend,
    # pub/health_check.php reports it as invalid (500), the probe of the VCL
    # marks the backend sick and Varnish answers 503 to every request.
    magento setup:install --no-interaction \
        --base-url="https://$HOST/" --base-url-secure="https://$HOST/" \
        --use-secure=1 --use-secure-admin=1 --use-rewrites=1 \
        --backend-frontname=admin \
        --db-host=db --db-name=magento --db-user=magento --db-password=magento \
        --search-engine=opensearch --opensearch-host=opensearch --opensearch-port=9200 \
        --session-save=redis --session-save-redis-host=cache --session-save-redis-db=2 \
        --session-save-redis-max-concurrency=24 \
        --cache-backend=redis --cache-backend-redis-server=cache --cache-backend-redis-db=0 \
        --page-cache=redis --page-cache-redis-server=cache --page-cache-redis-db=1 \
        --http-cache-hosts=varnish:80 \
        --admin-firstname=CI --admin-lastname=Admin --admin-email=ci-admin@example.com \
        --admin-user="$ADMIN_USER" --admin-password="$ADMIN_PASSWORD" \
        --language=en_US --currency=USD --timezone=UTC

    step "sample data"
    magento sampledata:deploy
    magento setup:upgrade --keep-generated

    # Downloadable sample products: when pub/media/downloadable existed before
    # the media package was deployed, its files land one level too deep and
    # the products are silently skipped. Move them and run the patch again.
    if php_run 'test -d pub/media/downloadable/downloadable/files && test ! -d pub/media/downloadable/files'; then
        php_run 'cp -a pub/media/downloadable/downloadable/files pub/media/downloadable/files && rm -rf pub/media/downloadable/downloadable'
        sql "DELETE FROM patch_list WHERE patch_name LIKE '%DownloadableSampleData%InstallDownloadableSampleData' AND NOT EXISTS (SELECT 1 FROM catalog_product_entity WHERE type_id = 'downloadable')"
        magento setup:upgrade --keep-generated
    fi

    # The CMS sample data can abort on the media gallery asset table; the
    # patch is still recorded. Sync the gallery and run the patch again when
    # its blocks are missing.
    magento media-gallery:sync || true
    if [ "$(sql "SELECT COUNT(*) FROM cms_block WHERE identifier = 'women-block'")" = 0 ]; then
        sql "DELETE FROM patch_list WHERE patch_name LIKE '%CmsSampleData%InstallCmsSampleData'"
        magento setup:upgrade --keep-generated
    fi
    cmd_landing_pages

    step "platform settings"
    # Two factor authentication off: on Mage-OS 4 the passkey module depends
    # on it, so both go together.
    local modules
    modules=$(magento module:status --enabled)
    if grep -qx 'MageOS_PasskeyAuth' <<< "$modules"; then
        magento module:disable MageOS_PasskeyAuth Magento_TwoFactorAuth
    elif grep -qx 'Magento_TwoFactorAuth' <<< "$modules"; then
        magento module:disable Magento_TwoFactorAuth
    fi
    magento config:set system/full_page_cache/caching_application 2
    magento config:set sales/gift_options/allow_order 1
    magento config:set sales/gift_options/allow_items 1
    magento config:set system/smtp/transport smtp
    magento config:set system/smtp/host mailpit
    magento config:set system/smtp/port 1025
    magento config:set admin/security/password_is_forced 0
    magento config:set admin/security/admin_account_sharing 1
    magento indexer:reindex
    magento cache:flush
}

# The Luma landing blocks of the four top categories (the CMS sample data
# creates the blocks; the category attribute is set here).
cmd_landing_pages() {
    local pair name block
    for pair in Women:women-block Men:men-block Gear:gear-block Training:training-block; do
        name=${pair%%:*}
        block=${pair#*:}
        sql "INSERT INTO catalog_category_entity_int (attribute_id, store_id, entity_id, value)
            SELECT a.attribute_id, 0, c.entity_id, b.block_id
              FROM eav_attribute a
              JOIN eav_entity_type t ON t.entity_type_id = a.entity_type_id AND t.entity_type_code = 'catalog_category'
              JOIN catalog_category_entity c ON c.level = 2
              JOIN catalog_category_entity_varchar n ON n.entity_id = c.entity_id AND n.store_id = 0 AND n.value = '$name'
              JOIN eav_attribute na ON na.attribute_id = n.attribute_id AND na.attribute_code = 'name' AND na.entity_type_id = t.entity_type_id
              JOIN cms_block b ON b.identifier = '$block'
             WHERE a.attribute_code = 'landing_page'
            ON DUPLICATE KEY UPDATE value = VALUES(value)"
    done
    echo "landing pages: $(sql "SELECT COUNT(*) FROM catalog_category_entity_int i JOIN eav_attribute a ON a.attribute_id = i.attribute_id WHERE a.attribute_code = 'landing_page' AND i.value IS NOT NULL")"
}

cmd_hyperion() {
    step "Hyperion from the checkout"
    stop_web
    php_run "composer config repositories.hyperion-modules '{\"type\":\"path\",\"url\":\"/opt/hyperion/app/code/Magentofullstackdev/*\",\"options\":{\"symlink\":false}}'"
    php_run "composer config repositories.hyperion-theme '{\"type\":\"path\",\"url\":\"/opt/hyperion/app/design/frontend/Magentofullstackdev/*\",\"options\":{\"symlink\":false}}'"
    php_run 'composer config minimum-stability beta && composer config prefer-stable true'
    # A path repository mirrors the files once: drop an earlier copy so a
    # warm start installs the checkout of this run.
    php_run 'rm -rf vendor/magentofullstackdev'
    # -W: the lock of a prebuilt image holds the modules at the version of its
    # build, and the theme requires them at its own version.
    php_run "composer require -W --no-interaction --no-progress 'magentofullstackdev/theme-hyperion:*' 'magentofullstackdev/module-hyperion-sample-data:*' 'magentofullstackdev/module-hyperion-store-pickup:*' 'magentofullstackdev/module-hyperion-delivery:*'"
    magento setup:upgrade

    step "Hyperion settings"
    local theme
    theme=$(sql "SELECT theme_id FROM theme WHERE theme_path = 'Magentofullstackdev/hyperion' AND area = 'frontend'")
    [ -n "$theme" ] || { echo "bootstrap: the Hyperion theme is not registered" >&2; exit 1; }
    magento config:set design/theme/theme_id "$theme"
    magento config:set hyperion_checkout/general/enabled 1
    magento config:set hyperion/catalog/add_to_cart_from_listing 1
    magento config:set hyperion/security/trusted_proxies "$WEB_IP,$VARNISH_IP"

    step "images, indexes, compile, static content"
    # The prebuilt image carries the resized catalog images (about one per
    # second to make, 800 of them). A size the checkout changed in view.xml is
    # made on the first request by get.php, so only an empty cache is filled.
    if php_run 'find pub/media/catalog/product/cache -mindepth 1 -print -quit 2>/dev/null | grep -q .'; then
        echo "catalog image cache present: resize skipped"
    else
        magento catalog:images:resize
        magento hyperion:image:convert --paths=catalog/product/cache
    fi
    magento indexer:reindex
    php_run 'rm -rf generated/code generated/metadata var/view_preprocessed pub/static/frontend pub/static/adminhtml pub/static/deployed_version.txt'
    magento deploy:mode:set developer --skip-compilation
    magento setup:di:compile
    magento setup:static-content:deploy -f en_US
    magento cache:flush
    compose start web
    compose exec -T varnish varnishadm "ban req.url ~ ." < /dev/null
    curl_check
}

# The storefront answers through the whole chain, once the health probe of
# the VCL (pub/health_check.php, 5 good answers out of 10, every 5 s) has
# marked the backend healthy.
curl_check() {
    local port=${HYPERION_CI_HTTPS_PORT:-443} url code i backends
    for i in $(seq 1 24); do
        backends=$(compose exec -T varnish varnishadm backend.list < /dev/null || true)
        case $backends in *healthy*) break ;; esac
        [ "$i" = 24 ] && { echo "bootstrap: the Varnish backend stays sick (see pub/health_check.php)" >&2; exit 1; }
        sleep 5
    done
    for url in / /gear/bags.html /joust-duffle-bag.html /checkout/cart/ /customer/account/login/; do
        code=$(curl -ks -o /dev/null -w '%{http_code}' --resolve "$HOST:$port:127.0.0.1" "https://$HOST:$port$url")
        echo "$code $url"
        [ "$code" = 200 ] || { echo "bootstrap: $url answered $code" >&2; exit 1; }
    done
}

# The theme was assigned after the last setup:upgrade, so design/head/includes
# still holds the link to pub/media/styles.css and only the filter of
# HyperionSampleData keeps it out of the pages.
cmd_sample_styles() {
    local port=${HYPERION_CI_HTTPS_PORT:-443} url html links failed=0
    step "sample data stylesheet"
    if [ "$(sql "SELECT COUNT(*) FROM core_config_data WHERE path = 'design/head/includes' AND value LIKE '%styles.css%'")" = 0 ]; then
        echo "bootstrap: design/head/includes holds no styles.css link, the check would prove nothing" >&2
        exit 1
    fi
    php_run 'test -s pub/media/styles.css' || { echo "bootstrap: pub/media/styles.css is missing" >&2; exit 1; }
    for url in / /gear/bags.html; do
        html=$(curl -ksf --resolve "$HOST:$port:127.0.0.1" "https://$HOST:$port$url")
        links=$(grep -oE '<link[^>]*media/styles\.css[^>]*>' <<< "$html" | wc -l || true)
        echo "$url: ${#html} characters, $links link(s) to media/styles.css"
        [ "$links" = 0 ] || failed=1
    done
    [ "$failed" = 0 ] || { echo "bootstrap: a page prints the stylesheet link of the sample data" >&2; exit 1; }
}

cmd_package() {
    local tag=${1:?image tag}
    step "package $tag"
    mkdir -p "$WORK/app"
    # shellcheck disable=SC2016 # expanded by the shell of the db container
    compose exec -T db sh -c 'mariadb-dump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction --routines --triggers "$MYSQL_DATABASE"' < /dev/null \
        | gzip -1 > "$WORK/app/db.sql.gz"
    # What every run builds again (compiled code, static files) stays out.
    php_run 'tar --exclude=./var/cache --exclude=./var/page_cache --exclude=./var/log --exclude=./var/session --exclude=./var/view_preprocessed --exclude=./generated/code --exclude=./generated/metadata --exclude=./pub/static/frontend --exclude=./pub/static/adminhtml -cf - .' \
        > "$WORK/app/tree.tar"
    cp "$HERE/app/Dockerfile" "$WORK/app/Dockerfile"
    docker build -t "$tag" --build-arg "BASE=${HYPERION_CI_PHP_IMAGE:-hyperion-ci-php:8.5}" "$WORK/app"
    rm -f "$WORK/app/tree.tar"
}

cmd_warm() {
    : "${HYPERION_CI_PHP_IMAGE:?set HYPERION_CI_PHP_IMAGE to the prebuilt image}"
    cmd_prepare
    cmd_up
    step "restore the database of the image"
    if [ "$(sql "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()")" = 0 ]; then
        # shellcheck disable=SC2016 # expanded by the shell of the db container
        compose exec -T php-fpm cat /opt/hyperion-ci/db.sql.gz < /dev/null | gunzip \
            | compose exec -T db sh -c 'mariadb -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'
    fi
    cmd_hyperion
}

cmd_restock() {
    step restock
    compose cp "$HERE/restock.php" php-fpm:/tmp/hyperion-restock.php
    php_run 'php /tmp/hyperion-restock.php /var/www/html'
}

case ${1:-} in
    cold) cmd_prepare; cmd_image; cmd_up; cmd_base; cmd_hyperion; cmd_sample_styles ;;
    warm) cmd_warm ;;
    prepare) cmd_prepare ;;
    image) cmd_image ;;
    up) cmd_up ;;
    base) cmd_base ;;
    hyperion) cmd_hyperion ;;
    sample-styles) cmd_sample_styles ;;
    package) shift; cmd_package "$@" ;;
    restock) cmd_restock ;;
    magento) shift; magento "$@" ;;
    down) compose down -v --remove-orphans ;;
    *) sed -n '2,/^set -euo/p' "$0" | sed '$d' | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
