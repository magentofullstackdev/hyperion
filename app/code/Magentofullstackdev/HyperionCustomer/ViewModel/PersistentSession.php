<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCustomer\ViewModel;

use Magento\Customer\Api\CustomerRepositoryInterface;
use Magento\Customer\Model\Session as CustomerSession;
use Magento\Framework\Module\Manager as ModuleManager;
use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\UrlInterface;
use Magento\Framework\View\Element\Block\ArgumentInterface;
use Psr\Log\LoggerInterface;

/**
 * The customer Persistent Shopping Cart remembers on this device while nobody
 * is signed in: "Welcome back" and "Not you?" in the account menu.
 *
 * The answer is private: only a fragment that is never cached may ask (the
 * header state). Only the first name is given out, the rest of the account
 * needs a sign-in.
 *
 * Magento_Persistent is optional: its session helper is resolved by name, only
 * while the module is enabled. When it cannot answer, the visitor counts as a
 * guest and the failure is logged.
 *
 * @internal Serves the header greeting of a remembered visitor.
 */
class PersistentSession implements ArgumentInterface
{
    private const MODULE_NAME = 'Magento_Persistent';
    private const SESSION_HELPER = 'Magento\Persistent\Helper\Session';

    /** Written as core's action class is: its observers listen to the event of this exact action name. */
    private const FORGET_ROUTE = 'persistent/index/unsetCookie';

    /**
     * @param ModuleManager $moduleManager
     * @param ObjectManagerInterface $objectManager
     * @param CustomerSession $customerSession
     * @param CustomerRepositoryInterface $customerRepository
     * @param UrlInterface $urlBuilder
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ModuleManager $moduleManager,
        private readonly ObjectManagerInterface $objectManager,
        private readonly CustomerSession $customerSession,
        private readonly CustomerRepositoryInterface $customerRepository,
        private readonly UrlInterface $urlBuilder,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Whether a customer is remembered and not signed in.
     *
     * @return bool
     */
    public function isPersistent(): bool
    {
        try {
            $helper = $this->helper();

            return $helper !== null && !$this->customerSession->isLoggedIn() && (bool) $helper->isPersistent();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PersistentSession: the remembered session cannot be read', [
                'exception' => $e,
            ]);
            return false;
        }
    }

    /**
     * First name of the remembered customer, empty when there is none or it cannot be read.
     *
     * @return string
     */
    public function getCustomerName(): string
    {
        if (!$this->isPersistent()) {
            return '';
        }
        try {
            $customerId = (int) $this->helper()?->getSession()->getCustomerId();

            return $customerId > 0
                ? trim((string) $this->customerRepository->getById($customerId)->getFirstname())
                : '';
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion PersistentSession: the remembered customer cannot be read', [
                'exception' => $e,
            ]);
            return '';
        }
    }

    /**
     * Core's action that ends the remembered session.
     *
     * @return string
     */
    public function getNotYouUrl(): string
    {
        return $this->urlBuilder->getUrl(self::FORGET_ROUTE);
    }

    /**
     * Core's persistent session helper, null without the module.
     *
     * @return mixed
     */
    private function helper(): mixed
    {
        if (!$this->moduleManager->isEnabled(self::MODULE_NAME) || !class_exists(self::SESSION_HELPER)) {
            return null;
        }

        return $this->objectManager->get(self::SESSION_HELPER);
    }
}
