<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\Braintree;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Message\ManagerInterface;
use Magento\Framework\Session\Storage;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Cart\ReviewAccess;
use Magentofullstackdev\HyperionCheckout\Plugin\Braintree\WalletQuotePrivacy;
use Magentofullstackdev\HyperionCheckout\Plugin\Braintree\WalletReviewGuard;
use Magentofullstackdev\HyperionCheckout\Plugin\Paypal\RememberedCartPrivacy;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * On a cart Persistent Shopping Cart restored for a visitor who is not
 * signed in, the Braintree wallets' answer replaces the customer's fields,
 * and the review pages show nothing the visitor's own wallet did not bring.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Braintree\WalletQuotePrivacy
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Braintree\WalletReviewGuard
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\PaymentReturnMarker
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\ReviewAccess
 */
class WalletPrivacyTest extends TestCase
{
    private const KEY = PaymentReturnMarker::BRAINTREE_WALLET;

    public function testTheWalletAnswerReplacesEveryPersonalFieldOfARememberedCart(): void
    {
        $shipping = $this->address();
        $billing = $this->address();
        $storage = new Storage('checkout');
        $plugin = $this->privacy($storage, true);
        $seen = [];

        $result = $plugin->aroundExecute(
            new \stdClass(),
            static function (mixed ...$arguments) use (&$seen, $storage, $shipping): string {
                $seen = [$arguments, $storage->getData(self::KEY), $shipping->getData('company')];
                return 'updated';
            },
            'nonce',
            ['email' => 'b@example.com'],
            $this->quote([$shipping, $billing])
        );

        self::assertSame('updated', $result);
        self::assertSame('nonce', $seen[0][0], 'the arguments reach the updater as they are');
        self::assertNull($seen[1], 'no marker while the updater runs');
        self::assertNull($seen[2], 'the updater gets the addresses already withheld');
        self::assertSame(42, $storage->getData(self::KEY), 'the marker once the updater returned');
        foreach ([$shipping, $billing] as $address) {
            foreach (RememberedCartPrivacy::PERSONAL_FIELDS as $field) {
                self::assertNull($address->getData($field), $field);
            }
            self::assertSame('US', $address->getData('country_id'), 'the destination stays');
        }
    }

    /**
     * @return array<string, array{\Throwable}>
     */
    public static function updaterFailureProvider(): array
    {
        return [
            'an exception' => [new \InvalidArgumentException('The "nonce" and "details" fields do not exist.')],
            'a type error' => [new \TypeError('Cannot access offset of type string on string')],
        ];
    }

    #[DataProvider('updaterFailureProvider')]
    public function testAnUpdaterThatThrowsLeavesNoMarkerNotEvenAnEarlierOne(\Throwable $failure): void
    {
        $storage = new Storage('checkout', [self::KEY => 42]);
        $plugin = $this->privacy($storage, true);
        $calls = 0;

        try {
            $plugin->aroundExecute(
                new \stdClass(),
                static function () use (&$calls, $failure): void {
                    $calls++;
                    throw $failure;
                },
                'nonce',
                ['email' => 'b@example.com'],
                $this->quote([$this->address()])
            );
            self::fail('the updater failure propagates');
        } catch (\Throwable $e) {
            self::assertSame($failure, $e);
        }
        self::assertSame(1, $calls);
        self::assertNull($storage->getData(self::KEY));
    }

    public function testTheGooglePayUpdaterArgumentsAreReadToo(): void
    {
        $address = $this->address();
        $storage = new Storage('checkout');
        $plugin = $this->privacy($storage, true);

        $plugin->aroundExecute(
            new \stdClass(),
            static fn () => null,
            'nonce',
            true,
            'device',
            ['email' => 'b@example.com'],
            $this->quote([$address])
        );

        self::assertNull($address->getData('company'));
        self::assertSame(42, $storage->getData(self::KEY));
    }

    public function testASignedInCustomerOrAGuestKeepsTheModuleFlow(): void
    {
        $address = $this->address();
        $storage = new Storage('checkout');
        $plugin = $this->privacy($storage, false);

        $plugin->aroundExecute(
            new \stdClass(),
            static fn () => null,
            'nonce',
            ['email' => 'b@example.com'],
            $this->quote([$address])
        );

        self::assertSame('Customer Ltd', $address->getData('company'));
        self::assertSame('555-0100', $address->getData('telephone'));
        self::assertNull($storage->getData(self::KEY), 'a cart that is not remembered needs no marker');
    }

