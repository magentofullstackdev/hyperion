<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\PageBuilder\Renderer;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magentofullstackdev\HyperionCms\PageBuilder\Renderer\Map;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class MapTest extends TestCase
{
    /**
     * @param array<string, string> $config
     */
    private function render(array $config): \DOMElement
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $config[$path] ?? null
        );
        $renderer = new Map($this->createStub(LoggerInterface::class), $scopeConfig);

        $document = new \DOMDocument();
        $document->loadHTML(
            '<div data-content-type="map" data-locations="[]"></div>',
            LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD
        );
        /** @var \DOMElement $element */
        $element = $document->getElementsByTagName('div')->item(0);

        $output = new \DOMDocument();
        $output->loadHTML($renderer->render($element), LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        /** @var \DOMElement $rendered */
        $rendered = $output->getElementsByTagName('div')->item(0);
        return $rendered;
    }

    public function testPrintsTheTranslatedPhoneLabelAndFrameTitle(): void
    {
        $element = $this->render([]);

        self::assertSame('Phone: %1', $element->getAttribute('data-hyperion-maps-phone-label'));
        self::assertSame('Map', $element->getAttribute('data-hyperion-maps-title'));
    }

    public function testPrintsTheApiKeyAndStyleOnlyWhenConfigured(): void
    {
        self::assertFalse($this->render([])->hasAttribute('data-hyperion-maps-key'));

        $element = $this->render([
            'cms/pagebuilder/google_maps_api_key' => 'abc',
            'cms/pagebuilder/google_maps_style' => '[]',
        ]);

        self::assertSame('abc', $element->getAttribute('data-hyperion-maps-key'));
        self::assertSame('[]', $element->getAttribute('data-hyperion-maps-style'));
    }
}
