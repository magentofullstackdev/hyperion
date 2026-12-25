<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSamplePsp\Controller\Redirect;

use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\RedirectFactory;
use Magento\Framework\Controller\ResultInterface;
use Magento\Framework\Exception\NotFoundException;
use Magento\Framework\Message\ManagerInterface;
use Magentofullstackdev\HyperionSamplePsp\Model\Config;

/**
 * GET /hyperionsample/redirect/back: what a gateway module does when it
 * sends the shopper back to the checkout instead of the cart: it queues a
 * session message and redirects to the checkout page, which shows it. The
 * `kind` parameter picks the message type (error by default, or warning,
 * notice, success); the text of each is fixed.
 */
class Back implements HttpGetActionInterface
{
    /**
     * @param Config $config
     * @param RequestInterface $request
     * @param RedirectFactory $redirectFactory
     * @param ManagerInterface $messageManager
     */
    public function __construct(
        private readonly Config $config,
        private readonly RequestInterface $request,
        private readonly RedirectFactory $redirectFactory,
        private readonly ManagerInterface $messageManager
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
        switch ((string) $this->request->getParam('kind')) {
            case 'warning':
                $this->messageManager->addWarningMessage(__('The sample payment is still being checked.'));
                break;
            case 'notice':
                $this->messageManager->addNoticeMessage(__('The sample payment page was closed.'));
                break;
            case 'success':
                $this->messageManager->addSuccessMessage(__('The sample payment method was changed.'));
                break;
            default:
                $this->messageManager->addErrorMessage(
                    __('The sample payment was declined. Choose another payment method.')
                );
        }

        return $this->redirectFactory->create()->setPath('checkout');
    }
}
