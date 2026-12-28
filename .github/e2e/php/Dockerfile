# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# PHP-FPM image of the end-to-end CI stack: the PHP extensions Magento and
# Mage-OS need, Composer, the MariaDB client (database dump and restore) and
# curl (the e2e scripts read origin headers from inside this container).
# phpredis is pinned: 6.4.0 turns on the phpser serializer by default, whose
# headers the installer does not provide, and the build of the image fails.
FROM php:8.5-fpm-trixie

COPY --from=mlocati/php-extension-installer:2.13 /usr/bin/install-php-extensions /usr/local/bin/
COPY --from=composer:2.11 /usr/bin/composer /usr/local/bin/composer

RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends bash ca-certificates curl git gzip mariadb-client patch procps unzip; \
    rm -rf /var/lib/apt/lists/*; \
    install-php-extensions bcmath exif ftp gd intl pdo_mysql redis-6.3.0 soap sockets xsl zip imagick

COPY php.ini /usr/local/etc/php/conf.d/zz-hyperion-ci.ini
COPY www.conf /usr/local/etc/php-fpm.d/zz-hyperion-ci.conf

# The Magento root. It is the mount point of the stack's named volume, so a
# new volume starts with this directory's owner (and, in the prebuilt image,
# with its content).
RUN mkdir -p /var/www/html /var/www/.composer && chown -R www-data:www-data /var/www
WORKDIR /var/www/html
