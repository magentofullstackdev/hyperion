<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Checkout\Controller\Cart;

use Magento\Checkout\Controller\Cart\Delete;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Event\ManagerInterface as EventManagerInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Item as QuoteItem;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Gtm\EventRecord;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\EventTransport;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart\DeletePlugin;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of a cart line removal: the cart body, the header badge and
 * the toast; an expired form key answers the session expired toast with 422.
 * While analytics is on, a removal that succeeded carries the
 * `remove_from_cart` record of the line, read before the action ran.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart\DeletePlugin
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart\AbstractCartMutationPlugin
 */
class DeletePluginTest extends TestCase
{
    /** @var array{code: int|null, headers: array<string, string>, contents: string|null} */
    private array $raw = ['code' => null, 'headers' => [], 'contents' => null];

    public function testAPlainRequestKeepsTheRedirectOfTheAction(): void
    {
        $redirect = $this->createStub(Redirect::class);
        $validator = $this->createMock(FormKeyValidator::class);
        $validator->expects(self::never())->method('validate');

        $result = $this->plugin(false, $validator, $this->collector(['html' => 'Removed.', 'has_error' => false]))
            ->afterExecute($this->createStub(Delete::class), $redirect);

        self::assertSame($redirect, $result);
        self::assertNull($this->raw['contents']);
    }

