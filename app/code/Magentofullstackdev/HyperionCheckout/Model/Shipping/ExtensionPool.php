<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Shipping;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Extension\InvalidEntryException;
use Magentofullstackdev\HyperionCheckout\Model\Payment\LogOnce;
use Psr\Log\LoggerInterface;

/**
 * Shipping extensions of the checkout (a pickup point picker, a delivery
 * slot), registered as items of the `extensions` argument in
 * `etc/frontend/di.xml` and emitted as `hyperion.shippingExtensions`.
 *
 * Item keys:
 *   match             `carrier` and / or `method`: an exact code, `*`, or a
 *                     regular expression between slashes (`/locker_\w+/`), which must match the whole value.
 *                     Omitted only for the slots `after-methods` and
 *                     `replaces-address`, where it means "always".
 *   slot              `below-method`, `after-methods` or `replaces-address`
 *   tag, module       the custom element and the asset id that defines it
 *                     (`Vendor_Module::js/file.js`)
 *   kit               instead of `tag` and `module`: a first-party element of
 *                     the checkout bundle, one of `KITS`. A kit entry carries
 *                     no `tag`, `module`, `internal` or `builtin`; an unknown
 *                     kit drops the entry with one notice. Its static
 *                     `options` are written in snake_case and emitted in
 *                     camelCase (`KIT_OPTION_KEYS`, other keys unchanged); the
 *                     options of its `options_provider` are emitted as
 *                     returned. A `pickup-points` entry may name a map
 *                     adapter (`map_adapter`, a code of `MapAdapterPool`),
 *                     emitted as the `map` option, and its `endpoint` is a
 *                     storefront route path, never an absolute URL.
 *   required          Place Order waits until the element reports valid
 *   sort_order        lower first
 *   options           static options of the element
 *   options_provider  class name of an ExtensionOptionsProviderInterface
 *   value_provider    class name of a ShippingExtensionValueProviderInterface
 *   phrases           English source strings the element translates
 *   api_version       major of the extension API the element was written for
 *   internal          first-party entries only: exempt from the tag prefixes
 *
 * Validation follows `Model\Extension\EntryRules`: an unknown key is ignored
 * with a notice; an invalid or missing required key drops the entry (logged
 * once). An invalid `match` drops the entry too: its default ("always")
 * would show the element for every method. A provider that throws drops its
 * entry for that page (logged), `SkipExtensionException` drops it silently.
 *
 * A remembered cart (`Model\Cart\RememberedCart`: a customer's cart of a
 * session that is not signed in) gets its entries and their options but no
 * stored value: no value provider runs for it, so what the customer stored
 * (a courier note, a delivery date, the collector of a pickup) never reaches
 * whoever holds the persistent cart cookie.
 *
 * @internal The class is not public; its `extensions` argument is (see the constructor).
 */
class ExtensionPool
{
    public const SLOT_BELOW_METHOD = 'below-method';
    public const SLOT_AFTER_METHODS = 'after-methods';
    public const SLOT_REPLACES_ADDRESS = 'replaces-address';
    public const SLOTS = [self::SLOT_BELOW_METHOD, self::SLOT_AFTER_METHODS, self::SLOT_REPLACES_ADDRESS];
    /** Slots an entry may fill without a `match`. */
    public const SLOTS_WITHOUT_MATCH = [self::SLOT_AFTER_METHODS, self::SLOT_REPLACES_ADDRESS];
    public const SUMMARY_MAX_LINES = 3;

    public const KIT_PICKUP_POINTS = 'pickup-points';
    public const KIT_DELIVERY_DATE = 'delivery-date';
    public const KIT_DELIVERY_NOTE = 'delivery-note';
    public const KIT_STORE_PICKUP = 'store-pickup';
    /** The kits the checkout bundle ships. */
    public const KITS = [
        self::KIT_PICKUP_POINTS,
        self::KIT_DELIVERY_DATE,
        self::KIT_DELIVERY_NOTE,
        self::KIT_STORE_PICKUP,
    ];

    /**
     * The static option keys of each kit, as written in `di.xml` => as the
     * element reads them. A key that is not listed is emitted unchanged.
     */
    public const KIT_OPTION_KEYS = [
        self::KIT_PICKUP_POINTS => [
            'override_address' => 'overrideAddress',
            'separate_billing' => 'separateBilling',
            'search_by' => 'searchBy',
            'point_types' => 'pointTypes',
        ],
        self::KIT_DELIVERY_DATE => [],
        self::KIT_DELIVERY_NOTE => [
            'max_length' => 'maxLength',
            'leave_safe' => 'leaveSafe',
        ],
        self::KIT_STORE_PICKUP => [
            'website_code' => 'websiteCode',
            'search_radius_km' => 'searchRadiusKm',
            'search_limit' => 'searchLimit',
            'default_country_id' => 'defaultCountryId',
            'name_on_address' => 'nameOnAddress',
            'show_availability' => 'showAvailability',
            'distance_unit' => 'distanceUnit',
            'directions_url' => 'directionsUrl',
            'blocked_payment_methods' => 'blockedPaymentMethods',
        ],
    ];

