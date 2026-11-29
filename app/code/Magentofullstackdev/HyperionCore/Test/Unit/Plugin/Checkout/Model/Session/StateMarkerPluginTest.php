<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Checkout\Model\Session;

use Magento\Checkout\Model\Session as CheckoutSession;
use Magentofullstackdev\HyperionCore\Model\Session\StateMarker;
use Magentofullstackdev\HyperionCore\Plugin\Checkout\Model\Session\StateMarkerPlugin;
use PHPUnit\Framework\TestCase;

/**
 * A quote assigned to the checkout session sets the session marker; clearing the quote leaves it.
 */
class StateMarkerPluginTest extends TestCase
{
    /**
     * @return array<string, array{0: mixed}>
     */
    public static function quoteIds(): array
    {
        return [
            'an integer id' => [12],
            'a string id' => ['12'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('quoteIds')]
    public function testAQuoteIdSetsTheMarker(mixed $quoteId): void
    {
        $marker = $this->createMock(StateMarker::class);
        $marker->expects(self::once())->method('mark');

        self::assertNull((new StateMarkerPlugin($marker))->afterSetQuoteId($this->createStub(CheckoutSession::class), null, $quoteId));
    }

    /**
     * @return array<string, array{0: mixed}>
     */
    public static function clearedQuoteIds(): array
    {
        return [
            'null' => [null],
            'zero' => [0],
            'an empty string' => [''],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('clearedQuoteIds')]
    public function testClearingTheQuoteLeavesTheMarker(mixed $quoteId): void
    {
        $marker = $this->createMock(StateMarker::class);
        $marker->expects(self::never())->method('mark');
        $marker->expects(self::never())->method('clear');

        (new StateMarkerPlugin($marker))->afterSetQuoteId($this->createStub(CheckoutSession::class), null, $quoteId);
    }
}
