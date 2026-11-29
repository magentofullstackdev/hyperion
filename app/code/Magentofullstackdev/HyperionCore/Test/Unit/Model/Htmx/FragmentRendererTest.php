<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Htmx;

use Magento\Framework\View\Element\AbstractBlock;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRenderer;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The fragment renderer: one block of the fragment layout of a handle, the
 * block data added before the render, and an empty string (logged) when the
 * block is missing or the render fails.
 */
class FragmentRendererTest extends TestCase
{
    public function testTheBlockOfTheFragmentHandleIsRenderedWithTheGivenData(): void
    {
        $block = $this->createMock(AbstractBlock::class);
        $block->expects(self::once())->method('addData')->with(['oob' => true])->willReturnSelf();
        $block->expects(self::once())->method('toHtml')->willReturn('<a id="hyperion-mini-cart-count"></a>');

        $renderer = new FragmentRenderer(
            $this->layoutFactory('hyperion_minicart_count', 'hyperion.minicart.count', $block),
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame(
            '<a id="hyperion-mini-cart-count"></a>',
            $renderer->render('hyperion_minicart_count', 'hyperion.minicart.count', ['oob' => true])
        );
    }

    public function testAMissingBlockIsLoggedAndRendersNothing(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('"hyperion.missing"'));

        $renderer = new FragmentRenderer(
            $this->layoutFactory('hyperion_minicart_count', 'hyperion.missing', false),
            $logger
        );

        self::assertSame('', $renderer->render('hyperion_minicart_count', 'hyperion.missing'));
    }

    public function testARenderFailureIsLoggedAndRendersNothing(): void
    {
        $block = $this->createStub(AbstractBlock::class);
        $block->method('toHtml')->willThrowException(new \RuntimeException('template missing'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('template missing'));

        $renderer = new FragmentRenderer(
            $this->layoutFactory('hyperion_minicart_count', 'hyperion.minicart.count', $block),
            $logger
        );

        self::assertSame('', $renderer->render('hyperion_minicart_count', 'hyperion.minicart.count'));
    }

    public function testAFragmentLayoutThatCannotBeBuiltIsLoggedAndRendersNothing(): void
    {
        $factory = $this->createStub(FragmentLayoutFactory::class);
        $factory->method('get')->willThrowException(new \RuntimeException('invalid layout update'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::logicalAnd(
            self::stringContains('"hyperion_minicart_count"'),
            self::stringContains('invalid layout update')
        ));

        self::assertSame('', (new FragmentRenderer($factory, $logger))->render('hyperion_minicart_count', 'hyperion.minicart.count'));
    }

    public function testAnElementThatIsNotABlockCountsAsMissing(): void
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturn($this->createStub(\Magento\Framework\View\Element\BlockInterface::class));
        $factory = $this->createStub(FragmentLayoutFactory::class);
        $factory->method('get')->willReturn($layout);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('not found'));

        self::assertSame('', (new FragmentRenderer($factory, $logger))->render('hyperion_minicart_count', 'hyperion.minicart.count'));
    }

    public function testWithoutDataTheBlockIsRenderedAsTheLayoutBuiltIt(): void
    {
        $block = $this->createMock(AbstractBlock::class);
        $block->expects(self::never())->method('addData');
        $block->expects(self::once())->method('toHtml')->willReturn('<span></span>');

        $renderer = new FragmentRenderer(
            $this->layoutFactory('hyperion_minicart_count', 'hyperion.minicart.count', $block),
            $this->createStub(LoggerInterface::class)
        );

        self::assertSame('<span></span>', $renderer->render('hyperion_minicart_count', 'hyperion.minicart.count'));
    }

    /**
     * A layout factory that answers the layout of the given handle alone.
     *
     * @param string $handle
     * @param string $blockName
     * @param AbstractBlock|false $block what the layout answers for the block name
     */
    private function layoutFactory(string $handle, string $blockName, AbstractBlock|false $block): FragmentLayoutFactory
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnMap([[$blockName, $block]]);

        $factory = $this->createMock(FragmentLayoutFactory::class);
        $factory->expects(self::once())->method('get')->with($handle)->willReturn($layout);

        return $factory;
    }
}
