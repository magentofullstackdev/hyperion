# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
#
# The prebuilt image of the end-to-end stack: the PHP image plus a Mage-OS
# project with the Luma sample data and Hyperion of the default branch
# installed (application tree in the Magento root, database dump in
# /opt/hyperion-ci). Every run installs the checkout it tests over it. Built
# by `bootstrap.sh package`, published by .github/workflows/ci-image.yml.
ARG BASE=hyperion-ci-php:8.5
FROM ${BASE}
ADD --chown=www-data:www-data tree.tar /var/www/html/
COPY db.sql.gz /opt/hyperion-ci/db.sql.gz
LABEL org.opencontainers.image.source="https://github.com/magentofullstackdev/hyperion" \
      org.opencontainers.image.description="Mage-OS with the Luma sample data for the Hyperion end-to-end tests" \
      org.opencontainers.image.licenses="MIT"
