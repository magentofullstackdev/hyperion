<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Gtm;

use Magento\Framework\Escaper;
use Magento\Framework\Translate\InlineInterface;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The hidden span an analytics event travels in, and the out of band part that appends records
 * to the sink of the page.
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord
 */
class EventRecordTest extends TestCase
{
    public function testARecordCarriesTheNameAndTheEscapedPayload(): void
    {
        $payload = ['search_term' => 'say "hi" <b>Tee & Co</b>', 'value' => 12.5];

        $html = $this->record()->render('search', $payload);

        self::assertStringStartsWith('<span data-hyperion-gtag-event="search" data-hyperion-gtag-payload="', $html);
        self::assertStringEndsWith('" hidden></span>', $html);
        $inner = substr($html, strlen('<span data-hyperion-gtag-event="search" data-hyperion-gtag-payload="'));
        $inner = substr($inner, 0, -strlen('" hidden></span>'));
        self::assertStringNotContainsString('"', $inner);
        self::assertStringNotContainsString('<', $inner);
        self::assertStringNotContainsString('>', $inner);
        self::assertSame($payload, json_decode(html_entity_decode($inner, ENT_QUOTES | ENT_HTML5, 'UTF-8'), true));
    }

    public function testTheRecordParsesBackToTheEventAndThePayload(): void
    {
        $payload = ['items' => [['item_id' => 'MJ01', 'item_name' => "O'Neil & <Sons>"]]];
        $document = new \DOMDocument();
        $document->loadHTML(
            '<html><body>' . $this->record()->render('add_to_wishlist', $payload) . '</body></html>',
            LIBXML_NOERROR
        );
        $span = $document->getElementsByTagName('span')->item(0);

        self::assertInstanceOf(\DOMElement::class, $span);
        self::assertSame('add_to_wishlist', $span->getAttribute('data-hyperion-gtag-event'));
        self::assertSame($payload, json_decode($span->getAttribute('data-hyperion-gtag-payload'), true));
        self::assertTrue($span->hasAttribute('hidden'));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function refusedNames(): array
    {
        return [
            'empty' => [''],
            'uppercase' => ['Add_To_Cart'],
            'leading digit' => ['1event'],
            'leading underscore' => ['_event'],
            'quote' => ['event" onload="x'],
            'space' => ['add to cart'],
            'longer than 40' => [str_repeat('a', 41)],
        ];
    }

    #[DataProvider('refusedNames')]
    public function testANameGa4WouldRefuseRendersNothingAndIsLogged(string $name): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning');

        self::assertSame('', $this->record($logger)->render($name, ['value' => 1]));
    }

    public function testANameOfFortyCharactersIsAccepted(): void
    {
        self::assertNotSame('', $this->record()->render('a' . str_repeat('_', 39), []));
    }

    public function testAPayloadThatCannotBeEncodedRendersNothingAndIsLogged(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('view_item'));

        self::assertSame('', $this->record($logger)->render('view_item', ['value' => NAN]));
    }

    public function testRecordsAreAppendedOutOfBandToTheSink(): void
    {
        $record = $this->record();

        $html = $record->renderOutOfBand([
            ['name' => 'login', 'payload' => ['method' => 'email']],
            ['name' => 'add_to_cart', 'payload' => ['value' => 3]],
        ]);

        self::assertSame(
            '<div id="hyperion-gtag-events" hx-swap-oob="beforeend">'
            . $record->render('login', ['method' => 'email'])
            . $record->render('add_to_cart', ['value' => 3])
            . '</div>',
            $html
        );
    }

    public function testNoRecordMeansNoOutOfBandPart(): void
    {
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning');
        $record = $this->record($logger);

        self::assertSame('', $record->renderOutOfBand([]));
        self::assertSame('', $record->renderOutOfBand([['name' => 'Bad Name', 'payload' => []]]));
    }

    private function record(?LoggerInterface $logger = null): EventRecord
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('toJson')->willReturnCallback(
            static fn (array $payload) => (string) json_encode($payload, ProductSummary::JSON_FLAGS)
        );

        return new EventRecord($gtag, $this->escaper(), $logger ?? $this->createStub(LoggerInterface::class));
    }

    /** A real escaper with the collaborators the framework otherwise resolves through the object manager. */
    private function escaper(): Escaper
    {
        $escaper = new Escaper();
        (new \ReflectionProperty(Escaper::class, 'escaper'))->setValue($escaper, new \Laminas\Escaper\Escaper());
        $inline = $this->createStub(InlineInterface::class);
        $inline->method('isAllowed')->willReturn(false);
        (new \ReflectionProperty(Escaper::class, 'translateInline'))->setValue($escaper, $inline);

        return $escaper;
    }
}
