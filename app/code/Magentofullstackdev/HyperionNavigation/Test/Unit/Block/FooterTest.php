<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Test\Unit\Block;

use Magentofullstackdev\HyperionNavigation\Block\Footer;
use Magentofullstackdev\HyperionNavigation\Model\LogoResolver;
use Magentofullstackdev\HyperionNavigation\Model\StoreBrand;
use Magento\Catalog\Helper\Category as CategoryHelper;
use Magento\Catalog\Model\Category;
use Magento\Catalog\Model\ResourceModel\Category\Collection as CategoryCollection;
use Magento\Catalog\Model\ResourceModel\Category\CollectionFactory;
use Magento\Cms\Api\Data\BlockInterface as CmsBlockInterface;
use Magento\Cms\Api\Data\PageInterface;
use Magento\Cms\Api\GetPageByIdentifierInterface;
use Magento\Customer\Block\Account\AuthorizationLink;
use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Cms\Model\Template\Filter as CmsFilter;
use Magento\Cms\Model\Template\FilterProvider;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Http\Context as HttpContext;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\Phrase;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Html\Link\Current as CurrentLink;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\Element\Template\Context;
use Magento\Framework\View\LayoutInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The footer lists the links modules add to core's `footer_links` block, prints the
 * merchant's brand and renders the optional about block; its shop links, identities
 * and block cache.
 *
 * @covers \Magentofullstackdev\HyperionNavigation\Block\Footer
 */
class FooterTest extends TestCase
{
    private const BASE_URL = 'https://shop.test/';

    public function testServiceLinksAreCollectedFromTheCoreFooterLinksBlock(): void
    {
        $footer = $this->makeFooter(children: [
            'search-term-popular-link' => $this->link('Search Terms', 'search/term/popular'),
            'catalog-search-advanced-link' => $this->link('Advanced Search', 'catalogsearch/advanced'),
        ]);

        self::assertSame(
            [
                ['label' => 'Search Terms', 'url' => self::BASE_URL . 'search/term/popular/'],
                ['label' => 'Advanced Search', 'url' => self::BASE_URL . 'catalogsearch/advanced/'],
            ],
            $footer->getServiceLinks()
        );
    }

    public function testLinkToAPageTheFooterAlreadyListsIsDropped(): void
    {
        $footer = $this->makeFooter(children: [
            'contact-us-link' => $this->link('Contact Us', 'contact'),
            'sales-guest-form-link' => $this->link('Orders and Returns', 'sales/guest/form'),
            // Core builds this one with a trailing slash, the CMS helper without it.
            'privacy-policy-link' => $this->link('Privacy and Cookie Policy', 'privacy-policy'),
            'catalog-search-advanced-link' => $this->link('Advanced Search', 'catalogsearch/advanced'),
        ]);

        self::assertSame(
            [['label' => 'Advanced Search', 'url' => self::BASE_URL . 'catalogsearch/advanced/']],
            $footer->getServiceLinks()
        );
    }

    public function testLinkAddedTwiceIsListedOnce(): void
    {
        $footer = $this->makeFooter(children: [
            'first' => $this->link('Advanced Search', 'catalogsearch/advanced'),
            'second' => $this->link('Find products', 'catalogsearch/advanced/index'),
        ]);

        self::assertSame(
            [['label' => 'Advanced Search', 'url' => self::BASE_URL . 'catalogsearch/advanced/']],
            $footer->getServiceLinks()
        );
    }

    public function testChildWithoutAnHrefIsSkipped(): void
    {
        $plainBlock = $this->createStub(Template::class);
        $plainBlock->method('getData')->willReturn('Not a link');

        $footer = $this->makeFooter(children: [
            'plain' => $plainBlock,
            'rss-link' => $this->link('RSS', 'rss'),
        ]);

        self::assertSame(
            [['label' => 'RSS', 'url' => self::BASE_URL . 'rss/']],
            $footer->getServiceLinks()
        );
    }

    public function testLinkWithoutALabelIsSkipped(): void
    {
        $footer = $this->makeFooter(children: ['empty' => $this->link('', 'rss')]);

        self::assertSame([], $footer->getServiceLinks());
    }

