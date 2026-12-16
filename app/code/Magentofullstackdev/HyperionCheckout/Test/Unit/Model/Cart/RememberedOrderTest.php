<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Cart;

use Magento\Checkout\Helper\Data as CheckoutHelper;
use Magento\Customer\Api\Data\CustomerInterface;
use Magento\Framework\Exception\LocalizedException;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedOrder;
use PHPUnit\Framework\TestCase;

/**
 * The order a remembered visitor pays on a review page is a guest's.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedOrder
 */
class RememberedOrderTest extends TestCase
{
    public function testTheOrderOfARememberedCartBelongsToTheBuyer(): void
    {
        $customer = $this->createMock(CustomerInterface::class);
        $customer->expects(self::once())->method('setId')->with(null);
        $quote = $this->quote($customer);

        $this->order(true, true)->handOver($quote);

        self::assertNull($quote->getCheckoutMethod(), 'the payment module chooses the guest checkout itself');
        foreach (['customer_id', 'customer_middlename', 'customer_dob', 'customer_taxvat', 'customer_gender'] as $field) {
            self::assertNull($quote->getData($field), $field);
        }
        self::assertSame('buyer@example.com', $quote->getData('customer_email'));
        self::assertSame('Wallet', $quote->getData('customer_firstname'));
        self::assertSame('Buyer', $quote->getData('customer_lastname'));
        self::assertSame(0, $quote->getData('customer_group_id'));
        foreach ($quote->getAllAddresses() as $address) {
            self::assertNull($address->getData('customer_id'));
            self::assertNull($address->getData('customer_address_id'));
            self::assertSame(0, $address->getData('save_in_address_book'));
        }
    }

    public function testASignedInCustomerOrAGuestKeepsItsCart(): void
    {
        $quote = $this->quote();
        $before = $quote->getData();

        $this->order(false, true)->handOver($quote);

        self::assertSame($before, $quote->getData());
    }

    public function testWithoutGuestCheckoutTheOrderIsRefusedAndTheCartStaysTheCustomers(): void
    {
        $quote = $this->quote();

        try {
            $this->order(true, false)->handOver($quote);
            self::fail('the order must be refused');
        } catch (LocalizedException $e) {
            self::assertSame('Please sign in or create an account to continue.', $e->getMessage());
        }
        self::assertSame(7, $quote->getData('customer_id'));
    }

    private function order(bool $remembered, bool $guestAllowed): RememberedOrder
    {
        $cart = $this->createStub(RememberedCart::class);
        $cart->method('isRemembered')->willReturn($remembered);
        $helper = $this->createStub(CheckoutHelper::class);
        $helper->method('isAllowedGuestCheckout')->willReturn($guestAllowed);

        return new RememberedOrder($cart, $helper);
    }

    /** A quote model without its collaborators: only the data and the addresses are read. */
    private function quote(?CustomerInterface $customer = null): Quote
    {
        $quote = new class ([$this->address(), $this->address()], $customer) extends Quote {
            /**
             * @param Address[] $list
             * @param CustomerInterface|null $owner the customer the quote already loaded
             */
            public function __construct(private readonly array $list, private readonly ?CustomerInterface $owner)
            {
            }

            public function getCustomer()
            {
                return $this->owner;
            }

            public function getBillingAddress()
            {
                return $this->list[0];
            }

            public function getAllAddresses()
            {
                return $this->list;
            }
        };
        $quote->setData([
            'customer_id' => 7,
            'customer_email' => 'customer@example.com',
            'customer_firstname' => 'Remembered',
            'customer_middlename' => 'M',
            'customer_lastname' => 'Customer',
            'customer_dob' => '1980-01-01',
            'customer_taxvat' => 'IT123',
            'customer_gender' => 1,
            'customer_group_id' => 3,
        ]);

        return $quote;
    }

    private function address(): Address
    {
        $address = (new \ReflectionClass(Address::class))->newInstanceWithoutConstructor();
        $address->setData([
            'email' => 'buyer@example.com',
            'firstname' => 'Wallet',
            'lastname' => 'Buyer',
            'customer_id' => 7,
            'customer_address_id' => 70,
            'save_in_address_book' => 1,
        ]);

        return $address;
    }
}
