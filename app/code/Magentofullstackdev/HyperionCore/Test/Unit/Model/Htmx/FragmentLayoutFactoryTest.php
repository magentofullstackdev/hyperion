<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Htmx;

use Magento\Framework\View\Layout\ProcessorInterface;
use Magento\Framework\View\LayoutFactory;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use PHPUnit\Framework\TestCase;

/**
 * The fragment layout factory: a new layout per handle set that loads only the
 * given handles (the extra ones first), generated once and reused for the
 * request.
 */
class FragmentLayoutFactoryTest extends TestCase
{
    /** @var array<int, string[]> handles every created layout loaded, in creation order */
    private array $loaded = [];

    /** @var int[] generation calls per created layout (generateXml + generateElements) */
    private array $generated = [];

    protected function setUp(): void
    {
        $this->loaded = [];
        $this->generated = [];
    }

    public function testALayoutLoadsOnlyTheFragmentHandleAndIsGenerated(): void
    {
        $factory = new FragmentLayoutFactory($this->layoutFactory());

        $factory->get('hyperion_checkout_minicart');

        self::assertSame([['hyperion_checkout_minicart']], $this->loaded);
        self::assertSame([2], $this->generated);
    }

    public function testExtraHandlesAreLoadedBeforeTheFragmentHandle(): void
    {
        $factory = new FragmentLayoutFactory($this->layoutFactory());

        $factory->get('hyperion_catalog_category_filter', [FragmentLayoutFactory::ROOT_HANDLE]);

        self::assertSame([['hyperion_fragment_root', 'hyperion_catalog_category_filter']], $this->loaded);
    }

    public function testTheSameHandleSetReusesItsLayout(): void
    {
        $factory = new FragmentLayoutFactory($this->layoutFactory());

        $first = $factory->get('hyperion_checkout_cart_fragment');
        $second = $factory->get('hyperion_checkout_cart_fragment');

        self::assertSame($first, $second);
        self::assertCount(1, $this->loaded);
        self::assertSame([2], $this->generated);
    }

    public function testEveryHandleSetGetsALayoutOfItsOwn(): void
    {
        $factory = new FragmentLayoutFactory($this->layoutFactory());

        $count = $factory->get('hyperion_checkout_minicart_count');
        $wishlist = $factory->get('hyperion_customer_wishlist');
        $withRoot = $factory->get('hyperion_customer_wishlist', [FragmentLayoutFactory::ROOT_HANDLE]);

        self::assertNotSame($count, $wishlist);
        self::assertNotSame($wishlist, $withRoot);
        self::assertSame(
            [
                ['hyperion_checkout_minicart_count'],
                ['hyperion_customer_wishlist'],
                ['hyperion_fragment_root', 'hyperion_customer_wishlist'],
            ],
            $this->loaded
        );
    }

    public function testTheNextRequestBuildsItsLayoutAgain(): void
    {
        $factory = new FragmentLayoutFactory($this->layoutFactory());

        $first = $factory->get('hyperion_checkout_minicart');
        $factory->_resetState();
        $second = $factory->get('hyperion_checkout_minicart');

        self::assertNotSame($first, $second);
        self::assertCount(2, $this->loaded);
    }

    /**
     * A layout factory whose every layout records the handles it loads and its generation calls.
     */
    private function layoutFactory(): LayoutFactory
    {
        $factory = $this->createStub(LayoutFactory::class);
        $factory->method('create')->willReturnCallback(function (): LayoutInterface {
            $index = count($this->loaded);
            $this->loaded[$index] = [];
            $this->generated[$index] = 0;

            $update = $this->createStub(ProcessorInterface::class);
            $update->method('load')->willReturnCallback(function ($handles = []) use ($index, $update) {
                $this->loaded[$index] = (array) $handles;

                return $update;
            });

            $layout = $this->createStub(LayoutInterface::class);
            $layout->method('getUpdate')->willReturn($update);
            $layout->method('generateXml')->willReturnCallback(function () use ($index, $layout) {
                $this->generated[$index]++;

                return $layout;
            });
            $layout->method('generateElements')->willReturnCallback(function () use ($index): void {
                $this->generated[$index]++;
            });

            return $layout;
        });

        return $factory;
    }
}
