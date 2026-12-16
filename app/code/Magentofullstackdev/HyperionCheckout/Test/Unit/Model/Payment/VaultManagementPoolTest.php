<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment;

use Magento\Framework\App\CacheInterface;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Phrase;
use Magento\Framework\Phrase\RendererInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Asset\Repository as AssetRepository;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionCheckout\Api\VaultManagementProviderInterface;
use Magentofullstackdev\HyperionCheckout\Model\Extension\EntryRules;
use Magentofullstackdev\HyperionCheckout\Model\Payment\LogOnce;
use Magentofullstackdev\HyperionCheckout\Model\Payment\VaultManagementPool;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\AbstractLogger;
use Psr\Log\LoggerInterface;

/**
 * The vault management pool validates its di.xml items like the other
 * extension pools, keeps only the entries of active methods, asks the
 * providers and answers each entry in the shape the account page prints.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\VaultManagementPool
 */
class VaultManagementPoolTest extends TestCase
{
    private const STORE = 'https://shop.test/';
    private const STATIC = 'https://static.shop.test/static/';

    /** @var array<string, object> */
    private array $providers = [];

    private ?RendererInterface $renderer = null;

    /** @var array<int, array{0: string, 1: string}> level and message of every line written */
    private array $lines = [];

    protected function setUp(): void
    {
        $this->renderer = Phrase::getRenderer();
        $translator = $this->createStub(RendererInterface::class);
        $translator->method('render')->willReturnCallback(
            static fn (array $source): string => [
                'Add a card' => 'Aggiungi una carta',
                'Card number' => 'Numero della carta',
            ][$source[0]] ?? $source[0]
        );
        Phrase::setRenderer($translator);
    }

    protected function tearDown(): void
    {
        if ($this->renderer !== null) {
            Phrase::setRenderer($this->renderer);
        }
    }

    public function testAnElementEntryIsEmittedInTheFrozenShapeWithItsTextsTranslatedNow(): void
    {
        $entries = $this->pool(['vendor_psp_vault' => $this->element([
            'options' => ['brand' => 'PSP'],
            'phrases' => ['card_number' => 'Card number'],
        ])])->getEntries(['vendor_psp']);

        self::assertSame([[
            'id' => 'vendor_psp_vault',
            'method' => 'vendor_psp',
            'label' => 'Aggiungi una carta',
            'url' => null,
            'tag' => 'vendor-psp-vault',
            'moduleUrl' => self::STATIC . 'frontend/Vendor/theme/en_US/Vendor_Psp/js/hyperion/vault.js',
            'builtin' => null,
            'apiVersion' => '1',
            'sortOrder' => 20,
            'options' => ['brand' => 'PSP'],
            'phrases' => ['Card number' => 'Numero della carta'],
        ]], $entries);
    }

    public function testARouteEntryIsALinkWithoutClientCode(): void
    {
        $entries = $this->pool(['vendor_psp_page' => [
            'method' => 'vendor_psp',
            'label' => 'Add a card',
            'route' => 'vendorpsp/vault/add',
            'sort_order' => '5',
        ]])->getEntries(['vendor_psp']);

        self::assertSame([[
            'id' => 'vendor_psp_page',
            'method' => 'vendor_psp',
            'label' => 'Aggiungi una carta',
            'url' => self::STORE . 'vendorpsp/vault/add/',
            'tag' => null,
            'moduleUrl' => null,
            'builtin' => null,
            'apiVersion' => '1',
            'sortOrder' => 5,
            'options' => [],
            'phrases' => [],
        ]], $entries);
    }

    public function testAnEntryOfAMethodThatIsNotActiveIsNotEmittedAndItsProviderIsNotAsked(): void
    {
        $provider = $this->createMock(VaultManagementProviderInterface::class);
        $provider->expects(self::never())->method('isAvailable');
        $this->providers['Vendor\Psp\Provider'] = $provider;

        $pool = $this->pool([
            'vendor_psp_vault' => $this->element(['provider' => 'Vendor\Psp\Provider']),
        ]);

        self::assertSame([], $pool->getEntries(['checkmo', 'braintree']));
        self::assertSame([], $pool->getEntries([]));
    }

