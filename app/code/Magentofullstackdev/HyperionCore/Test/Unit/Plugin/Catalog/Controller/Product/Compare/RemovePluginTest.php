<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Catalog\Controller\Product\Compare;

use Magento\Catalog\Controller\Product\Compare\Remove;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Event\ManagerInterface as EventManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\ActionResponse;
use Magentofullstackdev\HyperionCore\Model\Htmx\EventTransport;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Plugin\Catalog\Controller\Product\Compare\RemovePlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The HTMX answer of the compare removal: the toast and the header counter, then
 * what the observers of `hyperion_htmx_action_response` add; an expired form
 * key answers the session expired toast with 422.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Catalog\Controller\Product\Compare\AbstractHtmxPlugin
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Catalog\Controller\Product\Compare\RemovePlugin
 */
class RemovePluginTest extends TestCase
{
    private ?string $contents = null;
    private ?int $code = null;

    public function testTheBodyIsTheToastAndTheCounterWithoutObservers(): void
    {
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::once())->method('dispatch')->with(
            'hyperion_htmx_action_response',
            self::callback(static fn (array $data): bool => $data['action'] === 'compare_remove'
                && $data['messages'] === ['html' => 'Removed.', 'has_error' => false])
        );

        $this->plugin($events, true)->afterExecute($this->createStub(Remove::class), 'redirect');

        self::assertSame("<toast success>Removed.</toast>\n<compare oob>", $this->contents);
    }

    public function testAnObserverAddsOutOfBandMarkup(): void
    {
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::once())->method('dispatch')->willReturnCallback(
            static function (string $name, array $data): void {
                $data['transport']->setData('additional_html', '<div id="vendor" hx-swap-oob="true"></div>');
            }
        );

        $this->plugin($events, true)->afterExecute($this->createStub(Remove::class), 'redirect');

        self::assertSame(
            "<toast success>Removed.</toast>\n<compare oob>\n<div id=\"vendor\" hx-swap-oob=\"true\"></div>",
            $this->contents
        );
    }

    public function testAnExpiredFormKeyAnswersTheSessionExpiredToastWith422(): void
    {
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::once())->method('dispatch')->with(
            'hyperion_htmx_action_response',
            self::callback(static fn (array $data): bool => $data['messages']['has_error'] === true)
        );

        $this->plugin($events, true, false)->afterExecute($this->createStub(Remove::class), 'redirect');

        self::assertSame(422, $this->code);
        self::assertSame("<toast error>Your session has expired</toast>\n<compare oob>", $this->contents);
    }

    public function testAPlainRequestDispatchesNothing(): void
    {
        $events = $this->createMock(EventManagerInterface::class);
        $events->expects(self::never())->method('dispatch');

        self::assertSame('redirect', $this->plugin($events, false)->afterExecute($this->createStub(Remove::class), 'redirect'));
        self::assertNull($this->contents);
    }

    private function plugin(EventManagerInterface $events, bool $htmx, bool $formKeyValid = true): RemovePlugin
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getHeader')->willReturn($htmx ? 'true' : false);
        $raw = $this->createStub(Raw::class);
        $raw->method('setHeader')->willReturnSelf();
        $raw->method('setHttpResponseCode')->willReturnCallback(function (int $code) use ($raw) {
            $this->code = $code;
            return $raw;
        });
        $raw->method('setContents')->willReturnCallback(function (string $contents) use ($raw) {
            $this->contents = $contents;
            return $raw;
        });
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $messages = $this->createStub(MessageCollector::class);
        $messages->method('collect')->willReturn(['html' => 'Removed.', 'has_error' => false]);
        $messages->method('collectFailure')->willReturnCallback(
            static fn (string $text): array => ['html' => $text, 'has_error' => true]
        );
        $validator = $this->createStub(FormKeyValidator::class);
        $validator->method('validate')->willReturn($formKeyValid);
        $toast = $this->createStub(NotificationRendererInterface::class);
        $toast->method('render')->willReturnCallback(static fn (string $html, string $tone): string => "<toast {$tone}>{$html}</toast>");
        $fragments = $this->createStub(FragmentRendererInterface::class);
        $fragments->method('render')->willReturn('<compare oob>');
        $logger = $this->createStub(LoggerInterface::class);

        return new RemovePlugin(
            $request,
            $rawFactory,
            new CacheHeaders(new DegradedResponse()),
            $messages,
            $toast,
            $fragments,
            new ActionResponse($events, new EventTransport($logger), $logger),
            $validator
        );
    }
}
