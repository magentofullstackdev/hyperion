<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Api\Data;

/**
 * Contract for the queue message body. Kept under `Api\Data\` so the
 * Magento queue framework can resolve it via the `is_array` /
 * `is_object` schema check in `etc/communication.xml` -- the framework
 * only looks at interface FQNs, not concrete classes.
 *
 * The DTO is intentionally minimal: an absolute filesystem path and
 * the `force` flag (re-encode over companions that exist), or instead
 * of the path a product image (its gallery value, relative to
 * `catalog/product`): the consumer then converts every cache file of
 * that image, so a resize of one image costs one message. Per-request quality / format selection is read from
 * `Model\Config` at the moment the consumer fires so admin changes
 * mid-flight take effect on still-queued messages.
 *
 * NOTE: Every method below carries a PHPDoc `@param` / `@return`
 * tag. Magento's `Reflection\TypeProcessor` (called from the queue
 * codegen) refuses interfaces whose accessor return types aren't
 * spelled out in PHPDoc -- native PHP return types are not enough
 * here. Don't drop the docblocks.
 *
 * @internal The body of the queue message between the module's own publisher and consumer.
 */
interface ConversionRequestInterface
{
    /**
     * Absolute path of the source image to convert. Must live under
     * `pub/media/catalog/product/cache/` -- the consumer rejects any
     * other path through `PathResolver::isConvertibleSource`.
     *
     * @return string
     */
    public function getSourcePath(): string;

    /**
     * Used by the queue serializer when materializing a message
     * back into a DTO on the consumer side.
     *
     * @param string $path
     * @return void
     */
    public function setSourcePath(string $path): void;

    /**
     * True when companions that already exist are encoded again and
     * replaced in place (the source was rewritten).
     *
     * @return bool
     */
    public function getForce(): bool;

    /**
     * @param bool $force
     * @return void
     */
    public function setForce(bool $force): void;

    /**
     * Gallery value of a product image (`/m/b/mb01-blue-0.jpg`) whose cache
     * files the consumer converts; empty when the message names one file.
     *
     * @return string
     */
    public function getProductImage(): string;

    /**
     * @param string $productImage
     * @return void
     */
    public function setProductImage(string $productImage): void;
}
