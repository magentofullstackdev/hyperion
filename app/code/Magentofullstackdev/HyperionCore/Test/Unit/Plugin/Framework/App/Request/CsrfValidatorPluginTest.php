<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Request;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Area;
use Magento\Framework\App\CsrfAwareActionInterface;
use Magento\Framework\App\Request\CsrfValidator;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Request\InvalidRequestException;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\App\State as AppState;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Escaper;
use Magento\Framework\Url\HostChecker;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRendererInterface;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Request\CsrfValidatorPlugin;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * An htmx request refused by core's form key validation answers 422 with the
 * session expired toast and leaves the vary cookie to the browser; the refusal
 * itself and every other answer stay core's.
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Framework\App\Request\CsrfValidatorPlugin
 */
class CsrfValidatorPluginTest extends TestCase
{
    /** @var array{code: int|null, headers: array<string, string>, contents: string|null} */
    private array $raw = ['code' => null, 'headers' => [], 'contents' => null];

    /** @var Raw The result the RawFactory of rawFactory() creates. */
    private Raw $rawResult;

    /** @var Redirect The redirect core's validator answers with, set by core(). */
    private Redirect $redirect;

    public function testAnHtmxRequestWithAnInvalidFormKeyAnswersTheToastWith422AndNeverRunsTheAction(): void
    {
        $request = $this->request(true);
        $action = $this->createMock(ActionInterface::class);
        $action->expects(self::never())->method('execute');

        $response = $this->createMock(HttpResponse::class);
        $response->expects(self::once())->method('setMetadata')->with('NotCacheable', true);

        $plugin = $this->plugin($request, $this->rawFactory(), null, $response);
        $refusal = $this->refusalOf($plugin, $request, $action, false);

        self::assertSame($this->rawResult, $refusal->getReplaceResult());
        self::assertSame([], $refusal->getMessages());
        self::assertSame(422, $this->raw['code']);
        self::assertSame('none', $this->raw['headers']['HX-Reswap'] ?? null);
        self::assertSame(
            'private, no-store, no-cache, must-revalidate',
            $this->raw['headers']['Cache-Control'] ?? null
        );
        self::assertSame('text/html; charset=UTF-8', $this->raw['headers']['Content-Type'] ?? null);
        self::assertSame('<toast error oob>Your session has expired</toast>', $this->raw['contents']);
    }

    public function testAnHtmxRequestWithAValidFormKeyPassesUntouched(): void
    {
        $request = $this->request(true);
        $action = $this->createMock(ActionInterface::class);
        $action->expects(self::never())->method('execute');
        $rawFactory = $this->createMock(RawFactory::class);
        $rawFactory->expects(self::never())->method('create');

        $this->plugin($request, $rawFactory)->aroundValidate(
            $this->createStub(CsrfValidator::class),
            $this->core(true),
            $request,
            $action
        );

        self::assertNull($this->raw['code']);
    }

    public function testAPlainRequestWithAnInvalidFormKeyKeepsTheExceptionOfCore(): void
    {
        $request = $this->request(false);
        $action = $this->createMock(ActionInterface::class);
        $action->expects(self::never())->method('execute');
        $rawFactory = $this->createMock(RawFactory::class);
        $rawFactory->expects(self::never())->method('create');
        $thrownByCore = null;

        try {
            $this->core(false)($request, $action);
        } catch (InvalidRequestException $e) {
            $thrownByCore = $e;
        }
        $refusal = $this->refusalOf($this->plugin($request, $rawFactory), $request, $action, false);

        self::assertInstanceOf(InvalidRequestException::class, $thrownByCore);
        self::assertSame($this->redirect, $refusal->getReplaceResult());
        self::assertEquals($thrownByCore->getMessages(), $refusal->getMessages());
        self::assertSame('Invalid Form Key. Please refresh the page.', (string) ($refusal->getMessages()[0] ?? ''));
    }

