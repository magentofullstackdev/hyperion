<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Controller\Minicart;

use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use Magentofullstackdev\HyperionCore\Model\Htmx\RequestContext;
use Psr\Log\LoggerInterface;

/**
 * GET /hyperion/minicart/fragment: the mini-cart drawer content of the current
 * session, private. The block comes from the fragment layout of its handle
 * (FragmentLayoutFactory): no `default`, no page layout.
 */
class Fragment implements HttpGetActionInterface
{
    /**
     * @param FragmentLayoutFactory $fragmentLayoutFactory
     * @param RawFactory $rawFactory
     * @param LoggerInterface $logger
     * @param RequestContext $requestContext
     */
    public function __construct(
        private readonly FragmentLayoutFactory $fragmentLayoutFactory,
        private readonly RawFactory $rawFactory,
        private readonly LoggerInterface $logger,
        private readonly RequestContext $requestContext
    ) {
    }

    /**
     * @return Raw
     */
    public function execute(): Raw
    {
        try {
            $block = $this->fragmentLayoutFactory->get('hyperion_checkout_minicart')
                ->getBlock('hyperion.minicart.fragment');

            $html = '';
            if ($block !== false && $block !== null) {
                $html = $block->toHtml();
            } else {
                $this->logger->warning('Fragment controller: block hyperion.minicart.fragment not found in layout');
            }

            $response = $this->rawFactory->create();
            $response->setHttpResponseCode(200);
            $response->setContents($html);
            $response->setHeader('Content-Type', 'text/html; charset=UTF-8', true);
            $response->setHeader('Cache-Control', 'private, no-store', true);
            $response->setHeader('Pragma', 'no-cache', true);
            $response->setHeader('X-Hyperion-Fragment', 'minicart', true);
            // A private fragment: the vary cookie stays the business of the page responses.
            $this->requestContext->markFragmentResponse();

            return $response;
        } catch (\Throwable $e) {
            $this->logger->error('Hyperion Fragment controller: unexpected failure -- ' . $e->getMessage());
            return $this->rawFactory->create()->setHttpResponseCode(500)->setContents('');
        }
    }
}
