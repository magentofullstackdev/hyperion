<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCatalogMode\Test\Unit\Plugin;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Customer\Model\Url as CustomerUrl;
use Magento\Framework\App\ActionInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magento\Framework\App\ResponseInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Controller\ResultInterface;
use Magento\Framework\Message\ManagerInterface as MessageManager;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Result\Page;
use Magentofullstackdev\HyperionCatalogMode\Plugin\Framework\App\Action\CheckoutGuardPlugin;
use Magentofullstackdev\HyperionCore\Model\Purchase\Availability;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\MockObject\Stub;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCatalogMode\Plugin\Framework\App\Action\CheckoutGuardPlugin
 */
class CheckoutGuardPluginTest extends TestCase
{
    private const LOGIN_URL = 'https://shop.test/customer/account/login/';
    private const ACCOUNT_URL = 'https://shop.test/customer/account/';

    /** @var Availability&Stub */
    private Availability $availability;
    /** @var HttpRequest&Stub */
    private HttpRequest $request;
    /** @var CustomerSession&Stub */
    private CustomerSession $session;
    /** @var RawFactory&Stub */
    private RawFactory $rawFactory;
    /** @var RedirectFactory&Stub */
    private RedirectFactory $redirectFactory;
    /** @var HttpResponse&Stub */
    private HttpResponse $response;
    /** @var ActionInterface&Stub */
    private ActionInterface $action;
    private CheckoutGuardPlugin $plugin;

    protected function setUp(): void
    {
        $this->availability = $this->createStub(Availability::class);
        $this->request = $this->createStub(HttpRequest::class);
        $this->session = $this->createStub(CustomerSession::class);
        $this->rawFactory = $this->createStub(RawFactory::class);
        $this->redirectFactory = $this->createStub(RedirectFactory::class);
        $this->response = $this->createStub(HttpResponse::class);
        $this->action = $this->createStub(ActionInterface::class);
        $this->plugin = $this->buildPlugin($this->createStub(MessageManager::class));
    }

    /**
     * The message manager is the one dependency a test may want to verify:
     * it is a stub by default and a mock when the test hands one in.
     */
    private function buildPlugin(MessageManager $messageManager): CheckoutGuardPlugin
    {
        $customerUrl = $this->createStub(CustomerUrl::class);
        $customerUrl->method('getLoginUrl')->willReturn(self::LOGIN_URL);
        $urlBuilder = $this->createStub(UrlInterface::class);
        $urlBuilder->method('getUrl')->willReturn(self::ACCOUNT_URL);

        return new CheckoutGuardPlugin(
            $this->availability,
            $this->request,
            $this->session,
            $customerUrl,
            $urlBuilder,
            $messageManager,
            $this->rawFactory,
            $this->redirectFactory,
            $this->response,
            $this->createStub(LoggerInterface::class),
            self::shippedRoutes()
        );
    }

    /**
     * The guarded routes of the module's own frontend di.xml, so the route
     * cases below prove the list the store runs with.
     *
     * @return string[]
     */
    private static function shippedRoutes(): array
    {
        $config = simplexml_load_file(dirname(__DIR__, 3) . '/etc/frontend/di.xml');
        self::assertNotFalse($config);
        $items = $config->xpath(
            '/config/type[@name="' . CheckoutGuardPlugin::class . '"]/arguments/argument[@name="guardedRoutes"]/item'
        );
        self::assertNotEmpty($items);

        return array_map(static fn (\SimpleXMLElement $item): string => trim((string) $item), $items);
    }

    /**
     * @return array<string, array{string, bool}>
     */
    public static function routeProvider(): array
    {
        return [
            'cart page' => ['checkout_cart_index', true],
            'cart add' => ['checkout_cart_add', true],
            'checkout' => ['checkout_index_index', true],
            'paypal start' => ['paypal_express_start', true],
            'mini-cart fragment' => ['hyperion_minicart_fragment', true],
            'wishlist item to cart' => ['wishlist_index_cart', true],
            'whole wishlist to cart' => ['wishlist_index_allcart', true],
            'reorder' => ['sales_order_reorder', true],
            'guest reorder' => ['sales_guest_reorder', true],
            'wishlist page itself is not guarded' => ['wishlist_index_index', false],
            'order view is not guarded' => ['sales_order_view', false],
            'guest order view is not guarded' => ['sales_guest_view', false],
            'paypal ipn is not a checkout route' => ['paypal_ipn_index', false],
            'product page' => ['catalog_product_view', false],
            'header state' => ['hyperion_header_state', false],
            'prefix must match a whole segment' => ['checkoutx_index_index', false],
            'segments typed in another case' => ['wishlist_Index_cart', true],
            'whole route typed in another case' => ['Checkout_Cart_Index', true],
        ];
    }