    public function testAValidRemovalAnswersTheCartTheBadgeAndTheSuccessToast(): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::once())->method('collect')->willReturn(['html' => 'Removed.', 'has_error' => false]);
        $collector->expects(self::never())->method('collectFailure');

        $this->plugin(true, $this->validator(true), $collector)
            ->afterExecute($this->createStub(Delete::class), $this->createStub(Redirect::class));

        self::assertSame(
            "<cart>\n<count oob>\n<toast success oob>Removed.</toast>",
            $this->raw['contents']
        );
        self::assertNull($this->raw['code']);
        self::assertStringContainsString('no-store', $this->raw['headers']['Cache-Control']);
    }

    public function testAnExpiredFormKeyAnswersTheSessionExpiredToastWith422(): void
    {
        $collector = $this->createMock(MessageCollector::class);
        $collector->expects(self::never())->method('collect');
        $collector->expects(self::once())
            ->method('collectFailure')
            ->with('Your session has expired')
            ->willReturn(['html' => 'Your session has expired', 'has_error' => true]);

        $this->plugin(true, $this->validator(false), $collector)
            ->afterExecute($this->createStub(Delete::class), $this->createStub(Redirect::class));

        self::assertSame(422, $this->raw['code']);
        self::assertSame(
            "<cart>\n<count oob>\n<toast error oob>Your session has expired</toast>",
            $this->raw['contents']
        );
    }

    public function testAnHtmxRemovalCarriesTheRecordOfTheRemovedLine(): void
    {
        $contents = $this->removal(true, true, $this->collector(['html' => 'Removed.', 'has_error' => false]));

        self::assertSame(
            "<cart>\n<count oob>\n<toast success oob>Removed.</toast>"
            . '<oob><record name="remove_from_cart" payload="{&quot;line&quot;:12,&quot;quantity&quot;:2.5}"></oob>',
            $contents
        );
    }

    public function testAFailedRemovalCarriesNoRecord(): void
    {
        $contents = $this->removal(true, true, $this->collector(['html' => 'We can\'t remove the item.', 'has_error' => true]));

        self::assertSame("<cart>\n<count oob>\n<toast error oob>We can't remove the item.</toast>", $contents);
    }

    public function testALineStillInTheQuoteCarriesNoRecord(): void
    {
        $contents = $this->removal(true, false, $this->collector(['html' => 'Removed.', 'has_error' => false]));

        self::assertSame("<cart>\n<count oob>\n<toast success oob>Removed.</toast>", $contents);
    }

    public function testAnExpiredFormKeyCarriesNoRecord(): void
    {
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('collectFailure')->willReturn(['html' => 'Your session has expired', 'has_error' => true]);

        $contents = $this->removal(false, true, $collector);

        self::assertStringNotContainsString('<record', (string) $contents);
    }

    public function testAPlainRequestReadsNoLine(): void
    {
        $session = $this->createMock(CheckoutSession::class);
        $session->expects(self::never())->method('getQuote');
        $plugin = $this->plugin(false, $this->validator(true), $this->collector(['html' => '', 'has_error' => false]), $this->gtag(true), $session);
        $redirect = $this->createStub(Redirect::class);

        $plugin->beforeExecute($this->deleteAction(false));

        self::assertSame($redirect, $plugin->afterExecute($this->deleteAction(false), $redirect));
    }

    public function testWhileAnalyticsIsOffNoLineIsRead(): void
    {
        $session = $this->createMock(CheckoutSession::class);
        $session->expects(self::never())->method('getQuote');
        $plugin = $this->plugin(true, $this->validator(true), $this->collector(['html' => 'Removed.', 'has_error' => false]), $this->gtag(false), $session);

        $plugin->beforeExecute($this->deleteAction(true));
        $plugin->afterExecute($this->deleteAction(true), $this->createStub(Redirect::class));

        self::assertSame("<cart>\n<count oob>\n<toast success oob>Removed.</toast>", $this->raw['contents']);
    }

    public function testTheKeptLineIsResetBetweenRequests(): void
    {
        $removed = false;
        $plugin = $this->plugin(
            true,
            $this->validator(true),
            $this->collector(['html' => 'Removed.', 'has_error' => false]),
            $this->gtag(true),
            $this->session($removed)
        );

        $plugin->beforeExecute($this->deleteAction(true));
        $plugin->_resetState();
        $removed = true;
        $plugin->afterExecute($this->deleteAction(true), $this->createStub(Redirect::class));
        self::assertStringNotContainsString('<record', (string) $this->raw['contents'], 'reset after the request');

        $removed = false;
        $plugin->beforeExecute($this->deleteAction(true));
        $removed = true;
        $plugin->afterExecute($this->deleteAction(true), $this->createStub(Redirect::class));
        $plugin->afterExecute($this->deleteAction(true), $this->createStub(Redirect::class));
        self::assertStringNotContainsString('<record', (string) $this->raw['contents'], 'given to one answer only');
    }

    public function testAThrowingBuilderLeavesTheAnswerIntact(): void
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn(true);
        $gtag->method('removeFromCart')->willThrowException(new \RuntimeException('no price'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('warning')->with(self::stringContains('no price'));
        $removed = false;
        $plugin = $this->plugin(
            true,
            $this->validator(true),
            $this->collector(['html' => 'Removed.', 'has_error' => false]),
            $gtag,
            $this->session($removed),
            $logger
        );

        $plugin->beforeExecute($this->deleteAction(true));
        $removed = true;
        $plugin->afterExecute($this->deleteAction(true), $this->createStub(Redirect::class));

        self::assertSame("<cart>\n<count oob>\n<toast success oob>Removed.</toast>", $this->raw['contents']);
    }

    /**
     * Runs the plugin around a removal of line 12 (quantity 2.5) with analytics on.
     *
     * @param bool $formKeyValid
     * @param bool $lineGone whether the line left the quote during the action
     * @param MessageCollector $collector
     * @return string|null the answer's body
     */
    private function removal(bool $formKeyValid, bool $lineGone, MessageCollector $collector): ?string
    {
        $removed = false;
        $plugin = $this->plugin(true, $this->validator($formKeyValid), $collector, $this->gtag(true), $this->session($removed));

        $plugin->beforeExecute($this->deleteAction(true));
        $removed = $lineGone;
        $plugin->afterExecute($this->deleteAction(true), $this->createStub(Redirect::class));

        return $this->raw['contents'];
    }

    /**
     * A checkout session whose quote holds line 12 until `$removed` turns true.
     */
    private function session(bool &$removed): CheckoutSession
    {
        $line = $this->createStub(QuoteItem::class);
        $line->method('getQty')->willReturn(2.5);
        $line->method('getId')->willReturn(12);
        $quote = $this->createStub(Quote::class);
        $quote->method('getItemById')->willReturnCallback(
            static function ($id) use (&$removed, $line) {
                return (int) $id === 12 && !$removed ? $line : false;
            }
        );
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);

        return $session;
    }

    private function gtag(bool $enabled): GoogleGtag
    {
        $gtag = $this->createStub(GoogleGtag::class);
        $gtag->method('isEnabled')->willReturn($enabled);
        $gtag->method('removeFromCart')->willReturnCallback(
            static fn (QuoteItem $item, float $qty): array => ['line' => (int) $item->getId(), 'quantity' => $qty]
        );

        return $gtag;
    }

    private function deleteAction(bool $htmx): Delete
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $name === 'HX-Request' && $htmx ? 'true' : false
        );
        $request->method('getParam')->willReturnCallback(static fn (string $name) => $name === 'id' ? '12' : null);
        $action = $this->createStub(Delete::class);
        $action->method('getRequest')->willReturn($request);

        return $action;
    }

    /**
     * @param array{html: string, has_error: bool} $messages
     */
    private function collector(array $messages): MessageCollector
    {
        $collector = $this->createStub(MessageCollector::class);
        $collector->method('collect')->willReturn($messages);

        return $collector;
    }

    private function validator(bool $valid): FormKeyValidator
    {
        $validator = $this->createStub(FormKeyValidator::class);
        $validator->method('validate')->willReturn($valid);

        return $validator;
    }

    private function plugin(
        bool $htmx,
        FormKeyValidator $validator,
        MessageCollector $collector,
        ?GoogleGtag $gtag = null,
        ?CheckoutSession $session = null,
        ?LoggerInterface $logger = null
    ): DeletePlugin {
        $this->raw = ['code' => null, 'headers' => [], 'contents' => null];
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $name === 'HX-Request' && $htmx ? 'true' : false
        );
        $raw = $this->createStub(Raw::class);
        $raw->method('setHttpResponseCode')->willReturnCallback(function (int $code) use ($raw) {
            $this->raw['code'] = $code;
            return $raw;
        });
        $raw->method('setHeader')->willReturnCallback(function (string $name, string $value) use ($raw) {
            $this->raw['headers'][$name] = $value;
            return $raw;
        });
        $raw->method('setContents')->willReturnCallback(function (string $contents) use ($raw) {
            $this->raw['contents'] = $contents;
            return $raw;
        });
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $toast = $this->createStub(NotificationRendererInterface::class);
        $toast->method('render')->willReturnCallback(
            static fn (string $html, string $tone, bool $oob = false): string
                => '<toast ' . $tone . ($oob ? ' oob' : '') . '>' . $html . '</toast>'
        );
        $fragments = $this->createStub(FragmentRendererInterface::class);
        $fragments->method('render')->willReturnCallback(
            static fn (string $handle, string $block, array $data = []): string
                => $handle === 'hyperion_checkout_cart_fragment' ? '<cart>' : '<count' . (($data['oob'] ?? false) ? ' oob' : '') . '>'
        );
        $logger ??= $this->createStub(LoggerInterface::class);
        $records = $this->createStub(EventRecord::class);
        $records->method('renderOutOfBand')->willReturnCallback(
            static function (array $list): string {
                $html = '';
                foreach ($list as $record) {
                    $html .= '<record name="' . $record['name'] . '" payload="'
                        . htmlspecialchars((string) json_encode($record['payload']), ENT_QUOTES) . '">';
                }

                return $html === '' ? '' : '<oob>' . $html . '</oob>';
            }
        );

        return new DeletePlugin(
            $request,
            $rawFactory,
            new CacheHeaders(new DegradedResponse()),
            $collector,
            $toast,
            $fragments,
            new ActionResponse($this->createStub(EventManagerInterface::class), new EventTransport($logger), $logger),
            $validator,
            $session ?? $this->createStub(CheckoutSession::class),
            $gtag ?? $this->createStub(GoogleGtag::class),
            $records,
            $logger
        );
    }
}
