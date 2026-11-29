<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSearch\Test\Unit\View;

use DOMDocument;
use DOMElement;
use DOMXPath;
use Magento\Framework\Escaper;
use Magento\Framework\View\Element\Template;
use Magentofullstackdev\HyperionCatalog\ViewModel\ProductList;
use Magentofullstackdev\HyperionCore\Model\ViewModelRegistry;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use Magentofullstackdev\HyperionSearch\ViewModel\Suggest;
use PHPUnit\Framework\TestCase;

/**
 * The suggestions fragment renders a listbox that holds options and groups
 * only; the card actions follow it, named after their product.
 */
class SuggestTemplateTest extends TestCase
{
    private const TEMPLATE = __DIR__ . '/../../../view/frontend/templates/suggest.phtml';

    /** Roles an element inside the listbox may carry. */
    private const ALLOWED_ROLES = ['option', 'group', 'presentation', 'none'];

    /** Elements without a role of their own (generic in the accessibility tree). */
    private const GENERIC_TAGS = ['div', 'span', 'strong', 'b', 'em', 'section'];

    public function testTypedResultsKeepTheCardActionsOutOfTheListbox(): void
    {
        $products = [
            $this->product(1, 'Joust Duffle Bag', true, true),
            $this->product(2, 'Strive Shoulder Pack', true, false),
            $this->product(3, 'Crown Summit Backpack', false, true),
            $this->product(4, 'Wayfarer Messenger Bag', true, true),
            $this->product(5, 'Rival Field Messenger', true, true),
        ];
        $xpath = $this->render($this->suggest('bag', $products), true);

        $listbox = $this->single($xpath, '//*[@role="listbox"]');
        self::assertSame([], $this->listboxProblems($xpath, $listbox));
        self::assertStringContainsString('lg:row-span-5', $listbox->getAttribute('class'));

        $options = $this->options($xpath, $listbox);
        // Clear control, two terms, one category, View All, five products.
        self::assertCount(10, $options);

        $box = $this->single($xpath, '//*[@data-hyperion-search-suggest]');
        $actionsBox = $this->single($xpath, '//*[@data-hyperion-suggest-actions]');
        self::assertSame($box, $actionsBox->parentNode, 'The actions follow the listbox inside the box.');
        self::assertFalse($this->contains($listbox, $actionsBox));
        self::assertStringContainsString('lg:row-span-4', $actionsBox->getAttribute('class'));
        self::assertCount(5, $xpath->query('.//*[@data-hyperion-product-action]', $actionsBox));
        // One spacer per row of four, over the card row.
        self::assertCount(2, $xpath->query('./div[@aria-hidden="true"]', $actionsBox));
        self::assertCount(2, $xpath->query('.//li[@aria-hidden="true"]', $listbox));

        $actions = $xpath->query('.//button | .//a[@href]', $actionsBox);
        self::assertCount(4, $actions, 'The product that cannot be bought has no action.');
        $names = [];
        foreach ($actions as $action) {
            self::assertInstanceOf(DOMElement::class, $action);
            self::assertNotSame('-1', $action->getAttribute('tabindex'));
            $ids = explode(' ', $action->getAttribute('aria-labelledby'));
            self::assertCount(2, $ids);
            self::assertSame($action->getAttribute('id'), $ids[0]);
            $option = $this->single($xpath, '//*[@id="' . $ids[1] . '"]');
            self::assertSame('option', $option->getAttribute('role'));
            self::assertTrue($this->contains($listbox, $option));
            $names[] = $this->text($action) . ' ' . $this->text($option);
        }
        self::assertSame([
            'Add to Cart Joust Duffle Bag',
            'Select Options Strive Shoulder Pack',
            'Add to Cart Wayfarer Messenger Bag',
            'Add to Cart Rival Field Messenger',
        ], $names);

        $forms = $xpath->query('//*[@data-hyperion-suggest-actions]//form');
        self::assertNotFalse($forms);
        self::assertSame(3, $forms->length);
        foreach ($forms as $form) {
            self::assertInstanceOf(DOMElement::class, $form);
            self::assertSame('this:drop', $form->getAttribute('hx-sync'));
            self::assertFalse($form->hasAttribute('hx-disabled-elt'));
            self::assertFalse($form->hasAttribute('hx-indicator'));
            $busy = $xpath->query('.//button[@data-hyperion-atc]/span[@data-hyperion-atc-busy]', $form);
            self::assertInstanceOf(\DOMNodeList::class, $busy);
            self::assertSame(1, $busy->length);
        }
    }