    public function testAnEntryWhoseProviderSaysUnavailableIsNotEmitted(): void
    {
        $this->providers['Vendor\Psp\Provider'] = $this->provider(false, ['ignored' => true]);

        $pool = $this->pool([
            'vendor_psp_vault' => $this->element(['provider' => 'Vendor\Psp\Provider']),
        ]);

        self::assertSame([], $pool->getEntries(['vendor_psp']));
    }

    public function testAProviderAddsItsOptionsOverTheStaticOnes(): void
    {
        $this->providers['Vendor\Psp\Provider'] = $this->provider(true, ['brand' => 'Dynamic', 'key' => 'pk']);

        $entries = $this->pool([
            'vendor_psp_vault' => $this->element([
                'provider' => 'Vendor\Psp\Provider',
                'options' => ['brand' => 'Static', 'size' => 'large'],
            ]),
        ])->getEntries(['vendor_psp']);

        self::assertSame(['brand' => 'Dynamic', 'size' => 'large', 'key' => 'pk'], $entries[0]['options']);
    }

    public function testTheBraintreeEntriesOfTheModuleAreFirstPartyFormsOfTheBuiltInElement(): void
    {
        $providers = $this->moduleProviders();
        $this->providers[(string) $providers['braintree_card']['provider']] = $this->provider(true, ['clientToken' => 'c']);
        $this->providers[(string) $providers['braintree_paypal']['provider']] = $this->provider(true, ['clientToken' => 'p']);

        $entries = $this->pool($providers, $this->recorder())->getEntries(['braintree', 'braintree_paypal']);

        self::assertSame([], $this->lines, 'the items are valid');
        self::assertSame(['braintree_card', 'braintree_paypal'], array_column($entries, 'id'));
        foreach ($entries as $entry) {
            self::assertSame('hyperion-vault-add-braintree', $entry['tag']);
            self::assertSame('hyperion-vault-add-braintree', $entry['builtin']);
            self::assertNull($entry['moduleUrl']);
        }
        self::assertSame('Aggiungi una carta', $entries[0]['label']);
        self::assertSame(['mode' => 'card', 'clientToken' => 'c'], $entries[0]['options']);
        self::assertSame('Add a PayPal account', $entries[1]['label']);
        self::assertSame(['mode' => 'paypal', 'clientToken' => 'p'], $entries[1]['options']);
        self::assertNotSame($providers['braintree_card']['provider'], $providers['braintree_paypal']['provider']);
    }

    public function testEntriesAreSortedBySortOrderThenName(): void
    {
        $pool = $this->pool([
            'zeta' => $this->element(['sort_order' => 5, 'tag' => 'vendor-zeta']),
            'alpha' => $this->element(['sort_order' => 30, 'tag' => 'vendor-alpha']),
            'beta' => $this->element(['sort_order' => 5, 'tag' => 'vendor-beta']),
        ]);

        self::assertSame(['beta', 'zeta', 'alpha'], array_column($pool->getEntries(['vendor_psp']), 'id'));
    }

    /**
     * @return array<string, array{0: array<string, mixed>}>
     */
    public static function invalidItems(): array
    {
        return [
            'no method' => [['method' => null]],
            'method not a code' => [['method' => 'vendor psp']],
            'no label' => [['label' => null]],
            'empty label' => [['label' => '  ']],
            'route and tag' => [['route' => 'vendorpsp/vault/add']],
            'neither route nor tag' => [['tag' => null, 'module' => null]],
            'route with a scheme' => [['tag' => null, 'module' => null, 'route' => 'https://pay.example/add']],
            'route with a query' => [['tag' => null, 'module' => null, 'route' => 'vendorpsp/vault/add?x=1']],
            'reserved tag prefix' => [['tag' => 'hyperion-vault-psp']],
            'not a custom element name' => [['tag' => 'psp']],
            'tag without module or builtin' => [['module' => null]],
            'builtin outside the first-party list' => [
                ['module' => null, 'internal' => true, 'builtin' => 'vendor-chunk', 'tag' => 'vendor-psp-vault'],
            ],
            'module not an asset id' => [['module' => 'https://cdn.example/vault.js']],
            'unsupported api version' => [['api_version' => '2']],
        ];
    }

