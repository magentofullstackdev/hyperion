<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Model\Payment\Braintree;

use Magento\Catalog\Api\Data\ProductInterface;
use Magento\Catalog\Model\Product;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magentofullstackdev\HyperionCheckout\Api\ExpressButtonProviderInterface;
use Magentofullstackdev\HyperionCheckout\Model\Payment\Express\ReservedHeightProviderInterface;
use Psr\Log\LoggerInterface;

/**
 * Provider of the `braintree_googlepay_express` entry of the express button
 * pool (`<hyperion-braintree-googlepay-express>`): the Google Pay button of
 * the Braintree module on the product page, the cart, the mini-cart and the
 * top of the checkout.
 *
 * Decided from configuration only (`ExpressConfig`), with the rules of the
 * gateway module's own buttons: Google Pay active and the gateway ready,
 * then the module's placement switch (`display_on_pdp` on the product page,
 * `display_on_cart` in the cart and the mini-cart, `display_on_shipping` at
 * the top of the checkout, which is `isActiveShipping()` of its Google Pay
 * configuration provider); on the product page a saleable product with a
 * price (a virtual product included, as the module allows).
 *
 * Options: `environment` (`TEST` or `PRODUCTION`), `currency`,
 * `countryCode`, `merchantId`, `merchantName`, `cardTypes`, `buttonColor`,
 * `buttonType`, `skipReview`, `reviewUrl`, `successUrl`, `restUrl`,
 * `graphqlUrl`, `storeCode`, `threeDSecure`, `requireLogin`, `loginUrl`, `priceIncludesTax`. No client
 * token, session value, customer value or address of the visitor: the HTML
 * is cached, so the 3D Secure settings carry an empty `ipAddress`.
 */
class GooglePayExpressButton implements
    ExpressButtonProviderInterface,
    ReservedHeightProviderInterface,
    ResetAfterRequestInterface
{
    private const PATH = 'payment/braintree_googlepay/';
    private const SWITCHES = [
        'product' => 'display_on_pdp',
        'cart' => 'display_on_cart',
        'minicart' => 'display_on_cart',
        'checkout-top' => 'display_on_shipping',
    ];
    /** `btn_color` of the module: 1 is black, anything else white. */
    private const BLACK = '1';

    /** @var array<string, array<string, mixed>> options by placement and product, [] when not available */
    private array $options = [];

    /**
     * @param ExpressConfig $config
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ExpressConfig $config,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function isAvailable(string $placement, ?ProductInterface $product): bool
    {
        return $this->options($placement, $product) !== [];
    }

    /**
     * @inheritDoc
     */
    public function getOptions(string $placement, ?ProductInterface $product): array
    {
        return $this->options($placement, $product);
    }

    /**
     * @inheritDoc
     */
    public function getReservedHeight(string $placement, array $options): int
    {
        return ExpressConfig::BUTTON_HEIGHT;
    }

    /**
     * @inheritDoc
     */
    public function _resetState(): void
    {
        $this->options = [];
    }

    /**
     * The options of a placement, built once per request; [] when the button does not show.
     *
     * @param string $placement
     * @param ProductInterface|null $product
     * @return array<string, mixed>
     */
    private function options(string $placement, ?ProductInterface $product): array
    {
        $key = $placement . '|' . ($placement === 'product' && $product !== null ? (string) $product->getId() : '');
        if (!isset($this->options[$key])) {
            try {
                $this->options[$key] = $this->build($placement, $product);
            } catch (\Throwable $e) {
                $this->logger->error('Hyperion express buttons: the Braintree Google Pay button is not offered.', [
                    'placement' => $placement,
                    'exception' => $e,
                ]);
                $this->options[$key] = [];
            }
        }
        return $this->options[$key];
    }

    /**
     * @param string $placement
     * @param ProductInterface|null $product
     * @return array<string, mixed>
     */
    private function build(string $placement, ?ProductInterface $product): array
    {
        $switch = self::SWITCHES[$placement] ?? null;
        if ($switch === null
            || !$this->config->isGatewayReady()
            || !$this->config->flag(self::PATH . 'active')
            || !$this->config->flag(self::PATH . $switch)
        ) {
            return [];
        }
        if ($placement === 'product'
            && !($product instanceof Product && $this->config->isProductEligible($product))
        ) {
            return [];
        }

        $cardTypes = array_values(array_filter(
            array_map('trim', explode(',', $this->config->value(self::PATH . 'cctypes'))),
            static fn (string $type): bool => $type !== ''
        ));

        return [
            'environment' => $this->config->getEnvironment() === 'production' ? 'PRODUCTION' : 'TEST',
            'currency' => $this->config->getBaseCurrency(),
            'countryCode' => $this->config->getMerchantCountry(),
            'merchantId' => $this->config->value(self::PATH . 'merchant_id'),
            'merchantName' => $this->config->getStoreName(),
            'cardTypes' => $cardTypes,
            'buttonColor' => $this->config->value(self::PATH . 'btn_color') === self::BLACK ? 'black' : 'white',
            'buttonType' => 'buy',
            'skipReview' => $this->config->canSkipReview(self::PATH . 'skip_order_review_step'),
            'reviewUrl' => $this->config->url('braintree/googlepay/review'),
            'successUrl' => $this->config->url('checkout/onepage/success'),
            'restUrl' => $this->config->getRestUrl(),
            'graphqlUrl' => $this->config->getGraphQlUrl(),
            'storeCode' => $this->config->getStoreCode(),
            'threeDSecure' => $this->threeDSecure(),
            'requireLogin' => $this->config->requiresLogin(),
            'loginUrl' => $this->config->url('customer/account/login'),
            'priceIncludesTax' => $this->config->priceIncludesTax(),
        ];
    }

    /**
     * The 3D Secure settings of the card gateway (the `ThreeDSecureConfig`
     * shape the checkout reads), null when 3D Secure is off. `ipAddress` is
     * always empty: it would be the address of the visitor who filled the cache.
     *
     * @return array{enabled: bool, challengeRequested: bool, thresholdAmount: float, specificCountries: string[], useCvvVault: bool, ipAddress: string}|null
     */
    private function threeDSecure(): ?array
    {
        if (!$this->config->flag('payment/braintree/verify_3dsecure')) {
            return null;
        }
        $countries = [];
        // 0 (or nothing) means every country, as the gateway module reads it.
        if ((int) $this->config->value('payment/braintree/verify_all_countries') !== 0) {
            $countries = array_values(array_filter(
                array_map('trim', explode(',', $this->config->value('payment/braintree/verify_specific_countries'))),
                static fn (string $country): bool => $country !== ''
            ));
        }
        $threshold = $this->config->value('payment/braintree/threshold_amount');

        return [
            'enabled' => true,
            'challengeRequested' => $this->config->flag('payment/braintree/always_request_3ds'),
            'thresholdAmount' => is_numeric($threshold) ? (float) $threshold : 0.0,
            'specificCountries' => $countries,
            'useCvvVault' => $this->config->flag('payment/braintree_cc_vault/cvv'),
            'ipAddress' => '',
        ];
    }
}
