<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Observer;

use Magento\Framework\DataObject;
use Magento\Framework\Event;
use Magento\Framework\Event\Observer;
use Magento\Framework\Phrase;
use Magento\Framework\Phrase\Renderer\Placeholder;
use Magento\Framework\Phrase\RendererInterface;
use Magento\Framework\View\Element\Template;
use Magento\Framework\View\LayoutInterface;
use Magento\Sales\Model\Order;
use Magento\Store\Model\App\Emulation;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use Magentofullstackdev\HyperionDelivery\Model\DateFormatter;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryOptionsValidator;
use Magentofullstackdev\HyperionDelivery\Model\DeliveryRow;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\OrderDelivery;
use Magentofullstackdev\HyperionDelivery\Model\ResourceModel\QuoteDelivery;
use Magentofullstackdev\HyperionDelivery\Observer\AddEmailVariables;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class AddEmailVariablesTest extends TestCase
{
    private const ORDER_EVENT = 'email_order_set_template_vars_before';
    private const SHIPMENT_EVENT = 'email_shipment_set_template_vars_before';

    private ?RendererInterface $renderer = null;

    protected function setUp(): void
    {
        $this->renderer = Phrase::getRenderer();
    }

    protected function tearDown(): void
    {
        if ($this->renderer !== null) {
            Phrase::setRenderer($this->renderer);
        }
    }

    public function testTheOrderRowBecomesEmailVariables(): void
    {
        $block = $this->createMock(Template::class);
        $block->method('setTemplate')->willReturnSelf();
        $block->expects(self::exactly(2))->method('setData')->willReturnSelf();
        $block->method('toHtml')->willReturn('<table>delivery</table>');
        $emulation = $this->createMock(Emulation::class);
        $emulation->expects(self::once())->method('startEnvironmentEmulation')->with(1, 'frontend', true);
        $emulation->expects(self::once())->method('stopEnvironmentEmulation');
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: [
            'delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00', 'courier_note' => 'Ring twice', 'leave_safe' => 1,
        ], block: $block, emulation: $emulation)->execute($this->event($transport));

        self::assertSame([
            'Thursday 10 December', '9:00 to 12:00', 'Ring twice', true, '<table>delivery</table>',
        ], [
            $transport->getData('hyperion_delivery_date'),
            $transport->getData('hyperion_delivery_slot'),
            $transport->getData('hyperion_courier_note'),
            $transport->getData('hyperion_leave_safe'),
            $transport->getData('hyperion_delivery_html'),
        ]);
    }

    public function testAnOrderWithoutPreferencesGetsEmptyVariables(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer()->execute($this->event($transport));

        self::assertSame('', $transport->getData('hyperion_delivery_html'));
        self::assertSame('', $transport->getData('hyperion_delivery_date'));
        self::assertFalse($transport->getData('hyperion_leave_safe'));
    }

    public function testTheQuoteRowServesAnEmailSentBeforeTheOrderRowExists(): void
    {
        $validator = $this->createMock(DeliveryOptionsValidator::class);
        $validator->expects(self::once())->method('withoutStaleDate')
            ->with(DeliveryRow::normalize(['delivery_date' => '2026-12-01', 'courier_note' => 'Gate 4']), 'flatrate_flatrate', 1)
            ->willReturn(DeliveryRow::normalize(['courier_note' => 'Gate 4']));
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(quoteRow: ['delivery_date' => '2026-12-01', 'courier_note' => 'Gate 4'], validator: $validator)
            ->execute($this->event($transport));

        self::assertSame(['', 'Gate 4'], [$transport->getData('hyperion_delivery_date'), $transport->getData('hyperion_courier_note')]);
    }

    public function testAFailureIsLoggedAndTheEmailGoesOn(): void
    {
        $orderDelivery = $this->createStub(OrderDelivery::class);
        $orderDelivery->method('load')->willThrowException(new \RuntimeException('gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderDelivery: $orderDelivery, logger: $logger)->execute($this->event($transport));

        self::assertSame('', $transport->getData('hyperion_delivery_html'));
    }

    public function testTheOrderEmailShippingMessageNamesTheRequestedDayAndSlot(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: ['delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00'])
            ->execute($this->event($transport));

        self::assertSame('Requested delivery: Thursday 10 December, 9:00 to 12:00.', $transport->getData('shipping_msg'));
    }

    public function testTheShippingMessageCarriesEveryPreferenceAsShortSentences(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: [
            'delivery_date' => '2026-12-10', 'slot_label' => '9:00 to 12:00', 'courier_note' => 'Ring twice', 'leave_safe' => 1,
        ])->execute($this->event($transport));

        self::assertSame(
            'Requested delivery: Thursday 10 December, 9:00 to 12:00. Note for the courier: Ring twice.'
            . ' The package can be left in a safe place.',
            $transport->getData('shipping_msg')
        );
    }

    public function testACourierNoteAloneBecomesTheShippingMessage(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: ['courier_note' => 'Gate 4'])->execute($this->event($transport));

        self::assertSame('Note for the courier: Gate 4.', $transport->getData('shipping_msg'));
    }

    public function testTheSafePlaceChoiceAloneBecomesTheShippingMessage(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: ['leave_safe' => 1])->execute($this->event($transport));

        self::assertSame('The package can be left in a safe place.', $transport->getData('shipping_msg'));
    }

    public function testALongNoteIsKeptWholeOnOneLine(): void
    {
        $note = str_repeat('a', 240) . "\r\n" . str_repeat('b', 240) . "\nCall first!";
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: ['courier_note' => $note])->execute($this->event($transport));

        $message = (string) $transport->getData('shipping_msg');
        self::assertSame(
            'Note for the courier: ' . str_repeat('a', 240) . ' ' . str_repeat('b', 240) . ' Call first!',
            $message
        );
        self::assertDoesNotMatchRegularExpression('/[\r\n<>]/', $message);
    }

    public function testTheLineIsAppendedToAShippingMessageAnotherModuleSet(): void
    {
        $transport = new DataObject(['order' => $this->order(), 'shipping_msg' => 'Ships from the Milan warehouse.']);

        $this->observer(orderRow: ['courier_note' => 'Gate 4'])->execute($this->event($transport));

        self::assertSame('Ships from the Milan warehouse. Note for the courier: Gate 4.', $transport->getData('shipping_msg'));
    }

    public function testAnOrderWithoutARequestLeavesTheShippingMessageAlone(): void
    {
        $withValue = new DataObject(['order' => $this->order(), 'shipping_msg' => 'Ships today.']);
        $withoutValue = new DataObject(['order' => $this->order()]);

        $this->observer()->execute($this->event($withValue));
        $this->observer()->execute($this->event($withoutValue));

        self::assertSame('Ships today.', $withValue->getData('shipping_msg'));
        self::assertFalse($withoutValue->hasData('shipping_msg'));
    }

    public function testTheShipmentEmailGetsNoShippingMessage(): void
    {
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(orderRow: ['delivery_date' => '2026-12-10', 'courier_note' => 'Gate 4'])
            ->execute($this->event($transport, self::SHIPMENT_EVENT));

        self::assertFalse($transport->hasData('shipping_msg'));
        self::assertSame('Gate 4', $transport->getData('hyperion_courier_note'));
    }

    public function testTheStoreLocaleOfTheOrderDecidesTheLanguageAndTheDateFormat(): void
    {
        $emulated = new \stdClass();
        $emulated->on = false;
        Phrase::setRenderer(new class ($emulated) implements RendererInterface {
            private const ITALIAN = [
                'Requested delivery: %1' => 'Consegna richiesta: %1',
                'Note for the courier: %1' => 'Nota per il corriere: %1',
            ];

            public function __construct(private readonly \stdClass $emulated)
            {
            }

            public function render(array $source, array $arguments)
            {
                $text = (string) end($source);
                if ($this->emulated->on === true && isset(self::ITALIAN[$text])) {
                    $text = self::ITALIAN[$text];
                }
                return (new Placeholder())->render([$text], $arguments);
            }
        });
        $emulation = $this->createMock(Emulation::class);
        $emulation->expects(self::once())->method('startEnvironmentEmulation')->with(1, 'frontend', true)
            ->willReturnCallback(static function () use ($emulated): void {
                $emulated->on = true;
            });
        $emulation->expects(self::once())->method('stopEnvironmentEmulation')
            ->willReturnCallback(static function () use ($emulated): void {
                $emulated->on = false;
            });
        $formatter = $this->createStub(DateFormatter::class);
        $formatter->method('format')->willReturnCallback(
            static fn (string $date, string $locale): string => $locale === 'it_IT' ? 'giovedì 10 dicembre' : 'wrong locale'
        );
        $transport = new DataObject(['order' => $this->order()]);

        $this->observer(
            orderRow: ['delivery_date' => '2026-12-10', 'slot_label' => '9-12', 'courier_note' => 'Citofono 4'],
            emulation: $emulation,
            formatter: $formatter,
            locale: 'it_IT'
        )->execute($this->event($transport));

        self::assertSame(
            'Consegna richiesta: giovedì 10 dicembre, 9-12. Nota per il corriere: Citofono 4.',
            $transport->getData('shipping_msg')
        );
        self::assertSame('giovedì 10 dicembre', $transport->getData('hyperion_delivery_date'));
    }

    public function testAFailureWhileBuildingTheLineIsLoggedAndTheEmailGoesOn(): void
    {
        $emulation = $this->createStub(Emulation::class);
        $emulation->method('startEnvironmentEmulation')->willThrowException(new \RuntimeException('no store'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $transport = new DataObject(['order' => $this->order(), 'shipping_msg' => 'Ships today.']);

        $this->observer(orderRow: ['courier_note' => 'Gate 4'], logger: $logger, emulation: $emulation)
            ->execute($this->event($transport));

        self::assertSame('Ships today.', $transport->getData('shipping_msg'));
        self::assertSame('Gate 4', $transport->getData('hyperion_courier_note'));
    }

    /**
     * @param array<string, mixed>|null $orderRow
     * @param array<string, mixed>|null $quoteRow
     */
    private function observer(
        ?array $orderRow = null,
        ?array $quoteRow = null,
        ?Template $block = null,
        ?DeliveryOptionsValidator $validator = null,
        ?OrderDelivery $orderDelivery = null,
        ?LoggerInterface $logger = null,
        ?Emulation $emulation = null,
        ?DateFormatter $formatter = null,
        string $locale = 'en_GB'
    ): AddEmailVariables {
        if ($orderDelivery === null) {
            $orderDelivery = $this->createStub(OrderDelivery::class);
            $orderDelivery->method('load')->willReturn($orderRow === null ? null : DeliveryRow::normalize($orderRow));
        }
        $quoteDelivery = $this->createStub(QuoteDelivery::class);
        $quoteDelivery->method('load')->willReturn($quoteRow === null ? null : DeliveryRow::normalize($quoteRow));
        if ($formatter === null) {
            $formatter = $this->createStub(DateFormatter::class);
            $formatter->method('format')->willReturn('Thursday 10 December');
        }
        $config = $this->createStub(Config::class);
        $config->method('getLocale')->willReturn($locale);
        if ($block === null) {
            $block = $this->createStub(Template::class);
            $block->method('setTemplate')->willReturnSelf();
            $block->method('setData')->willReturnSelf();
            $block->method('toHtml')->willReturn('<table></table>');
        }
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('createBlock')->willReturn($block);

        return new AddEmailVariables(
            $orderDelivery,
            $quoteDelivery,
            $validator ?? $this->createStub(DeliveryOptionsValidator::class),
            $formatter,
            $config,
            $layout,
            $emulation ?? $this->createStub(Emulation::class),
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    private function order(): Order
    {
        $order = $this->createStub(Order::class);
        $order->method('getEntityId')->willReturn(100);
        $order->method('getQuoteId')->willReturn(42);
        $order->method('getStoreId')->willReturn(1);
        $order->method('getShippingMethod')->willReturn('flatrate_flatrate');
        return $order;
    }

    private function event(DataObject $transport, string $name = self::ORDER_EVENT): Observer
    {
        $event = new Event(['transportObject' => $transport, 'transport' => $transport]);
        $event->setName($name);
        return new Observer(['event' => $event]);
    }
}
