<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Store\Block\Switcher;
use Magento\Store\Model\Group;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magento\Store\Model\Website;
use Magento\Store\ViewModel\SwitcherUrlProvider;
use Magentofullstackdev\HyperionCore\ViewModel\StoreSwitcher;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The entries of the store switcher in its three scopes: core's store groups, the store
 * views of the current website, the store views of every website. Inactive store views
 * are never listed, the current one is marked and has no link.
 *
 * Catalog: website "Main" (id 1) with group "Main Store" (en, fr, an inactive de) and
 * group "Outlet" (outlet); website "Europe" (id 2) with group "Europe Store" (it).
 * The shopper is on "en". Locales: en and outlet en_US, fr fr_FR, de de_DE, it it_IT.
 *
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\StoreSwitcher
 */
class StoreSwitcherTest extends TestCase
{
    /** @var array<string, Store> */
    private array $stores = [];

    /** @var array<string, Group> */
    private array $groups = [];

    /** @var array<string, Website> */
    private array $websites = [];

    /** @var array<int, string> store id => general/locale/code */
    private array $locales = [1 => 'en_US', 2 => 'fr_FR', 3 => 'de_DE', 4 => 'en_US', 5 => 'it_IT'];

    protected function setUp(): void
    {
        // The sort order comes first (French before English), the name breaks a tie.
        $this->stores = [
            'en' => $this->store(1, 'English', true, 2),
            'fr' => $this->store(2, 'French', true, 1),
            'de' => $this->store(3, 'Deutsch', false, 0),
            'outlet' => $this->store(4, 'Outlet English', true, 0),
            'it' => $this->store(5, 'Italiano', true, 0),
        ];
        $this->groups = [
            'main' => $this->group(1, 1, 'Main Store', ['fr', 'de', 'en'], 'en'),
            'outlet' => $this->group(2, 1, 'Outlet', ['outlet'], 'outlet'),
            'europe' => $this->group(3, 2, 'Europe Store', ['it'], 'it'),
        ];
        $this->websites = [
            'main' => $this->website(1, 'Main', ['en', 'fr', 'de', 'outlet']),
            'europe' => $this->website(2, 'Europe', ['it']),
        ];
    }

    public function testTheGroupScopeListsTheGroupsOfTheWebsiteLinkedToTheirDefaultStore(): void
    {
        $block = $this->createStub(Switcher::class);
        $block->method('getCurrentGroupId')->willReturn('1');
        $block->method('getGroups')->willReturn([$this->groups['main'], $this->groups['outlet']]);

        // A group name is not written in the language of the group's default
        // store view, so a group entry carries no language tag.
        self::assertSame(
            [['label' => '', 'entries' => [
                ['name' => 'Main Store', 'url' => '', 'current' => true, 'lang' => ''],
                ['name' => 'Outlet', 'url' => 'https://shop.test/stores/store/redirect/to/4', 'current' => false, 'lang' => ''],
            ]]],
            $this->viewModel()->getSections($block, 'group')
        );
    }

    public function testTheWebsiteScopeListsTheActiveStoreViewsOfTheWebsitePerGroup(): void
    {
        self::assertSame(
            [
                ['label' => 'Main Store', 'entries' => [
                    ['name' => 'French', 'url' => 'https://shop.test/stores/store/redirect/to/2', 'current' => false, 'lang' => 'fr-FR'],
                    ['name' => 'English', 'url' => '', 'current' => true, 'lang' => 'en-US'],
                ]],
                ['label' => 'Outlet', 'entries' => [
                    ['name' => 'Outlet English', 'url' => 'https://shop.test/stores/store/redirect/to/4', 'current' => false, 'lang' => 'en-US'],
                ]],
            ],
            $this->viewModel()->getSections($this->createStub(Switcher::class), 'website')
        );
    }

    public function testTheAllScopeListsTheActiveStoreViewsOfEveryWebsite(): void
    {
        $sections = $this->viewModel()->getSections($this->createStub(Switcher::class), ' ALL ');

        self::assertSame(['Main', 'Europe'], array_column($sections, 'label'));
        self::assertSame(['Outlet English', 'French', 'English'], array_column($sections[0]['entries'], 'name'));
        self::assertSame(['Italiano'], array_column($sections[1]['entries'], 'name'));
        self::assertSame(['it-IT'], array_column($sections[1]['entries'], 'lang'), 'the name is read in Italian');
        self::assertSame(4, $this->viewModel()->countEntries($sections), 'every active view once, the inactive one never');
    }

