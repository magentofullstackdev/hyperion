<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionSampleExtension\Test\Unit\Controller\Kit;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Json;
use Magento\Framework\Controller\Result\JsonFactory;
use Magentofullstackdev\HyperionSampleExtension\Controller\Kit\Points;
use Magentofullstackdev\HyperionSampleExtension\Model\Config;
use Magentofullstackdev\HyperionSampleExtension\Model\KitPoints;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;

class PointsTest extends TestCase
{
    /**
     * @var Json&MockObject
     */
    private Json&MockObject $result;

    /**
     * @var array<string, mixed>|null what the action answered
     */
    private ?array $answered = null;

    protected function setUp(): void
    {
        $this->result = $this->createMock(Json::class);
        $this->result->method('setData')->willReturnCallback(function (array $data): Json {
            $this->answered = $data;

            return $this->result;
        });
    }

    public function testAnswersThePointsOfTheQueryWithoutCaching(): void
    {
        $this->result->expects($this->once())->method('setHeader')
            ->with('Cache-Control', 'no-store, private', true)->willReturnSelf();
        $this->result->expects($this->never())->method('setHttpResponseCode');

        $this->action(true, true, ['q' => ' 78704 ', 'country' => 'US', 'type' => '', 'limit' => '2'])->execute();

        self::assertSame(['HK-103', 'HK-104'], array_column($this->answered['points'] ?? [], 'id'));
        self::assertSame(3, $this->answered['total'] ?? null);
    }

    public function testFallsBackToTheDefaultLimitForANonNumericLimit(): void
    {
        $this->result->expects($this->once())->method('setHeader')->willReturnSelf();
        $this->result->expects($this->never())->method('setHttpResponseCode');

        $this->action(true, true, ['q' => '49628', 'country' => 'US', 'limit' => 'all'])->execute();

        self::assertCount(5, $this->answered['points'] ?? []);
        self::assertSame(5, $this->answered['total'] ?? null);
    }

    public function testIgnoresParametersThatAreNotStrings(): void
    {
        $this->result->expects($this->once())->method('setHeader')->willReturnSelf();
        $this->result->expects($this->never())->method('setHttpResponseCode');

        $this->action(true, true, ['q' => ['lamar'], 'country' => ['IT']])->execute();

        self::assertCount(5, $this->answered['points'] ?? []);
    }

    /**
     * @return array<string, array{bool, bool}>
     */
    public static function offSwitches(): array
    {
        return [
            'kit method off' => [false, true],
            'carrier off' => [true, false],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('offSwitches')]
    public function testAnswers404WhileTheKitMethodOrTheCarrierIsOff(bool $kit, bool $carrier): void
    {
        $this->result->expects($this->once())->method('setHeader')
            ->with('Cache-Control', 'no-store, private', true)->willReturnSelf();
        $this->result->expects($this->once())->method('setHttpResponseCode')->with(404)->willReturnSelf();

        $this->action($kit, $carrier, ['q' => 'Austin'])->execute();

        self::assertSame(['message'], array_keys($this->answered ?? []));
    }

    /**
     * @param bool $kit the kit method switch (the module switch included)
     * @param bool $carrier the carrier's active flag
     * @param array<string, mixed> $params
     * @return Points
     */
    private function action(bool $kit, bool $carrier, array $params): Points
    {
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $name): mixed => $params[$name] ?? null
        );
        $jsonFactory = $this->createStub(JsonFactory::class);
        $jsonFactory->method('create')->willReturn($this->result);
        $config = $this->createStub(Config::class);
        $config->method('isLockerKitEnabled')->willReturn($kit);
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => $path === 'carriers/hyperionlocker/active' && $carrier
        );

        return new Points($request, $jsonFactory, new KitPoints(), $config, $scopeConfig);
    }
}
