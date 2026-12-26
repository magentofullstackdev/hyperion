<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalog\Test\Unit\View;

use Magento\Catalog\Block\Product\Compare\ListCompare;
use Magento\Catalog\Block\Product\Image;
use Magento\Catalog\Helper\Output;
use Magento\Catalog\Helper\Product\Compare;
use Magento\Catalog\Model\Product;
use Magento\Catalog\Model\ResourceModel\Product\Compare\Item\Collection;
use Magento\Framework\Escaper;
use Magentofullstackdev\HyperionCatalog\ViewModel\Pricing;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\FormKey;
use Magentofullstackdev\HyperionCore\ViewModel\Icon;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use PHPUnit\Framework\TestCase;

/**
 * The product cell heads its column of the compare table: a screen reader
 * says its name before every value below it, so the name is the product's,
 * once. The controls inside keep names of their own.
 */
class CompareListTemplateTest extends TestCase
{
    private const TEMPLATE = '/app/design/frontend/Magentofullstackdev/hyperion'
        . '/Magento_Catalog/templates/product/compare/list.phtml';
    private const NAME = 'Fusion Backpack';
    private const PRODUCT_URL = 'https://shop.test/fusion-backpack.html';

    private \DOMXPath $page;

    protected function setUp(): void
    {
        $document = new \DOMDocument();
        $document->loadHTML('<div>' . $this->render() . '</div>', LIBXML_NOERROR);
        $this->page = new \DOMXPath($document);
    }

    public function testTheColumnHeaderIsNamedByTheProductNameOnly(): void
    {
        $header = $this->one('//thead//th[@scope="col"]');
        $source = $header->getAttribute('aria-labelledby');

        self::assertNotSame('', $source, 'The name of the header is everything in the cell');
        self::assertSame(self::NAME, trim($this->one('//*[@id="' . $source . '"]')->textContent));
    }

    public function testTheProductHasOneNamedLinkAndTheImageRepeatsNothing(): void
    {
        $exposed = '//thead//th[@scope="col"]//a[@href="' . self::PRODUCT_URL . '"][not(@aria-hidden="true")]';
        self::assertSame(self::NAME, trim($this->one($exposed)->textContent));

        $image = $this->one('//thead//th[@scope="col"]//img');
        self::assertSame('', $image->getAttribute('alt'));
        /** @var \DOMElement $link */
        $link = $image->parentNode;
        self::assertSame(self::PRODUCT_URL, $link->getAttribute('href'), 'A click on the image still opens the product');
        self::assertSame('-1', $link->getAttribute('tabindex'));
    }

    public function testRemoveKeepsANameOfItsOwn(): void
    {
        self::assertSame(
            'Remove ' . self::NAME,
            $this->one('//thead//button[normalize-space()="Remove"]')->getAttribute('aria-label')
        );
    }

    private function one(string $query): \DOMElement
    {
        $nodes = $this->page->query($query);
        self::assertNotFalse($nodes);
        self::assertSame(1, $nodes->length, $query);
        $node = $nodes->item(0);
        self::assertInstanceOf(\DOMElement::class, $node);

        return $node;
    }

    private function render(): string
    {
        $file = dirname(__DIR__, 7) . self::TEMPLATE;
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        $product = $this->createStub(Product::class);
        $product->method('getId')->willReturn(6);
        $product->method('getName')->willReturn(self::NAME);
        $product->method('isSaleable')->willReturn(true);
        $items = $this->createStub(Collection::class);
        $items->method('getSize')->willReturn(1);
        $items->method('getIterator')->willReturnCallback(static fn () => new \ArrayIterator([$product]));
        $image = $this->createStub(Image::class);
        $block = $this->createStub(ListCompare::class);
        $block->method('getItems')->willReturn($items);
        $block->method('getAttributes')->willReturn([]);
        $block->method('getImage')->willReturn($image);
        $block->method('getProductUrl')->willReturn(self::PRODUCT_URL);

        $output = $this->createStub(Output::class);
        $output->method('productAttribute')->willReturnArgument(1);
        $compare = $this->createStub(Compare::class);
        $compare->method('getAddToCartUrl')->willReturn('https://shop.test/checkout/cart/add/');
        $engine = new class ([Compare::class => $compare, Output::class => $output]) {
            /**
             * @param array<class-string, object> $helpers
             */
            public function __construct(private readonly array $helpers)
            {
            }

            public function helper(string $class): object
            {
                return $this->helpers[$class];
            }

            public function include(string $file, object $block, object $escaper, object $viewModels): void
            {
                include $file;
            }
        };

        $purchase = $this->createStub(Purchase::class);
        $purchase->method('canPurchase')->willReturn(true);
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([
            [Icon::class, $this->createStub(Icon::class)],
            [FormKey::class, $this->createStub(FormKey::class)],
            [Purchase::class, $purchase],
            [Pricing::class, $this->createStub(Pricing::class)],
        ]);
        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);

        ob_start();
        try {
            $engine->include($file, $block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        return $html;
    }
}