    /** The static option of a `pickup-points` entry that names a map adapter. */
    private const MAP_ADAPTER_OPTION = 'map_adapter';
    /** Keys a kit entry may not carry: the element comes from the checkout bundle. */
    private const NOT_FOR_KITS = ['tag', 'module', 'internal', 'builtin'];
    private const VALUE_KEYS = ['address', 'information', 'summary', 'state'];
    private const KNOWN_KEYS = [
        'match', 'slot', 'tag', 'module', 'kit', 'internal', 'required', 'sort_order', 'options',
        'options_provider', 'value_provider', 'phrases', 'api_version',
    ];

    /** @var array<string, array<string, mixed>>|null validated static part, by name */
    private ?array $entries = null;

    /**
     * @api
     * @param EntryRules $rules
     * @param LogOnce $logOnce
     * @param LoggerInterface $logger
     * @param MapAdapterPool $mapAdapters
     * @param RememberedCart $rememberedCart
     * @param array<string, mixed> $extensions
     */
    public function __construct(
        private readonly EntryRules $rules,
        private readonly LogOnce $logOnce,
        private readonly LoggerInterface $logger,
        private readonly MapAdapterPool $mapAdapters,
        private readonly RememberedCart $rememberedCart,
        private readonly array $extensions = []
    ) {
    }

    /**
     * Whether any valid entry is registered.
     *
     * @return bool
     */
    public function hasEntries(): bool
    {
        return $this->getEntries() !== [];
    }

    /**
     * The entries for a quote, in the `ShippingExtensionConfig` shape, sorted.
     *
     * `$staticOrigins` receives the static origins the module URLs use,
     * those of the map adapters resolved while building included.
     *
     * @param CartInterface $quote
     * @param string[] $staticOrigins
     * @return array<int, array<string, mixed>>
     */
    public function build(CartInterface $quote, array &$staticOrigins = []): array
    {
        $result = [];
        $withValues = !$this->rememberedCart->isRemembered($quote);
        foreach ($this->getEntries() as $name => $entry) {
            $config = $this->buildOne($name, $entry, $quote, $withValues, $staticOrigins);
            if ($config !== null) {
                $result[] = $config;
            }
        }
        $staticOrigins = array_values(array_unique(array_merge($staticOrigins, $this->mapAdapters->getStaticOrigins())));
        return $result;
    }

    /**
     * The valid entries, sorted by sort order then name.
     *
     * @return array<string, array<string, mixed>>
     */
    public function getEntries(): array
    {
        if ($this->entries !== null) {
            return $this->entries;
        }
        $entries = [];
        foreach ($this->extensions as $name => $item) {
            $name = (string) $name;
            try {
                $entry = $this->validate($name, $item);
                if ($entry !== null) {
                    $entries[$name] = $entry;
                }
            } catch (InvalidEntryException $e) {
                $this->logOnce->error(
                    'Hyperion checkout: shipping extension "' . $name . '" dropped: ' . $e->getMessage(),
                    ['entry' => $name]
                );
            } catch (\Throwable $e) {
                $this->logger->error('Hyperion checkout: shipping extension validation failed', [
                    'entry' => $name,
                    'exception' => $e,
                ]);
            }
        }
        uksort($entries, static function (string $a, string $b) use ($entries): int {
            return [$entries[$a]['sort_order'], $a] <=> [$entries[$b]['sort_order'], $b];
        });
        return $this->entries = $entries;
    }

