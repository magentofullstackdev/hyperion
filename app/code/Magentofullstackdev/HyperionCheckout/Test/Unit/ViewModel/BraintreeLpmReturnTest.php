<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\Quote\Address;
use Magento\Quote\Model\QuoteIdToMaskedQuoteIdInterface;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCheckout\ViewModel\BraintreeLpmReturn;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The return page of a Braintree local payment method hands the browser the
 * client token, the cart and the agreements of the session that started the
 * payment, and nothing at all (an error and the link back) to any other
 * visitor or when the gateway cannot pay.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\ViewModel\BraintreeLpmReturn
 */
class BraintreeLpmReturnTest extends TestCase
{
    private const LPM_CONFIG = 'PayPal\\Braintree\\Model\\Lpm\\Config';
    private const AGREEMENTS_LIST = 'Magento\\CheckoutAgreements\\Api\\CheckoutAgreementsListInterface';
    private const AGREEMENTS_FILTER = 'Magento\\CheckoutAgreements\\Model\\Api\\SearchCriteria\\ActiveStoreAgreementsFilter';

    /** @var array<string, mixed> the state of the doubles, changed per test */
    private array $state = [];

    /** @var string[] the messages the logger received */
    private array $errors = [];

    protected function setUp(): void
    {
        $this->state = [
            'braintreeEnabled' => true,
            'agreementsModuleEnabled' => true,
            'lpmActive' => true,
            'token' => 'client-token',
            'merchantAccountId' => 'eur-account',
            'canPurchase' => true,
            'loggedIn' => false,
            'remembered' => false,
            'quoteId' => 42,
            'quoteActive' => 1,
            'itemsCount' => 2,
            'quoteEmail' => null,
            'shippingEmail' => 'guest@example.com',
            'billingEmail' => null,
            'masked' => 'masked-42',
            'agreementsEnabled' => false,
            'agreements' => [],
            'lpmThrows' => false,
        ];
        $this->errors = [];
    }

    public function testAGuestReceivesTheMaskedCartTheTokenAndTheEmailOfTheQuote(): void
    {
        $viewModel = $this->viewModel();

        self::assertTrue($viewModel->isAvailable());
        $config = $this->config($viewModel);
        self::assertFalse($config['unavailable']);
        self::assertSame('client-token', $config['clientToken']);
        self::assertSame('eur-account', $config['merchantAccountId']);
        self::assertSame('https://shop.test/rest/default/V1/', $config['restUrl']);
        self::assertSame('masked-42', $config['cartId']);
        self::assertFalse($config['isLoggedIn']);
        self::assertSame('guest@example.com', $config['email']);
        self::assertSame([], $config['agreementIds']);
        self::assertFalse($config['hasManualAgreements']);
        self::assertSame('https://shop.test/checkout/onepage/success/', $config['successUrl']);
        self::assertSame('https://shop.test/checkout/', $config['checkoutUrl']);
        self::assertSame(
            ['processing', 'ready', 'failed', 'invalid', 'unavailable'],
            array_keys($config['messages'])
        );
    }

    public function testTheEmailOfAGuestComesFromTheQuoteFirstAndIsEmptyWhenNoneIsKnown(): void
    {
        $this->state['quoteEmail'] = 'quote@example.com';
        self::assertSame('quote@example.com', $this->config($this->viewModel())['email']);

        $this->state['quoteEmail'] = null;
        $this->state['shippingEmail'] = null;
        $this->state['billingEmail'] = 'billing@example.com';
        self::assertSame('billing@example.com', $this->config($this->viewModel())['email']);

        $this->state['billingEmail'] = null;
        self::assertSame('', $this->config($this->viewModel())['email']);
    }

    public function testACustomerPaysForTheCartOfTheSessionWithoutACartIdOrAnEmail(): void
    {
        $this->state['loggedIn'] = true;
        $this->state['masked'] = '';

        $config = $this->config($this->viewModel());

        self::assertFalse($config['unavailable']);
        self::assertNull($config['cartId']);
        self::assertTrue($config['isLoggedIn']);
        self::assertNull($config['email']);
    }

