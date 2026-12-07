<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Controller\Cart;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Api\AddressRepositoryInterface;
use Magento\Customer\Api\Data\AddressInterface;
use Magento\Directory\Model\AllowedCountries;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\Request\Http as HttpRequest;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Controller\Result\Redirect;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Data\Form\FormKey\Validator as FormKeyValidator;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Message\ManagerInterface as MessageManagerInterface;
use Magento\Quote\Api\CartRepositoryInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\Quote\Address\Rate;
use Magento\Store\Model\Store;
use Magentofullstackdev\HyperionCheckout\Controller\Cart\Estimate;
use Magentofullstackdev\HyperionCheckout\Model\Cart\EstimateDestination;
use Magentofullstackdev\HyperionCheckout\Model\Cart\EstimateRequest;
use Magentofullstackdev\HyperionCheckout\Model\Cart\StatusLine;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentRenderer;
use Magentofullstackdev\HyperionCore\Model\Htmx\MessageCollector;
use Magentofullstackdev\HyperionCore\Model\Htmx\NotificationRenderer;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A rate the carrier answered with an error, and the in-store pickup rate,
 * are never a shipping method the cart applies: posting their code is
 * refused, and a quote that carries one loses it at the next estimate. A
 * country the store does not allow is refused. A destination that differs
 * from the address book entry the signed-in customer's quote is linked to
 * is estimated without saving anything.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Controller\Cart\Estimate
 */
class EstimateTest extends TestCase
{
    private const NOT_AVAILABLE = 'The selected shipping method is not available for this address.';

    /** @var MessageManagerInterface&MockObject */
    private MessageManagerInterface $messageManager;
    /** @var CartRepositoryInterface&MockObject */
    private CartRepositoryInterface $quoteRepository;
    private Address $address;
    private ?object $extensionAttributes = null;
    private bool $autoselectCheapest = false;
    private bool $htmx = false;
    private EstimateRequest $estimateRequest;
    private ?AddressRepositoryInterface $addressBook = null;
    private ?Raw $raw = null;
    private ?StatusLine $statusLine = null;

    protected function setUp(): void
    {
        $this->estimateRequest = new EstimateRequest();
        $this->messageManager = $this->createMock(MessageManagerInterface::class);
        $this->quoteRepository = $this->createMock(CartRepositoryInterface::class);
        $this->address = $this->address([
            $this->rate(['code' => 'flatrate_flatrate', 'method' => 'flatrate', 'price' => 5.0]),
            $this->rate(['code' => 'freeshipping_error', 'error_message' => 'Not available below 500.']),
        ]);
    }

    public function testPostingAnErrorRateIsRefusedAndTheMethodIsNotSet(): void
    {
        $this->messageManager->expects(self::once())->method('addErrorMessage')->with(self::NOT_AVAILABLE);
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller(['estimate_method' => 'freeshipping_error'])->execute();

        self::assertSame('', (string) $this->address->getShippingMethod());
        self::assertSame('US', $this->address->getCountryId(), 'the destination is still applied');
    }

    public function testAQuoteThatCarriesAnErrorRateLosesIt(): void
    {
        $this->address->setData('shipping_method', 'freeshipping_error');
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertSame('', (string) $this->address->getShippingMethod());
    }

    public function testAMethodThatIsNoLongerOfferedIsDroppedAndTheNewChoiceApplied(): void
    {
        $this->address->setData('shipping_method', 'tablerate_bestway');
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller(['estimate_method' => 'flatrate_flatrate'])->execute();

        self::assertSame('flatrate_flatrate', $this->address->getShippingMethod());
    }

    public function testAChangeOfMethodAlsoReachesTheShippingAssignmentTheSaveAppliesAgain(): void
    {
        $this->address = $this->address([
            $this->rate(['code' => 'flatrate_flatrate', 'method' => 'flatrate', 'price' => 5.0]),
            $this->rate(['code' => 'tablerate_bestway', 'method' => 'bestway', 'price' => 15.0]),
        ]);
        $this->address->setData('shipping_method', 'flatrate_flatrate');
        $shipping = new class {
            public string $method = 'flatrate_flatrate';

            public function setMethod(string $method): void
            {
                $this->method = $method;
            }
        };
        $assignment = new class ($shipping) {
            public function __construct(private readonly object $shipping)
            {
            }

            public function getShipping(): object
            {
                return $this->shipping;
            }
        };
        $this->extensionAttributes = new class ($assignment) {
            public function __construct(private readonly object $assignment)
            {
            }

            public function getShippingAssignments(): array
            {
                return [$this->assignment];
            }
        };
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller(['estimate_method' => 'tablerate_bestway'])->execute();

        self::assertSame('tablerate_bestway', $this->address->getShippingMethod());
        self::assertSame('tablerate_bestway', $shipping->method);
    }

