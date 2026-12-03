<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Layout;

use PHPUnit\Framework\TestCase;

/**
 * The cart page (the theme's `checkout_cart_index.xml`) and the cart
 * fragment every cart mutation renders (`hyperion_checkout_cart_fragment`)
 * must declare the same block tree under `hyperion.cart.items`, or a block
 * of the page disappears after the first quantity change, removal or
 * coupon. Both include `hyperion_cart_extensions`, where modules add the
 * blocks of the summary card once.
 *
 * @coversNothing
 */
class CartLayoutParityTest extends TestCase
{
    private const EXTENSIONS_HANDLE = 'hyperion_cart_extensions';
    private const ITEMS_BLOCK = 'hyperion.cart.items';

    public function testThePageAndTheFragmentDeclareTheSameBlocksUnderTheCartItems(): void
    {
        $page = $this->load($this->themeLayout());
        $fragment = $this->load(dirname(__DIR__, 3) . '/view/frontend/layout/hyperion_checkout_cart_fragment.xml');

        $pageTree = $this->tree($page);
        self::assertNotSame([], $pageTree, 'the page declares hyperion.cart.items');
        self::assertSame($pageTree, $this->tree($fragment));
    }

    public function testThePageAndTheFragmentIncludeTheCartExtensionsHandle(): void
    {
        foreach ([$this->themeLayout(), dirname(__DIR__, 3) . '/view/frontend/layout/hyperion_checkout_cart_fragment.xml'] as $file) {
            $handles = array_map('strval', $this->load($file)->xpath('/page/update/@handle') ?: []);
            self::assertContains(self::EXTENSIONS_HANDLE, $handles, $file);
        }
    }

    /**
     * The theme layout of the cart page; the test is skipped where the theme
     * is installed apart from this module.
     *
     * @return string
     */
    private function themeLayout(): string
    {
        $file = dirname(__DIR__, 7)
            . '/app/design/frontend/Magentofullstackdev/hyperion/Magento_Checkout/layout/checkout_cart_index.xml';
        if (!is_file($file)) {
            self::markTestSkipped('The Hyperion theme sources are not next to this module.');
        }
        return $file;
    }

    private function load(string $file): \SimpleXMLElement
    {
        $xml = simplexml_load_file($file);
        self::assertNotFalse($xml, $file);
        return $xml;
    }

    /**
     * Every block and container under the cart items block, as
     * `parent > name (alias) template`, in document order.
     *
     * @return string[]
     */
    private function tree(\SimpleXMLElement $layout): array
    {
        $root = $layout->xpath('//block[@name="' . self::ITEMS_BLOCK . '"]') ?: [];
        if ($root === []) {
            return [];
        }
        $lines = [];
        $this->walk($root[0], self::ITEMS_BLOCK . ' ' . (string) $root[0]['template'], $lines);
        return $lines;
    }

    /**
     * @param string[] $lines
     */
    private function walk(\SimpleXMLElement $node, string $path, array &$lines): void
    {
        $lines[] = $path;
        foreach ($node->children() as $child) {
            if (!in_array($child->getName(), ['block', 'container'], true)) {
                continue;
            }
            $this->walk(
                $child,
                sprintf(
                    '%s > %s (%s) %s',
                    (string) $node['name'],
                    (string) $child['name'],
                    (string) $child['as'],
                    (string) $child['template']
                ),
                $lines
            );
        }
    }
}
