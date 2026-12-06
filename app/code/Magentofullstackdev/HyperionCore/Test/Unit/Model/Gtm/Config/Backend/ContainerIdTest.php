<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Gtm\Config\Backend;

use Magento\Framework\App\Cache\TypeListInterface;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\Event\ManagerInterface as EventManager;
use Magento\Framework\Exception\LocalizedException;
use Magento\Framework\Model\Context;
use Magento\Framework\Registry;
use Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ContainerId;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The container id field accepts an empty value or a web container id, trimmed.
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ContainerId
 */
class ContainerIdTest extends TestCase
{
    /**
     * @return array<string, array{string, string}>
     */
    public static function acceptedValues(): array
    {
        return [
            'empty' => ['', ''],
            'blank' => ['   ', ''],
            'four characters' => ['GTM-AB12', 'GTM-AB12'],
            'seven characters, trimmed' => [" GTM-AB12CD3\n", 'GTM-AB12CD3'],
        ];
    }

    #[DataProvider('acceptedValues')]
    public function testAnAcceptedValueIsSavedTrimmed(string $value, string $saved): void
    {
        $field = $this->field($value);

        $field->beforeSave();

        self::assertSame($saved, $field->getValue());
        self::assertSame($saved, ContainerId::normalize($value));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function refusedValues(): array
    {
        return [
            'lowercase' => ['gtm-ab12cd3'],
            'three characters' => ['GTM-AB1'],
            'measurement id' => ['G-AB12CD3'],
            'no prefix' => ['AB12CD3'],
            'markup' => ['GTM-AB12"><script>'],
            'inner space' => ['GTM-AB 12'],
            'trailing line break inside' => ["GTM-AB12\nX"],
        ];
    }

    #[DataProvider('refusedValues')]
    public function testARefusedValueFailsTheSave(string $value): void
    {
        self::assertNull(ContainerId::normalize($value));

        $this->expectException(LocalizedException::class);
        $this->field($value)->beforeSave();
    }

    private function field(string $value): ContainerId
    {
        $context = $this->createStub(Context::class);
        $context->method('getEventDispatcher')->willReturn($this->createStub(EventManager::class));
        $field = new ContainerId(
            $context,
            $this->createStub(Registry::class),
            $this->createStub(ScopeConfigInterface::class),
            $this->createStub(TypeListInterface::class)
        );
        $field->setValue($value);

        return $field;
    }
}
