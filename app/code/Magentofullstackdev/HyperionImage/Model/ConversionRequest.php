<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionImage\Model;

use Magentofullstackdev\HyperionImage\Api\Data\ConversionRequestInterface;

/**
 * DTO carried as the body of a `hyperion.image.convert` queue
 * message. Exposes a single `sourcePath` slot -- every other piece
 * of context (per-format quality, encoder preference, skip-if-larger
 * flag) is read from `Model\Config` at consume time so admin
 * changes apply to in-flight messages.
 *
 * Magento's queue serializer supports this shape natively because
 * it maps `getX` / `setX` accessor pairs to JSON keys via the
 * declared interface in `etc/communication.xml`.
 */
class ConversionRequest implements ConversionRequestInterface
{
    private string $sourcePath = '';

    private bool $force = false;

    private string $productImage = '';

    public function __construct(string $sourcePath = '', bool $force = false, string $productImage = '')
    {
        $this->sourcePath = $sourcePath;
        $this->force = $force;
        $this->productImage = $productImage;
    }

    public function getSourcePath(): string
    {
        return $this->sourcePath;
    }

    public function setSourcePath(string $path): void
    {
        $this->sourcePath = $path;
    }

    public function getForce(): bool
    {
        return $this->force;
    }

    public function setForce(bool $force): void
    {
        $this->force = $force;
    }

    public function getProductImage(): string
    {
        return $this->productImage;
    }

    public function setProductImage(string $productImage): void
    {
        $this->productImage = $productImage;
    }
}
