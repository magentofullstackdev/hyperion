<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Model\Http;

use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;

/**
 * The toolbar values the catalog session remembers for this request
 * (`catalog/frontend/remember_pagination`), and the one way they enter the
 * vary string.
 *
 * Core's context plugin registers a remembered value with the default `false`,
 * so it counts in the vary string; core's toolbar block registers the same key
 * again with the listing's real default while a listing renders
 * (Magento\Catalog\Block\Product\ProductList\Toolbar::getOrder(), getDirection(),
 * getMode(), getLimit()). A remembered value equal to that default then drops
 * out of the vary string of a listing answer only, and the visitor's other
 * answers (the menu, the product page) hash another bucket. normalize(), run
 * right before the answer is sent and before the built-in page cache stores
 * it, registers every remembered value again with the default `false` while
 * the context still holds that value: every answer of the request hashes the
 * same data. A value the request changed is recorded by whoever memorized it
 * (HyperionCatalog's listing fragments); a value the context no longer holds
 * is left alone.
 *
 * Empty while the setting is off: nothing changes then.
 */
class RememberedToolbar implements ResetAfterRequestInterface
{
    /** @var array<string, string> remembered value by toolbar parameter */
    private array $values = [];

    /**
     * @param HttpContext $httpContext
     */
    public function __construct(
        private readonly HttpContext $httpContext
    ) {
    }

    /**
     * Records the remembered values of this request (the non empty ones).
     *
     * @param array<string, mixed> $values remembered value by toolbar parameter
     * @return void
     */
    public function record(array $values): void
    {
        $this->values = [];
        foreach ($values as $name => $value) {
            if (is_scalar($value) && (string) $value !== '') {
                $this->values[(string) $name] = (string) $value;
            }
        }
    }

    /**
     * Registers each remembered value the context still holds with the default `false`.
     *
     * @return void
     */
    public function normalize(): void
    {
        foreach ($this->values as $name => $value) {
            $current = $this->httpContext->getValue($name);
            if (is_scalar($current) && (string) $current === $value) {
                $this->httpContext->setValue($name, $value, false);
            }
        }
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->values = [];
    }
}