    /**
     * @return array<string, array{0: array<string, mixed>}>
     */
    public static function unavailableStates(): array
    {
        return [
            'the gateway module is disabled' => [['braintreeEnabled' => false]],
            'local payments are not active' => [['lpmActive' => false]],
            'the gateway gave no client token' => [['token' => '']],
            'the gateway answered an error instead of a token' => [['token' => null]],
            'the visitor may not buy' => [['canPurchase' => false]],
            'a visitor the persistent cookie remembers' => [['remembered' => true]],
            'the session holds no cart' => [['quoteId' => null]],
            'the cart was already ordered' => [['quoteActive' => 0]],
            'the cart is empty' => [['itemsCount' => 0]],
            'a guest cart without a masked id' => [['masked' => '']],
            'the gateway configuration fails' => [['lpmThrows' => true]],
        ];
    }

    /**
     * @param array<string, mixed> $state
     */
    #[DataProvider('unavailableStates')]
    public function testThePageCarriesNoCredentialAndNoPersonalDataWhenThePaymentCannotBeCompleted(array $state): void
    {
        $this->state = array_replace($this->state, $state);
        $viewModel = $this->viewModel();

        self::assertFalse($viewModel->isAvailable());
        $config = $this->config($viewModel);
        self::assertSame(['unavailable', 'checkoutUrl', 'messages'], array_keys($config));
        self::assertTrue($config['unavailable']);
        self::assertSame('https://shop.test/checkout/', $config['checkoutUrl']);
        self::assertSame([], $viewModel->getManualAgreements());
        self::assertStringNotContainsString('client-token', $viewModel->getConfigJson());
        self::assertStringNotContainsString('@example.com', $viewModel->getConfigJson());
    }

    public function testAFailureOfTheGatewayIsLogged(): void
    {
        $this->state['lpmThrows'] = true;

        self::assertFalse($this->viewModel()->isAvailable());
        self::assertCount(1, $this->errors);
    }

    public function testAutomaticAgreementsTravelAsIdsAndManualOnesWaitForTheShopper(): void
    {
        $this->state['agreementsEnabled'] = true;
        $this->state['agreements'] = [
            $this->agreement(3, 0, 'Privacy', 'Privacy policy', '<p>Text</p>', true),
            $this->agreement(5, 1, 'Terms', 'I agree to the terms', "Line 1\nLine 2", false),
            $this->agreement(8, '0', 'Cookies', 'Cookie policy', 'Text', false),
        ];
        $viewModel = $this->viewModel();

        $config = $this->config($viewModel);
        self::assertSame(['3', '8'], $config['agreementIds']);
        self::assertTrue($config['hasManualAgreements']);
        self::assertSame([[
            'id' => '5',
            'name' => 'Terms',
            'checkboxText' => 'I agree to the terms',
            'content' => "Line 1\nLine 2",
            'isHtml' => false,
        ]], $viewModel->getManualAgreements());
    }

    public function testAgreementsAreLeftOutWhileTheStoreDoesNotAskForThem(): void
    {
        $this->state['agreements'] = [$this->agreement(5, 1, 'Terms', 'I agree', 'Text', false)];

        $viewModel = $this->viewModel();
        self::assertSame([], $this->config($viewModel)['agreementIds']);
        self::assertFalse($this->config($viewModel)['hasManualAgreements']);
        self::assertSame([], $viewModel->getManualAgreements());

        $this->state['agreementsEnabled'] = true;
        $this->state['agreementsModuleEnabled'] = false;
        self::assertSame([], $this->viewModel()->getManualAgreements());
    }

    public function testTheStateIsBuiltOnceAndClearedForTheNextRequest(): void
    {
        $viewModel = $this->viewModel();
        self::assertTrue($viewModel->isAvailable());

        $this->state['lpmActive'] = false;
        self::assertTrue($viewModel->isAvailable());

        $viewModel->_resetState();
        self::assertFalse($viewModel->isAvailable());
    }

    /**
     * @return array<string, mixed>
     */
    private function config(BraintreeLpmReturn $viewModel): array
    {
        $config = json_decode($viewModel->getConfigJson(), true);
        self::assertIsArray($config);
        return $config;
    }

    private function agreement(int $id, int|string $mode, string $name, string $checkbox, string $content, bool $html): DataObject
    {
        return new DataObject([
            'agreement_id' => $id,
            'mode' => $mode,
            'name' => $name,
            'checkbox_text' => $checkbox,
            'content' => $content,
            'is_html' => $html,
        ]);
    }