    /**
     * Every action a shopper's browser takes to add to the cart or to pay through a gateway.
     *
     * @return array<string, array{string}>
     */
    public static function shopperActionProvider(): array
    {
        $actions = [
            'instantpurchase_button_placeorder',
            'sales_guest_reorder',
            'wishlist_shared_cart',
            'wishlist_shared_allcart',
            'paypal_bml_start',
            'paypal_payflowbml_start',
            'paypal_transparent_requestsecuretoken',
            'paypal_payflow_form',
            'paypal_payflowadvanced_form',
            'paypal_hostedpro_redirect',
            'braintree_paypal_review',
            'braintree_paypal_placeorder',
            'braintree_paypal_saveshippingmethod',
            'braintree_paypal_oneclick',
            'braintree_paypal_cart',
            'braintree_googlepay_review',
            'braintree_googlepay_placeorder',
            'braintree_googlepay_saveshippingmethod',
            'braintree_lpm_fallback',
            'braintree_payment_getnonce',
            'braintree_payment_updatepaymentmethod',
            'paymentservicespaypal_order_create',
            'paymentservicespaypal_order_getcurrentorder',
            'paymentservicespaypal_vault_addcard',
        ];
        $express = ['start', 'return', 'review', 'placeorder', 'saveshippingmethod', 'updateshippingmethods', 'edit', 'cancel'];
        foreach ($express as $action) {
            $actions[] = 'paypal_express_' . $action;
            $actions[] = 'paypal_payflowexpress_' . $action;
        }
        foreach (['gettoken', 'gettokendata', 'onauthorization'] as $action) {
            $actions[] = 'paypal_express_' . $action;
        }
        $smartButtons = [
            'addtocart', 'createpaypalorder', 'updatequote', 'review', 'placeorder', 'saveshippingmethod',
            'couponpost', 'updatepaypalorder', 'setquoteasinactive', 'cancel', 'success',
        ];
        foreach ($smartButtons as $action) {
            $actions[] = 'paymentservicespaypal_smartbuttons_' . $action;
        }
        // As the router dispatches a URL typed with capitals.
        $actions[] = 'braintree_googlepay_placeOrder';
        $actions[] = 'paymentservicespaypal_smartbuttons_placeOrder';
        $actions[] = 'paypal_Express_Start';

        $cases = [];
        foreach ($actions as $action) {
            $cases[$action] = [$action];
        }

        return $cases;
    }

    /**
     * Requests a gateway sends server to server, or that reach the store without the shopper's
     * session, and the stored card removal a customer who may not buy still needs.
     *
     * @return array<string, array{string}>
     */
    public static function unguardedActionProvider(): array
    {
        $actions = [
            'paypal_express_shippingoptionscallback',
            'paypal_payflowexpress_shippingoptionscallback',
            'paypal_ipn_index',
            'paypal_payflow_silentpost',
            'paypal_payflow_returnurl',
            'paypal_payflow_cancelpayment',
            'paypal_payflowadvanced_silentpost',
            'paypal_payflowadvanced_returnurl',
            'paypal_payflowadvanced_cancelpayment',
            'paypal_hostedpro_return',
            'paypal_hostedpro_cancel',
            'paypal_transparent_response',
            'paypal_transparent_redirect',
            'braintree_webhook_accountupdater',
            'braintree_webhook_fraudprotection',
            'braintree_webhook_lpm',
            'braintree_shipping_callback',
            'paymentservicespaypal_smartbuttons_shippingcallback',
            'paymentservicespaypal_index_domainassociation',
            'paymentservicespaypal_vault_deletecard',
            'Braintree_Webhook_Lpm',
            'paypal_express_shippingOptionsCallback',
        ];
        $cases = [];
        foreach ($actions as $action) {
            $cases[$action] = [$action];
        }

        return $cases;
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('shopperActionProvider')]
    public function testShopperPaymentActionsAreGuarded(string $fullAction): void
    {
        self::assertTrue($this->isGuardedByTheShippedList($fullAction));
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('unguardedActionProvider')]
    public function testServerToServerAndSessionlessActionsAreNeverGuarded(string $fullAction): void
    {
        self::assertFalse($this->isGuardedByTheShippedList($fullAction));
    }

