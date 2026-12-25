<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSamplePsp\Controller\Redirect;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Controller\ResultInterface;
use Magento\Framework\Exception\NotFoundException;
use Magento\Sales\Model\Order;
use Magentofullstackdev\HyperionSamplePsp\Model\Config;

/**
 * GET /hyperionsample/redirect/resume: where the checkout sends the shopper
 * when the order is placed but its continuation failed (the pool entry's
 * fallback_route). A gateway module decides here what an order that still
 * waits for its payment needs: the sample opens the hosted page again, where
 * the shopper can pay or cancel. Without such an order in the session it
 * goes to the cart.
 */
class Resume implements HttpGetActionInterface
{
    /**
     * @param Config $config
     * @param CheckoutSession $checkoutSession
     * @param RedirectFactory $redirectFactory
     */
    public function __construct(
        private readonly Config $config,
        private readonly CheckoutSession $checkoutSession,
        private readonly RedirectFactory $redirectFactory
    ) {
    }

    /**
     * @inheritDoc
     *
     * @throws NotFoundException while the method is off
     */
    public function execute(): ResultInterface
    {
        if (!$this->config->isMethodActive(Config::REDIRECT)) {
            throw new NotFoundException(__('Page not found.'));
        }
        $order = $this->checkoutSession->getLastRealOrder();
        $waitsForPayment = $order->getId()
            && $order->getPayment()?->getMethod() === Config::REDIRECT
            && $order->getState() === Order::STATE_NEW;

        return $this->redirectFactory->create()->setPath(
            $waitsForPayment ? 'hyperionsample/redirect/start' : 'checkout/cart'
        );
    }
}
