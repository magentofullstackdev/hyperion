<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\Paypal;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface;
use Magento\Framework\Session\Storage;
use Magento\Quote\Model\Quote;
use Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Cart\ReviewAccess;
use Magentofullstackdev\HyperionCheckout\Plugin\Paypal\ExpressReturnMarker;
use Magentofullstackdev\HyperionCheckout\Plugin\Paypal\ExpressReviewGuard;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * On a cart Persistent Shopping Cart restored for a visitor who is not
 * signed in, the PayPal Express review, place order and shipping method
 * actions run only on what this session's own return from PayPal brought.
 *
 * The cart's owner is read by the real `RememberedCart` from the quote's
 * `customer_id` and the customer session, so "signed in" and "a plain guest"
 * are the states the storefront has, not a stubbed predicate.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Paypal\ExpressReviewGuard
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Paypal\ExpressReturnMarker
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\ReviewAccess
 */
class ExpressReviewGuardTest extends TestCase
{
    private const FRONTEND_DI = __DIR__ . '/../../../../etc/frontend/di.xml';
    private const KEY = PaymentReturnMarker::PAYPAL_EXPRESS;

    /** The abstract actions the routes paypal/express/* and paypal/payflowexpress/* extend. */
    private const GUARDED_ACTIONS = ['Review', 'PlaceOrder', 'SaveShippingMethod', 'UpdateShippingMethods'];

    public function testTheReviewPlaceAndShippingActionsOfPayPalExpressAreGuarded(): void
    {
        $config = simplexml_load_file(self::FRONTEND_DI);
        self::assertNotFalse($config);
        foreach (self::GUARDED_ACTIONS as $action) {
            $type = 'Magento\Paypal\Controller\Express\AbstractExpress\\' . $action;
            $plugins = array_map('strval', $config->xpath('/config/type[@name="' . $type . '"]/plugin/@type') ?: []);
            self::assertContains(ExpressReviewGuard::class, $plugins, $type);
        }
        $marker = array_map(
            'strval',
            $config->xpath('/config/type[@name="Magento\Paypal\Model\Express\Checkout"]/plugin/@type') ?: []
        );
        self::assertContains(ExpressReturnMarker::class, $marker, 'the marker is written by the checkout model');
    }

    public function testTheReturnActionsAndTheSessionlessCallbacksAreNotGuarded(): void
    {
        $config = simplexml_load_file(self::FRONTEND_DI);
        self::assertNotFalse($config);
        $guarded = $config->xpath(
            '/config/type[plugin/@type="' . ExpressReviewGuard::class . '"]/@name'
        ) ?: [];
        $expected = array_map(
            static fn (string $action): string => 'Magento\Paypal\Controller\Express\AbstractExpress\\' . $action,
            self::GUARDED_ACTIONS
        );

        self::assertEqualsCanonicalizing($expected, array_map('strval', $guarded));
    }

    /**
     * @return array<string, array{0: int, 1: bool, 2: int, 3: bool}>
     */
    public static function guardProvider(): array
    {
        return [
            'a remembered cart without the marker' => [7, false, 0, false],
            'a remembered cart this session\'s return filled' => [7, false, 42, true],
            'a remembered cart with the marker of another quote' => [7, false, 41, false],
            'a signed-in customer' => [7, true, 0, true],
            'a plain guest' => [0, false, 0, true],
        ];
    }

    /**
     * @param int $customerId the customer of the quote, 0 for a guest's
     * @param bool $signedIn
     * @param int $marker
     * @param bool $runs
     */
    #[DataProvider('guardProvider')]
    public function testEachGuardedActionRunsOnlyOnWhatThisSessionsReturnBrought(
        int $customerId,
        bool $signedIn,
        int $marker,
        bool $runs
    ): void {
        $redirect = $this->createMock(Redirect::class);
        $redirect->expects($runs ? self::never() : self::exactly(count(self::GUARDED_ACTIONS)))
            ->method('setPath')->with('checkout/cart', ['_secure' => true])->willReturnSelf();
        $redirects = $this->createStub(RedirectFactory::class);
        $redirects->method('create')->willReturn($redirect);
        $messages = $this->createMock(ManagerInterface::class);
        $messages->expects($runs ? self::never() : self::exactly(count(self::GUARDED_ACTIONS)))
            ->method('addErrorMessage');
        $guard = new ExpressReviewGuard(new ReviewAccess(
            $this->checkoutSession($this->quote($customerId)),
            $this->marker(new Storage('checkout', $marker > 0 ? [self::KEY => $marker] : []), $signedIn),
            $redirects,
            $messages,
            $this->createStub(LoggerInterface::class)
        ));

        // One plugin instance serves the four actions: each is judged the same way.
        foreach (self::GUARDED_ACTIONS as $action) {
            $calls = 0;
            $answer = $guard->aroundExecute(new \stdClass(), static function () use (&$calls): string {
                $calls++;
                return 'page';
            });

            self::assertSame($runs ? 1 : 0, $calls, $action);
            self::assertSame($runs ? 'page' : $redirect, $answer, $action);
        }
    }

    public function testTheBraintreeMarkerOpensNoPayPalExpressPage(): void
    {
        $redirect = $this->createStub(Redirect::class);
        $redirect->method('setPath')->willReturnSelf();
        $redirects = $this->createStub(RedirectFactory::class);
        $redirects->method('create')->willReturn($redirect);
        $guard = new ExpressReviewGuard(new ReviewAccess(
            $this->checkoutSession($this->quote(7)),
            $this->marker(new Storage('checkout', [PaymentReturnMarker::BRAINTREE_WALLET => 42]), false),
            $redirects,
            $this->createStub(ManagerInterface::class),
            $this->createStub(LoggerInterface::class)
        ));

        self::assertSame($redirect, $guard->aroundExecute(new \stdClass(), static fn (): string => 'page'));
    }

