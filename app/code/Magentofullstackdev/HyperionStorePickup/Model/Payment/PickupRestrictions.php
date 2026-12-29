<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionStorePickup\Model\Payment;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Store\Model\ScopeInterface;

/**
 * Payment methods the checkout must not offer while the shopper picks up in
 * store, because their return path can replace the pickup address or the
 * pickup method of the quote.
 *
 * PayPal Express (`paypal_express`) and its Payflow edition
 * (`payflow_express`) keep the pickup address when PayPal returns straight
 * to the order. They do not when:
 * - the PayPal review step is shown (`payment/paypal_express/skip_order_review_step`
 *   0, one setting both methods read): the review page lets the shopper
 *   choose another shipping rate;
 * - the method transfers shipping options to PayPal
 *   (`payment/<code>/transfer_shipping_options` 1 with
 *   `payment/<code>/line_items_enabled` 1): a rate chosen on PayPal can
 *   replace the pickup method.
 * The Pay Later button of each method (`paypal_express_bml`,
 * `payflow_express_bml`) is blocked with its parent: core forwards it to the
 * Express controllers of the parent, whose PayPal configuration is built for
 * the parent code, so the same review step and the parent's shipping options
 * settings apply.
 * The settings are read through the configuration only: Magento_Paypal is
 * optional and nothing is blocked when it is not enabled.
 *
 * The `always` argument (di.xml, a list of payment method codes, empty by
 * default) adds the codes an integrator wants blocked in pickup mode
 * whatever the settings, a wallet whose return path rewrites the address
 * for example.
 *
 * @internal The class is not public; its `always` argument is (see the constructor).
 */
class PickupRestrictions
{
    public const PAYPAL_EXPRESS = 'paypal_express';
    public const PAYFLOW_EXPRESS = 'payflow_express';
    public const PAYPAL_EXPRESS_BML = 'paypal_express_bml';
    public const PAYFLOW_EXPRESS_BML = 'payflow_express_bml';

    /** Each Express method and its Pay Later button, which follows the method's settings. */
    private const EXPRESS_METHODS = [
        self::PAYPAL_EXPRESS => self::PAYPAL_EXPRESS_BML,
        self::PAYFLOW_EXPRESS => self::PAYFLOW_EXPRESS_BML,
    ];

    private const PAYPAL_MODULE = 'Magento_Paypal';
    private const XML_PATH_SKIP_ORDER_REVIEW_STEP = 'payment/paypal_express/skip_order_review_step';

    /**
     * @api
     * @param ScopeConfigInterface $scopeConfig
     * @param ModuleManager $moduleManager
     * @param array<int|string, mixed> $always payment method codes blocked in pickup mode in any case
     */
    public function __construct(
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly ModuleManager $moduleManager,
        private readonly array $always = []
    ) {
    }

    /**
     * The payment method codes blocked in pickup mode for a store.
     *
     * @param int $storeId
     * @return string[]
     */
    public function getBlockedMethods(int $storeId): array
    {
        $blocked = [];
        foreach ($this->always as $code) {
            $code = is_string($code) ? trim($code) : '';
            if ($code !== '') {
                $blocked[] = $code;
            }
        }
        if ($this->moduleManager->isEnabled(self::PAYPAL_MODULE)) {
            $reviewStepShown = !$this->flag(self::XML_PATH_SKIP_ORDER_REVIEW_STEP, $storeId);
            foreach (self::EXPRESS_METHODS as $code => $payLaterCode) {
                if ($reviewStepShown || $this->transfersShippingOptions($code, $storeId)) {
                    $blocked[] = $code;
                    $blocked[] = $payLaterCode;
                }
            }
        }
        return array_values(array_unique($blocked));
    }

    /**
     * Whether PayPal receives the shipping options of the quote for a method.
     *
     * @param string $code
     * @param int $storeId
     * @return bool
     */
    private function transfersShippingOptions(string $code, int $storeId): bool
    {
        return $this->flag('payment/' . $code . '/transfer_shipping_options', $storeId)
            && $this->flag('payment/' . $code . '/line_items_enabled', $storeId);
    }

    /**
     * @param string $path
     * @param int $storeId
     * @return bool
     */
    private function flag(string $path, int $storeId): bool
    {
        return $this->scopeConfig->isSetFlag($path, ScopeInterface::SCOPE_STORE, $storeId);
    }
}
