<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model\Checkout;

use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionDelivery\Model\Checkout\NoteOptions;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use PHPUnit\Framework\TestCase;

class NoteOptionsTest extends TestCase
{
    public function testTheOptionsCarryLengthLabelAndSafePlace(): void
    {
        $config = $this->createStub(Config::class);
        $config->method('isNoteEnabled')->willReturn(true);
        $config->method('getNoteMaxLength')->willReturn(250);
        $config->method('getNoteLabel')->willReturn('Instructions');
        $config->method('isLeaveSafeEnabled')->willReturn(true);

        self::assertSame(
            ['maxLength' => 250, 'label' => 'Instructions', 'leaveSafe' => true],
            (new NoteOptions($config))->getOptions($this->createStub(CartInterface::class))
        );
    }

    public function testADisabledNoteSkipsTheEntry(): void
    {
        $config = $this->createStub(Config::class);
        $config->method('isNoteEnabled')->willReturn(false);

        $this->expectException(SkipExtensionException::class);
        (new NoteOptions($config))->getOptions($this->createStub(CartInterface::class));
    }
}