    public function testLabelComputedByTheLinkBlockIsKept(): void
    {
        $footer = $this->makeFooter(children: ['gift-card-link' => $this->computedLabelLink()]);

        self::assertSame(
            [['label' => 'Gift Cards', 'url' => self::BASE_URL . 'giftcard/']],
            $footer->getServiceLinks()
        );
    }

    public function testLayoutFailureIsLoggedAndGivesNoLinks(): void
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getChildBlocks')->willThrowException(new \RuntimeException('broken layout'));

        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())
            ->method('error')
            ->with(self::stringContains('broken layout'));

        $footer = $this->makeFooter(layout: $layout, logger: $logger);

        self::assertSame([], $footer->getServiceLinks());
    }

    public function testContactUrlIsTheContactRouteWhileContactUsIsEnabled(): void
    {
        self::assertSame(self::BASE_URL . 'contact/', $this->makeFooter()->getContactUrl());
    }

    public function testContactUrlIsEmptyWhileContactUsIsDisabled(): void
    {
        self::assertSame('', $this->makeFooter(contactEnabled: false)->getContactUrl());
    }

    public function testStoreNameIsTheBrandName(): void
    {
        self::assertSame('Acme Outdoor', $this->makeFooter()->getStoreName());
    }

    public function testAboutParagraphIsEmptyWhenTheStoreHasNoAboutBlock(): void
    {
        $footer = $this->makeFooter();

        self::assertSame('', $footer->getAboutHtml());
        self::assertSame(['cms_b_hyperion-footer-about'], $this->blockTags($footer));
    }

    public function testAboutParagraphIsTheFilteredContentOfTheActiveBlock(): void
    {
        $footer = $this->makeFooter(aboutBlock: $this->cmsBlock(active: true));

        self::assertSame('[filtered]<p>About {{config path="x"}}</p>', $footer->getAboutHtml());
        self::assertSame(['cms_b_hyperion-footer-about', 'cms_b_7'], $this->blockTags($footer));
    }

    public function testInactiveAboutBlockIsIgnored(): void
    {
        $footer = $this->makeFooter(aboutBlock: $this->cmsBlock(active: false));

        self::assertSame('', $footer->getAboutHtml());
        self::assertSame(['cms_b_hyperion-footer-about'], $this->blockTags($footer));
    }

    public function testShopLinksReadTheUrlRewritesOfTheStoreInTheSameQuery(): void
    {
        $calls = [];
        $collection = $this->categoryCollection([$this->category(3, 'Women'), $this->category(5, 'Gear')], $calls);

        $links = $this->makeFooter(collection: $collection)->getShopLinks();

        self::assertSame(
            [
                ['name' => 'Women', 'url' => self::BASE_URL . 'women.html'],
                ['name' => 'Gear', 'url' => self::BASE_URL . 'gear.html'],
            ],
            $links
        );
        self::assertContains('addUrlRewriteToResult', $calls);
        self::assertLessThan(
            array_search('addUrlRewriteToResult', $calls, true),
            array_search('setStoreId', $calls, true),
            'the rewrite join is built for the store of the collection'
        );
    }

    public function testShopLinksAreLoadedOncePerBlock(): void
    {
        $calls = [];
        $collection = $this->categoryCollection([$this->category(3, 'Women')], $calls);
        $factory = $this->createMock(CollectionFactory::class);
        $factory->expects(self::once())->method('create')->willReturn($collection);

        $footer = $this->makeFooter(collectionFactory: $factory);
        $footer->getShopLinks();
        $footer->getIdentities();

        self::assertCount(1, $footer->getShopLinks());
    }

    public function testAShopLinkFailureIsLoggedAndMarksTheResponseDegraded(): void
    {
        $factory = $this->createStub(CollectionFactory::class);
        $factory->method('create')->willThrowException(new \RuntimeException('catalog unavailable'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('catalog unavailable'));
        $degraded = new DegradedResponse();

        $links = $this->makeFooter(logger: $logger, collectionFactory: $factory, degraded: $degraded)->getShopLinks();

        self::assertSame([], $links);
        self::assertTrue($degraded->isDegraded(), 'a footer without its categories must not be stored');
    }

    public function testIdentitiesNameTheLinkedCategoriesAndPages(): void
    {
        $calls = [];
        $collection = $this->categoryCollection([$this->category(3, 'Women'), $this->category(5, 'Gear')], $calls);

        $identities = $this->makeFooter(collection: $collection, termsPage: 'terms')->getIdentities();

        self::assertEqualsCanonicalizing(
            ['cms_b_hyperion-footer-about', 'cat_c', 'cat_c_3', 'cat_c_5', 'cms_p_21', 'cms_p_22'],
            $identities,
            'the bare category tag purges the footer when a top category is added, removed or hidden'
        );
    }

    public function testAPageThatDoesNotExistGivesNoLinkAndNoIdentity(): void
    {
        $footer = $this->makeFooter(termsPage: 'missing-page');

        self::assertSame('', $footer->getTermsUrl());
        self::assertSame(['cms_b_hyperion-footer-about', 'cat_c', 'cms_p_21'], $footer->getIdentities());
    }

    public function testTheBlockIsNotStoredInTheBlockCacheByDefault(): void
    {
        $method = new \ReflectionMethod(Footer::class, 'getCacheLifetime');

        self::assertNull(
            $method->invoke($this->makeFooter(pageCacheable: true)),
            'the page cache already holds the footer of a page that can be stored'
        );
        self::assertNull($method->invoke($this->makeFooter(pageCacheable: false)));
    }

    public function testAnExplicitLifetimeAppliesOnAPageThatCanBeStoredOnly(): void
    {
        $method = new \ReflectionMethod(Footer::class, 'getCacheLifetime');
        $storable = $this->makeFooter(pageCacheable: true);
        $storable->setData('cache_lifetime', 600);
        $private = $this->makeFooter(pageCacheable: false);
        $private->setData('cache_lifetime', 600);

        self::assertSame(600, $method->invoke($storable));
        self::assertNull(
            $method->invoke($private),
            'a private page renders the forms of the footer with the visitor\'s own form key'
        );
    }

    public function testTheCacheKeyHoldsTheStoreTheVaryStringAndTheCurrentPage(): void
    {
        $key = $this->makeFooter(vary: 'a9c3e1', currentUrl: self::BASE_URL . 'women.html')->getCacheKeyInfo();

        self::assertContains('store_en_us', $key);
        self::assertContains('vary=a9c3e1', $key);
        self::assertContains('url=' . self::BASE_URL . 'women.html', $key, 'the store switcher links return to this page');
        self::assertNotSame(
            $key,
            $this->makeFooter(vary: null, currentUrl: self::BASE_URL . 'women.html')->getCacheKeyInfo()
        );
        self::assertNotSame(
            $key,
            $this->makeFooter(vary: 'a9c3e1', currentUrl: self::BASE_URL . 'gear.html')->getCacheKeyInfo()
        );
    }

    public function testTheBlockCacheEntryCarriesTheBareCmsTagsAModelSaveCleans(): void
    {
        $footer = $this->makeFooter();

        $tags = (array) (new \ReflectionMethod(Footer::class, 'getCacheTags'))->invoke($footer);

        foreach (['block_html', 'cms_b_hyperion-footer-about', 'cms_p_21', 'cms_b', 'cms_p'] as $tag) {
            self::assertContains($tag, $tags);
        }
        self::assertSame(count($tags), count(array_unique($tags)));
        self::assertNotContains('cms_b', $footer->getIdentities(), 'the page tags never carry the bare CMS tags');
        self::assertNotContains('cms_p', $footer->getIdentities());
    }

    /**
     * The CMS block tags among the footer's identities.
     *
     * @return string[]
     */
    private function blockTags(Footer $footer): array
    {
        return array_values(array_filter(
            $footer->getIdentities(),
            static fn (string $tag): bool => str_starts_with($tag, 'cms_b_')
        ));
    }

    /**
     * A top level category whose URL comes from the joined rewrite.
     */
    private function category(int $id, string $name): Category
    {
        $category = $this->createStub(Category::class);
        $category->method('getId')->willReturn($id);
        $category->method('getName')->willReturn($name);
        $category->method('getUrl')->willReturn(self::BASE_URL . strtolower($name) . '.html');

        return $category;
    }

    /**
     * A category collection over the given categories that records the names of the methods called on it.
     *
     * @param Category[] $categories
     * @param string[] $calls
     */
    private function categoryCollection(array $categories, array &$calls): CategoryCollection
    {
        $collection = $this->createStub(CategoryCollection::class);
        foreach (
            [
                'setStoreId', 'addAttributeToSelect', 'addFieldToFilter', 'addAttributeToFilter',
                'addIsActiveFilter', 'addOrder', 'setPageSize', 'addUrlRewriteToResult',
            ] as $method
        ) {
            $collection->method($method)->willReturnCallback(
                static function () use (&$calls, $method, $collection): CategoryCollection {
                    $calls[] = $method;
                    return $collection;
                }
            );
        }
        $collection->method('getIterator')->willReturn(new \ArrayIterator($categories));

        return $collection;
    }

    /**
     * A core footer link: the label is block data, the URL comes from the path.
     */
    private function link(string $label, string $path): CurrentLink
    {
        $link = $this->createStub(CurrentLink::class);
        $link->method('getData')
            ->willReturnCallback(static fn (string $key = ''): ?string => $key === 'label' ? $label : null);
        $link->method('getHref')->willReturn(self::BASE_URL . $path . '/');

        return $link;
    }

    /**
     * A link block whose class computes its label (no `label` argument): the label comes from
     * getLabel(), the block data holds none.
     */
    private function computedLabelLink(): AuthorizationLink
    {
        $link = $this->createStub(AuthorizationLink::class);
        $link->method('getLabel')->willReturn('Gift Cards');
        $link->method('getData')->willReturn(null);
        $link->method('getHref')->willReturn(self::BASE_URL . 'giftcard/');

        return $link;
    }

    private function cmsBlock(bool $active): CmsBlockInterface
    {
        $block = $this->createStub(CmsBlockInterface::class);
        $block->method('isActive')->willReturn($active);
        $block->method('getId')->willReturn(7);
        $block->method('getContent')->willReturn('<p>About {{config path="x"}}</p>');

        return $block;
    }

    /**
     * The footer under test: every constructor argument by name, a stub for those the test does not set.
     *
     * @param array<string, object> $children child blocks of core's `footer_links`
     */
    private function makeFooter(
        array $children = [],
        ?LayoutInterface $layout = null,
        ?LoggerInterface $logger = null,
        ?CmsBlockInterface $aboutBlock = null,
        bool $contactEnabled = true,
        ?CategoryCollection $collection = null,
        ?CollectionFactory $collectionFactory = null,
        ?DegradedResponse $degraded = null,
        ?string $termsPage = null,
        bool $pageCacheable = true,
        ?string $vary = null,
        string $currentUrl = self::BASE_URL
    ): Footer {
        if ($layout === null) {
            $layout = $this->createStub(LayoutInterface::class);
            $layout->method('getChildBlocks')
                ->willReturnCallback(static fn (string $parent): array => $parent === 'footer_links' ? $children : []);
            $layout->method('isCacheable')->willReturn($pageCacheable);
        }

        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')
            ->willReturnCallback(
                static fn (?string $route = null, ?array $params = null): string => isset($params['_direct'])
                    ? self::BASE_URL . $params['_direct']
                    : self::BASE_URL . $route . '/'
            );
        $urlBuilder->method('getCurrentUrl')->willReturn($currentUrl);
        $urlBuilder->method('getBaseUrl')->willReturn(self::BASE_URL);

        $store = $this->createStub(Store::class);
        $store->method('getId')->willReturn(1);
        $store->method('getCode')->willReturn('en_us');
        $store->method('getRootCategoryId')->willReturn(2);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')
            ->willReturnCallback(static fn (string $path): ?string => match ($path) {
                'hyperion/footer/privacy_cms_identifier' => 'privacy-policy',
                'hyperion/footer/terms_cms_identifier' => $termsPage,
                default => null,
            });
        $scopeConfig->method('isSetFlag')
            ->willReturnCallback(
                static fn (string $path): bool => $path === 'contact/contact/enabled' && $contactEnabled
            );

        $pages = ['privacy-policy' => 21, 'terms' => 22];
        $getPageByIdentifier = $this->createStub(GetPageByIdentifierInterface::class);
        $getPageByIdentifier->method('execute')->willReturnCallback(
            function (string $identifier) use ($pages): PageInterface {
                if (!isset($pages[$identifier])) {
                    throw new NoSuchEntityException(new Phrase('No such page.'));
                }
                $page = $this->createStub(PageInterface::class);
                $page->method('getId')->willReturn($pages[$identifier]);
                $page->method('getIdentifier')->willReturn($identifier);

                return $page;
            }
        );

        if ($collectionFactory === null) {
            $calls = [];
            $collectionFactory = $this->createStub(CollectionFactory::class);
            $collectionFactory->method('create')->willReturn($collection ?? $this->categoryCollection([], $calls));
        }
        $categoryHelper = $this->createStub(CategoryHelper::class);
        $categoryHelper->method('getCategoryUrl')
            ->willReturnCallback(static fn (Category $category): string => (string) $category->getUrl());

        $storeBrand = $this->createStub(StoreBrand::class);
        $storeBrand->method('getName')->willReturn('Acme Outdoor');

        $getBlockByIdentifier = $this->createStub(GetBlockByIdentifierInterface::class);
        if ($aboutBlock === null) {
            $getBlockByIdentifier->method('execute')
                ->willThrowException(new NoSuchEntityException(new Phrase('No such block.')));
        } else {
            $getBlockByIdentifier->method('execute')->willReturn($aboutBlock);
        }

        $filter = $this->createStub(CmsFilter::class);
        $filter->method('filter')
            ->willReturnCallback(static fn (string $content): string => '[filtered]' . $content);
        $filterProvider = $this->createStub(FilterProvider::class);
        $filterProvider->method('getBlockFilter')->willReturn($filter);

        $httpContext = $this->createStub(HttpContext::class);
        $httpContext->method('getVaryString')->willReturn($vary);

        $own = [
            'context' => $this->templateContext([
                'layout' => $layout,
                'urlBuilder' => $urlBuilder,
                'storeManager' => $storeManager,
            ]),
            'storeManager' => $storeManager,
            'scopeConfig' => $scopeConfig,
            'getPageByIdentifier' => $getPageByIdentifier,
            'collectionFactory' => $collectionFactory,
            'categoryHelper' => $categoryHelper,
            'logger' => $logger ?? $this->createStub(LoggerInterface::class),
            'storeBrand' => $storeBrand,
            'getBlockByIdentifier' => $getBlockByIdentifier,
            'filterProvider' => $filterProvider,
            'httpContext' => $httpContext,
            'degradedResponse' => $degraded ?? new DegradedResponse(),
        ];
        $arguments = [];
        foreach ((new \ReflectionClass(Footer::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $name = $parameter->getName();
            $type = $parameter->getType();
            if (array_key_exists($name, $own)) {
                $arguments[$name] = $own[$name];
            } elseif ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$name] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$name] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No argument for the block parameter $%s.', $name));
            }
        }

        return new Footer(...$arguments);
    }

    /**
     * The block context with the given dependencies and a stub for every other constructor
     * argument (the unit test helper's ObjectManager would hand out mocks, which PHPUnit
     * expects to carry expectations).
     *
     * @param array<string, object> $dependencies keyed by constructor parameter name
     */
    private function templateContext(array $dependencies): Context
    {
        $arguments = [];
        foreach ((new \ReflectionClass(Context::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            $name = $parameter->getName();
            if (isset($dependencies[$name])) {
                $arguments[$name] = $dependencies[$name];
                continue;
            }
            $type = $parameter->getType();
            if ($type instanceof \ReflectionNamedType && !$type->isBuiltin()) {
                // Also for the optional ones: a null makes the context ask the global object manager.
                /** @var class-string $class */
                $class = $type->getName();
                $arguments[$name] = $this->createStub($class);
            } elseif ($parameter->isDefaultValueAvailable()) {
                $arguments[$name] = $parameter->getDefaultValue();
            } else {
                self::fail(sprintf('No stub for the context argument $%s.', $name));
            }
        }

        return new Context(...$arguments);
    }
}
