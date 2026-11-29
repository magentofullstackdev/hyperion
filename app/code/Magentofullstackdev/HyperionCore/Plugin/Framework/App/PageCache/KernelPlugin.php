<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Plugin\Framework\App\PageCache;

use Magento\Framework\App\PageCache\Kernel;
use Magento\Framework\App\Response\Http as HttpResponse;
use Magentofullstackdev\HyperionCore\Model\Http\RememberedToolbar;
use Psr\Log\LoggerInterface;

/**
 * The built-in page cache stores an answer under the vary string of its
 * context before the answer is sent: the remembered toolbar values are
 * normalized first, so it is stored under the bucket the visitor's cookie
 * looks up. See RememberedToolbar.
 *
 * @internal
 */
class KernelPlugin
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
     * @param Kernel $subject
     * @param HttpResponse $response
     * @return null
     * @SuppressWarnings(PHPMD.UnusedFormalParameter)
     */
    public function beforeProcess(Kernel $subject, HttpResponse $response)
    {
        try {
            $this->rememberedToolbar->normalize();
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion KernelPlugin: vary not normalized -- ' . $e->getMessage());
        }

        return null;
    }
}
