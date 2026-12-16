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
use Magentofullstackdev\HyperionCheckout\ViewModel\ExpressButtons;
use Psr\Log\LoggerInterface;

/**
 * Provider of the `braintree_paypal_express` entry of the express button
 * pool (`<hyperion-braintree-paypal-express>`): the PayPal buttons of the
 * Braintree module on the product page, the cart, the mini-cart and the top
 * of the checkout.
 *
 * Decided from configuration only (`ExpressConfig`), with the rules of the
 * gateway module's own buttons:
 *
 * - PayPal active, "Display on Shopping Cart" on (its review page answers
 *   nothing without it), the gateway ready (`ExpressConfig::isGatewayReady()`);
 * - one button per funding source, in the gateway module's order: PayPal
 *   where its `button_location_<area>_type_paypal_show` switch is on, PayPal
 *   Credit where Credit is active (US, or UK with its activation code) and
 *   shown, Pay Later where it is active and shown; the product page shows
 *   nothing unless the PayPal button is on there (`isProductPageButtonEnabled()`),
 *   for a saleable product that ships something and has a price;
 * - at the top of the checkout each source follows `isActiveShipping()` of
 *   the module's PayPal configuration provider (its `checkout` switch), with
 *   Credit and Pay Later only beside the PayPal button and only while active.
 *
 * Options (`fundings` in the order above, each with its style):
 * `environment`, `currency`, `locale`, `merchantName`, `countryCode`,
 * `isGuestAllowed`, `requireLogin`, `loginUrl`, `skipReview`,
 * `shippingCallbackUrl`, `reviewUrl`, `successUrl`, `sendLineItems`,
 * `contactPreference`, `buyerCountry`, `restUrl`, `graphqlUrl`, `storeCode`,
 * `fundings`. No client token, session value or customer value: the HTML is cached.
 */
