<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Model\Carrier;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Quote\Model\Quote\Address\RateRequest;
use Magento\Quote\Model\Quote\Address\RateResult\ErrorFactory;
use Magento\Quote\Model\Quote\Address\RateResult\Method;
use Magento\Quote\Model\Quote\Address\RateResult\MethodFactory;
use Magento\Shipping\Model\Carrier\AbstractCarrier;
use Magento\Shipping\Model\Carrier\CarrierInterface;
use Magento\Shipping\Model\Rate\Result;
use Magento\Shipping\Model\Rate\ResultFactory;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Psr\Log\LoggerInterface;

/**
 * The fake pickup locker carrier, at fixed prices: `hyperionlocker_locker`,
 * whose point is picked with the module's own element, and, while its switch
 * is on, `hyperionlocker_locker_kit`, whose point is picked with the
 * first-party `pickup-points` kit. The shipping information plugin refuses
 * either method without a known point.
 */
class Locker extends AbstractCarrier implements CarrierInterface
{
    public const CODE = 'hyperionlocker';
    public const METHOD = 'locker';
    public const METHOD_KIT = 'locker_kit';

    /**
     * @var string
     */
    protected $_code = self::CODE;

    /**
     * @var bool
     */
    protected $_isFixed = true;

    /**
     * @param ScopeConfigInterface $scopeConfig
     * @param ErrorFactory $rateErrorFactory
     * @param LoggerInterface $logger
     * @param ResultFactory $rateResultFactory
     * @param MethodFactory $rateMethodFactory
     * @param Config $config
     * @param array<string, mixed> $data
     */
    public function __construct(
        ScopeConfigInterface $scopeConfig,
        ErrorFactory $rateErrorFactory,
        LoggerInterface $logger,
        private readonly ResultFactory $rateResultFactory,
        private readonly MethodFactory $rateMethodFactory,
        private readonly Config $config,
        array $data = []
    ) {
        parent::__construct($scopeConfig, $rateErrorFactory, $logger, $data);
    }

    /**
     * The locker rates, false while the carrier or the module is off.
     *
     * @param RateRequest $request
     * @return Result|bool
     */
    public function collectRates(RateRequest $request)
    {
        if (!$this->config->isEnabled($request->getStoreId()) || !$this->getConfigFlag('active')) {
            return false;
        }

        /** @var Result $result */
        $result = $this->rateResultFactory->create();
        $result->append($this->rate(self::METHOD, 'name', 'price'));
        if ($this->config->isLockerKitEnabled($request->getStoreId())) {
            $result->append($this->rate(self::METHOD_KIT, 'kit_name', 'kit_price'));
        }

        return $result;
    }

    /**
     * @inheritDoc
     */
    public function getAllowedMethods()
    {
        return [
            self::METHOD => (string) $this->getConfigData('name'),
            self::METHOD_KIT => (string) $this->getConfigData('kit_name'),
        ];
    }

    /**
     * One rate of the carrier.
     *
     * @param string $method
     * @param string $titleField the configuration field of the method title
     * @param string $priceField the configuration field of the price
     * @return Method
     */
    private function rate(string $method, string $titleField, string $priceField): Method
    {
        $price = (float) $this->getConfigData($priceField);
        $rate = $this->rateMethodFactory->create();
        $rate->setData('carrier', self::CODE);
        $rate->setData('carrier_title', (string) $this->getConfigData('title'));
        $rate->setData('method', $method);
        $rate->setData('method_title', (string) $this->getConfigData($titleField));
        $rate->setPrice($price);
        $rate->setData('cost', $price);

        return $rate;
    }
}
