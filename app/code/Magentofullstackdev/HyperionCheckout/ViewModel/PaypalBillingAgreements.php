<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\ViewModel;

use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\DataObject;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManager\ResetAfterRequestInterface;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Magento\Store\Model\ScopeInterface;
use Psr\Log\LoggerInterface;

/**
 * Whether the account navigation shows the "Billing Agreements" link that
 * `Magento_Paypal` adds (`customer-account-navigation-billing-agreements-link`).
 *
 * PayPal billing agreements (reference transactions) are a legacy method: the
 * link shows only while the method `paypal_billing_agreement` is active for the
 * store view, or when the signed-in customer has at least one agreement (any
 * status), so an agreement made earlier can still be read and canceled.
 *
 * `Magento_Paypal` is optional: its agreement collection is resolved by class
 * name, only when the module is enabled. Every failure is logged and answers
 * "hide": the navigation never breaks.
 *
 * @internal Serves the account menu link of the optional Magento_Paypal module.
 */
class PaypalBillingAgreements implements ArgumentInterface, ResetAfterRequestInterface
{
    public const LINK_PATH = 'paypal/billing_agreement';

    private const MODULE_NAME = 'Magento_Paypal';
    private const ACTIVE_PATH = 'payment/paypal_billing_agreement/active';
    private const COLLECTION_CLASS = 'Magento\Paypal\Model\ResourceModel\Billing\Agreement\Collection';

    /**
     * @var bool|null The answer of this request, computed once.
     */
    private ?bool $linkVisible = null;

    /**
     * @param ModuleManager $moduleManager
     * @param ScopeConfigInterface $scopeConfig
     * @param CustomerSession $customerSession
     * @param ObjectManagerInterface $objectManager
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ScopeConfigInterface $scopeConfig,
        private readonly CustomerSession $customerSession,
        private readonly ObjectManagerInterface $objectManager,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether the "Billing Agreements" link belongs in the account navigation.
     *
     * @return bool
     */
    public function isLinkVisible(): bool
    {
        if ($this->linkVisible === null) {
            $this->linkVisible = $this->computeLinkVisible();
        }
        return $this->linkVisible;
    }

    /**
     * Whether a navigation link is the billing agreements link, by its route path.
     *
     * @param mixed $link a link block of the account navigation
     * @return bool
     */
    public function isBillingAgreementsLink($link): bool
    {
        if (!$link instanceof DataObject) {
            return false;
        }
        return trim((string) $link->getData('path'), '/') === self::LINK_PATH;
    }

    /**
     * Forgets the answer of the request (application servers reuse the object).
     *
     * @return void
     */
    public function _resetState(): void
    {
        $this->linkVisible = null;
    }

    /**
     * The method is active for the store view, or the customer has an agreement.
     *
     * @return bool
     */
    private function computeLinkVisible(): bool
    {
        if (!$this->moduleManager->isEnabled(self::MODULE_NAME)) {
            return false;
        }

        try {
            if ($this->scopeConfig->isSetFlag(self::ACTIVE_PATH, ScopeInterface::SCOPE_STORE)) {
                return true;
            }
            return $this->customerHasAgreement();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PaypalBillingAgreements: link check failed', ['exception' => $e]);
            return false;
        }
    }

    /**
     * Whether the signed-in customer has at least one billing agreement.
     *
     * @return bool
     */
    private function customerHasAgreement(): bool
    {
        $customerId = (int) $this->customerSession->getCustomerId();
        if ($customerId <= 0 || !$this->customerSession->isLoggedIn()) {
            return false;
        }

        $collection = $this->objectManager->create(self::COLLECTION_CLASS);
        if (!is_object($collection)
            || !method_exists($collection, 'addFieldToFilter')
            || !method_exists($collection, 'getSize')
        ) {
            throw new \RuntimeException('The billing agreement collection has an unexpected shape.');
        }
        $collection->addFieldToFilter('customer_id', $customerId);
        if (method_exists($collection, 'setPageSize')) {
            $collection->setPageSize(1);
        }

        return (int) $collection->getSize() > 0;
    }
}