class PaypalExpressButton implements
    ExpressButtonProviderInterface,
    ReservedHeightProviderInterface,
    ResetAfterRequestInterface
{
    private const PATH = 'payment/braintree_paypal/';
    private const CREDIT_PATH = 'payment/braintree_paypal_credit/';
    private const PAYLATER_ACTIVE = 'payment/braintree_paypal_paylater/active';
    /** Placement => the gateway module's button area. */
    private const AREAS = [
        'product' => 'productpage',
        'cart' => 'cart',
        'minicart' => 'cart',
        'checkout-top' => 'checkout',
    ];
    private const COLORS = ['gold', 'blue', 'silver', 'white', 'black'];
    private const CREDIT_COLORS = ['darkblue', 'white', 'black'];
    private const SHAPES = ['pill', 'rect'];
    private const LABELS = ['paypal', 'checkout', 'buynow', 'pay'];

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
     * One 45 px button per funding source, with the express slot's gap between two.
     *
     * @inheritDoc
     */
    public function getReservedHeight(string $placement, array $options): int
    {
        $rows = max(1, count(is_array($options['fundings'] ?? null) ? $options['fundings'] : []));
        return $rows * ExpressConfig::BUTTON_HEIGHT + ($rows - 1) * ExpressButtons::GAP;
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
                $this->logger->error('Hyperion express buttons: the Braintree PayPal button is not offered.', [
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
        $area = self::AREAS[$placement] ?? null;
        if ($area === null
            || !$this->config->isGatewayReady()
            || !$this->config->flag(self::PATH . 'active')
            || !$this->config->flag(self::PATH . 'display_on_shopping_cart')
        ) {
            return [];
        }
        if ($placement === 'product' && !$this->isProductEligible($product)) {
            return [];
        }
        $fundings = $this->fundings($placement, $area);
        if ($fundings === []) {
            return [];
        }

        $sandbox = $this->config->getEnvironment() === 'sandbox';
        $skipReview = $this->config->canSkipReview(self::PATH . 'skip_order_review_step');
        $country = $this->config->getMerchantCountry();

        return [
            'environment' => $this->config->getEnvironment(),
            'currency' => $this->config->getBaseCurrency(),
            'locale' => $this->config->getPaypalLocale(),
            'merchantName' => $this->config->value(self::PATH . 'merchant_name_override'),
            'countryCode' => $country,
            'isGuestAllowed' => $this->config->isGuestAllowed(),
            'requireLogin' => $this->config->requiresLogin(),
            'loginUrl' => $this->config->url('customer/account/login'),
            'skipReview' => $skipReview,
            'shippingCallbackUrl' => $skipReview ? $this->config->url('braintree/shipping/callback') : '',
            'reviewUrl' => $this->config->url('braintree/paypal/review'),
            'successUrl' => $this->config->url('checkout/onepage/success'),
            'sendLineItems' => $this->config->flag(self::PATH . 'send_cart_line_items'),
            'contactPreference' => $this->config->flag(self::PATH . 'contact_preference')
                ? 'UPDATE_CONTACT_INFO'
                : 'NO_CONTACT_INFO',
            'buyerCountry' => $sandbox ? $country : '',
            'restUrl' => $this->config->getRestUrl(),
            'graphqlUrl' => $this->config->getGraphQlUrl(),
            'storeCode' => $this->config->getStoreCode(),
            'fundings' => array_map(
                fn (string $funding): array => ['funding' => $funding, 'style' => $this->style($area, $funding)],
                $fundings
            ),
        ];
    }

    /**
     * The funding sources shown in a placement, in the gateway module's order.
     *
     * @param string $placement
     * @param string $area
     * @return string[]
     */
    private function fundings(string $placement, string $area): array
    {
        $paypal = $this->shows($area, 'paypal');
        // The product page and the top of the checkout draw Credit and Pay Later only beside the PayPal button.
        if (!$paypal && ($placement === 'product' || $placement === 'checkout-top')) {
            return [];
        }
        // A source that is not active is left out everywhere: the PayPal SDK would not draw
        // it and the express slot would shrink.
        return array_values(array_filter([
            $paypal ? 'paypal' : null,
            $this->isCreditActive() && $this->shows($area, 'credit') ? 'credit' : null,
            $this->config->flag(self::PAYLATER_ACTIVE) && $this->shows($area, 'paylater') ? 'paylater' : null,
        ]));
    }

    /**
     * The `button_location_<area>_type_<funding>_show` switch.
     *
     * @param string $area
     * @param string $funding
     * @return bool
     */
    private function shows(string $area, string $funding): bool
    {
        return $this->config->flag(self::PATH . 'button_location_' . $area . '_type_' . $funding . '_show');
    }

    /**
     * PayPal Credit as the gateway module decides it: active, and a US
     * merchant, or a UK merchant whose activation code is the end of the
     * merchant id and who set the merchant name.
     *
     * @return bool
     */
    private function isCreditActive(): bool
    {
        if (!$this->config->flag(self::CREDIT_PATH . 'active')) {
            return false;
        }
        $country = $this->config->value('paypal/general/merchant_country');
        if ($country === 'US') {
            return true;
        }
        if ($country !== 'GB') {
            return false;
        }
        $field = $this->config->getEnvironment() === 'sandbox' ? 'sandbox_merchant_id' : 'merchant_id';
        $merchantId = $this->config->value('payment/braintree/' . $field);
        $code = $this->config->value(self::CREDIT_PATH . 'uk_activation_code');
        return $code !== ''
            && substr($merchantId, -4) === $code
            && $this->config->value(self::CREDIT_PATH . 'uk_merchant_name') !== '';
    }

    /**
     * The style of one funding button in an area; a value the module does not offer falls back to its default.
     *
     * @param string $area
     * @param string $funding
     * @return array{layout: string, color: string, shape: string, label: string, height: int}
     */
    private function style(string $area, string $funding): array
    {
        $prefix = self::PATH . 'button_location_' . $area . '_type_' . $funding . '_';
        $colors = $funding === 'credit' ? self::CREDIT_COLORS : self::COLORS;
        $color = $this->config->value($prefix . 'color');
        $shape = $this->config->value($prefix . 'shape');
        $label = $this->config->value($prefix . 'label');

        return [
            'layout' => 'vertical',
            'color' => in_array($color, $colors, true) ? $color : $colors[0],
            'shape' => in_array($shape, self::SHAPES, true) ? $shape : 'rect',
            'label' => in_array($label, self::LABELS, true) ? $label : 'paypal',
            'height' => ExpressConfig::BUTTON_HEIGHT,
        ];
    }

    /**
     * A product the module shows its PayPal button for: saleable, priced, and shipping something.
     *
     * @param ProductInterface|null $product
     * @return bool
     */
    private function isProductEligible(?ProductInterface $product): bool
    {
        return $product instanceof Product
            && $this->config->isProductEligible($product)
            && !$this->config->isProductVirtual($product);
    }
}