    public function testAnActionWithItsOwnCsrfAnswerKeepsItUnderHtmx(): void
    {
        $request = $this->request(true);
        $own = new InvalidRequestException($this->createStub(Redirect::class));
        $action = $this->createMock(CsrfAwareActionInterface::class);
        $action->expects(self::never())->method('execute');
        $action->expects(self::once())->method('validateForCsrf')->willReturn(false);
        $action->expects(self::once())->method('createCsrfValidationException')->willReturn($own);
        $rawFactory = $this->createMock(RawFactory::class);
        $rawFactory->expects(self::never())->method('create');

        $refusal = $this->refusalOf($this->plugin($request, $rawFactory), $request, $action, false);

        self::assertSame($own, $refusal);
    }

    public function testAFailureWhileBuildingTheAnswerFallsBackToCoreAndIsLogged(): void
    {
        $request = $this->request(true);
        $action = $this->createMock(ActionInterface::class);
        $action->expects(self::never())->method('execute');
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willThrowException(new \RuntimeException('broken'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('broken'));

        $refusal = $this->refusalOf($this->plugin($request, $rawFactory, $logger), $request, $action, false);

        self::assertSame($this->redirect, $refusal->getReplaceResult());
    }

    /**
     * Run the plugin around core's validator and return what it threw.
     */
    private function refusalOf(
        CsrfValidatorPlugin $plugin,
        HttpRequest $request,
        ActionInterface $action,
        bool $formKeyValid
    ): InvalidRequestException {
        try {
            $plugin->aroundValidate(
                $this->createStub(CsrfValidator::class),
                $this->core($formKeyValid),
                $request,
                $action
            );
        } catch (InvalidRequestException $e) {
            return $e;
        }
        self::fail('The refused request was let through.');
    }

    /**
     * Core's own CsrfValidator in the frontend area, as the plugin's `$proceed`.
     */
    private function core(bool $formKeyValid): callable
    {
        $formKey = $this->createStub(FormKeyValidator::class);
        $formKey->method('validate')->willReturn($formKeyValid);
        $this->redirect = $this->createStub(Redirect::class);
        $this->redirect->method('setRefererOrBaseUrl')->willReturnSelf();
        $this->redirect->method('setHttpResponseCode')->willReturnSelf();
        $redirectFactory = $this->createStub(RedirectFactory::class);
        $redirectFactory->method('create')->willReturn($this->redirect);
        $appState = $this->createStub(AppState::class);
        $appState->method('getAreaCode')->willReturn(Area::AREA_FRONTEND);
        $validator = new CsrfValidator($formKey, $redirectFactory, $appState);

        return static function ($request, $action) use ($validator): void {
            $validator->validate($request, $action);
        };
    }

    private function request(bool $htmx): HttpRequest
    {
        $request = $this->createStub(HttpRequest::class);
        $request->method('isPost')->willReturn(true);
        $request->method('isXmlHttpRequest')->willReturn(false);
        $request->method('getHeader')->willReturnCallback(
            static fn (string $name) => $name === 'HX-Request' && $htmx ? 'true' : false
        );

        return $request;
    }

    private function rawFactory(): RawFactory
    {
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
        $this->rawResult = $raw;
        $factory = $this->createStub(RawFactory::class);
        $factory->method('create')->willReturn($raw);

        return $factory;
    }

    /**
     * The plugin; without $response, a response that must never be flagged.
     */
    private function plugin(
        HttpRequest $request,
        RawFactory $rawFactory,
        ?LoggerInterface $logger = null,
        ?HttpResponse $response = null
    ): CsrfValidatorPlugin {
        if ($response === null) {
            $response = $this->createMock(HttpResponse::class);
            $response->expects(self::never())->method('setMetadata');
        }
        $context = new RequestContext($request, $this->createStub(HostChecker::class));
        $toast = $this->createStub(NotificationRendererInterface::class);
        $toast->method('render')->willReturnCallback(
            static fn (string $html, string $tone, bool $oob = false): string
                => '<toast ' . $tone . ($oob ? ' oob' : '') . '>' . $html . '</toast>'
        );
        $escaper = $this->createStub(Escaper::class);
        $escaper->method('escapeHtml')->willReturnCallback(
            static fn ($value): string => htmlspecialchars((string) $value)
        );

        return new CsrfValidatorPlugin(
            $context,
            $rawFactory,
            new CacheHeaders(new DegradedResponse(), $context),
            $toast,
            $escaper,
            $logger ?? $this->createStub(LoggerInterface::class),
            $response
        );
    }
}