    public function testAnUnknownMethodIsRefused(): void
    {
        $this->messageManager->expects(self::once())->method('addErrorMessage')->with(self::NOT_AVAILABLE);
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller(['estimate_method' => 'ups_GND'])->execute();

        self::assertSame('', (string) $this->address->getShippingMethod());
    }

    /**
     * The saved destination is recorded as the session's own (the estimator
     * of a restored persistent cart shows it back), only once the quote is saved.
     */
    public function testTheSavedDestinationIsRecordedForTheSession(): void
    {
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');
        $destination = $this->createMock(EstimateDestination::class);
        $entered = ['country_id' => 'US', 'region_id' => '33', 'region' => '', 'postcode' => '48201'];
        $destination->expects(self::once())->method('takeEntered')->willReturn($entered);
        $destination->expects(self::once())
            ->method('rememberEntered')
            ->with(self::isInstanceOf(Quote::class), $entered);

        $this->controller(['estimate_method' => 'flatrate_flatrate'], $destination)->execute();
    }

    public function testNothingIsRecordedWhenTheQuoteIsNotSaved(): void
    {
        $this->messageManager->expects(self::once())->method('addErrorMessage')->with('Please select a country.');
        $this->quoteRepository->expects(self::never())->method('save');
        $destination = $this->createMock(EstimateDestination::class);
        $destination->expects(self::never())->method('rememberEntered');

        $this->controller(['country_id' => ''], $destination)->execute();
    }

    public function testNothingIsRecordedWhenTheSaveFails(): void
    {
        $this->messageManager->expects(self::once())->method('addErrorMessage')->with('refused');
        $this->quoteRepository->expects(self::once())
            ->method('save')
            ->willThrowException(new LocalizedException(__('refused')));
        $destination = $this->createMock(EstimateDestination::class);
        $destination->expects(self::never())->method('rememberEntered');

        $this->controller([], $destination)->execute();
    }

    public function testACountryTheStoreDoesNotAllowIsRefusedAndNotWritten(): void
    {
        $this->messageManager->expects(self::once())->method('addErrorMessage')->with('Please select a country.');
        $this->quoteRepository->expects(self::never())->method('save');

        $this->controller(['country_id' => 'FR'])->execute();

        self::assertNull($this->address->getCountryId());
        self::assertFalse($this->estimateRequest->isSubmitted());
    }

    public function testPostingTheInStorePickupRateIsRefused(): void
    {
        $this->address = $this->address([
            $this->rate(['code' => 'flatrate_flatrate', 'carrier' => 'flatrate', 'method' => 'flatrate', 'price' => 5.0]),
            $this->pickupRate(),
        ]);
        $this->messageManager->expects(self::once())->method('addErrorMessage')->with(self::NOT_AVAILABLE);
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller(['estimate_method' => 'instore_pickup'])->execute();

        self::assertSame('', (string) $this->address->getShippingMethod());
    }

    public function testAQuoteThatCarriesTheInStorePickupRateLosesItAtAnEstimate(): void
    {
        $this->address = $this->address([$this->pickupRate()]);
        $this->address->setData('shipping_method', 'instore_pickup');
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertSame('', (string) $this->address->getShippingMethod());
    }