    /**
     * @param array<string, mixed> $override
     */
    #[DataProvider('invalidItems')]
    public function testAnInvalidEntryIsDroppedWithOneErrorAndTheOthersStay(array $override): void
    {
        $pool = $this->pool([
            'broken' => $this->element($override),
            'fine' => $this->element(['tag' => 'vendor-fine']),
        ], $this->recorder());

        self::assertSame(['fine'], array_column($pool->getEntries(['vendor_psp']), 'id'));
        self::assertNotSame([], $this->linesOf('error'));
    }

    public function testABrokenProviderCostsOnlyItsOwnEntry(): void
    {
        $this->providers['Vendor\Broken\Provider'] = new class implements VaultManagementProviderInterface {
            public function isAvailable(): bool
            {
                throw new \RuntimeException('gateway down');
            }

            public function getOptions(): array
            {
                return [];
            }
        };
        $this->providers['Vendor\Wrong\Provider'] = new \stdClass();

        $pool = $this->pool([
            'broken' => $this->element(['provider' => 'Vendor\Broken\Provider', 'tag' => 'vendor-broken']),
            'wrong' => $this->element(['provider' => 'Vendor\Wrong\Provider', 'tag' => 'vendor-wrong']),
            'missing' => $this->element(['provider' => 'Vendor\Missing\Provider', 'tag' => 'vendor-missing']),
            'fine' => $this->element(['tag' => 'vendor-fine']),
        ], $this->recorder());

        self::assertSame(['fine'], array_column($pool->getEntries(['vendor_psp']), 'id'));
        self::assertCount(3, $this->linesOf('error'));
    }

    public function testAProviderThatSkipsDropsItsEntryWithoutALogLine(): void
    {
        $this->providers['Vendor\Skip\Provider'] = new class implements VaultManagementProviderInterface {
            public function isAvailable(): bool
            {
                throw new SkipExtensionException('not for this store');
            }

            public function getOptions(): array
            {
                return [];
            }
        };

        $pool = $this->pool([
            'skip' => $this->element(['provider' => 'Vendor\Skip\Provider', 'tag' => 'vendor-skip']),
            'fine' => $this->element(['tag' => 'vendor-fine']),
        ], $this->recorder());

        self::assertSame(['fine'], array_column($pool->getEntries(['vendor_psp']), 'id'));
        self::assertSame([], $this->linesOf('error'));
    }

    public function testAnUnknownKeyIsIgnoredWithOneNotice(): void
    {
        $pool = $this->pool(['psp' => $this->element(['colour' => 'gold'])], $this->recorder());

        self::assertSame(['psp'], array_column($pool->getEntries(['vendor_psp']), 'id'));
        self::assertSame(['psp'], array_column($pool->getEntries(['vendor_psp']), 'id'));
        $notices = $this->linesOf('notice');
        self::assertCount(1, $notices);
        self::assertStringContainsString('"colour"', $notices[0]);
    }

    public function testAModuleUrlOnAnotherOriginIsRefused(): void
    {
        $assets = $this->createStub(AssetRepository::class);
        $assets->method('getUrlWithParams')->willReturnCallback(static fn (string $id): string => str_contains($id, 'Evil')
            ? 'https://cdn.evil.example/vault.js'
            : self::STORE . 'static/' . str_replace('::', '/', $id));

        $entries = $this->pool([
            'evil' => $this->element(['module' => 'Vendor_Evil::vault.js', 'tag' => 'vendor-evil']),
            'own' => $this->element(['module' => 'Vendor_Own::vault.js', 'tag' => 'vendor-own']),
        ], $this->recorder(), $assets)->getEntries(['vendor_psp']);

        self::assertSame(['own'], array_column($entries, 'id'));
        self::assertCount(1, $this->linesOf('error'));
    }

