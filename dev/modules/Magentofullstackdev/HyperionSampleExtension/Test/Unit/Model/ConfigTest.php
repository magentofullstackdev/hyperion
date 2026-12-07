<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Model;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use PHPUnit\Framework\TestCase;

class ConfigTest extends TestCase
{
    /**
     * @return array<string, array{bool, bool, bool, bool, bool}>
     */
    public static function kitSwitches(): array
    {
        return [
            'everything off' => [false, false, false, false, false],
            'module off' => [false, true, true, false, false],
            'kit off' => [true, false, true, false, false],
            'kit on, map off' => [true, true, false, true, false],
            'kit and map on' => [true, true, true, true, true],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('kitSwitches')]
    public function testTheKitMethodAndItsMapFollowTheirSwitches(
        bool $module,
        bool $kit,
        bool $map,
        bool $kitEnabled,
        bool $mapEnabled
    ): void {
        $flags = [
            Config::XML_PATH_ENABLED => $module,
            Config::XML_PATH_LOCKER_KIT => $kit,
            Config::XML_PATH_LOCKER_KIT_MAP => $map,
        ];
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $flags[$path] ?? false
        );
        $config = new Config($scopeConfig);

        self::assertSame($kitEnabled, $config->isLockerKitEnabled(1));
        self::assertSame($mapEnabled, $config->isLockerKitMapEnabled(1));
    }
}