    public function testTypedResultsWithoutPurchaseRenderNoActions(): void
    {
        $xpath = $this->render($this->suggest('bag', [$this->product(1, 'Joust Duffle Bag', true, true)]), false);

        $listbox = $this->single($xpath, '//*[@role="listbox"]');
        self::assertSame([], $this->listboxProblems($xpath, $listbox));
        self::assertCount(0, $xpath->query('//*[@data-hyperion-suggest-actions]'));
        self::assertCount(0, $xpath->query('//button[not(@role="option")] | //form'));
    }

    public function testTheInstantPanelIsAListboxOfOptions(): void
    {
        $suggest = $this->suggest('', []);
        $suggest->method('isInstantPanel')->willReturn(true);
        $xpath = $this->render($suggest, true);

        $listbox = $this->single($xpath, '//*[@role="listbox"]');
        self::assertTrue($listbox->hasAttribute('data-hyperion-suggest-instant'));
        self::assertSame([], $this->listboxProblems($xpath, $listbox));
        self::assertCount(4, $this->options($xpath, $listbox));
        self::assertCount(0, $xpath->query('//*[@data-hyperion-suggest-actions]'));
        self::assertSame('default_USD', $this->single($xpath, '//*[@data-hyperion-suggest-viewed]')->getAttribute('data-hyperion-history-scope'));
    }

    /**
     * Everything inside the listbox that is in the accessibility tree and is
     * neither an option, a group, a presentational element nor a generic one.
     *
     * @return string[]
     */
    private function listboxProblems(DOMXPath $xpath, DOMElement $listbox): array
    {
        $problems = [];
        $ids = [];
        $walk = function (DOMElement $parent) use (&$walk, &$problems, &$ids, $xpath): void {
            foreach ($parent->childNodes as $element) {
                if (!$element instanceof DOMElement || $element->getAttribute('aria-hidden') === 'true') {
                    continue;
                }
                $label = $element->getAttribute('id') ?: $element->tagName;
                $role = $element->getAttribute('role');
                if ($role === 'option') {
                    $id = $element->getAttribute('id');
                    if ($id === '' || isset($ids[$id])) {
                        $problems[] = 'an option without a unique id';
                    }
                    $ids[$id] = true;
                    if ($this->text($element) === '') {
                        $problems[] = $label . ' has no name';
                    }
                    if ($element->getAttribute('tabindex') !== '-1') {
                        $problems[] = $label . ' is in the Tab sequence';
                    }
                    $inner = $xpath->query('.//*[(self::a or self::button or self::input or @role or @tabindex)'
                        . ' and not(ancestor-or-self::*[@aria-hidden="true"])]', $element);
                    if ($inner !== false && $inner->length > 0) {
                        $problems[] = $label . ' holds controls';
                    }
                    continue;
                }
                if ($role !== '' && !in_array($role, self::ALLOWED_ROLES, true)) {
                    $problems[] = $label . ' has role ' . $role;
                }
                if ($role === '' && !in_array($element->tagName, self::GENERIC_TAGS, true)) {
                    $problems[] = $label . ' has an implicit role';
                }
                if (in_array($element->tagName, ['a', 'button', 'input', 'select', 'textarea', 'form'], true)
                    || $element->hasAttribute('tabindex')
                ) {
                    $problems[] = $label . ' is a control';
                }
                $walk($element);
            }
        };
        $walk($listbox);
        return $problems;
    }

    /**
     * @return DOMElement[]
     */
    private function options(DOMXPath $xpath, DOMElement $listbox): array
    {
        $options = [];
        foreach ($xpath->query('.//*[@role="option"]', $listbox) ?: [] as $option) {
            if ($option instanceof DOMElement) {
                $options[] = $option;
            }
        }
        return $options;
    }

    private function single(DOMXPath $xpath, string $query): DOMElement
    {
        $nodes = $xpath->query($query);
        self::assertNotFalse($nodes);
        self::assertSame(1, $nodes->length, $query);
        $node = $nodes->item(0);
        self::assertInstanceOf(DOMElement::class, $node);
        return $node;
    }

