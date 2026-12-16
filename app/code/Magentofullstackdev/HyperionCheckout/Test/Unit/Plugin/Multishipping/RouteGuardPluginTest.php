<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\Multishipping;

use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\Component\ComponentRegistrarInterface;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface as MessageManager;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Design\FileResolution\Fallback\ResolverInterface;
use Magento\Framework\View\Design\ThemeInterface;
use Magento\Framework\View\DesignInterface;
use Magentofullstackdev\HyperionCheckout\Plugin\Multishipping\RouteGuardPlugin;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Multishipping\RouteGuardPlugin
 */
class RouteGuardPluginTest extends TestCase
{
    private const MODULE_DIR = '/var/www/html/vendor/magento/module-multishipping';
    private const MODULE_TEMPLATE = self::MODULE_DIR . '/view/frontend/templates/checkout/addresses.phtml';
    private const THEME_TEMPLATE
        = '/var/www/html/app/design/frontend/Acme/child/Magento_Multishipping/templates/checkout/addresses.phtml';
    private const CART_URL = 'https://shop.test/checkout/cart/';
    private const NOTICE = 'Shipping to multiple addresses is not available in this store.';

    /** @var HttpRequest&Stub */
    private HttpRequest $request;
    /** @var ThemeScope&Stub */
    private ThemeScope $themeScope;
    /** @var ActionInterface&Stub */
    private ActionInterface $action;

    protected function setUp(): void
    {
        $this->request = $this->createStub(HttpRequest::class);
        $this->themeScope = $this->createStub(ThemeScope::class);
        $this->action = $this->createStub(ActionInterface::class);
    }

    /**
     * Every collaborator a test does not verify is a stub; the ones a test hands in are mocks it verifies.
     */
    private function plugin(
        ?ResolverInterface $resolver = null,
        ?MessageManager $messageManager = null,
        ?HttpResponse $response = null,
        ?RedirectFactory $redirectFactory = null,
        ?LoggerInterface $logger = null
    ): RouteGuardPlugin {
        $design = $this->createStub(DesignInterface::class);
        $design->method('getDesignTheme')->willReturn($this->createStub(ThemeInterface::class));
        $registrar = $this->createStub(ComponentRegistrarInterface::class);
        $registrar->method('getPath')->willReturn(self::MODULE_DIR);
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturn(self::CART_URL);
        if ($resolver === null) {
            $resolver = $this->createStub(ResolverInterface::class);
            $resolver->method('resolve')->willReturn(self::MODULE_TEMPLATE);
        }
        if ($redirectFactory === null) {
            $redirect = $this->createStub(Redirect::class);
            $redirect->method('setUrl')->willReturnSelf();
            $redirectFactory = $this->createStub(RedirectFactory::class);
            $redirectFactory->method('create')->willReturn($redirect);
        }

        return new RouteGuardPlugin(
            $this->request,
            $response ?? $this->createStub(HttpResponse::class),
            $this->themeScope,
            $design,
            $resolver,
            $registrar,
            $messageManager ?? $this->createStub(MessageManager::class),
            $redirectFactory,
            $urlBuilder,
            $logger ?? $this->createStub(LoggerInterface::class)
        );
    }

    /**
     * @return \Closure(): string
     */
    private function countingProceed(int &$calls): \Closure
    {
        return static function () use (&$calls): string {
            $calls++;
            return 'page';
        };
    }