    /**
     * The static part of an item, null for an entry of an unknown kit (dropped with a notice).
     *
     * @param string $name
     * @param mixed $item
     * @return array<string, mixed>|null
     * @throws InvalidEntryException
     */
    private function validate(string $name, mixed $item): ?array
    {
        if (!is_array($item)) {
            throw new InvalidEntryException('the item is not an array');
        }
        $this->rules->assertName($name);

        $kit = $this->kit($item);
        $this->rules->ignoreUnknownKeys(EntryRules::POOL_SHIPPING, $name, $item, self::KNOWN_KEYS);
        if ($kit === null) {
            $module = $this->rules->module($item);
            $hasTag = isset($item['tag']) && $item['tag'] !== '';
            if ($module === '' || !$hasTag) {
                throw new InvalidEntryException('"module" and "tag" are required');
            }
            $internal = $this->rules->internal(EntryRules::POOL_SHIPPING, $name, $item, $module);
            $tag = $this->rules->tag($item['tag'], $internal);
        } else {
            if (!in_array($kit, self::KITS, true)) {
                $this->logOnce->notice(sprintf(
                    'Hyperion checkout: shipping extension "%s": the kit "%s" is not known, the entry is dropped.',
                    $name,
                    $kit
                ), ['entry' => $name, 'kit' => $kit]);
                return null;
            }
            $module = '';
            $tag = null;
        }

        $slot = isset($item['slot']) && is_string($item['slot']) ? $item['slot'] : '';
        if (!in_array($slot, self::SLOTS, true)) {
            throw new InvalidEntryException('the slot must be one of ' . implode(', ', self::SLOTS));
        }
        $match = $this->match($item['match'] ?? null);
        if ($match === null && !in_array($slot, self::SLOTS_WITHOUT_MATCH, true)) {
            throw new InvalidEntryException('the slot "' . $slot . '" needs a "match"');
        }

        return [
            'match' => $match,
            'slot' => $slot,
            'tag' => $tag,
            'module' => $module,
            'kit' => $kit,
            'api_version' => $this->rules->apiVersion($item),
            'required' => EntryRules::isTrue($item['required'] ?? false),
            'sort_order' => (int) ($item['sort_order'] ?? 0),
            'options' => $this->rules->options($item),
            'options_provider' => $this->rules->className($item, 'options_provider'),
            'value_provider' => $this->rules->className($item, 'value_provider'),
            'phrases' => $item['phrases'] ?? [],
        ];
    }

    /**
     * The `kit` of an item, null when it has none.
     *
     * A kit entry that also carries a key of a `module` + `tag` entry is refused.
     *
     * @param array<mixed> $item
     * @return string|null
     * @throws InvalidEntryException
     */
    private function kit(array $item): ?string
    {
        $kit = $item['kit'] ?? null;
        if ($kit === null || $kit === '') {
            return null;
        }
        if (!is_string($kit) || trim($kit) === '') {
            throw new InvalidEntryException('"kit" must be a kit id');
        }
        $module = isset($item['module']) && $item['module'] !== '';
        $tag = isset($item['tag']) && $item['tag'] !== '';
        if ($module || $tag) {
            throw new InvalidEntryException('an entry declares either "kit" or "module" and "tag", not both');
        }
        foreach (self::NOT_FOR_KITS as $key) {
            if (array_key_exists($key, $item)) {
                throw new InvalidEntryException('a kit entry may not carry "' . $key . '"');
            }
        }
        return trim($kit);
    }

    /**
     * The normalized `match`, null when the item has none.
     *
     * @param mixed $match
     * @return array{carrier: string|null, method: string|null}|null
     * @throws InvalidEntryException
     */
    private function match(mixed $match): ?array
    {
        if ($match === null || $match === [] || $match === '') {
            return null;
        }
        if (!is_array($match)) {
            throw new InvalidEntryException('"match" must be an array with "carrier" and / or "method"');
        }
        $parts = [];
        foreach (['carrier', 'method'] as $key) {
            $rule = $match[$key] ?? null;
            if ($rule === null || $rule === '') {
                $parts[$key] = null;
                continue;
            }
            if (!is_string($rule)) {
                throw new InvalidEntryException('"match.' . $key . '" must be a string');
            }
            $rule = trim($rule);
            if (strlen($rule) > 2 && str_starts_with($rule, '/') && str_ends_with($rule, '/')) {
                if (!$this->rules->isValidPattern(substr($rule, 1, -1))) {
                    throw new InvalidEntryException('"match.' . $key . '" is not a valid regular expression');
                }
            } elseif ($rule !== '*' && !preg_match('/^[A-Za-z0-9_\-.]+$/', $rule)) {
                throw new InvalidEntryException(
                    '"match.' . $key . '" must be a code, "*" or a regular expression between slashes'
                );
            }
            $parts[$key] = $rule;
        }
        if ($parts['carrier'] === null && $parts['method'] === null) {
            throw new InvalidEntryException('"match" must name a "carrier" or a "method"');
        }
        return $parts;
    }

