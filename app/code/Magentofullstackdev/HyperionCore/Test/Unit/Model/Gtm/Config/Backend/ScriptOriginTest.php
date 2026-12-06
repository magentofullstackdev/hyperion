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
use Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ScriptOrigin;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * The script origin field accepts an https origin with a host and nothing else, stored without a
 * trailing slash, or an empty value.
 *
 * @covers \Magentofullstackdev\HyperionCore\Model\Gtm\Config\Backend\ScriptOrigin
 */
class ScriptOriginTest extends TestCase
{
    /**
     * @return array<string, array{string, string}>
     */
    public static function acceptedValues(): array
    {
        return [
            'empty' => ['', ''],
            'blank' => ['  ', ''],
            'default' => ['https://www.googletagmanager.com', 'https://www.googletagmanager.com'],
            'trailing slash dropped' => ['https://gtm.example.com/', 'https://gtm.example.com'],
            'trimmed and lowercased' => [' HTTPS://GTM.Example.COM ', 'https://gtm.example.com'],
        ];
    }

    #[DataProvider('acceptedValues')]
    public function testAnAcceptedValueIsSavedNormalized(string $value, string $saved): void
    {
        $field = $this->field($value);

        $field->beforeSave();

        self::assertSame($saved, $field->getValue());
        self::assertSame($saved, ScriptOrigin::normalize($value));
    }

    /**
     * @return array<string, array{string}>
     */
    public static function refusedValues(): array
    {
        return [
            'http' => ['http://gtm.example.com'],
            'no scheme' => ['gtm.example.com'],
            'protocol relative' => ['//gtm.example.com'],
            'path' => ['https://gtm.example.com/gtm.js'],
            'two slashes' => ['https://gtm.example.com//'],
            'query' => ['https://gtm.example.com?id=1'],
            'empty query' => ['https://gtm.example.com/?'],
            'fragment' => ['https://gtm.example.com#x'],
            'user info' => ['https://user@gtm.example.com'],
            'password' => ['https://user:secret@gtm.example.com'],
            'port' => ['https://gtm.example.com:8443'],
            'backslash' => ['https://gtm.example.com\\@evil.test'],
            'inner space' => ['https://gtm example.com'],
            'policy separator' => ['https://gtm.example.com;script-src'],
            'underscore host' => ['https://gtm_tag.example.com'],
            'javascript' => ['javascript:alert(1)'],
            'no host' => ['https://'],
        ];
    }

    #[DataProvider('refusedValues')]
    public function testARefusedValueFailsTheSave(string $value): void
    {
        self::assertNull(ScriptOrigin::normalize($value));

        $this->expectException(LocalizedException::class);
        $this->field($value)->beforeSave();
    }

    private function field(string $value): ScriptOrigin
    {
        $context = $this->createStub(Context::class);
        $context->method('getEventDispatcher')->willReturn($this->createStub(EventManager::class));
        $field = new ScriptOrigin(
            $context,
            $this->createStub(Registry::class),
            $this->createStub(ScopeConfigInterface::class),
            $this->createStub(TypeListInterface::class)
        );
        $field->setValue($value);

        return $field;
    }
}