    /**
     * Runs the plugin with the shipped list for a restricted visitor and tells whether it answered.
     */
    private function isGuardedByTheShippedList(string $fullAction): bool
    {
        $this->request->method('getFullActionName')->willReturn($fullAction);
        $this->request->method('getHeader')->willReturn(false);
        $this->availability->method('canPurchase')->willReturn(false);
        $this->availability->method('getMessage')->willReturn('Please log in to purchase items.');
        $raw = $this->createStub(Raw::class);
        $raw->method('setContents')->willReturnSelf();
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnSelf();
        $this->rawFactory->method('create')->willReturn($raw);

        return $this->plugin->aroundExecute($this->action, static fn () => 'proceeded') === $raw;
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('routeProvider')]
    public function testOnlyGuardedRoutesAreBlocked(string $fullAction, bool $guarded): void
    {
        $this->request->method('getFullActionName')->willReturn($fullAction);
        $this->availability->method('canPurchase')->willReturn(false);
        $this->availability->method('getMessage')->willReturn('Please log in to purchase items.');
        $this->request->method('getHeader')->willReturn(false);
        $raw = $this->createStub(Raw::class);
        $raw->method('setContents')->willReturnSelf();
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnSelf();
        $this->rawFactory->method('create')->willReturn($raw);

        $result = $this->plugin->aroundExecute($this->action, static fn () => 'proceeded');

        self::assertSame($guarded ? $raw : 'proceeded', $result);
    }

    public function testAllowedVisitorsProceed(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_index');
        $this->availability->method('canPurchase')->willReturn(true);
        $messageManager = $this->createMock(MessageManager::class);
        $messageManager->expects(self::never())->method('addErrorMessage');

        self::assertSame('ok', $this->buildPlugin($messageManager)->aroundExecute($this->action, static fn () => 'ok'));
    }

    public function testGuestIsSentToTheLoginPageWithTheMessage(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_index');
        $this->request->method('getHeader')->willReturn(false);
        $this->availability->method('canPurchase')->willReturn(false);
        $this->availability->method('getMessage')->willReturn('Please log in to purchase items.');
        $this->session->method('isLoggedIn')->willReturn(false);
        $messageManager = $this->createMock(MessageManager::class);
        $messageManager->expects(self::once())->method('addErrorMessage')
            ->with('Please log in to purchase items.');
        $raw = $this->rawResult();
        $raw->expects(self::once())->method('setHttpResponseCode')->with(302)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('Location', self::LOGIN_URL, true)->willReturnSelf();
        $this->rawFactory->method('create')->willReturn($raw);

        self::assertSame($raw, $this->buildPlugin($messageManager)->aroundExecute($this->action, static fn () => 'never'));
    }

    public function testRestrictedCustomerIsSentToTheAccountPage(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_index_index');
        $this->request->method('getHeader')->willReturn(false);
        $this->availability->method('canPurchase')->willReturn(false);
        $this->availability->method('getMessage')->willReturn('Your account is not allowed to purchase items.');
        $this->session->method('isLoggedIn')->willReturn(true);
        $raw = $this->rawResult();
        $raw->expects(self::once())->method('setHttpResponseCode')->with(302)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('Location', self::ACCOUNT_URL, true)->willReturnSelf();
        $this->rawFactory->method('create')->willReturn($raw);

        self::assertSame($raw, $this->plugin->aroundExecute($this->action, static fn () => 'never'));
    }

    public function testHtmxRequestsGetAnHxRedirectHeader(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_add');
        $this->request->method('getHeader')->willReturn('true');
        $this->availability->method('canPurchase')->willReturn(false);
        $this->availability->method('getMessage')->willReturn('Please log in to purchase items.');
        $this->session->method('isLoggedIn')->willReturn(false);
        $raw = $this->rawResult();
        $raw->expects(self::once())->method('setHttpResponseCode')->with(403)->willReturnSelf();
        $raw->expects(self::once())->method('setHeader')->with('HX-Redirect', self::LOGIN_URL, true)->willReturnSelf();
        $this->rawFactory->method('create')->willReturn($raw);

        self::assertSame($raw, $this->plugin->aroundExecute($this->action, static fn () => 'never'));
    }

    /**
     * A Raw result whose redirect calls the test verifies.
     *
     * @return Raw&MockObject
     */
    private function rawResult(): Raw
    {
        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setContents')->with('')->willReturnSelf();

        return $raw;
    }

