<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\ViewModel;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Quote\Model\Quote;
use Magento\Quote\Model\QuoteIdToMaskedQuoteIdInterface;
use Magento\Store\Model\ScopeInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCheckout\Model\Cart\RememberedCart;
use Magentofullstackdev\HyperionCore\ViewModel\Purchase;
use Psr\Log\LoggerInterface;

/**
 * The page a Braintree local payment method (iDEAL, Bancontact, BLIK, ...)
 * returns to when the bank's window could not hand the payment back to the
 * checkout (`braintree/lpm/fallback`, the theme's
 * `PayPal_Braintree::lpm/fallback.phtml`). `<hyperion-braintree-lpm-return>`
 * reads `getConfigJson()`, finishes the payment with the Braintree client
 * and places the order through the checkout's REST endpoints.
 *
 * The page works only for the session that started the payment: a quote
 * that is active and holds items, a client token, a visitor who may buy and
 * who is the owner of the quote. A visitor the persistent cookie remembers
 * without a sign in, an empty or inactive quote, a gateway without a token
 * or a store view without the module: the configuration carries
 * `unavailable` only, no credential and no personal data, and the page
 * shows the error sentence and the link back to the checkout.
 *
 * Agreements are never accepted for the shopper: the ids of the automatic
 * ones travel in `agreementIds` (they need no consent, like in the
 * checkout), the manual ones are printed as unticked checkboxes the shopper
 * ticks before Place Order (`getManualAgreements()`).
 *
 * `PayPal_Braintree` and `Magento_CheckoutAgreements` are optional: both are
 * reached by class name, only while the module is enabled. Nothing here
 * writes: the masked id of a guest cart is read, never created (the
 * checkout created it before the payment started).
 *
 * @internal Serves the return page of the Braintree local payment methods.
 */
class BraintreeLpmReturn implements ArgumentInterface, ResetAfterRequestInterface
{
    private const BRAINTREE_MODULE = 'PayPal_Braintree';
    private const LPM_CONFIG = 'PayPal\\Braintree\\Model\\Lpm\\Config';
    private const AGREEMENTS_MODULE = 'Magento_CheckoutAgreements';
    private const AGREEMENTS_LIST = 'Magento\\CheckoutAgreements\\Api\\CheckoutAgreementsListInterface';
    private const AGREEMENTS_FILTER = 'Magento\\CheckoutAgreements\\Model\\Api\\SearchCriteria\\ActiveStoreAgreementsFilter';
    private const AGREEMENTS_ENABLED = 'checkout/options/enable_agreements';
    private const AGREEMENT_MODE_MANUAL = 1;

    /** @var array<string, mixed>|null the page state, built once per request */
    private ?array $state = null;

    /**
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param CheckoutSession $checkoutSession
     * @param CustomerSession $customerSession
     * @param RememberedCart $rememberedCart
     * @param QuoteIdToMaskedQuoteIdInterface $quoteIdToMaskedQuoteId
     * @param Purchase $purchase
     * @param ScopeConfigInterface $scopeConfig
     * @param StoreManagerInterface $storeManager
     * @param UrlInterface $urlBuilder
     * @param Json $json
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly CheckoutSession $checkoutSession,
        private readonly CustomerSession $customerSession,
        private readonly RememberedCart $rememberedCart,
        private readonly QuoteIdToMaskedQuoteIdInterface $quoteIdToMaskedQuoteId,
        private readonly Purchase $purchase,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly StoreManagerInterface $storeManager,
        private readonly UrlInterface $urlBuilder,
        private readonly Json $json,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the payment can be completed on this page.
     *
     * @return bool
     */
    public function isAvailable(): bool
    {
        return $this->state()['available'];
    }

