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
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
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
 */
class WalletPrivacyTest extends TestCase
{
    public function testTheWalletAnswerReplacesEveryPersonalFieldOfARememberedCart(): void
    {
        $shipping = $this->address();
        $billing = $this->address();
        $storage = $this->createMock(Storage::class);
        $storage->expects(self::once())->method('setData')->with(WalletQuotePrivacy::SESSION_KEY, 42);
        $plugin = new WalletQuotePrivacy($storage, $this->remembered(true));

        $result = $plugin->beforeExecute(new \stdClass(), 'nonce', ['email' => 'b@example.com'], $this->quote([
            $shipping,
            $billing,
        ]));

        self::assertNull($result, 'the arguments stay as they are');
        foreach ([$shipping, $billing] as $address) {
            foreach (RememberedCartPrivacy::PERSONAL_FIELDS as $field) {
                self::assertNull($address->getData($field), $field);
            }
            self::assertSame('US', $address->getData('country_id'), 'the destination stays');
        }
    }

    public function testTheGooglePayUpdaterArgumentsAreReadToo(): void
    {
        $address = $this->address();
        $storage = $this->createMock(Storage::class);
        $storage->expects(self::once())->method('setData');
        $plugin = new WalletQuotePrivacy($storage, $this->remembered(true));

        $plugin->beforeExecute(new \stdClass(), 'nonce', true, 'device', ['email' => 'b@example.com'], $this->quote([
            $address,
        ]));

        self::assertNull($address->getData('company'));
    }

    public function testASignedInCustomerOrAGuestKeepsTheModuleFlow(): void
    {
        $address = $this->address();
        $storage = $this->createMock(Storage::class);
        $storage->expects(self::never())->method('setData');
        $plugin = new WalletQuotePrivacy($storage, $this->remembered(false));

        $plugin->beforeExecute(new \stdClass(), 'nonce', ['email' => 'b@example.com'], $this->quote([$address]));

        self::assertSame('Customer Ltd', $address->getData('company'));
        self::assertSame('555-0100', $address->getData('telephone'));
    }

    /**
     * @return array<string, array{0: bool, 1: int, 2: string|null, 3: string, 4: bool}>
     */
    public static function guardProvider(): array
    {
        $paypal = '{"nonce":"n","details":{"email":"b@example.com"}}';
        $googlePay = '{"nonce":"n","isNetworkTokenized":false,"details":{"email":"b@example.com"}}';

        return [
            'a guest cart' => [false, 0, null, 'paypal', true],
            'a remembered cart without the wallet answer' => [true, 0, null, 'paypal', false],
            'a remembered cart with a stale marker of another quote' => [true, 41, null, 'paypal', false],
            'a remembered cart this session\'s wallet filled' => [true, 42, null, 'paypal', true],
            'the PayPal answer' => [true, 0, $paypal, 'paypal', true],
            'an answer without details' => [true, 0, '{"nonce":"n"}', 'paypal', false],
            'a broken answer' => [true, 0, '{nonce', 'paypal', false],
            'the Google Pay answer' => [true, 0, $googlePay, 'googlepay', true],
            'a Google Pay answer without the token flag' => [true, 0, $paypal, 'googlepay', false],
        ];
    }

    #[DataProvider('guardProvider')]
    public function testTheReviewActionsRunOnlyOnDataTheVisitorsWalletBrought(
        bool $remembered,
        int $marker,
        ?string $result,
        string $controller,
        bool $runs
    ): void {
        $request = $this->createStub(HttpRequest::class);
        $request->method('getPostValue')->willReturnMap([['result', null, $result]]);
        $request->method('getControllerName')->willReturn($controller);
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($this->quote([]));
        $redirect = $this->createMock(Redirect::class);
        $redirect->expects($runs ? self::never() : self::once())
            ->method('setPath')->with('checkout/cart', ['_secure' => true])->willReturnSelf();
        $redirects = $this->createStub(RedirectFactory::class);
        $redirects->method('create')->willReturn($redirect);
        $messages = $this->createMock(ManagerInterface::class);
        $messages->expects($runs ? self::never() : self::once())->method('addErrorMessage');
        $guard = new WalletReviewGuard(
            $request,
            $session,
            new Storage('checkout', $marker > 0 ? [WalletQuotePrivacy::SESSION_KEY => $marker] : []),
            $this->remembered($remembered),
            $redirects,
            $messages,
            $this->createStub(LoggerInterface::class)
        );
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
        $guard = new WalletReviewGuard(
            $this->createStub(HttpRequest::class),
            $session,
            new Storage('checkout'),
            $this->remembered(true),
            $redirects,
            $this->createStub(ManagerInterface::class),
            $logger
        );

        $answer = $guard->aroundExecute(new \stdClass(), static fn (): string => 'page');

        self::assertSame($redirect, $answer);
    }

    public function testAnActionFailureIsNotCaughtAndTheActionRunsOnce(): void
    {
        $session = $this->createStub(CheckoutSession::class);
        $session->method('getQuote')->willReturn($this->quote([]));
        $guard = new WalletReviewGuard(
            $this->createStub(HttpRequest::class),
            $session,
            new Storage('checkout'),
            $this->remembered(false),
            $this->createStub(RedirectFactory::class),
            $this->createStub(ManagerInterface::class),
            $this->createStub(LoggerInterface::class)
        );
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