    /**
     * An action's declared return type decides the answer: another one is a TypeError.
     *
     * @param ActionInterface $action
     * @param string $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('declaredReturnTypes')]
    public function testTheAnswerHonorsTheReturnTypeOfTheAction(ActionInterface $action, string $expected): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_add');
        $this->request->method('getHeader')->willReturn(false);
        $this->availability->method('canPurchase')->willReturn(false);
        $this->availability->method('getMessage')->willReturn('Please log in to purchase items.');
        $raw = $this->createStub(Raw::class);
        $raw->method('setContents')->willReturnSelf();
        $raw->method('setHttpResponseCode')->willReturnSelf();
        $raw->method('setHeader')->willReturnSelf();
        $this->rawFactory->method('create')->willReturn($raw);
        $redirect = $this->createMock(Redirect::class);
        $redirect->expects($expected === Redirect::class ? self::once() : self::never())
            ->method('setUrl')->with(self::LOGIN_URL)->willReturnSelf();
        $this->redirectFactory->method('create')->willReturn($redirect);
        $response = $this->createMock(HttpResponse::class);
        $response->expects($expected === HttpResponse::class ? self::once() : self::never())
            ->method('setHeader')->with('Location', self::LOGIN_URL, true)->willReturnSelf();
        $this->response = $response;

        $answer = $this->buildPlugin($this->createStub(MessageManager::class))
            ->aroundExecute($action, static fn () => 'never');

        self::assertInstanceOf($expected, $answer);
    }

    /**
     * @return array<string, array{ActionInterface, class-string}>
     */
    public static function declaredReturnTypes(): array
    {
        // phpcs:disable Magento2.Annotation.MethodArguments, Magento2.Annotation.MethodAnnotationStructure
        return [
            'nothing declared' => [new class implements ActionInterface {
                /** @inheritDoc */
                public function execute()
                {
                    throw new \LogicException();
                }
            }, Raw::class],
            'Raw' => [new class implements ActionInterface {
                /** @inheritDoc */
                public function execute(): Raw
                {
                    throw new \LogicException();
                }
            }, Raw::class],
            'any result' => [new class implements ActionInterface {
                /** @inheritDoc */
                public function execute(): ?ResultInterface
                {
                    return null;
                }
            }, Raw::class],
            'a page or a redirect' => [new class implements ActionInterface {
                /** @inheritDoc */
                public function execute(): Page|Redirect
                {
                    throw new \LogicException();
                }
            }, Redirect::class],
            'a response' => [new class implements ActionInterface {
                /** @inheritDoc */
                public function execute(): ResponseInterface
                {
                    throw new \LogicException();
                }
            }, HttpResponse::class],
            'void, the response carries the redirect' => [new class implements ActionInterface {
                /** @inheritDoc */
                // @phpstan-ignore-next-line core has such an action, against the interface's documented type
                public function execute(): void
                {
                }
            }, HttpResponse::class],
        ];
        // phpcs:enable
    }

    public function testAFailingCheckLetsTheRequestThrough(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_index');
        $this->availability->method('canPurchase')->willThrowException(new \RuntimeException('db gone'));

        self::assertSame('ok', $this->plugin->aroundExecute($this->action, static fn () => 'ok'));
    }

    /**
     * An exception thrown by the action (or a later plugin) is not a guard
     * failure: it must propagate untouched and the action must not run twice.
     */
    public function testAnExceptionOfTheActionPropagatesAndTheActionRunsOnce(): void
    {
        $this->request->method('getFullActionName')->willReturn('checkout_cart_add');
        $this->availability->method('canPurchase')->willReturn(true);
        $calls = 0;
        $proceed = static function () use (&$calls): string {
            $calls++;
            throw new \RuntimeException('add to cart failed');
        };

        try {
            $this->plugin->aroundExecute($this->action, $proceed);
            self::fail('The exception of the action must propagate.');
        } catch (\RuntimeException $e) {
            self::assertSame('add to cart failed', $e->getMessage());
        }
        self::assertSame(1, $calls);
    }

    public function testUnguardedRoutesRunTheActionExactlyOnce(): void
    {
        $this->request->method('getFullActionName')->willReturn('catalog_product_view');
        $calls = 0;
        $proceed = static function () use (&$calls): string {
            $calls++;
            return 'page';
        };

        self::assertSame('page', $this->plugin->aroundExecute($this->action, $proceed));
        self::assertSame(1, $calls);
    }
}