    /**
     * @return array<string, array{string}>
     */
    public static function multishippingActionProvider(): array
    {
        return [
            'entry' => ['multishipping_checkout_index'],
            'addresses' => ['multishipping_checkout_addresses'],
            'order post' => ['multishipping_checkout_overviewpost'],
            'typed with capitals' => ['multishipping_Checkout_Addresses'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('multishippingActionProvider')]
    public function testAMultishippingActionRedirectsToTheCartWithoutRunning(string $fullAction): void
    {
        $this->request->method('getFullActionName')->willReturn($fullAction);
        $this->themeScope->method('isHyperionActive')->willReturn(true);
        $messageManager = $this->createMock(MessageManager::class);
        $messageManager->expects(self::once())->method('addNoticeMessage')
            ->with(self::callback(static fn ($phrase): bool => (string) $phrase === self::NOTICE));
        $response = $this->createMock(HttpResponse::class);
        $response->expects(self::once())->method('setRedirect')->with(self::CART_URL);
        $redirect = $this->createMock(Redirect::class);
        $redirect->expects(self::once())->method('setUrl')->with(self::CART_URL)->willReturnSelf();
        $redirectFactory = $this->createStub(RedirectFactory::class);
        $redirectFactory->method('create')->willReturn($redirect);
        $calls = 0;

        $result = $this->plugin(null, $messageManager, $response, $redirectFactory)
            ->aroundExecute($this->action, $this->countingProceed($calls));

        self::assertSame($redirect, $result);
        self::assertSame(0, $calls);
    }

    public function testOtherRoutesRunTheActionOnce(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_index');
        $this->themeScope->method('isHyperionActive')->willReturn(true);
        $resolver = $this->createMock(ResolverInterface::class);
        $resolver->expects(self::never())->method('resolve');
        $calls = 0;

        $result = $this->plugin($resolver)->aroundExecute($this->action, $this->countingProceed($calls));

        self::assertSame('page', $result);
        self::assertSame(1, $calls);
    }

    public function testAnotherThemeKeepsCoreBehavior(): void
    {
        $this->request->method('getFullActionName')->willReturn('multishipping_checkout_index');
        $this->themeScope->method('isHyperionActive')->willReturn(false);
        $calls = 0;

        self::assertSame('page', $this->plugin()->aroundExecute($this->action, $this->countingProceed($calls)));
        self::assertSame(1, $calls);
    }

    public function testAChildThemeWithItsOwnTemplatesLiftsTheGuard(): void
    {
        $this->request->method('getFullActionName')->willReturn('multishipping_checkout_index');
        $this->themeScope->method('isHyperionActive')->willReturn(true);
        $resolver = $this->createMock(ResolverInterface::class);
        $resolver->expects(self::once())->method('resolve')
            ->with('template', 'checkout/addresses.phtml', 'frontend', self::anything(), null, 'Magento_Multishipping')
            ->willReturn(self::THEME_TEMPLATE);
        $plugin = $this->plugin($resolver);
        $calls = 0;

        // Asked once per request: the second action of the same request reuses the answer.
        self::assertSame('page', $plugin->aroundExecute($this->action, $this->countingProceed($calls)));
        self::assertSame('page', $plugin->aroundExecute($this->action, $this->countingProceed($calls)));
        self::assertSame(2, $calls);
    }

    public function testTheTemplateIsLookedUpAgainAfterTheRequestStateIsReset(): void
    {
        $this->request->method('getFullActionName')->willReturn('multishipping_checkout_index');
        $this->themeScope->method('isHyperionActive')->willReturn(true);
        $resolver = $this->createMock(ResolverInterface::class);
        $resolver->expects(self::exactly(2))->method('resolve')->willReturn(self::THEME_TEMPLATE);
        $plugin = $this->plugin($resolver);
        $calls = 0;

        $plugin->aroundExecute($this->action, $this->countingProceed($calls));
        $plugin->_resetState();
        $plugin->aroundExecute($this->action, $this->countingProceed($calls));
    }

    public function testAFailingCheckRunsTheActionOnceWithALogLine(): void
    {
        $this->request->method('getFullActionName')->willReturn('multishipping_checkout_index');
        $this->themeScope->method('isHyperionActive')->willThrowException(new \RuntimeException('design gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('design gone'));
        $calls = 0;

        $result = $this->plugin(null, null, null, null, $logger)
            ->aroundExecute($this->action, $this->countingProceed($calls));

        self::assertSame('page', $result);
        self::assertSame(1, $calls);
    }

    /**
     * An exception thrown by the action is not a guard failure: it propagates and the action runs once.
     */
    public function testAnExceptionOfTheActionPropagatesAndTheActionRunsOnce(): void
    {
        $this->request->method('getFullActionName')->willReturn('multishipping_checkout_index');
        $this->themeScope->method('isHyperionActive')->willReturn(false);
        $calls = 0;
        $proceed = static function () use (&$calls): string {
            $calls++;
            throw new \RuntimeException('action failed');
        };

        try {
            $this->plugin()->aroundExecute($this->action, $proceed);
            self::fail('The exception of the action must propagate.');
        } catch (\RuntimeException $e) {
            self::assertSame('action failed', $e->getMessage());
        }
        self::assertSame(1, $calls);
    }
}
