<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Block\Product;

use Magento\Framework\DataObject\IdentityInterface;
use Magento\Framework\View\Element\Template\Context;
use Magentofullstackdev\HyperionDelivery\Block\Product\DeliveryEstimate;
use PHPUnit\Framework\TestCase;

class DeliveryEstimateTest extends TestCase
{
    public function testTheBlockTagsTheProductPage(): void
    {
        $block = new DeliveryEstimate($this->createStub(Context::class));

        self::assertInstanceOf(IdentityInterface::class, $block);
        self::assertSame(['hyperion_delivery_estimate'], $block->getIdentities());
    }
}
