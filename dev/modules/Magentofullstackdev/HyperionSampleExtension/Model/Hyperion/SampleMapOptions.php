<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Model\Hyperion;

use Magentofullstackdev\HyperionCheckout\Api\MapAdapterOptionsInterface;

/**
 * The options of the sample map adapter (`init.options` of its `mount()`):
 * a title the adapter prints on its root, so a check can tell that the
 * options reached the browser.
 */
class SampleMapOptions implements MapAdapterOptionsInterface
{
    /**
     * @inheritDoc
     */
    public function getOptions(): array
    {
        return ['title' => (string) __('Sample map')];
    }
}
