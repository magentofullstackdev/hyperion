<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Checkout;

use Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool;
use Magentofullstackdev\HyperionStorePickup\Model\Config;
use Psr\Log\LoggerInterface;

/**
 * The `map` option of the pickup kit: the configured adapter code resolved
 * through the checkout's `MapAdapterPool`. No adapter, or one that cannot be
 * resolved (logged), is the `none` map: the stores are listed without a map
 * and the pickup choice itself keeps working.
 */
class MapOption
{
    /**
     * @param MapAdapterPool $mapAdapterPool
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly MapAdapterPool $mapAdapterPool,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * The map option for an adapter code.
     *
     * `options` is an object so an empty one encodes as `{}` in JSON.
     *
     * @param string $code
     * @return array{adapter: string, moduleUrl: string|null, options: object}
     */
    public function resolve(string $code): array
    {
        $none = ['adapter' => Config::MAP_ADAPTER_NONE, 'moduleUrl' => null, 'options' => new \stdClass()];
        if ($code === '' || $code === Config::MAP_ADAPTER_NONE) {
            return $none;
        }
        try {
            $map = $this->mapAdapterPool->resolve($code);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion store pickup: the map adapter could not be resolved, no map is shown', [
                'adapter' => $code,
                'exception' => $e,
            ]);
            return $none;
        }
        if ($map['moduleUrl'] === null || $map['moduleUrl'] === '') {
            return $none;
        }
        return [
            'adapter' => $map['adapter'],
            'moduleUrl' => $map['moduleUrl'],
            'options' => (object) $map['options'],
        ];
    }
}
