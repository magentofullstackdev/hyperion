<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Observer;

use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Psr\Log\LoggerInterface;

/**
 * `controller_front_send_response_before`: the last event before the answer is
 * sent, before the page cache's send time plugin compares the vary string with
 * the request's cookie and writes the cookie. See RememberedToolbar.
 *
 * @internal
 */
class NormalizeToolbarVary implements ObserverInterface
{
    /**
     * @param RememberedToolbar $rememberedToolbar
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly RememberedToolbar $rememberedToolbar,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @param Observer $observer
     * @return void
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function execute(Observer $observer): void
    {
        try {
            $this->rememberedToolbar->normalize();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion NormalizeToolbarVary: vary not normalized -- ' . $e->getMessage());
        }
    }
}