    /**
     * @param array<string, mixed> $override
     * @return array<string, mixed>
     */
    private function element(array $override = []): array
    {
        $item = array_replace([
            'method' => 'vendor_psp',
            'label' => 'Add a card',
            'tag' => 'vendor-psp-vault',
            'module' => 'Vendor_Psp::js/hyperion/vault.js',
            'sort_order' => '20',
        ], $override);

        return array_filter($item, static fn ($value): bool => $value !== null);
    }

    /**
     * The `providers` items of the module's `etc/frontend/di.xml`, as the object manager hands them over.
     *
     * @return array<string, array<string, mixed>>
     */
    private function moduleProviders(): array
    {
        $xml = simplexml_load_file(dirname(__DIR__, 4) . '/etc/frontend/di.xml');
        self::assertNotFalse($xml);
        $argument = $xml->xpath(
            '/config/type[@name="' . VaultManagementPool::class . '"]/arguments/argument[@name="providers"]'
        ) ?: [];
        self::assertCount(1, $argument);
        $read = static function (\SimpleXMLElement $node) use (&$read): array {
            $items = [];
            foreach ($node->item as $item) {
                $type = (string) $item->attributes('xsi', true)->type;
                $items[(string) $item['name']] = match ($type) {
                    'array' => $read($item),
                    'boolean' => (string) $item === 'true',
                    default => (string) $item,
                };
            }
            return $items;
        };
        return $read($argument[0]);
    }

    /**
     * @param array<string, mixed> $options
     */
    private function provider(bool $available, array $options): VaultManagementProviderInterface
    {
        $provider = $this->createStub(VaultManagementProviderInterface::class);
        $provider->method('isAvailable')->willReturn($available);
        $provider->method('getOptions')->willReturn($options);
        return $provider;
    }

    private function recorder(): LoggerInterface
    {
        $record = function (string $level, string $message): void {
            $this->lines[] = [$level, $message];
        };

        return new class ($record) extends AbstractLogger {
            /** @var callable */
            private $record;

            public function __construct(callable $record)
            {
                $this->record = $record;
            }

            public function log($level, string|\Stringable $message, array $context = []): void
            {
                ($this->record)((string) $level, (string) $message);
            }
        };
    }

    /**
     * @return string[]
     */
    private function linesOf(string $level): array
    {
        return array_values(array_map(
            static fn (array $line): string => $line[1],
            array_filter($this->lines, static fn (array $line): bool => $line[0] === $level)
        ));
    }

    /**
     * @param array<string, mixed> $providers
     */
    private function pool(
        array $providers,
        ?LoggerInterface $logger = null,
        ?AssetRepository $assets = null
    ): VaultManagementPool {
        if ($assets === null) {
            $assets = $this->createStub(AssetRepository::class);
            $assets->method('getUrlWithParams')->willReturnCallback(
                static fn (string $id): string => self::STATIC . 'frontend/Vendor/theme/en_US/' . str_replace('::', '/', $id)
            );
        }
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturnCallback(function (string $class): object {
            if (!isset($this->providers[$class])) {
                throw new \ReflectionException('Class "' . $class . '" does not exist');
            }
            return $this->providers[$class];
        });
        $store = $this->createStub(Store::class);
        $store->method('isCurrentlySecure')->willReturn(true);
        $store->method('getBaseUrl')->willReturnCallback(
            static fn (string $type): string => $type === UrlInterface::URL_TYPE_STATIC ? self::STATIC : self::STORE
        );
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $cache = $this->createStub(CacheInterface::class);
        $cache->method('load')->willReturn(false);
        $urls = $this->createStub(UrlInterface::class);
        $urls->method('getUrl')->willReturnCallback(static fn (string $route): string => self::STORE . $route . '/');

        $log = new LogOnce($logger ?? $this->createStub(LoggerInterface::class), $cache);

        return new VaultManagementPool(
            new EntryRules($objectManager, $assets, $storeManager, $log),
            $log,
            $objectManager,
            $urls,
            $providers
        );
    }
}
