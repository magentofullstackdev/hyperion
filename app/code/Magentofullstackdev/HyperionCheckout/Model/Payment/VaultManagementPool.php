<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Payment;

use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\UrlInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionCheckout\Api\VaultManagementProviderInterface;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Extension\InvalidEntryException;

/**
 * The ways a customer adds a stored payment method from the Stored Payment
 * Methods page of the account (`Magento_Vault::cards_list.phtml`), registered
 * as items of the `providers` argument in `etc/frontend/di.xml` (declared in
 * that scope only: a module adds its item in its own `etc/frontend/di.xml`).
 *
 * Item keys:
 *   method       payment method code the entry adds tokens for (required);
 *                an entry whose method is not active on the store view is
 *                not shown
 *   label        text of the button or link (required, `translate="true"`;
 *                translated when the page renders)
 *   route        a Magento route path (`vendor/vault/add`): the entry is a
 *                plain link to that page, no script
 *   tag          custom element the module defines, with
 *   module       its asset id `Vendor_Module::path.js` (or, first-party
 *                only, `internal` true plus `builtin`); exactly one of
 *                `route` and `tag` is required
 *   sort_order   position on the page, lowest first
 *   provider     optional class name of a VaultManagementProviderInterface
 *   options      static options of the element
 *   phrases      English source strings, emitted as English source =>
 *                translation in the locale of the request
 *   api_version  major of the extension API the element was written for
 *
 * The shared rules of the extension pools (`Model\Extension\EntryRules`)
 * apply: an unknown key is ignored with one notice, an invalid required
 * value drops the entry with one error line (once per configuration cache
 * lifetime), `internal` is honored only for first-party entries. A provider
 * that throws, or a class that is no provider, drops its own entry for that
 * render; `SkipExtensionException` drops it silently. Nothing here ever
 * breaks the page.
 *
 * The page loads an element entry's module only when the customer presses
 * its button (`<hyperion-vault-add>` of the theme), never with the page.
 *
 * @internal The class is not public; its `providers` argument is (see the constructor).
 * @since 0.9.0
 */
class VaultManagementPool
{
    public const KNOWN_KEYS = [
        'method', 'label', 'route', 'tag', 'module', 'builtin', 'internal', 'sort_order', 'provider',
        'options', 'phrases', 'api_version',
    ];

    private const METHOD_PATTERN = '/^[A-Za-z0-9_]+$/';
    private const ROUTE_PATTERN = '#^[A-Za-z0-9_\-]+(/[A-Za-z0-9_\-]+){0,2}$#';

    /**
     * @var array<string, array<string, mixed>>|null validated static part, by name
     */
    private ?array $entries = null;

    /**
     * @api
     * @param EntryRules $rules
     * @param LogOnce $log
     * @param ObjectManagerInterface $objectManager
     * @param UrlInterface $urlBuilder
     * @param array<string, mixed> $providers
     */
    public function __construct(
        private readonly EntryRules $rules,
        private readonly LogOnce $log,
        private readonly ObjectManagerInterface $objectManager,
        private readonly UrlInterface $urlBuilder,
        private readonly array $providers = []
    ) {
    }

    /**
     * The available entries whose method is one of `$activeMethods`, sorted,
     * in the shape the page prints: id, method, label, url, tag, moduleUrl,
     * builtin, apiVersion, sortOrder, options, phrases. `url` is set for a
     * route entry only; `tag`, `moduleUrl` and `builtin` for an element
     * entry only (the other keys are null).
     *
     * @param string[] $activeMethods payment method codes active on the store view
     * @return array<int, array<string, mixed>>
     */
    public function getEntries(array $activeMethods): array
    {
        $entries = [];
        foreach ($this->validEntries() as $name => $entry) {
            if (!in_array($entry['method'], $activeMethods, true)) {
                continue;
            }
            $built = $this->build($name, $entry);
            if ($built !== null) {
                $entries[] = $built;
            }
        }
        return $entries;
    }

    /**
     * The valid entries, sorted by sort order then name.
     *
     * @return array<string, array<string, mixed>>
     */
    private function validEntries(): array
    {
        if ($this->entries !== null) {
            return $this->entries;
        }

        $entries = [];
        foreach ($this->providers as $name => $item) {
            $name = (string) $name;
            try {
                $entries[$name] = $this->validate($name, $item);
            } catch (InvalidEntryException $e) {
                $this->drop($name, $e->getMessage());
            } catch (\Throwable $e) {
                $this->log->error('Hyperion checkout: vault management entry "' . $name
                    . '" dropped: validation failed.', ['exception' => $e]);
            }
        }
        uksort($entries, static function (string $a, string $b) use ($entries): int {
            return [$entries[$a]['sort_order'], $a] <=> [$entries[$b]['sort_order'], $b];
        });

        return $this->entries = $entries;
    }

