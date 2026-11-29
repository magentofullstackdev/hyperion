<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\ViewModel;

use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\View\Helper\SecureHtmlRenderer;
use Magento\Store\Model\Store;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\ViewModel\SpeculationRules;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCore\ViewModel\SpeculationRules
 */
class SpeculationRulesTest extends TestCase
{
    public function testWithBothFlagsOffNothingIsPrinted(): void
    {
        self::assertSame('', $this->rules(false, false)->getJson());
    }

    public function testPrefetchAloneBuildsOneModerateRuleAndNoPrerender(): void
    {
        $rules = $this->decode($this->rules(true, false));

        self::assertSame(['prefetch'], array_keys($rules));
        self::assertCount(1, $rules['prefetch']);
        self::assertSame('moderate', $rules['prefetch'][0]['eagerness']);
        self::assertSame(['href_matches' => '/*'], $rules['prefetch'][0]['where']['and'][0]);
    }

    public function testPrerenderUsesTheSameConditionAsPrefetch(): void
    {
        $rules = $this->decode($this->rules(true, true));

        self::assertSame(['prefetch', 'prerender'], array_keys($rules));
        self::assertSame($rules['prefetch'], $rules['prerender']);
    }

    public function testPrerenderAloneBuildsOnlyThePrerenderList(): void
    {
        self::assertSame(['prerender'], array_keys($this->decode($this->rules(false, true))));
    }

    public function testActionLinksAndFragmentLinksAreExcludedBySelector(): void
    {
        $selector = $this->decode($this->rules(true, false))['prefetch'][0]['where']['and'][2]['not']['selector_matches'];

        foreach (['[data-post]', '[data-post-remove]', '[rel~=nofollow]', '[hx-get]', '[hx-post]',
            '[data-hyperion-no-prefetch]', '[download]', '[target=_blank]'] as $part) {
            self::assertStringContainsString($part, $selector);
        }
    }

    public function testRoutePatternsAreEmittedForTheRootAndForAnyStoreCodePrefix(): void
    {
        $patterns = $this->rules(true, false)->getExcludedPatterns();

        self::assertContains('/checkout/*', $patterns);
        self::assertContains('/*/checkout/*', $patterns);
        self::assertContains('/catalogsearch/*', $patterns);
        self::assertContains('/*/hyperion/*', $patterns);
        self::assertContains('/catalog/product_compare/*', $patterns);
        self::assertContains('/*logout*', $patterns);
        self::assertContains('/*/uenc/*', $patterns);
        self::assertContains('/*\?*form_key=*', $patterns);
        self::assertContains('/*\?*___store=*', $patterns);
        self::assertContains('/*\?*___from_store=*', $patterns);
        self::assertSame($patterns, array_values(array_unique($patterns)), 'no pattern twice');
    }

    public function testAStoreCodeInTheBaseUrlPrefixesTheRoutePatterns(): void
    {
        $patterns = $this->rules(true, false, 'https://store.test/de/')->getExcludedPatterns();

        self::assertContains('/de/customer/*', $patterns);
        self::assertContains('/*/customer/*', $patterns);
        self::assertNotContains('/customer/*', $patterns);
    }

    public function testPatternCharactersOfTheBasePathAreEscaped(): void
    {
        $patterns = $this->rules(true, false, 'https://store.test/shop(1)/')->getExcludedPatterns();

        self::assertContains('/shop\(1\)/wishlist/*', $patterns);
    }

    public function testTheJsonCannotCloseTheScriptElement(): void
    {
        $json = $this->rules(true, true, 'https://store.test/a</script>/')->getJson();

        self::assertNotSame('', $json);
        self::assertStringNotContainsString('<', $json);
        self::assertStringNotContainsString('>', $json);
    }

    public function testAFailureLogsAndPrintsNothing(): void
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturn(true);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willThrowException(new \RuntimeException('no store'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('no store'));

        self::assertSame('', (new SpeculationRules($scopeConfig, $storeManager, $logger))->getJson());
    }

    public function testTheTagGoesThroughTheSecureRendererWithTheJsonUnchanged(): void
    {
        $rules = $this->rules(true, false);
        $json = $rules->getJson();
        $renderer = $this->createMock(SecureHtmlRenderer::class);
        $renderer->expects(self::once())
            ->method('renderTag')
            ->with('script', ['type' => 'speculationrules'], $json, false)
            ->willReturn('<script type="speculationrules" nonce="abc">' . $json . '</script>');

        self::assertSame(
            '<script type="speculationrules" nonce="abc">' . $json . '</script>',
            $rules->render($renderer)
        );
    }

    public function testTheJsonIsByteStableForAGivenConfiguration(): void
    {
        $json = $this->rules(true, true, 'https://store.test/de/')->getJson();

        self::assertSame($json, $this->rules(true, true, 'https://store.test/de/')->getJson());
        self::assertStringStartsWith('{"prefetch":[{"where":{"and":[{"href_matches":"/*"}', $json);
        self::assertStringContainsString('"/*\\\\?*form_key=*"', $json);
    }

    public function testWithoutRulesTheRendererIsNotCalled(): void
    {
        $renderer = $this->createMock(SecureHtmlRenderer::class);
        $renderer->expects(self::never())->method('renderTag');

        self::assertSame('', $this->rules(false, false)->render($renderer));
    }

    private function rules(bool $prefetch, bool $prerender, string $baseUrl = 'https://store.test/'): SpeculationRules
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(
            static fn (string $path): bool => match ($path) {
                SpeculationRules::XML_PATH_PREFETCH => $prefetch,
                SpeculationRules::XML_PATH_PRERENDER => $prerender,
                default => false,
            }
        );
        $store = $this->createStub(Store::class);
        $store->method('getBaseUrl')->willReturn($baseUrl);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);

        return new SpeculationRules($scopeConfig, $storeManager, $this->createStub(LoggerInterface::class));
    }

    /**
     * @return array<string, mixed>
     */
    private function decode(SpeculationRules $rules): array
    {
        $decoded = json_decode($rules->getJson(), true, 16, JSON_THROW_ON_ERROR);
        self::assertIsArray($decoded);

        return $decoded;
    }
}
