<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Plugin;

use Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;

/**
 * The run-time switch of the sample map adapter. The adapter is always
 * declared in the pool (`etc/frontend/di.xml`), so it is always listed among
 * the map adapters a setting can choose. While its switch is off
 * (`Config::isLockerKitMapEnabled()`: the module, the kit method and
 * hyperion_sample_extension/general/locker_kit_map), `resolve()` answers the
 * `none` adapter in its place (no module URL, no map), whoever asked for it:
 * the kit entry of this module or a setting that chose it in the admin.
 */
class MapAdapterPoolPlugin
{
    public const ADAPTER = 'hyperion_sample_map';

    /**
     * @param Config $config
     */
    public function __construct(
        private readonly Config $config
    ) {
    }

    /**
     * The `none` adapter in place of the sample adapter while the switch is off.
     *
     * @param MapAdapterPool $subject
     * @param array{adapter: string, moduleUrl: string|null, options: array<string, mixed>} $result
     * @return array{adapter: string, moduleUrl: string|null, options: array<string, mixed>}
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function afterResolve(MapAdapterPool $subject, array $result): array
    {
        if ($result['adapter'] !== self::ADAPTER || $this->config->isLockerKitMapEnabled()) {
            return $result;
        }

        return ['adapter' => MapAdapterPool::NONE, 'moduleUrl' => null, 'options' => []];
    }
}
