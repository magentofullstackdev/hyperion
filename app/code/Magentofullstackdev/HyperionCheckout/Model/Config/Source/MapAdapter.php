<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Config\Source;

use Magento\Framework\App\Area;
use Magento\Framework\Data\OptionSourceInterface;
use Magento\Framework\ObjectManager\Config\Reader\DomFactory;
use Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool;
use Psr\Log\LoggerInterface;

/**
 * The map adapters a setting can choose: `none` (no map) and the codes of
 * `Model\Shipping\MapAdapterPool`, values as strings.
 *
 * The pool is filled in the frontend area only, so in the admin, where the
 * select is shown, its items are read from the frontend `di.xml` files of
 * the enabled modules (read only, nothing is built).
 */
class MapAdapter implements OptionSourceInterface
{
    private const NAME_PATTERN = '/^[a-z][a-z0-9_]*$/';

    /**
     * @param MapAdapterPool $pool
     * @param DomFactory $readerFactory
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly MapAdapterPool $pool,
        private readonly DomFactory $readerFactory,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritdoc
     *
     * @return array<int, array{value: string, label: \Magento\Framework\Phrase|string}>
     */
    public function toOptionArray(): array
    {
        $options = [['value' => MapAdapterPool::NONE, 'label' => __('None')]];
        foreach ($this->adapters() as $code => $label) {
            $options[] = ['value' => (string) $code, 'label' => $label];
        }
        return $options;
    }

    /**
     * Code => translated label of every registered adapter.
     *
     * @return array<string, string>
     */
    private function adapters(): array
    {
        $labels = $this->pool->getLabels();
        if ($labels !== []) {
            return $labels;
        }
        try {
            $config = $this->readerFactory->create()->read(Area::AREA_FRONTEND);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion checkout: the map adapters could not be listed', ['exception' => $e]);
            return [];
        }
        $items = $config[MapAdapterPool::class]['arguments']['adapters'] ?? [];
        $labels = [];
        foreach (is_array($items) ? $items : [] as $code => $item) {
            $code = (string) $code;
            if ($code === MapAdapterPool::NONE || !preg_match(self::NAME_PATTERN, $code) || !is_array($item)) {
                continue;
            }
            $label = is_string($item['label'] ?? null) ? trim($item['label']) : '';
            $labels[$code] = (string) __($label !== '' ? $label : $code);
        }
        return $labels;
    }
}
