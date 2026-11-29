<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Checkout\Controller\Cart;

use Magento\Checkout\Controller\Cart\Delete;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Event\ManagerInterface as EventManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\EventTransport;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Plugin\Checkout\Controller\Cart\DeletePlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The htmx answer of a cart line removal: the cart body, the header badge and
 * the toast; an expired form key answers the session expired toast with 422.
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

    private function plugin(bool $htmx, FormKeyValidator $validator, MessageCollector $collector): DeletePlugin
    {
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
        $logger = $this->createStub(LoggerInterface::class);

        return new DeletePlugin(
            $request,
            $rawFactory,
            new CacheHeaders(new DegradedResponse()),
            $collector,
            $toast,
            $fragments,
            new ActionResponse($this->createStub(EventManagerInterface::class), new EventTransport($logger), $logger),
            $validator
        );
    }
}
