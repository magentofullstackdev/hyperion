<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Plugin\Paypal;

use Magento\Framework\Controller\Result\Json;
use Magento\Framework\Message\ManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Design\ThemeScope;
use Psr\Log\LoggerInterface;

/**
 * Takes back the message a PayPal Express JSON action queues for the next page.
 *
 * Core's `GetTokenData` and `OnAuthorization` (the two requests of the smart
 * buttons) answer a failure in their JSON body (`success: false`,
 * `error_message`) and ALSO add the same sentence to the session messages.
 * The message plugin of Magento_Theme moves session messages into the
 * `mage-messages` cookie for every result except a JSON one, so the sentence
 * waits in the session and is printed by the next page the shopper opens: a
 * refusal of PayPal showed again on the success page of the order that
 * followed, paid another way.
 *
 * The Hyperion storefront shows the sentence of the body where the button is
 * (the checkout's banner, the express slot's message), so nothing may stay
 * queued: whatever the action added during its run is removed, a message that
 * was queued before it stays. On another theme the queue is left alone, since
 * Luma reads these messages through its `messages` section.
 *
 * Only a JSON answer is touched. A guard that answers in place of the action
 * with a redirect (catalog mode, the rate limiter) queues its reason for the
 * page it sends the visitor to, and that message must arrive. The plugin
 * never changes the answer: a failure of its own is logged and the answer
 * goes out as the action gave it.
 *
 * Declared in `etc/frontend/di.xml`, by name (Magento_Paypal is optional).
 */
class ExpressJsonMessages
{
    /**
     * @param ManagerInterface $messageManager
     * @param ThemeScope $themeScope
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ManagerInterface $messageManager,
        private readonly ThemeScope $themeScope,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * Runs the action and drops the messages it queued.
     *
     * @param object $subject
     * @param callable $proceed
     * @return mixed
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function aroundExecute(object $subject, callable $proceed)
    {
        $queuedBefore = $this->queued();
        $result = $proceed();
        if ($queuedBefore === null || !$result instanceof Json) {
            return $result;
        }

        try {
            foreach ($this->messageManager->getMessages(true)->getItems() as $message) {
                if (in_array($message, $queuedBefore, true)) {
                    $this->messageManager->addMessage($message);
                }
            }
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion Checkout: the queued PayPal Express message could not be removed: ' . $e->getMessage(),
                ['exception' => $e]
            );
        }

        return $result;
    }

    /**
     * The messages queued before the action runs; null when the queue is not ours to touch.
     *
     * @return array<int, \Magento\Framework\Message\MessageInterface>|null
     */
    private function queued(): ?array
    {
        try {
            return $this->themeScope->isHyperionActive() ? $this->messageManager->getMessages()->getItems() : null;
        } catch (\Throwable $e) {
            $this->logger->error(
                'Hyperion Checkout: the queued messages could not be read before a PayPal Express action: '
                . $e->getMessage(),
                ['exception' => $e]
            );

            return null;
        }
    }
}