    /**
     * A quote collected in store carries the store's address and its pickup
     * location. An estimate for a destination makes it a delivery quote of
     * that destination: the location and the store's street and city go, so
     * the save cannot put the store's address back under the new totals.
     */
    public function testAPickupQuoteEstimatedForADestinationLeavesNoPickupLocationOnTheAddress(): void
    {
        $this->address = $this->address([
            $this->rate(['code' => 'flatrate_flatrate', 'carrier' => 'flatrate', 'method' => 'flatrate', 'price' => 5.0]),
            $this->pickupRate(),
        ]);
        $pickup = $this->pickupAttributes('store_milano');
        $this->address->setData([
            'shipping_method' => 'instore_pickup',
            'country_id' => 'IT',
            'postcode' => '20121',
            'street' => 'Via Dante 1',
            'city' => 'Milano',
            'extension_attributes' => $pickup,
        ]);
        $this->address->setDataChanges(false);
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $atSave = 'not saved';
        $this->quoteRepository->expects(self::once())->method('save')->willReturnCallback(
            static function () use ($pickup, &$atSave): void {
                $atSave = $pickup->getPickupLocationCode();
            }
        );

        $this->controller([])->execute();

        self::assertNull($atSave, 'the pickup location is dropped before the save');
        self::assertNull($this->address->getData('street'));
        self::assertNull($this->address->getData('city'));
        self::assertSame('US', $this->address->getCountryId());
        self::assertSame('48201', $this->address->getPostcode());
        self::assertSame('', (string) $this->address->getShippingMethod());
        self::assertTrue($this->address->hasDataChanges(), 'the address row is written, so its location row goes');
    }

    public function testADeliveryQuoteKeepsItsStreetAndCityAtAnEstimate(): void
    {
        $pickup = $this->pickupAttributes(null);
        $this->address->setData([
            'shipping_method' => 'flatrate_flatrate',
            'street' => '100 Congress Avenue',
            'city' => 'Detroit',
            'extension_attributes' => $pickup,
        ]);
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertNull($pickup->getPickupLocationCode());
        self::assertSame('100 Congress Avenue', $this->address->getData('street'));
        self::assertSame('Detroit', $this->address->getData('city'));
        self::assertSame('flatrate_flatrate', $this->address->getShippingMethod());
    }

    public function testAnAddressWithoutThePickupAttributeIsLeftAsItIs(): void
    {
        $this->address->setData([
            'street' => '100 Congress Avenue',
            'city' => 'Detroit',
            'extension_attributes' => new class {
            },
        ]);
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertSame('100 Congress Avenue', $this->address->getData('street'));
        self::assertSame('Detroit', $this->address->getData('city'));
    }

    public function testWithAutoselectOnTheCheapestChoosableRateIsApplied(): void
    {
        $this->autoselectCheapest = true;
        $this->address = $this->address([
            $this->rate(['code' => 'tablerate_bestway', 'method' => 'bestway', 'price' => 15.0]),
            $this->rate(['code' => 'flatrate_flatrate', 'method' => 'flatrate', 'price' => 5.0]),
            $this->rate(['code' => 'ups_error', 'error_message' => 'No rates.', 'price' => 0.0]),
            $this->pickupRate(),
        ]);
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertSame('flatrate_flatrate', $this->address->getShippingMethod());
    }

    public function testWithAutoselectOffNoMethodIsApplied(): void
    {
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertSame('', (string) $this->address->getShippingMethod());
        self::assertTrue($this->estimateRequest->isSubmitted());
        self::assertFalse($this->estimateRequest->isPreview());
    }

    public function testAutoselectKeepsAMethodTheQuoteAlreadyHas(): void
    {
        $this->autoselectCheapest = true;
        $this->address = $this->address([
            $this->rate(['code' => 'flatrate_flatrate', 'method' => 'flatrate', 'price' => 5.0]),
            $this->rate(['code' => 'tablerate_bestway', 'method' => 'bestway', 'price' => 15.0]),
        ]);
        $this->address->setData('shipping_method', 'tablerate_bestway');
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller([])->execute();

        self::assertSame('tablerate_bestway', $this->address->getShippingMethod());
    }

    public function testADestinationOtherThanTheLinkedBookEntryIsAPreviewThatSavesNothing(): void
    {
        $this->address->setData(['customer_address_id' => 7, 'country_id' => 'DE', 'postcode' => '10115']);
        $this->addressBook = $this->addressBook(7, 'DE', '10115');
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->messageManager->expects(self::once())->method('addNoticeMessage');
        $this->quoteRepository->expects(self::never())->method('save');
        $destination = $this->signedInDestination();
        $destination->expects(self::never())->method('takeEntered');
        $destination->expects(self::never())->method('rememberEntered');

        $this->controller(['estimate_method' => 'flatrate_flatrate'], $destination)->execute();

        self::assertTrue($this->estimateRequest->isPreview());
        self::assertSame(7, (int) $this->address->getCustomerAddressId(), 'the link to the book entry stays');
        self::assertSame('US', $this->address->getCountryId(), 'the typed destination is rendered');
        self::assertSame('flatrate_flatrate', $this->address->getShippingMethod(), 'applied to the unsaved state');
    }

