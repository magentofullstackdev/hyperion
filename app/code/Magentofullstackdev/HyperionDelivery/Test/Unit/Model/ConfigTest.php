<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionDelivery\Test\Unit\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Serialize\Serializer\Json;
use Magentofullstackdev\HyperionDelivery\Model\Config;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionDelivery\Model\Config
 */
class ConfigTest extends TestCase
{
    /**
     * A slot code is kept exactly when the admin form accepts it (core's
     * `validate-code` rule: a letter, then at least one letter, digit or
     * underscore), up to the 64 characters the order column stores.
     *
     * @param string $code
     * @param bool $kept
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('slotCodes')]
    public function testASlotCodeIsKeptOnlyWhenTheAdminFormAcceptsIt(string $code, bool $kept): void
    {
        $rows = $this->config([['code' => $code, 'label' => 'Slot', 'from' => '09:00', 'to' => '12:00']])
            ->getSlotRows(1);

        self::assertSame($kept ? [$code] : [], array_column($rows, 'code'));
    }

    /**
     * @return array<string, array{0: string, 1: bool}>
     */
    public static function slotCodes(): array
    {
        return [
            'letters' => ['morning', true],
            'letters, digits and underscores' => ['Slot_2', true],
            'two characters' => ['am', true],
            'sixty-four characters' => ['a' . str_repeat('b', 63), true],
            'a leading digit' => ['9am', false],
            'a leading underscore' => ['_morning', false],
            'a hyphen' => ['early-morning', false],
            'a leading hyphen' => ['-morning', false],
            'a single letter' => ['a', false],
            'a space inside' => ['late evening', false],
            'a non-ASCII letter' => ['mañana', false],
            'sixty-five characters' => ['a' . str_repeat('b', 64), false],
            'empty' => ['', false],
        ];
    }

    public function testASlotCodeIsTrimmedAndKeptOnce(): void
    {
        $rows = $this->config([
            ['code' => ' morning ', 'label' => 'Morning', 'from' => '09:00', 'to' => '12:00'],
            ['code' => 'morning', 'label' => 'Again', 'from' => '13:00', 'to' => '15:00'],
            ['code' => "evening\n", 'label' => 'Evening', 'from' => '18:00', 'to' => '21:00'],
        ])->getSlotRows(1);

        self::assertSame(['morning', 'evening'], array_column($rows, 'code'));
        self::assertSame('Morning', $rows[0]['label']);
    }

    /**
     * @param array<int, array<string, string>> $slotRows
     * @return Config
     */
    private function config(array $slotRows): Config
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path) => $path === Config::XML_SLOTS_ROWS ? json_encode($slotRows) : null
        );
        return new Config($scopeConfig, new Json(), $this->createStub(LoggerInterface::class));
    }
}
