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
 * same data. A value the request changed is recorded as soon as the memorizer
 * stored it (recordStored(), from the plugin on ToolbarMemorizer::memorizeParams(),
 * and HyperionCatalog's listing fragments); a value the context no longer
 * holds is left alone.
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
     * @param array<string,mixed> $values remembered value by toolbar parameter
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
     * Records the values the catalog session holds right after the memorizer stored them.
     *
     * Core's category action memorizes the request's toolbar values inside the
     * action and then answers with a redirect to the same listing; the values
     * recorded before the action are the previous ones. A value given here
     * replaces the recorded one and enters the HTTP context with the default
     * `false`, as the context plugin registers it on the next request, so the
     * redirect already hashes the bucket of the listing it leads to. An empty
     * value keeps the recorded one: the memorizer never removes a value.
     *
     * @param array<string,mixed> $values value held by the catalog session by toolbar parameter
     * @return void
     */
    public function recordStored(array $values): void
    {
        foreach ($values as $name => $value) {
            if (!is_scalar($value) || (string) $value === '') {
                continue;
            }
            $name = (string) $name;
            $value = (string) $value;
            if (($this->values[$name] ?? null) === $value) {
                continue;
            }
            $this->values[$name] = $value;
            $this->httpContext->setValue($name, $value, false);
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