    public function testAPreviewAnsweredInTheCartFragmentAddsNoMessage(): void
    {
        $this->htmx = true;
        $this->address->setData(['customer_address_id' => 7, 'country_id' => 'DE', 'postcode' => '10115']);
        $this->addressBook = $this->addressBook(7, 'DE', '10115');
        $this->messageManager->expects(self::never())->method('addNoticeMessage');
        $this->quoteRepository->expects(self::never())->method('save');

        $destination = $this->signedInDestination();
        $destination->expects(self::never())->method('rememberEntered');

        $this->controller([], $destination)->execute();

        self::assertTrue($this->estimateRequest->isPreview());
    }

    /**
     * The answer of an estimate ends with the cart page's status line, which
     * states the number of rates and the order total.
     */
    public function testTheCartFragmentAnswerEndsWithTheStatusLineOfTheRatesAndTheTotal(): void
    {
        $this->htmx = true;
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');
        $this->statusLine = $this->createMock(StatusLine::class);
        $this->statusLine->expects(self::once())
            ->method('render')
            ->with(false, true, true)
            ->willReturn('<p id="hyperion-cart-status" hx-swap-oob="innerHTML">status</p>');
        $this->raw = $this->createMock(Raw::class);
        $this->raw->expects(self::once())
            ->method('setContents')
            ->with(self::stringEndsWith('<p id="hyperion-cart-status" hx-swap-oob="innerHTML">status</p>'))
            ->willReturnSelf();
        $destination = $this->createStub(EstimateDestination::class);
        $destination->method('takeEntered')->willReturn([]);

        $this->controller([], $destination)->execute();
    }

    public function testTheQuotesOwnMethodPostedAgainForADestinationWithoutItIsDroppedSilently(): void
    {
        $this->autoselectCheapest = true;
        $this->address->setData('shipping_method', 'tablerate_bestway');
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $this->controller(['estimate_method' => 'tablerate_bestway'])->execute();

        self::assertSame('flatrate_flatrate', $this->address->getShippingMethod(), 'the cheapest rate is applied');
    }

    public function testTheSameDestinationAsTheLinkedBookEntryIsSaved(): void
    {
        $this->address->setData(['customer_address_id' => 7, 'country_id' => 'US', 'postcode' => '48201']);
        $this->addressBook = $this->addressBook(7, 'US', '48 201', 33);
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');
        $destination = $this->signedInDestination();
        $destination->expects(self::once())->method('takeEntered')->willReturn(
            ['country_id' => 'US', 'region_id' => '33', 'region' => '', 'postcode' => '48201']
        );
        $destination->expects(self::once())->method('rememberEntered');

        $this->controller([], $destination)->execute();

        self::assertFalse($this->estimateRequest->isPreview());
    }

    public function testAnAddressWithoutABookEntryIsSaved(): void
    {
        $addressBook = $this->createMock(AddressRepositoryInterface::class);
        $addressBook->expects(self::never())->method('getById');
        $this->addressBook = $addressBook;
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::once())->method('save');

        $destination = $this->signedInDestination();
        $destination->expects(self::once())->method('rememberEntered');

        $this->controller([], $destination)->execute();