    /**
     * @return array<string, array{0: bool, 1: int, 2: string|null, 3: string, 4: string, 5: bool}>
     */
    public static function guardProvider(): array
    {
        $paypal = '{"nonce":"n","details":{"email":"b@example.com"}}';
        $googlePay = '{"nonce":"n","isNetworkTokenized":false,"details":{"email":"b@example.com"}}';

        return [
            'a guest cart' => [false, 0, null, 'paypal', 'review', true],
            'a remembered cart without the wallet answer' => [true, 0, null, 'paypal', 'review', false],
            'a remembered cart with a stale marker of another quote' => [true, 41, null, 'paypal', 'review', false],
            'a remembered cart this session\'s wallet filled' => [true, 42, null, 'paypal', 'review', true],
            'the PayPal answer' => [true, 0, $paypal, 'paypal', 'review', true],
            'an answer without details' => [true, 0, '{"nonce":"n"}', 'paypal', 'review', false],
            'a broken answer' => [true, 0, '{nonce', 'paypal', 'review', false],
            'the Google Pay answer' => [true, 0, $googlePay, 'googlepay', 'review', true],
            'a Google Pay answer without the token flag' => [true, 0, $paypal, 'googlepay', 'review', false],
            'a PayPal answer posted to place order' => [true, 0, $paypal, 'paypal', 'placeOrder', false],
            'a PayPal answer posted to save the shipping method' => [
                true,
                0,
                $paypal,
                'paypal',
                'saveShippingMethod',
                false,
            ],
            'a Google Pay answer posted to place order' => [true, 0, $googlePay, 'googlepay', 'placeOrder', false],
            'a Google Pay answer posted to save the shipping method' => [
                true,
                0,
                $googlePay,
                'googlepay',
                'saveShippingMethod',
                false,
            ],
            'place order on a remembered cart this session\'s wallet filled' => [
                true,
                42,
                null,
                'googlepay',
                'placeOrder',
                true,
            ],
            'place order on a guest cart' => [false, 0, null, 'paypal', 'placeOrder', true],
        ];
    }

    #[DataProvider('guardProvider')]
    public function testTheReviewActionsRunOnlyOnDataTheVisitorsWalletBrought(
        bool $remembered,
        int $marker,
        ?string $result,
        string $controller,
        string $action,
        bool $runs
    ): void {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getPostValue')->willReturnMap([['result', null, $result]]);
        $request->method('getControllerName')->willReturn($controller);
        $request->method('getActionName')->willReturn($action);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($this->quote([]));
        $redirect = $this->createMock(Redirect::class);
        $redirect->expects($runs ? self::never() : self::once())
            ->method('setPath')->with('checkout/cart', ['_secure' => true])->willReturnSelf();
        $redirects = $this->createStub(RedirectFactory::class);
        $redirects->method('create')->willReturn($redirect);
        $messages = $this->createMock(ManagerInterface::class);
        $messages->expects($runs ? self::never() : self::once())->method('addErrorMessage');
        $guard = new WalletReviewGuard($request, new ReviewAccess(
            $session,
            new PaymentReturnMarker(
                new Storage('checkout', $marker > 0 ? [self::KEY => $marker] : []),
                $this->remembered($remembered)
            ),
            $redirects,
            $messages,
            $this->createStub(LoggerInterface::class)
        ));
        $calls = 0;

        $answer = $guard->aroundExecute(new \stdClass(), static function () use (&$calls): string {
            $calls++;
            return 'page';
        });

        self::assertSame($runs ? 1 : 0, $calls);
        self::assertSame($runs ? 'page' : $redirect, $answer);
    }

    public function testACartWhoseCustomerCannotBeReadIsWithheldAndLogged(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willThrowException(new \RuntimeException('no session'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');
        $redirect = $this->createStub(Redirect::class);
        $redirect->method('setPath')->willReturnSelf();
        $redirects = $this->createStub(RedirectFactory::class);
        $redirects->method('create')->willReturn($redirect);
        $guard = new WalletReviewGuard($this->createStub(HttpRequest::class), new ReviewAccess(
            $session,
            new PaymentReturnMarker(new Storage('checkout'), $this->remembered(true)),
            $redirects,
            $this->createStub(ManagerInterface::class),
            $logger
        ));

        $answer = $guard->aroundExecute(new \stdClass(), static fn (): string => 'page');

        self::assertSame($redirect, $answer);
    }

    public function testAnActionFailureIsNotCaughtAndTheActionRunsOnce(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($this->quote([]));
        $guard = new WalletReviewGuard($this->createStub(HttpRequest::class), new ReviewAccess(
            $session,
            new PaymentReturnMarker(new Storage('checkout'), $this->remembered(false)),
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

    /**
     * @param Storage $storage
     * @param bool $remembered
     * @return WalletQuotePrivacy
     */
    private function privacy(Storage $storage, bool $remembered): WalletQuotePrivacy
    {
        $rememberedCart = $this->remembered($remembered);

        return new WalletQuotePrivacy(new PaymentReturnMarker($storage, $rememberedCart), $rememberedCart);
    }

    /**
     * @return Address
     */
    private function address(): Address
    {
        $address = (new \ReflectionClass(Address::class))->newInstanceWithoutConstructor();
        $address->setData([
            'customer_address_id' => 9,
            'email' => 'customer@example.com',
            'firstname' => 'Roni',
            'lastname' => 'Cost',
            'middlename' => 'V',
            'company' => 'Customer Ltd',
            'street' => '6146 Honey Bluff Parkway',
            'city' => 'Calder',
            'telephone' => '555-0100',
            'vat_id' => 'GB123',
            'country_id' => 'US',
            'postcode' => '49628',
        ]);
        return $address;
    }

    /**
     * @param Address[] $addresses
     * @return Quote
     */
    private function quote(array $addresses): Quote
    {
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(42);
        $quote->method('getAllAddresses')->willReturn($addresses);
        return $quote;
    }

    /**
     * @param bool $remembered
     * @return RememberedCart
     */
    private function remembered(bool $remembered): RememberedCart
    {
        $rememberedCart = $this->createStub(RememberedCart::class);
        $rememberedCart->method('isRemembered')->willReturn($remembered);
        return $rememberedCart;
    }
}