    /**
     * The static part of an item.
     *
     * @param string $name
     * @param mixed $item
     * @return array<string, mixed>
     * @throws InvalidEntryException when the entry must be dropped
     */
    private function validate(string $name, mixed $item): array
    {
        if (!is_array($item)) {
            throw new InvalidEntryException('the item is not an array');
        }
        $this->rules->assertName($name);
        $this->rules->ignoreUnknownKeys(EntryRules::POOL_VAULT, $name, $item, self::KNOWN_KEYS);

        $method = $this->string($item, 'method');
        if ($method === '' || !preg_match(self::METHOD_PATTERN, $method)) {
            throw new InvalidEntryException('"method" must be a payment method code');
        }
        $label = $this->string($item, 'label');
        if ($label === '') {
            throw new InvalidEntryException('"label" is required');
        }

        $route = $this->string($item, 'route');
        $hasElementKey = isset($item['tag']) || isset($item['module']) || isset($item['builtin']);
        if (($route !== '') === $hasElementKey) {
            throw new InvalidEntryException(
                'exactly one of "route" and "tag" (with "module" or "builtin") is required'
            );
        }
        $tag = null;
        $module = '';
        $builtin = '';
        if ($route !== '') {
            if (!preg_match(self::ROUTE_PATTERN, $route)) {
                throw new InvalidEntryException('"route" "' . $route . '" is not a route path like vendor/vault/add');
            }
        } else {
            $module = $this->rules->module($item);
            $internal = $this->rules->internal(EntryRules::POOL_VAULT, $name, $item, $module);
            $builtin = $this->rules->builtin(EntryRules::POOL_VAULT, $name, $item, $internal, $module);
            if (($module === '') === ($builtin === '')) {
                throw new InvalidEntryException('exactly one of "module" and "builtin" is required');
            }
            $tag = $this->rules->tag($item['tag'] ?? null, $internal);
        }

        return [
            'method' => $method,
            'label' => $label,
            'route' => $route,
            'tag' => $tag,
            'module' => $module,
            'builtin' => $builtin,
            'api_version' => $this->rules->apiVersion($item),
            'sort_order' => (int) ($item['sort_order'] ?? 0),
            'provider' => $this->rules->className($item, 'provider'),
            'options' => $this->rules->options($item),
            'phrases' => ['phrases' => (array) ($item['phrases'] ?? [])],
        ];
    }

    /**
     * One entry for one render, null when its provider declines, skips or
     * fails, or its module URL is refused.
     *
     * @param string $name
     * @param array<string, mixed> $entry
     * @return array<string, mixed>|null
     */
    private function build(string $name, array $entry): ?array
    {
        $moduleUrl = null;
        if ($entry['module'] !== '') {
            try {
                $moduleUrl = $this->rules->moduleUrl($entry['module']);
            } catch (InvalidEntryException $e) {
                $this->drop($name, $e->getMessage());
                return null;
            }
        }

        $options = $entry['options'];
        if ($entry['provider'] !== '') {
            try {
                $provider = $this->objectManager->get($entry['provider']);
                if (!$provider instanceof VaultManagementProviderInterface) {
                    $this->drop($name, '"' . $entry['provider'] . '" does not implement '
                        . VaultManagementProviderInterface::class);
                    return null;
                }
                if (!$provider->isAvailable()) {
                    return null;
                }
                $options = array_replace($options, $provider->getOptions());
            } catch (SkipExtensionException $e) {
                return null;
            } catch (\Throwable $e) {
                $this->log->error(sprintf(
                    'Hyperion checkout: vault management entry "%s" skipped: the provider failed (%s).',
                    $name,
                    $e->getMessage()
                ), ['exception' => $e]);
                return null;
            }
        }

        $isRoute = $entry['route'] !== '';
        return [
            'id' => $name,
            'method' => $entry['method'],
            'label' => (string) __($entry['label']),
            'url' => $isRoute ? (string) $this->urlBuilder->getUrl($entry['route'], ['_secure' => true]) : null,
            'tag' => $isRoute ? null : $entry['tag'],
            'moduleUrl' => $moduleUrl,
            'builtin' => $entry['builtin'] !== '' ? $entry['builtin'] : null,
            'apiVersion' => $entry['api_version'],
            'sortOrder' => $entry['sort_order'],
            'options' => $options,
            'phrases' => $this->rules->phrases($entry['phrases']),
        ];
    }

    /**
     * A trimmed string item, '' when absent or not a string.
     *
     * @param array<mixed> $item
     * @param string $key
     * @return string
     */
    private function string(array $item, string $key): string
    {
        $value = $item[$key] ?? null;
        if ($value instanceof \Stringable) {
            $value = (string) $value;
        }
        return is_string($value) ? trim($value) : '';
    }

    /**
     * Log, once, why an entry is dropped.
     *
     * @param string $name
     * @param string $reason
     * @return void
     */
    private function drop(string $name, string $reason): void
    {
        $this->log->error(sprintf('Hyperion checkout: vault management entry "%s" dropped: %s.', $name, $reason));
    }
}