        self::assertFalse($this->estimateRequest->isPreview());
    }

    /**
     * An estimate destination of a signed-in customer's quote that compares
     * destinations like the real one.
     *
     * @return EstimateDestination&MockObject
     */
    private function signedInDestination(): EstimateDestination
    {
        $destination = $this->getMockBuilder(EstimateDestination::class)
            ->disableOriginalConstructor()
            ->onlyMethods(['isSignedInCart', 'takeEntered', 'rememberEntered'])
            ->getMock();
        $destination->method('isSignedInCart')->willReturn(true);
        return $destination;
    }

    private function addressBook(int $id, string $country, string $postcode, int $regionId = 33): AddressRepositoryInterface
    {
        $entry = $this->createStub(AddressInterface::class);
        $entry->method('getCountryId')->willReturn($country);
        $entry->method('getPostcode')->willReturn($postcode);
        $entry->method('getRegionId')->willReturn($regionId);
        $book = $this->createStub(AddressRepositoryInterface::class);
        $book->method('getById')->willReturnMap([[$id, $entry]]);
        return $book;
    }

    /**
     * The address extension attributes of the in-store pickup modules (the
     * generated interface carries the pair when they are installed).
     */
    private function pickupAttributes(?string $code): object
    {
        return new class ($code) {
            public function __construct(private ?string $code)
            {
            }

            public function getPickupLocationCode(): ?string
            {
                return $this->code;
            }

            public function setPickupLocationCode(?string $code): self
            {
                $this->code = $code;
                return $this;
            }
        };
    }

    private function pickupRate(): Rate
    {
        return $this->rate(['code' => 'instore_pickup', 'carrier' => 'instore', 'method' => 'pickup', 'price' => 0.0]);
    }

    /**
     * @param array<string, string> $post fields posted on top of the destination
     */
    private function controller(array $post, ?EstimateDestination $destination = null): Estimate
    {
        $post += ['country_id' => 'US', 'region_id' => '33', 'postcode' => '48201'];
        $request = $this->createStub(HttpRequest::class);
        $request->method('getParam')->willReturnCallback(static fn (string $key) => $post[$key] ?? null);
        $request->method('getHeader')->willReturn($this->htmx ? 'true' : false);
        $request->method('isPost')->willReturn(true);
        $formKeyValidator = $this->createStub(FormKeyValidator::class);
        $formKeyValidator->method('validate')->willReturn(true);
        $store = $this->createStub(Store::class);
        $store->method('getWebsiteId')->willReturn(1);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('getStoreId')->willReturn(1);
        $quote->method('getStore')->willReturn($store);
        $quote->method('isVirtual')->willReturn(false);
        $quote->method('getShippingAddress')->willReturn($this->address);
        $quote->method('getExtensionAttributes')->willReturn($this->extensionAttributes);
        $allowedCountries = $this->createStub(AllowedCountries::class);
        $allowedCountries->method('getAllowedCountries')->willReturn(['US' => 'US', 'DE' => 'DE']);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            fn (string $path) => $path === Estimate::CONFIG_AUTOSELECT_CHEAPEST && $this->autoselectCheapest
        );
        $checkoutSession = $this->createStub(CheckoutSession::class);
        $checkoutSession->method('getQuote')->willReturn($quote);
        $redirect = $this->createStub(Redirect::class);
        $redirect->method('setPath')->willReturnSelf();
        $redirectFactory = $this->createStub(RedirectFactory::class);
        $redirectFactory->method('create')->willReturn($redirect);
        $raw = $this->raw ?? $this->createStub(Raw::class);
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);
        $cacheHeaders = $this->createStub(CacheHeaders::class);
        $cacheHeaders->method('applyPrivate')->willReturn($raw);
        $messages = $this->createStub(MessageCollector::class);
        $messages->method('collect')->willReturn(['has_error' => false, 'html' => '']);

        return new Estimate(
            $request,
            $formKeyValidator,
            $checkoutSession,
            $this->quoteRepository,
            $this->messageManager,
            $redirectFactory,
            $rawFactory,
            $cacheHeaders,
            $messages,
            $this->createStub(NotificationRenderer::class),
            $this->createStub(FragmentRenderer::class),
            $this->createStub(LoggerInterface::class),
            $destination ?? $this->createStub(EstimateDestination::class),
            $allowedCountries,
            $scopeConfig,
            $this->estimateRequest,
            $this->addressBook ?? $this->createStub(AddressRepositoryInterface::class),
            $this->statusLine ?? $this->createStub(StatusLine::class)
        );
    }

    /**
     * The panel's own request (GET, HTMX, `prefill`): the rates of the
     * customer's default address are collected on the quote address, the
     * estimate block alone is answered, and nothing is validated or saved.
     */
    public function testThePrefillRequestCollectsInMemoryAndAnswersThePanelAlone(): void
    {
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::never())->method('save');
        $destination = $this->createMock(EstimateDestination::class);
        $destination->expects(self::once())->method('prefill')->with($this->address)->willReturn(true);
        $fragments = $this->createMock(FragmentRenderer::class);
        $fragments->expects(self::once())
            ->method('render')
            ->with('hyperion_checkout_cart_fragment', 'hyperion.cart.estimate', ['prefilled' => true])
            ->willReturn('<details>panel</details>');
        $raw = $this->createMock(Raw::class);
        $raw->expects(self::once())->method('setContents')->with('<details>panel</details>')->willReturnSelf();
        $cacheHeaders = $this->createMock(CacheHeaders::class);
        $cacheHeaders->expects(self::once())->method('applyPrivate')->with($raw)->willReturn($raw);

        $result = $this->prefillController(true, '1', false, $destination, $fragments, $raw, $cacheHeaders)->execute();

        self::assertSame($raw, $result);
    }

    public function testAVirtualQuoteIsNotPrefilled(): void
    {
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::never())->method('save');
        $destination = $this->createMock(EstimateDestination::class);
        $destination->expects(self::never())->method('prefill');
        $raw = $this->createStub(Raw::class);
        $cacheHeaders = $this->createStub(CacheHeaders::class);
        $cacheHeaders->method('applyPrivate')->willReturn($raw);

        $result = $this->prefillController(
            true,
            '1',
            true,
            $destination,
            $this->createStub(FragmentRenderer::class),
            $raw,
            $cacheHeaders
        )->execute();

        self::assertSame($raw, $result);
    }

    /**
     * @return array<string, array{bool, string|null}>
     */
    public static function foreignGets(): array
    {
        return [
            'a browser navigation' => [false, '1'],
            'an HTMX request without the parameter' => [true, null],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('foreignGets')]
    public function testAGetThatIsNotThePanelsGoesToTheCartAndCollectsNothing(bool $htmx, ?string $prefill): void
    {
        $this->messageManager->expects(self::never())->method('addErrorMessage');
        $this->quoteRepository->expects(self::never())->method('save');
        $destination = $this->createMock(EstimateDestination::class);
        $destination->expects(self::never())->method('prefill');
        $fragments = $this->createMock(FragmentRenderer::class);
        $fragments->expects(self::never())->method('render');

        $result = $this->prefillController(
            $htmx,
            $prefill,
            false,
            $destination,
            $fragments,
            $this->createStub(Raw::class),
            $this->createStub(CacheHeaders::class)
        )->execute();

        self::assertInstanceOf(Redirect::class, $result);
    }

    private function prefillController(
        bool $htmx,
        ?string $prefill,
        bool $virtual,
        EstimateDestination $destination,
        FragmentRenderer $fragments,
        Raw $raw,
        CacheHeaders $cacheHeaders
    ): Estimate {
        $request = $this->createStub(HttpRequest::class);
        $request->method('isPost')->willReturn(false);
        $request->method('getHeader')->willReturn($htmx ? 'true' : false);
        $request->method('getParam')->willReturnCallback(
            static fn (string $key) => $key === Estimate::PARAM_PREFILL ? $prefill : null
        );
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturn(5);
        $quote->method('isVirtual')->willReturn($virtual);
        $quote->method('getShippingAddress')->willReturn($this->address);
        $checkoutSession = $this->createStub(CheckoutSession::class);
        $checkoutSession->method('getQuote')->willReturn($quote);
        $redirect = $this->createStub(Redirect::class);
        $redirect->method('setPath')->willReturnSelf();
        $redirectFactory = $this->createStub(RedirectFactory::class);
        $redirectFactory->method('create')->willReturn($redirect);
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturn($raw);

        return new Estimate(
            $request,
            $this->createStub(FormKeyValidator::class),
            $checkoutSession,
            $this->quoteRepository,
            $this->messageManager,
            $redirectFactory,
            $rawFactory,
            $cacheHeaders,
            $this->createStub(MessageCollector::class),
            $this->createStub(NotificationRenderer::class),
            $fragments,
            $this->createStub(LoggerInterface::class),
            $destination,
            $this->createStub(AllowedCountries::class),
            $this->createStub(ScopeConfigInterface::class),
            new EstimateRequest(),
            $this->createStub(AddressRepositoryInterface::class),
            $this->createStub(StatusLine::class)
        );
    }

    /**
     * A quote address that keeps its data like the real one (the magic
     * accessors of the model) and answers the given rates.
     *
     * @param Rate[] $rates
     */
    private function address(array $rates): Address
    {
        return new class ($rates) extends Address {
            /**
             * @param Rate[] $rates
             */
            public function __construct(private readonly array $rates)
            {
            }

            public function getGroupedAllShippingRates()
            {
                return ['carrier' => $this->rates];
            }
        };
    }

    /**
     * @param array<string, mixed> $data code, method, price, error_message
     */
    private function rate(array $data): Rate
    {
        return new class ($data) extends Rate {
            /**
             * @param array<string, mixed> $data
             */
            public function __construct(array $data)
            {
                $this->_data = $data;
            }
        };
    }
}
