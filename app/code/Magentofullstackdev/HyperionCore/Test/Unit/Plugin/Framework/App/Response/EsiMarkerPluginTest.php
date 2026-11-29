<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Framework\App\Response;

use Magento\Framework\App\Response\Http as HttpResponse;
use Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\EsiMarkerPlugin;
use PHPUnit\Framework\TestCase;

/**
 * The `X-Esi: 1` marker that makes Varnish parse a body for includes: set on the final
 * body when it holds an include, never on any other answer (Varnish would spend an ESI
 * parse on every page and could assemble markup that only looks like an include).
 *
 * @covers \Magentofullstackdev\HyperionCore\Plugin\Framework\App\Response\EsiMarkerPlugin
 */
class EsiMarkerPluginTest extends TestCase
{
    public function testABodyWithAnIncludeIsMarked(): void
    {
        $response = $this->createMock(HttpResponse::class);
        $response->method('getContent')->willReturn(
            '<header><esi:include src="https://shop.test/hyperion/navigation/menu/" /></header>'
        );
        $response->expects(self::once())->method('setHeader')->with('X-Esi', '1', true);

        self::assertSame([], (new EsiMarkerPlugin())->beforeSendResponse($response));
    }

    /**
     * @return array<string, array{mixed}>
     */
    public static function unmarkedBodyProvider(): array
    {
        return [
            'a page without include' => ['<html><body><nav id="hyperion-menu"></nav></body></html>'],
            'an empty body' => [''],
            'no body at all' => [null],
            'an escaped include shown as text' => ['<code>&lt;esi:include src="/x" /&gt;</code>'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('unmarkedBodyProvider')]
    public function testAnyOtherBodyIsNotMarked(mixed $content): void
    {
        $response = $this->createMock(HttpResponse::class);
        $response->method('getContent')->willReturn($content);
        $response->expects(self::never())->method('setHeader');

        (new EsiMarkerPlugin())->beforeSendResponse($response);
    }
}
