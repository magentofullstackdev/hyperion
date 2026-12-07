<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Model\Hyperion;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Model\Hyperion\LockerKitOptions;
use Magentofullstackdev\HyperionSampleExtension\Model\Hyperion\SampleMapOptions;
use PHPUnit\Framework\TestCase;

class LockerKitOptionsTest extends TestCase
{
    public function testWithdrawsTheEntryWhileTheKitMethodIsOff(): void
    {
        $this->expectException(SkipExtensionException::class);

        $this->provider(false)->getOptions($this->quote());
    }

    public function testAddsNoOptionToTheStaticOnes(): void
    {
        self::assertSame([], $this->provider(true)->getOptions($this->quote()));
    }

    public function testTheSampleMapReceivesATitle(): void
    {
        self::assertSame(['title' => 'Sample map'], (new SampleMapOptions())->getOptions());
    }

    /**
     * @param bool $enabled
     * @return LockerKitOptions
     */
    private function provider(bool $enabled): LockerKitOptions
    {
        $config = $this->createStub(Config::class);
        $config->method('isLockerKitEnabled')->willReturn($enabled);

        return new LockerKitOptions($config);
    }

    /**
     * @return CartInterface
     */
    private function quote(): CartInterface
    {
        $quote = $this->createStub(CartInterface::class);
        $quote->method('getStoreId')->willReturn(1);

        return $quote;
    }
}
