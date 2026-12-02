<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Block\Minicart;

use Magento\Checkout\Block\Cart\Crosssell as CartCrosssell;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\Session\Storage;
use Magentofullstackdev\HyperionCheckout\Block\Minicart\Crosssell;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Magentofullstackdev\HyperionCheckout\Block\Minicart\Crosssell
 */
class CrosssellTest extends TestCase
{
    public function testTheDrawerReadsTheLastAddedProductWithoutClearingIt(): void
    {
        $storage = new Storage('checkout', ['last_added_product_id' => '42']);
        $block = $this->blockWithSession(Crosssell::class, $storage);

        self::assertSame(42, $this->lastAddedProductId($block));
        self::assertSame(42, $this->lastAddedProductId($block));
        self::assertSame('42', $storage->getData('last_added_product_id'));
    }

    public function testNoLastAddedProductReadsAsNull(): void
    {
        $block = $this->blockWithSession(Crosssell::class, new Storage('checkout', []));

        self::assertNull($this->lastAddedProductId($block));
    }

    public function testCoresBlockStillClearsTheValueOnTheCartPage(): void
    {
        $storage = new Storage('checkout', ['last_added_product_id' => '42']);
        $block = $this->blockWithSession(CartCrosssell::class, $storage);

        self::assertSame('42', $this->lastAddedProductId($block));
        self::assertNull($storage->getData('last_added_product_id'));
    }

    /**
     * A block over a checkout session backed by real session storage (the
     * session's magic getters delegate to it), built without the block's
     * constructor dependencies.
     *
     * @template T of CartCrosssell
     * @param class-string<T> $class
     * @param Storage $storage
     * @return T
     */
    private function blockWithSession(string $class, Storage $storage): CartCrosssell
    {
        $session = (new \ReflectionClass(CheckoutSession::class))->newInstanceWithoutConstructor();
        $storageProperty = new \ReflectionProperty(\Magento\Framework\Session\SessionManager::class, 'storage');
        $storageProperty->setValue($session, $storage);

        $block = (new \ReflectionClass($class))->newInstanceWithoutConstructor();
        $sessionProperty = new \ReflectionProperty(CartCrosssell::class, '_checkoutSession');
        $sessionProperty->setValue($block, $session);

        return $block;
    }

    private function lastAddedProductId(CartCrosssell $block): mixed
    {
        $method = new \ReflectionMethod($block, '_getLastAddedProductId');

        return $method->invoke($block);
    }
}
