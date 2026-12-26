<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Controller\Kit;

use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\JsonFactory;
use Magento\Framework\Controller\ResultInterface;
use Magento\Store\Model\ScopeInterface;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;

/**
 * GET /hyperionsample/kit/points?q=&country=&lat=&lng=&type=&limit=&carrier=&method=&cart=:
 * the endpoint of the `pickup-points` kit for the `locker_kit` method,
 * `{ points: [...], total: n }` (`Model\KitPoints`). The answer depends on
 * the query only (`lat`, `lng`, `carrier`, `method` and `cart` are read by
 * no rule of this sample) and is never stored by a cache. Answers 404 while
 * the module, the carrier or the kit method is off, and 429 above the request
 * budget of the rate limit group registered in etc/frontend/di.xml.
 */
class Points implements HttpGetActionInterface
{
    /**
     * @param RequestInterface $request
     * @param JsonFactory $jsonFactory
     * @param KitPoints $kitPoints
     * @param Config $config
     * @param ScopeConfigInterface $scopeConfig
     */
    public function __construct(
        private readonly RequestInterface $request,
        private readonly JsonFactory $jsonFactory,
        private readonly KitPoints $kitPoints,
        private readonly Config $config,
        private readonly ScopeConfigInterface $scopeConfig
    ) {
    }

    /**
     * @inheritDoc
     */
    public function execute(): ResultInterface
    {
        $result = $this->jsonFactory->create();
        $result->setHeader('Cache-Control', 'no-store, private', true);
        if (!$this->config->isLockerKitEnabled()
            || !$this->scopeConfig->isSetFlag('carriers/hyperionlocker/active', ScopeInterface::SCOPE_STORE)
        ) {
            $result->setHttpResponseCode(404);

            return $result->setData(['message' => (string) __('The pickup points could not be loaded.')]);
        }
        $limit = $this->param('limit', 8);

        return $result->setData($this->kitPoints->search(
            $this->param('q', 64),
            $this->param('country', 2),
            $this->param('type', 32),
            ctype_digit($limit) ? (int) $limit : KitPoints::DEFAULT_LIMIT
        ));
    }

    /**
     * A query parameter as a trimmed string cut to a length, empty when absent or not a string.
     *
     * @param string $name
     * @param int $length
     * @return string
     */
    private function param(string $name, int $length): string
    {
        $value = $this->request->getParam($name);

        return is_string($value) ? trim(mb_substr($value, 0, $length)) : '';
    }
}