    /**
     * One entry for one quote, null when it is dropped for this page.
     *
     * @param string $name
     * @param array<string, mixed> $entry
     * @param CartInterface $quote
     * @param bool $withValue whether the value provider may run (false for a remembered cart)
     * @param string[] $staticOrigins
     * @return array<string, mixed>|null
     */
    private function buildOne(
        string $name,
        array $entry,
        CartInterface $quote,
        bool $withValue,
        array &$staticOrigins
    ): ?array {
        try {
            $origin = null;
            if ($entry['kit'] === null) {
                $moduleUrl = $this->rules->moduleUrl($entry['module'], $origin);
                $options = $this->rules->resolveOptions($entry['options_provider'], $entry['options'], $quote);
            } else {
                $moduleUrl = null;
                $options = $this->rules->resolveOptions(
                    $entry['options_provider'],
                    $this->kitOptions($entry['kit'], $entry['options']),
                    $quote
                );
                $this->assertKitOptions($entry['kit'], $options);
            }
            $value = $withValue
                ? $this->value($this->rules->resolveValue($entry['value_provider'], $quote))
                : null;
        } catch (SkipExtensionException $e) {
            return null;
        } catch (InvalidEntryException $e) {
            $this->logOnce->error(
                'Hyperion checkout: shipping extension "' . $name . '" dropped: ' . $e->getMessage(),
                ['entry' => $name]
            );
            return null;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion checkout: a shipping extension provider failed, the entry is skipped', [
                'entry' => $name,
                'exception' => $e,
            ]);
            return null;
        }
        if ($origin !== null) {
            $staticOrigins[] = $origin;
        }

        return [
            'id' => $name,
            'match' => $entry['match'],
            'slot' => $entry['slot'],
            'tag' => $entry['tag'],
            'moduleUrl' => $moduleUrl,
            'kit' => $entry['kit'],
            'apiVersion' => $entry['api_version'],
            'required' => $entry['required'],
            'sortOrder' => $entry['sort_order'],
            'options' => (object) $options,
            'phrases' => (object) $this->rules->phrases(['phrases' => $entry['phrases']]),
            'value' => $value,
        ];
    }

    /**
     * The static options of a kit entry with the keys the element reads.
     *
     * @param string $kit
     * @param array<string, mixed> $options
     * @return array<string, mixed>
     */
    private function kitOptions(string $kit, array $options): array
    {
        $keys = self::KIT_OPTION_KEYS[$kit] ?? [];
        $result = [];
        foreach ($options as $key => $option) {
            if ($kit === self::KIT_PICKUP_POINTS && $key === self::MAP_ADAPTER_OPTION) {
                $map = $this->mapAdapters->resolve(is_string($option) ? $option : '');
                $map['options'] = (object) $map['options'];
                $result['map'] = $map;
                continue;
            }
            $result[$keys[$key] ?? $key] = $option;
        }
        return $result;
    }

    /**
     * Refuses kit options the element must never receive: an absolute
     * `endpoint` of the `pickup-points` kit (its requests stay on the store's
     * origin; a carrier API on another host is reached through the carrier's
     * own storefront route).
     *
     * @param string $kit
     * @param array<string, mixed> $options
     * @return void
     * @throws InvalidEntryException
     */
    private function assertKitOptions(string $kit, array $options): void
    {
        if ($kit !== self::KIT_PICKUP_POINTS || !array_key_exists('endpoint', $options)) {
            return;
        }
        $endpoint = $options['endpoint'];
        if (!is_string($endpoint)
            || preg_match('#^\s*([a-z][a-z0-9+.\-]*:|[/\\\\]{2})#i', $endpoint)
        ) {
            throw new InvalidEntryException('"endpoint" must be a storefront route path, not an absolute URL');
        }
    }

    /**
     * The value a provider returned, reduced to the keys of `ShippingExtensionValue`.
     *
     * @param array<string, mixed>|null $value
     * @return array<string, mixed>|null
     * @throws InvalidEntryException
     */
    private function value(?array $value): ?array
    {
        if ($value === null) {
            return null;
        }
        $value = array_intersect_key($value, array_flip(self::VALUE_KEYS));
        foreach (['address', 'information'] as $key) {
            if (isset($value[$key]) && !is_array($value[$key])) {
                throw new InvalidEntryException('the value "' . $key . '" must be an object');
            }
        }
        if (isset($value['summary'])) {
            $summary = $value['summary'];
            if (!is_array($summary) || !is_string($summary['label'] ?? null)) {
                throw new InvalidEntryException('the value "summary" needs a "label"');
            }
            $lines = [];
            foreach ((array) ($summary['lines'] ?? []) as $line) {
                if (is_scalar($line)) {
                    $lines[] = (string) $line;
                }
            }
            $value['summary'] = [
                'label' => $summary['label'],
                'lines' => array_slice($lines, 0, self::SUMMARY_MAX_LINES),
            ];
        }
        return $value === [] ? null : $value;
    }
}
