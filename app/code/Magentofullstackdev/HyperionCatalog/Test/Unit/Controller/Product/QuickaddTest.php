<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\Controller\Product;

use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\Product\Attribute\Source\Status;
use Magento\ConfigurableProduct\Model\Product\Type\Configurable;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\Response\HttpInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\LayoutInterface;
use Magento\Framework\View\Result\Page;
use Magento\Framework\View\Result\PageFactory;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCatalog\Controller\Product\Quickadd;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The quick add fragment admits a configurable product the store shows (salable
 * or not), renders it on the fragment layout of its handle and answers it
 * public and tagged; every refusal is an empty, private 404 that builds no layout.
 */
class QuickaddTest extends TestCase
{
    private const PRODUCT_ID = 42;

    private DegradedResponse $degradedResponse;

    protected function setUp(): void
    {
        $this->degradedResponse = new DegradedResponse();
    }

    public function testAValidProductIsRenderedPublicAndTaggedWithItsChildren(): void
    {
        $product = $this->product();
        $block = $this->createMock(AbstractBlock::class);
        $block->expects(self::once())->method('addData')
            ->with(['product' => $product, 'is_salable' => true])->willReturnSelf();
        $block->method('toHtml')->willReturn('<div data-hyperion-quick-add-content>Hero Hoodie</div>');
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::once())
            ->method('get')
            ->with(Quickadd::HANDLE, [FragmentLayoutFactory::ROOT_HANDLE])
            ->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $product, $layouts)->execute());

        self::assertSame(200, $answer['code']);
        self::assertSame('<div data-hyperion-quick-add-content>Hero Hoodie</div>', $answer['body']);
        self::assertSame('public, max-age=3600, s-maxage=3600', $answer['headers']['Cache-Control']);
        self::assertSame('3600', $answer['headers']['X-Hyperion-Public-Cache']);
        self::assertSame('cat_p_42,cat_p_43,cat_p_44', $answer['headers']['X-Magento-Tags']);
        self::assertSame('quick-add', $answer['headers']['X-Hyperion-Fragment']);
        self::assertSame('noindex', $answer['headers']['X-Robots-Tag']);
    }

    public function testAProductThatIsNotSalableIsServedPublicWithItsFlag(): void
    {
        $product = $this->product(['isSalable' => false]);
        $block = $this->createMock(AbstractBlock::class);
        $block->expects(self::once())->method('addData')
            ->with(['product' => $product, 'is_salable' => false])->willReturnSelf();
        $block->method('toHtml')->willReturn('<div><p>Out of stock</p></div>');
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $product, $layouts)->execute());

        self::assertSame(200, $answer['code']);
        self::assertSame('public, max-age=3600, s-maxage=3600', $answer['headers']['Cache-Control']);
        self::assertSame('cat_p_42,cat_p_43,cat_p_44', $answer['headers']['X-Magento-Tags']);
    }

    public function testADegradedPriceOfAProductThatIsNotSalableKeepsTheAnswerPrivate(): void
    {
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willReturnCallback(function (): string {
            $this->degradedResponse->mark();

            return '<div><span class="price">--</span><p>Out of stock</p></div>';
        });
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $this->product(['isSalable' => false]), $layouts)->execute());

        self::assertSame(200, $answer['code']);
        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
        self::assertArrayNotHasKey('X-Hyperion-Public-Cache', $answer['headers']);
    }

    public function testTheProductTagsStopAtTheCap(): void
    {
        $children = range(1000, 2200);
        $product = $this->product([], $children);
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willReturn('<div>form</div>');
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $product, $layouts)->execute());

        $tags = explode(',', $answer['headers']['X-Magento-Tags']);
        self::assertCount(Quickadd::MAX_PRODUCT_TAGS, $tags);
        self::assertSame('cat_p_42', $tags[0]);
    }

    public function testADegradedPriceKeepsTheAnswerPrivate(): void
    {
        $product = $this->product();
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willReturnCallback(function (): string {
            $this->degradedResponse->mark();

            return '<div><span class="price">--</span></div>';
        });
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $product, $layouts)->execute());

        self::assertSame(200, $answer['code']);
        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
        self::assertArrayNotHasKey('X-Hyperion-Public-Cache', $answer['headers']);
    }

    public function testChildrenThatCannotBeListedKeepTheAnswerPrivate(): void
    {
        $type = $this->createStub(Configurable::class);
        $type->method('getUsedProductIds')->willThrowException(new \RuntimeException('index unavailable'));
        $product = $this->product(['getTypeInstance' => $type]);
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willReturn('<div>form</div>');
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $product, $layouts)->execute());

        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
        self::assertSame('cat_p_42', $answer['headers']['X-Magento-Tags']);
    }

    public function testAnEmptyRenderIsAPrivateFailure(): void
    {
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willReturn("  \n");
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));

        $answer = $this->render($this->controller('42', $this->product(), $layouts)->execute());

        self::assertSame(500, $answer['code']);
        self::assertSame('', $answer['body']);
        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
    }

    /**
     * @param array<string, mixed> $overrides
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('refusedProducts')]
    public function testAProductTheQuickAddDoesNotServeIsAPrivateNotFound(array $overrides): void
    {
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');

        $answer = $this->render($this->controller('42', $this->product($overrides), $layouts)->execute());

        self::assertSame(404, $answer['code']);
        self::assertSame('', $answer['body']);
        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
        self::assertArrayNotHasKey('X-Magento-Tags', $answer['headers']);
    }

    /**
     * @return array<string, array{0: array<string, mixed>}>
     */
    public static function refusedProducts(): array
    {
        return [
            'disabled' => [['getStatus' => Status::STATUS_DISABLED]],
            'not visible in the catalog' => [['isVisibleInCatalog' => false]],
            'not visible individually' => [['isVisibleInSiteVisibility' => false]],
            'assigned to another website' => [['getWebsiteIds' => [2]]],
            'a simple product' => [['getTypeId' => 'simple']],
            'a bundle product' => [['getTypeId' => 'bundle']],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('invalidIds')]
    public function testAnInvalidIdIsAPrivateNotFoundWithoutALookup(mixed $id): void
    {
        $repository = $this->createMock(ProductRepositoryInterface::class);
        $repository->expects(self::never())->method('getById');
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');

        $answer = $this->render($this->controller($id, $this->product(), $layouts, $repository)->execute());

        self::assertSame(404, $answer['code']);
        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
    }

    /**
     * @return array<string, array{0: mixed}>
     */
    public static function invalidIds(): array
    {
        return [
            'missing' => [null],
            'zero' => ['0'],
            'negative' => ['-3'],
            'not a number' => ['abc'],
        ];
    }

    public function testAMissingProductIsAPrivateNotFound(): void
    {
        $repository = $this->createStub(ProductRepositoryInterface::class);
        $repository->method('getById')->willThrowException(new NoSuchEntityException(__('No such entity.')));
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');

        $answer = $this->render($this->controller('42', $this->product(), $layouts, $repository)->execute());

        self::assertSame(404, $answer['code']);
        self::assertStringStartsWith('private, no-store', $answer['headers']['Cache-Control']);
    }

    public function testTheProductIsLoadedInTheCurrentStore(): void
    {
        $repository = $this->createMock(ProductRepositoryInterface::class);
        $repository->expects(self::once())
            ->method('getById')
            ->with(self::PRODUCT_ID, false, 3)
            ->willThrowException(new NoSuchEntityException(__('No such entity.')));

        $this->controller('42', $this->product(), $this->createStub(FragmentLayoutFactory::class), $repository, 3)
            ->execute();
    }

    public function testWithoutTheFragmentLayoutTheHandleIsAddedToAResultPage(): void
    {
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willReturn('<div>form</div>');
        $page = $this->createMock(Page::class);
        $page->expects(self::once())->method('addHandle')->with(Quickadd::HANDLE)->willReturnSelf();
        $page->method('getLayout')->willReturn($this->layoutWith($block));
        $pages = $this->createStub(PageFactory::class);
        $pages->method('create')->willReturn($page);
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');

        $controller = $this->controller('42', $this->product(), $layouts, null, 1, $pages, false);
        $answer = $this->render($controller->execute());

        self::assertSame(200, $answer['code']);
        self::assertSame('<div>form</div>', $answer['body']);
    }

    /**
     * A configurable product of website 1 that every rule admits, with two used children.
     *
     * @param array<string, mixed> $overrides method => return value
     * @param int[] $childIds
     */
    private function product(array $overrides = [], array $childIds = [43, 44]): Product
    {
        $type = $this->createStub(Configurable::class);
        $type->method('getUsedProductIds')->willReturn($childIds);
        $values = $overrides + [
            'getId' => self::PRODUCT_ID,
            'getWebsiteIds' => [1],
            'getStatus' => Status::STATUS_ENABLED,
            'isVisibleInCatalog' => true,
            'isVisibleInSiteVisibility' => true,
            'getTypeId' => Configurable::TYPE_CODE,
            'isSalable' => true,
            'getTypeInstance' => $type,
        ];
        $product = $this->createStub(Product::class);
        foreach ($values as $method => $value) {
            $product->method($method)->willReturn($value);
        }

        return $product;
    }

    private function layoutWith(AbstractBlock $block): LayoutInterface
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnMap([[Quickadd::BLOCK, $block]]);

        return $layout;
    }

    private function controller(
        mixed $id,
        Product $product,
        FragmentLayoutFactory $layouts,
        ?ProductRepositoryInterface $repository = null,
        int $storeId = 1,
        ?PageFactory $pages = null,
        bool $useFragmentLayout = true
    ): Quickadd {
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnMap([['id', null, $id]]);
        if ($repository === null) {
            $repository = $this->createStub(ProductRepositoryInterface::class);
            $repository->method('getById')->willReturn($product);
        }
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn($storeId);
        $store->method('getWebsiteId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturnCallback(static fn (): Raw => new Raw());

        return new Quickadd(
            $request,
            $repository,
            $storeManager,
            $layouts,
            $pages ?? $this->createStub(PageFactory::class),
            $rawFactory,
            new CacheHeaders($this->degradedResponse),
            $this->degradedResponse,
            $this->createStub(LoggerInterface::class),
            $useFragmentLayout
        );
    }

    /**
     * The status, headers and body the result writes to an HTTP response.
     *
     * @return array{code: int, headers: array<string, string>, body: string}
     */
    private function render(Raw $result): array
    {
        $answer = ['code' => 0, 'headers' => [], 'body' => ''];
        $response = $this->createStub(HttpInterface::class);
        $response->method('setHttpResponseCode')->willReturnCallback(
            function ($code) use (&$answer, $response) {
                $answer['code'] = (int) $code;

                return $response;
            }
        );
        $response->method('setHeader')->willReturnCallback(
            function ($name, $value) use (&$answer, $response) {
                $answer['headers'][(string) $name] = (string) $value;

                return $response;
            }
        );
        $response->method('setBody')->willReturnCallback(
            function ($value) use (&$answer, $response) {
                $answer['body'] = (string) $value;

                return $response;
            }
        );
        $result->renderResult($response);

        return $answer;
    }
}
