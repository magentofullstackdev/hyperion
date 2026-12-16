<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Plugin\Paypal;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedOrder;
use Magentofullstackdev\HyperionCheckout\Plugin\Paypal\RememberedCartPrivacy;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A PayPal payment started on a remembered cart by a visitor who is not signed in carries neither the customer nor
 * the customer's address.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Plugin\Paypal\RememberedCartPrivacy
 */
class RememberedCartPrivacyTest extends TestCase
{
    /**
     * @param bool $signedIn
     * @param bool $remembered
     * @param Address[] $addresses
     */
    private function plugin(
        bool $signedIn,
        bool $remembered,
        array $addresses = [],
        ?RememberedOrder $order = null
    ): RememberedCartPrivacy {
        $customerSession = $this->createStub(CustomerSession::class);
        $customerSession->method('isLoggedIn')->willReturn($signedIn);
        $quote = $this->createStub(Quote::class);
        $quote->method('getAllAddresses')->willReturn($addresses);
        $checkoutSession = $this->createStub(CheckoutSession::class);
        $checkoutSession->method('getQuote')->willReturn($quote);
        $rememberedCart = $this->createStub(RememberedCart::class);
        $rememberedCart->method('isRemembered')->willReturn($remembered);

        return new RememberedCartPrivacy(
            $customerSession,
            $checkoutSession,
            $rememberedCart,
            $order ?? $this->createStub(RememberedOrder::class)
        );
    }

    public function testTheCustomerIsAssignedOnlyWhileSignedIn(): void
    {
        $subject = new \stdClass();
        $assigned = [];
        $proceed = static function (...$arguments) use (&$assigned, $subject): object {
            $assigned[] = $arguments;
            return $subject;
        };

        $remembered = $this->plugin(false, true)
            ->aroundSetCustomerWithAddressChange($subject, $proceed, 'customer', 'billing', 'shipping');
        self::assertSame($subject, $remembered);
        self::assertSame([], $assigned);

        $this->plugin(true, false)
            ->aroundSetCustomerWithAddressChange($subject, $proceed, 'customer', 'billing', 'shipping');
        self::assertSame([['customer', 'billing', 'shipping']], $assigned);
    }

    /**
     * @param bool $remembered
     * @param int|null $button
     * @param int|null $bookId
     * @param bool $withheld
     */
    #[DataProvider('payments')]
    public function testTheAddressOfTheCustomerIsWithheld(
        bool $remembered,
        ?int $button,
        ?int $bookId,
        bool $withheld
    ): void {
        $address = $this->createMock(Address::class);
        $address->method('getData')->willReturn($bookId);
        $address->expects($withheld ? self::once() : self::never())
            ->method('addData')
            ->with(array_fill_keys(RememberedCartPrivacy::PERSONAL_FIELDS, null))
            ->willReturnSelf();

        self::assertNull($this->plugin(!$remembered, $remembered, [$address])->beforeStart(new \stdClass(), 'r', 'c', $button));
    }

    /**
     * @return array<string, array{bool, int|null, int|null, bool}>
     */
    public static function payments(): array
    {
        return [
            'cart button, saved address' => [true, 1, 12, true],
            'cart button, address the customer typed' => [true, 1, null, true],
            'checkout, saved address' => [true, null, 12, true],
            'checkout, address the visitor typed' => [true, null, null, false],
            'signed-in customer, cart button' => [false, 1, 12, false],
            'signed-in customer, checkout' => [false, null, 12, false],
        ];
    }

    public function testTheDestinationOfTheTotalsStays(): void
    {
        foreach (['country_id', 'region_id', 'region', 'postcode', 'shipping_method'] as $field) {
            self::assertNotContains($field, RememberedCartPrivacy::PERSONAL_FIELDS);
        }
    }

    public function testTheOrderIsHandedOverBeforeItIsPlaced(): void
    {
        $order = $this->createMock(RememberedOrder::class);
        $order->expects(self::once())->method('handOver')->with(self::isInstanceOf(Quote::class));

        self::assertNull($this->plugin(false, true, [], $order)->beforePlace(new \stdClass()));
    }
}