    private function viewModel(): BraintreeLpmReturn
    {
        $state = &$this->state;

        $moduleManager = $this->createStub(ModuleManager::class);
        $moduleManager->method('isEnabled')->willReturnCallback(static fn (string $module): bool => match ($module) {
            'PayPal_Braintree' => (bool) $state['braintreeEnabled'],
            'Magento_CheckoutAgreements' => (bool) $state['agreementsModuleEnabled'],
            default => false,
        });

        $lpm = new class ($state) {
            /** @param array<string, mixed> $state */
            public function __construct(private array &$state)
            {
            }

            public function isActive(): bool
            {
                if ($this->state['lpmThrows']) {
                    throw new \RuntimeException('Gateway down');
                }
                return (bool) $this->state['lpmActive'];
            }

            public function getClientToken(): mixed
            {
                return $this->state['token'];
            }

            public function getMerchantAccountId(): string
            {
                return (string) $this->state['merchantAccountId'];
            }
        };
        $list = new class ($state) {
            /** @param array<string, mixed> $state */
            public function __construct(private array &$state)
            {
            }

            /**
             * @param mixed $criteria
             * @return object[]
             */
            public function getList(mixed $criteria): array
            {
                return $criteria === 'active-store' ? $this->state['agreements'] : [];
            }
        };
        $filter = new class {
            public function buildSearchCriteria(): string
            {
                return 'active-store';
            }
        };
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturnMap([
            [self::LPM_CONFIG, $lpm],
            [self::AGREEMENTS_LIST, $list],
            [self::AGREEMENTS_FILTER, $filter],
        ]);

        $shipping = $this->createStub(Address::class);
        $shipping->method('getEmail')->willReturnCallback(static fn (): mixed => $state['shippingEmail']);
        $billing = $this->createStub(Address::class);
        $billing->method('getEmail')->willReturnCallback(static fn (): mixed => $state['billingEmail']);
        $quote = $this->createStub(Quote::class);
        $quote->method('getId')->willReturnCallback(static fn (): mixed => $state['quoteId']);
        $quote->method('getIsActive')->willReturnCallback(static fn (): mixed => $state['quoteActive']);
        $quote->method('getItemsCount')->willReturnCallback(static fn (): mixed => $state['itemsCount']);
        $quote->method('getData')->willReturnCallback(
            static fn (string $key = ''): mixed => $key === 'customer_email' ? $state['quoteEmail'] : null
        );
        $quote->method('getShippingAddress')->willReturn($shipping);
        $quote->method('getBillingAddress')->willReturn($billing);
        $checkoutSession = $this->createStub(CheckoutSession::class);
        $checkoutSession->method('getQuote')->willReturn($quote);

        $customerSession = $this->createStub(CustomerSession::class);
        $customerSession->method('isLoggedIn')->willReturnCallback(static fn (): bool => (bool) $state['loggedIn']);
        $rememberedCart = $this->createStub(RememberedCart::class);
        $rememberedCart->method('isRemembered')->willReturnCallback(static fn (): bool => (bool) $state['remembered']);
        $masked = $this->createStub(QuoteIdToMaskedQuoteIdInterface::class);
        $masked->method('execute')->willReturnCallback(static fn (): string => (string) $state['masked']);
        $purchase = $this->createStub(Purchase::class);
        $purchase->method('canPurchase')->willReturnCallback(static fn (): bool => (bool) $state['canPurchase']);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $path === 'checkout/options/enable_agreements' && $state['agreementsEnabled']
        );
        $store = $this->createStub(Store::class);
        $store->method('getCode')->willReturn('default');
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $urls = $this->createStub(UrlInterface::class);
        $urls->method('getBaseUrl')->willReturn('https://shop.test/');
        $urls->method('getUrl')->willReturnCallback(static fn (string $route): string => 'https://shop.test/' . $route . '/');
        $logger = $this->createStub(LoggerInterface::class);
        $logger->method('error')->willReturnCallback(function (string|\Stringable $message): void {
            $this->errors[] = (string) $message;
        });

        return new BraintreeLpmReturn(
            $moduleManager,
            $objectManager,
            $checkoutSession,
            $customerSession,
            $rememberedCart,
            $masked,
            $purchase,
            $scopeConfig,
            $storeManager,
            $urls,
            new Json(),
            $logger
        );
    }
}