    private function contains(DOMElement $ancestor, DOMElement $node): bool
    {
        for ($parent = $node->parentNode; $parent !== null; $parent = $parent->parentNode) {
            if ($parent === $ancestor) {
                return true;
            }
        }
        return false;
    }

    /**
     * The text of an element without its aria-hidden parts, spaces collapsed.
     */
    private function text(DOMElement $element): string
    {
        $copy = $element->cloneNode(true);
        self::assertInstanceOf(DOMElement::class, $copy);
        $hidden = [];
        foreach ($copy->getElementsByTagName('*') as $child) {
            if ($child->getAttribute('aria-hidden') === 'true') {
                $hidden[] = $child;
            }
        }
        foreach ($hidden as $child) {
            $child->parentNode?->removeChild($child);
        }
        return trim((string) preg_replace('/\s+/', ' ', $copy->textContent));
    }

    /**
     * @return array<string, mixed>
     */
    private function product(int $id, string $name, bool $saleable, bool $buyFromList): array
    {
        return [
            'id' => $id,
            'name' => $name,
            'url' => 'https://example.test/p' . $id . '.html',
            'image' => 'https://example.test/p' . $id . '.jpg',
            'price_formatted' => '$' . $id . '.00',
            'sku' => 'SKU-' . $id,
            'saleable' => $saleable,
            'buy_from_list' => $buyFromList,
        ];
    }

    /**
     * @param array<int, array<string, mixed>> $products
     * @return Suggest&\PHPUnit\Framework\MockObject\Stub
     */
    private function suggest(string $query, array $products): Suggest
    {
        $suggest = $this->createStub(Suggest::class);
        $suggest->method('getQuery')->willReturn($query);
        $suggest->method('isQueryLongEnough')->willReturn($query !== '');
        $suggest->method('getTerms')->willReturn([
            ['title' => 'bag', 'url' => 'https://example.test/s?q=bag', 'num_results' => 12],
            ['title' => 'bags', 'url' => 'https://example.test/s?q=bags', 'num_results' => 0],
        ]);
        $suggest->method('getCategories')->willReturn([
            ['path' => 'Gear / Bags', 'url' => 'https://example.test/gear/bags.html'],
        ]);
        $suggest->method('getProducts')->willReturn($products);
        $suggest->method('getTotalProductCount')->willReturn(count($products) + 3);
        $suggest->method('hasResults')->willReturn(true);
        $suggest->method('getSearchResultUrl')->willReturn('https://example.test/s?q=' . $query);
        $suggest->method('highlight')->willReturnCallback(
            static fn (string $text): string => htmlspecialchars($text, ENT_QUOTES)
        );
        $suggest->method('isSkuMatch')->willReturn(false);
        return $suggest;
    }

    private function render(Suggest $suggest, bool $canPurchase): DOMXPath
    {
        $block = $this->createStub(Template::class);
        $block->method('getData')->willReturnMap([['suggest', null, $suggest]]);
        $block->method('getUrl')->willReturn('https://example.test/checkout/cart/add/');

        $purchase = $this->createStub(Purchase::class);
        $purchase->method('canPurchase')->willReturn($canPurchase);
        $summary = $this->createStub(ProductSummary::class);
        $summary->method('getScope')->willReturn('default_USD');
        $productList = $this->createStub(ProductList::class);
        $productList->method('canAddToCartFromListing')->willReturn(true);
        $viewModels = $this->createStub(ViewModelRegistry::class);
        $viewModels->method('require')->willReturnMap([
            [Purchase::class, $purchase],
            [ProductSummary::class, $summary],
        ]);
        $viewModels->method('optional')->willReturnMap([[ProductList::class, $productList]]);

        $escape = static fn ($value): string => htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE);
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback($escape);
        $escaper->method('escapeHtmlAttr')->willReturnCallback($escape);
        $escaper->method('escapeUrl')->willReturnCallback($escape);
        ob_start();
        try {
            (static function ($block, $escaper, $viewModels): void {
                include self::TEMPLATE;
            })($block, $escaper, $viewModels);
        } finally {
            $html = (string) ob_get_clean();
        }

        $document = new DOMDocument();
        $document->loadHTML(
            '<?xml encoding="UTF-8"><body>' . $html . '</body>',
            LIBXML_NOERROR | LIBXML_NOWARNING
        );
        return new DOMXPath($document);
    }
}