    public function testAnUnknownScopeMeansCoreBehaviorAndAFailureHidesTheSwitcher(): void
    {
        self::assertSame(StoreSwitcher::SCOPE_GROUP, $this->viewModel()->resolveScope('everything'));
        self::assertSame(StoreSwitcher::SCOPE_GROUP, $this->viewModel()->resolveScope(null));

        $manager = $this->createStub(StoreManagerInterface::class);
        $manager->method('getWebsites')->willThrowException(new \RuntimeException('store list unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $viewModel = new StoreSwitcher(
            $manager,
            $this->createStub(SwitcherUrlProvider::class),
            $logger,
            $this->createStub(ScopeConfigInterface::class)
        );

        self::assertSame([], $viewModel->getSections($this->createStub(Switcher::class), 'all'));
    }

    /**
     * @return array<string, array{0: mixed, 1: string}>
     */
    public static function localeProvider(): array
    {
        return [
            'language and region' => ['it_IT', 'it-IT'],
            'script subtag' => ['zh_Hans_CN', 'zh-Hans-CN'],
            'three letter language' => ['fil_PH', 'fil-PH'],
            'surrounding spaces' => [' de_DE ', 'de-DE'],
            'no locale stored' => [null, ''],
            'not a locale code' => ['it IT"><b>', ''],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('localeProvider')]
    public function testTheLanguageTagIsTheLocaleOfTheStoreViewInBcp47Form(mixed $locale, string $expected): void
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('getValue')->willReturn($locale);
        $viewModel = new StoreSwitcher(
            $this->createStub(StoreManagerInterface::class),
            $this->createStub(SwitcherUrlProvider::class),
            $this->createStub(LoggerInterface::class),
            $config
        );

        self::assertSame($expected, $viewModel->getLanguageTag($this->stores['it']));
    }

    public function testTheLanguageTagIsReadInTheScopeOfTheGivenStoreView(): void
    {
        self::assertSame('de-DE', $this->viewModel()->getLanguageTag($this->stores['de']));
        self::assertSame('it-IT', $this->viewModel()->getLanguageTag($this->stores['it']));
    }

    public function testAnUnreadableLocaleGivesNoLanguageTagAndIsLogged(): void
    {
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('getValue')->willThrowException(new \RuntimeException('config unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $viewModel = new StoreSwitcher(
            $this->createStub(StoreManagerInterface::class),
            $this->createStub(SwitcherUrlProvider::class),
            $logger,
            $config
        );

        self::assertSame('', $viewModel->getLanguageTag($this->stores['it']));
    }

    private function viewModel(): StoreSwitcher
    {
        $manager = $this->createStub(StoreManagerInterface::class);
        $manager->method('getStore')->willReturn($this->stores['en']);
        $manager->method('getWebsite')->willReturn($this->websites['main']);
        $manager->method('getGroups')->willReturn(array_values($this->groups));
        $manager->method('getWebsites')->willReturn(array_values($this->websites));
        $urls = $this->createStub(SwitcherUrlProvider::class);
        $urls->method('getTargetStoreRedirectUrl')->willReturnCallback(
            static fn (Store $store): string => 'https://shop.test/stores/store/redirect/to/' . $store->getId()
        );

        $locales = $this->locales;
        $config = $this->createStub(ScopeConfigInterface::class);
        $config->method('getValue')->willReturnCallback(
            static fn (string $path, string $scope, int $storeId): ?string => $path === 'general/locale/code'
                && $scope === 'store' ? ($locales[$storeId] ?? null) : null
        );

        return new StoreSwitcher($manager, $urls, $this->createStub(LoggerInterface::class), $config);
    }

    private function store(int $id, string $name, bool $active, int $sortOrder): Store
    {
        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn((string) $id);
        $store->method('getName')->willReturn($name);
        $store->method('isActive')->willReturn($active);
        // getSortOrder() is a magic getter of the data object.
        $store->method('__call')->willReturnCallback(
            static fn (string $method) => $method === 'getSortOrder' ? (string) $sortOrder : null
        );

        return $store;
    }

    /**
     * @param string[] $storeCodes
     */
    private function group(int $id, int $websiteId, string $name, array $storeCodes, string $default): Group
    {
        $group = $this->createStub(Group::class);
        $group->method('getId')->willReturn((string) $id);
        $group->method('getWebsiteId')->willReturn((string) $websiteId);
        $group->method('getName')->willReturn($name);
        $group->method('getStores')->willReturn($this->pick($storeCodes));
        $group->method('getDefaultStore')->willReturn($this->stores[$default]);

        return $group;
    }

    /**
     * @param string[] $storeCodes
     */
    private function website(int $id, string $name, array $storeCodes): Website
    {
        $website = $this->createStub(Website::class);
        $website->method('getId')->willReturn((string) $id);
        $website->method('getName')->willReturn($name);
        $website->method('getStores')->willReturn($this->pick($storeCodes));

        return $website;
    }

    /**
     * @param string[] $codes
     * @return array<int, Store>
     */
    private function pick(array $codes): array
    {
        $picked = [];
        foreach ($codes as $code) {
            $picked[(int) $this->stores[$code]->getId()] = $this->stores[$code];
        }

        return $picked;
    }
}
