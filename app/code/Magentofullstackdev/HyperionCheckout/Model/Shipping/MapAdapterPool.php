<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Shipping;

use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magentofullstackdev\HyperionCheckout\Api\MapAdapterOptionsInterface;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Extension\InvalidEntryException;
use Magentofullstackdev\HyperionCheckout\Model\Payment\LogOnce;
use Psr\Log\LoggerInterface;

/**
 * Map adapters of the pickup lists (the `pickup-points` kit, in-store
 * pickup), registered as items of the `adapters` argument in
 * `etc/frontend/di.xml`:
 *
 *     <type name="Magentofullstackdev\HyperionCheckout\Model\Shipping\MapAdapterPool">
 *         <arguments>
 *             <argument name="adapters" xsi:type="array">
 *                 <item name="vendor_leaflet" xsi:type="array">
 *                     <item name="label" xsi:type="string" translate="true">OpenStreetMap</item>
 *                     <item name="module" xsi:type="string">Vendor_Maps::js/leaflet-adapter.js</item>
 *                     <item name="options" xsi:type="object">Vendor\Maps\Model\LeafletOptions</item>
 *                 </item>
 *             </argument>
 *         </arguments>
 *     </type>
 *
 * Item keys: `module` (required, an asset id like the shipping extension
 * pool's `module`), `label` (shown in the admin selects, translated when
 * listed; the code when absent), `options` (an object implementing
 * `MapAdapterOptionsInterface`). The item name is the code a setting or a
 * kit option (`map_adapter`) stores: snake_case, `none` is reserved.
 *
 * An invalid item is dropped and logged once. `resolve()` answers the
 * `none` adapter (no module URL: the checkout shows no map) for `none`, an
 * unknown or dropped code, a module URL that cannot be resolved or an
 * options provider that throws. The pool is empty by default.
 *
 * @internal The class is not public; its `adapters` argument is (see the constructor).
 * @since 0.9.0
 */
class MapAdapterPool implements ResetAfterRequestInterface
{
    public const NONE = 'none';

    private const KNOWN_KEYS = ['label', 'module', 'options'];

    /** @var array<string, array{label: string, module: string, options: MapAdapterOptionsInterface|null}>|null */
    private ?array $entries = null;

    /** @var string[] static origins of the module URLs resolved in this request */
    private array $staticOrigins = [];

    /**
     * @api
     * @param EntryRules $rules
     * @param LogOnce $logOnce
     * @param LoggerInterface $logger
     * @param array<string, mixed> $adapters
     */
    public function __construct(
        private readonly EntryRules $rules,
        private readonly LogOnce $logOnce,
        private readonly LoggerInterface $logger,
        private readonly array $adapters = []
    ) {
    }

    /**
     * The codes of the valid adapters with their translated labels.
     *
     * @return array<string, string>
     */
    public function getLabels(): array
    {
        $labels = [];
        foreach ($this->getEntries() as $code => $entry) {
            $labels[$code] = (string) __($entry['label']);
        }
        return $labels;
    }

    /**
     * The adapter of a code, in the shape the checkout reads (`map` option).
     *
     * @param string $code
     * @return array{adapter: string, moduleUrl: string|null, options: array<string, mixed>}
     */
    public function resolve(string $code): array
    {
        $none = ['adapter' => self::NONE, 'moduleUrl' => null, 'options' => []];
        $code = trim($code);
        if ($code === '' || $code === self::NONE) {
            return $none;
        }
        $entries = $this->getEntries();
        if (!isset($entries[$code])) {
            $this->logOnce->notice(
                'Hyperion checkout: the map adapter "' . $code . '" is not registered, no map is shown.',
                ['adapter' => $code]
            );
            return $none;
        }
        $entry = $entries[$code];
        try {
            $origin = null;
            $moduleUrl = $this->rules->moduleUrl($entry['module'], $origin);
            $options = $entry['options'] !== null ? $entry['options']->getOptions() : [];
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion checkout: the map adapter "' . $code . '" is unavailable, no map is shown', [
                'adapter' => $code,
                'exception' => $e,
            ]);
            return $none;
        }
        if ($origin !== null) {
            $this->staticOrigins[] = $origin;
        }
        return ['adapter' => $code, 'moduleUrl' => $moduleUrl, 'options' => $options];
    }

    /**
     * The static origins of the module URLs `resolve()` answered in this
     * request, for `hyperion.staticOrigins` (the checkout imports a module
     * only from the page origin or from one of those).
     *
     * @return string[]
     */
    public function getStaticOrigins(): array
    {
        return array_values(array_unique($this->staticOrigins));
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->staticOrigins = [];
    }

    /**
     * The valid entries by code.
     *
     * @return array<string, array{label: string, module: string, options: MapAdapterOptionsInterface|null}>
     */
    private function getEntries(): array
    {
        if ($this->entries !== null) {
            return $this->entries;
        }
        $entries = [];
        foreach ($this->adapters as $code => $item) {
            $code = (string) $code;
            try {
                $entries[$code] = $this->validate($code, $item);
            } catch (InvalidEntryException $e) {
                $this->logOnce->error(
                    'Hyperion checkout: map adapter "' . $code . '" dropped: ' . $e->getMessage(),
                    ['adapter' => $code]
                );
            }
        }
        return $this->entries = $entries;
    }

    /**
     * One item, validated.
     *
     * @param string $code
     * @param mixed $item
     * @return array{label: string, module: string, options: MapAdapterOptionsInterface|null}
     * @throws InvalidEntryException
     */
    private function validate(string $code, mixed $item): array
    {
        if (!is_array($item)) {
            throw new InvalidEntryException('the item is not an array');
        }
        $this->rules->assertName($code);
        if ($code === self::NONE) {
            throw new InvalidEntryException('the code "' . self::NONE . '" is reserved');
        }
        $this->rules->ignoreUnknownKeys('map adapter', $code, $item, self::KNOWN_KEYS);
        $module = $this->rules->module($item);
        if ($module === '') {
            throw new InvalidEntryException('"module" is required');
        }
        $options = $item['options'] ?? null;
        if ($options !== null && !$options instanceof MapAdapterOptionsInterface) {
            throw new InvalidEntryException('"options" must implement ' . MapAdapterOptionsInterface::class);
        }
        $label = isset($item['label']) && (is_string($item['label']) || $item['label'] instanceof \Stringable)
            ? trim((string) $item['label'])
            : '';
        return ['label' => $label !== '' ? $label : $code, 'module' => $module, 'options' => $options];
    }
}
