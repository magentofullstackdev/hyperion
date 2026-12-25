<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Layout;

use Magento\Framework\View\Layout\Element;
use Magento\Framework\View\Layout\Reader\Container as ContainerReader;
use Magento\Framework\View\Layout\Reader\Context;
use Magento\Framework\View\Layout\ReaderPool;
use Magento\Framework\View\Layout\ScheduledStructure;
use Magento\Framework\View\Layout\ScheduledStructure\Helper;
use Magento\Framework\View\Page\Config\Structure as PageConfigStructure;
use PHPUnit\Framework\TestCase;

/**
 * The layout of the checkout page (`hyperion_checkout_index.xml`), loaded
 * after core's `checkout_index_index`: the page messages core removes for
 * its Knockout checkout are back, and the page stays out of every cache.
 *
 * @coversNothing
 */
class CheckoutLayoutTest extends TestCase
{
    private const MESSAGES_CONTAINER = 'page.messages';

    public function testTheMessagesContainerCoreRemovesIsRestored(): void
    {
        $core = simplexml_load_string(
            '<body><referenceContainer name="' . self::MESSAGES_CONTAINER . '" remove="true"/></body>',
            Element::class
        );
        self::assertInstanceOf(Element::class, $core);
        $structure = new ScheduledStructure();
        $structure->setElement(self::MESSAGES_CONTAINER, ['container', []]);

        $this->readContainerReferences($structure, $core);
        self::assertContains(self::MESSAGES_CONTAINER, $structure->getListToRemove(), 'after the handle of core');

        $this->readContainerReferences($structure, $this->layout());
        self::assertNotContains(self::MESSAGES_CONTAINER, $structure->getListToRemove(), 'after the Hyperion handle');
    }

    public function testNothingElseTakesTheMessagesOffThePage(): void
    {
        $removed = array_map('strval', $this->layout()->xpath('//*[@remove="true"]/@name') ?: []);

        self::assertSame([], array_intersect(
            ['messages', self::MESSAGES_CONTAINER, 'columns.top', 'main.content'],
            $removed
        ));
        self::assertSame([], $this->layout()->xpath('//move[@element="messages" or @element="page.messages"]') ?: []);
    }

    public function testThePageKeepsItsUncacheableBlock(): void
    {
        $blocks = $this->layout()->xpath(
            '//referenceContainer[@name="content"]/block[@name="hyperion.checkout"][@cacheable="false"]'
        ) ?: [];

        self::assertCount(1, $blocks);
    }

    /**
     * Hands the container references of a handle to core's reader, in
     * document order, as the layout build does.
     *
     * @param ScheduledStructure $structure
     * @param Element $layout
     * @return void
     */
    private function readContainerReferences(ScheduledStructure $structure, Element $layout): void
    {
        $reader = new ContainerReader($this->createStub(Helper::class), $this->createStub(ReaderPool::class));
        $context = new Context($structure, new PageConfigStructure());
        foreach ($layout->xpath('//referenceContainer') ?: [] as $reference) {
            self::assertInstanceOf(Element::class, $reference);
            $reader->interpret($context, $reference);
        }
    }

    private function layout(): Element
    {
        $file = dirname(__DIR__, 3) . '/view/frontend/layout/hyperion_checkout_index.xml';
        $xml = simplexml_load_file($file, Element::class);
        self::assertInstanceOf(Element::class, $xml, $file);
        return $xml;
    }
}