    /**
     * The JSON of the element's `data-config`.
     *
     * Available: `unavailable` false, `clientToken`, `merchantAccountId`,
     * `restUrl` (absolute, `.../rest/<store code>/V1/`), `cartId` (the masked
     * id of a guest cart, null for a customer), `isLoggedIn`, `email` (the
     * guest's email on the quote, '' when unknown; null for a customer),
     * `agreementIds` (automatic agreements, strings), `hasManualAgreements`,
     * `successUrl`, `checkoutUrl`, `messages`. Not available:
     * `unavailable` true, `checkoutUrl` and `messages` only.
     *
     * @return string
     */
    public function getConfigJson(): string
    {
        $state = $this->state();
        $config = $state['available']
            ? ['unavailable' => false] + $state['config']
            : ['unavailable' => true, 'checkoutUrl' => $this->getCheckoutUrl()];
        $config['messages'] = $this->getMessages();
        try {
            return (string) $this->json->serialize($config);
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Braintree local payment: the page configuration cannot be serialized', [
                'exception' => $e,
            ]);
            return (string) $this->json->serialize([
                'unavailable' => true,
                'checkoutUrl' => $this->getCheckoutUrl(),
                'messages' => $this->getMessages(),
            ]);
        }
    }

    /**
     * The manual agreements the shopper ticks before Place Order, in the
     * shape the template prints: `id`, `name`, `checkboxText`, `content`,
     * `isHtml`. Empty when the page is not available.
     *
     * @return array<int, array{id: string, name: string, checkboxText: string, content: string, isHtml: bool}>
     */
    public function getManualAgreements(): array
    {
        $state = $this->state();
        return $state['available'] ? $state['manualAgreements'] : [];
    }

    /**
     * The checkout page, where the link back leads (also without JavaScript).
     *
     * @return string
     */
    public function getCheckoutUrl(): string
    {
        return (string) $this->urlBuilder->getUrl('checkout', ['_secure' => true]);
    }

    /**
     * The sentences of the page, translated: `processing`, `ready` (manual
     * agreements wait for the shopper), `failed`, `invalid` (the bank's
     * answer carries no payment) and `unavailable`.
     *
     * @return array<string, string>
     */
    public function getMessages(): array
    {
        return [
            'processing' => (string) __('Processing your order…'),
            'ready' => (string) __('Please agree to all the terms and conditions before placing the order.'),
            'failed' => (string) __('The payment could not be completed. Please return to checkout and try again.'),
            'invalid' => (string) __('Incomplete payment information.'),
            'unavailable' => (string) __('This payment cannot be completed here. Please return to checkout.'),
        ];
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->state = null;
    }

    /**
     * The page state, built once.
     *
     * @return array{available: bool, config: array<string, mixed>, manualAgreements: array<int, array{id: string, name: string, checkboxText: string, content: string, isHtml: bool}>}
     */
    private function state(): array
    {
        if ($this->state !== null) {
            return $this->state;
        }
        $this->state = ['available' => false, 'config' => [], 'manualAgreements' => []];
        try {
            $this->state = $this->build() ?? $this->state;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Braintree local payment: the return page cannot be prepared', [
                'exception' => $e,
            ]);
        }
        return $this->state;
    }

    /**
     * The available state, null when the payment cannot be completed here.
     *
     * @return array{available: bool, config: array<string, mixed>, manualAgreements: array<int, array{id: string, name: string, checkboxText: string, content: string, isHtml: bool}>}|null
     */
    private function build(): ?array
    {
        if (!$this->purchase->canPurchase()) {
            return null;
        }
        $quote = $this->checkoutSession->getQuote();
        if (!$quote instanceof Quote || !$quote->getId() || !$quote->getIsActive() || !$quote->getItemsCount()
            || $this->rememberedCart->isRemembered($quote)
        ) {
            return null;
        }
        $lpm = $this->lpmConfig();
        if ($lpm === null || !$lpm->isActive()) {
            return null;
        }
        $token = $lpm->getClientToken();
        if (!is_string($token) || $token === '') {
            return null;
        }
        $isLoggedIn = $this->customerSession->isLoggedIn();
        $cartId = null;
        if (!$isLoggedIn) {
            $cartId = (string) $this->quoteIdToMaskedQuoteId->execute((int) $quote->getId());
            if ($cartId === '') {
                return null;
            }
        }
        [$automaticIds, $manual] = $this->agreements();
        $merchantAccountId = $lpm->getMerchantAccountId();

        return [
            'available' => true,
            'config' => [
                'clientToken' => $token,
                'merchantAccountId' => is_string($merchantAccountId) ? $merchantAccountId : '',
                'restUrl' => $this->restUrl(),
                'cartId' => $cartId,
                'isLoggedIn' => $isLoggedIn,
                'email' => $isLoggedIn ? null : $this->guestEmail($quote),
                'agreementIds' => $automaticIds,
                'hasManualAgreements' => $manual !== [],
                'successUrl' => (string) $this->urlBuilder->getUrl('checkout/onepage/success', ['_secure' => true]),
                'checkoutUrl' => $this->getCheckoutUrl(),
            ],
            'manualAgreements' => $manual,
        ];
    }

    /**
     * The local payment configuration of the gateway module, null without it.
     *
     * @return object|null
     */
    private function lpmConfig(): ?object
    {
        if (!$this->moduleManager->isEnabled(self::BRAINTREE_MODULE)) {
            return null;
        }
        $config = $this->objectManager->get(self::LPM_CONFIG);
        if (!is_object($config)
            || !method_exists($config, 'isActive')
            || !method_exists($config, 'getClientToken')
            || !method_exists($config, 'getMerchantAccountId')
        ) {
            $this->logger->error('Hyperion Braintree local payment: the gateway configuration has an unknown shape');
            return null;
        }
        return $config;
    }

    /**
     * The active agreements of the store view when the store asks for them:
     * the ids of the automatic ones, and the manual ones as the page prints them.
     *
     * @return array{0: string[], 1: array<int, array{id: string, name: string, checkboxText: string, content: string, isHtml: bool}>}
     */
    private function agreements(): array
    {
        if (!$this->scopeConfig->isSetFlag(self::AGREEMENTS_ENABLED, ScopeInterface::SCOPE_STORE)
            || !$this->moduleManager->isEnabled(self::AGREEMENTS_MODULE)
        ) {
            return [[], []];
        }
        $list = $this->objectManager->get(self::AGREEMENTS_LIST);
        $filter = $this->objectManager->get(self::AGREEMENTS_FILTER);
        if (!is_object($list) || !method_exists($list, 'getList')
            || !is_object($filter) || !method_exists($filter, 'buildSearchCriteria')
        ) {
            throw new \RuntimeException('The checkout agreements list has an unknown shape.');
        }
        $automatic = [];
        $manual = [];
        foreach ((array) $list->getList($filter->buildSearchCriteria()) as $agreement) {
            if (!$agreement instanceof DataObject) {
                continue;
            }
            $id = (string) $agreement->getData('agreement_id');
            if ($id === '') {
                continue;
            }
            if ((int) $agreement->getData('mode') !== self::AGREEMENT_MODE_MANUAL) {
                $automatic[] = $id;
                continue;
            }
            $manual[] = [
                'id' => $id,
                'name' => (string) $agreement->getData('name'),
                'checkboxText' => (string) $agreement->getData('checkbox_text'),
                'content' => (string) $agreement->getData('content'),
                'isHtml' => (bool) $agreement->getData('is_html'),
            ];
        }
        return [$automatic, $manual];
    }

    /**
     * The REST root of the store view, as the checkout builds it: the web
     * base URL, then `rest/<store code>/V1/`.
     *
     * @return string
     */
    private function restUrl(): string
    {
        $base = rtrim((string) $this->urlBuilder->getBaseUrl(['_type' => UrlInterface::URL_TYPE_WEB]), '/');
        return $base . '/rest/' . rawurlencode((string) $this->storeManager->getStore()->getCode()) . '/V1/';
    }

    /**
     * The email the guest entered for this quote, '' when none is known.
     *
     * @param Quote $quote
     * @return string
     */
    private function guestEmail(Quote $quote): string
    {
        foreach ([
            $quote->getData('customer_email'),
            $quote->getShippingAddress()->getEmail(),
            $quote->getBillingAddress()->getEmail(),
        ] as $email) {
            $email = trim((string) $email);
            if ($email !== '') {
                return $email;
            }
        }
        return '';
    }
}