    public function testAQuoteThatCannotBeReadIsWithheldAndLogged(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willThrowException(new \RuntimeException('no session'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $redirect = $this->createStub(Redirect::class);
        $redirect->method('setPath')->willReturnSelf();
        $redirects = $this->createStub(RedirectFactory::class);
        $redirects->method('create')->willReturn($redirect);
        $guard = new ExpressReviewGuard(new ReviewAccess(
            $session,
            $this->marker(new Storage('checkout'), false),
            $redirects,
            $this->createStub(ManagerInterface::class),
            $logger
        ));

        self::assertSame($redirect, $guard->aroundExecute(new \stdClass(), static fn (): string => 'page'));
    }

    public function testAnActionFailureIsNotCaughtAndTheActionRunsOnce(): void
    {
        $guard = new ExpressReviewGuard(new ReviewAccess(
            $this->checkoutSession($this->quote(0)),
            $this->marker(new Storage('checkout'), false),
            $this->createStub(RedirectFactory::class),
            $this->createStub(ManagerInterface::class),
            $this->createStub(LoggerInterface::class)
        ));
        $calls = 0;

        try {
            $guard->aroundExecute(new \stdClass(), static function () use (&$calls): void {
                $calls++;
                throw new \DomainException('action failed');
            });
            self::fail('the action failure propagates');
        } catch (\DomainException $e) {
            self::assertSame('action failed', $e->getMessage());
        }
        self::assertSame(1, $calls);
    }

    public function testASuccessfulReturnMarksTheRememberedCartAfterTheReturnOnly(): void
    {
        $storage = new Storage('checkout', [self::KEY => 41]);
        $plugin = new ExpressReturnMarker(
            $this->checkoutSession($this->quote(7)),
            $this->marker($storage, false)
        );
        $seen = [];

        $result = $plugin->aroundReturnFromPaypal(
            new \stdClass(),
            static function (mixed ...$arguments) use (&$seen, $storage): void {
                $seen = [$arguments, $storage->getData(self::KEY)];
            },
            'EC-TOKEN',
            'PAYER'
        );

        self::assertNull($result);
        self::assertSame(['EC-TOKEN', 'PAYER'], $seen[0], 'the arguments reach core as they are');
        self::assertNull($seen[1], 'no marker, not even an earlier one, while the return runs');
        self::assertSame(42, $storage->getData(self::KEY));
    }

    /**
     * @return array<string, array{\Throwable}>
     */
    public static function returnFailureProvider(): array
    {
        return [
            'an exception' => [new \RuntimeException('PayPal refused the token')],
            'a type error' => [new \TypeError('Cannot access offset on null')],
        ];
    }

    #[DataProvider('returnFailureProvider')]
    public function testAReturnThatThrowsLeavesNoMarkerNotEvenAnEarlierOne(\Throwable $failure): void
    {
        $storage = new Storage('checkout', [self::KEY => 42]);
        $plugin = new ExpressReturnMarker(
            $this->checkoutSession($this->quote(7)),
            $this->marker($storage, false)
        );
        $calls = 0;

        try {
            $plugin->aroundReturnFromPaypal(new \stdClass(), static function () use (&$calls, $failure): void {
                $calls++;
                throw $failure;
            }, 'EC-TOKEN');
            self::fail('the failure propagates');
        } catch (\Throwable $e) {
            self::assertSame($failure, $e);
        }
        self::assertSame(1, $calls);
        self::assertNull($storage->getData(self::KEY));
    }

    /**
     * @return array<string, array{0: int, 1: bool}>
     */
    public static function unmarkedProvider(): array
    {
        return [
            'a signed-in customer' => [7, true],
            'a plain guest' => [0, false],
        ];
    }

    #[DataProvider('unmarkedProvider')]
    public function testAReturnOnACartThatIsNotRememberedWritesNoMarker(int $customerId, bool $signedIn): void
    {
        $storage = new Storage('checkout');
        $plugin = new ExpressReturnMarker(
            $this->checkoutSession($this->quote($customerId)),
            $this->marker($storage, $signedIn)
        );

        $plugin->aroundReturnFromPaypal(new \stdClass(), static fn () => null, 'EC-TOKEN');

        self::assertNull($storage->getData(self::KEY));
    }

    /**
     * @param Quote $quote
     * @return CheckoutSession
     */
    private function checkoutSession(Quote $quote): CheckoutSession
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($quote);
        return $session;
    }

    /**
     * @param int $customerId
     * @return Quote
     */
    private function quote(int $customerId): Quote
    {
        $quote = (new \ReflectionClass(Quote::class))->newInstanceWithoutConstructor();
        $quote->setData('customer_id', $customerId ?: null);
        $quote->setId(42);
        return $quote;
    }

    /**
     * @param Storage $storage
     * @param bool $signedIn
     * @return PaymentReturnMarker
     */
    private function marker(Storage $storage, bool $signedIn): PaymentReturnMarker
    {
        $customerSession = $this->createStub(CustomerSession::class);
        $customerSession->method('isLoggedIn')->willReturn($signedIn);

        return new PaymentReturnMarker(
            $storage,
            new RememberedCart($customerSession, $this->createStub(LoggerInterface::class))
        );
    }
}
