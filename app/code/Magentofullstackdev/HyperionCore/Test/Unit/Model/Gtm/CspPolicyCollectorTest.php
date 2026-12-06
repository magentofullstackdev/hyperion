<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Model\Gtm;

use Magento\Csp\Api\Data\PolicyInterface;
use Magento\Csp\Model\Collector\DynamicCollector;
use Magento\Csp\Model\Collector\FetchPolicyMerger;
use Magento\Csp\Model\Collector\MergerInterface;
use Magento\Csp\Model\CompositePolicyCollector;
use Magento\Csp\Model\Policy\FetchPolicy;
use Magento\Framework\App\Area;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\State;
use Magento\Store\Api\Data\WebsiteInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCore\Model\Catalog\MapPriceGate;
use Magentofullstackdev\HyperionCore\Model\Gtm\CspPolicyCollector;
use Magentofullstackdev\HyperionCore\ViewModel\Catalog\ProductSummary;
use Magentofullstackdev\HyperionCore\ViewModel\GoogleGtag;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * A custom Tag Manager script origin enters the storefront Content Security
 * Policy from the configuration, on every header render, merged with the
 * policies the other collectors produced.
 */
class CspPolicyCollectorTest extends TestCase
{
    private const ORIGIN = 'https://gtm.example.com';

    /**
     * @var array<string, mixed>
     */
    private array $config = [];

    protected function setUp(): void
    {
        $this->config = [
            GoogleGtag::XML_PATH_GTM_ENABLED => '1',
            GoogleGtag::XML_PATH_GTM_CONTAINER_ID => 'GTM-AB12CD3',
            GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN => self::ORIGIN,
            GoogleGtag::XML_PATH_GTM_NOSCRIPT_IFRAME => '0',
            GoogleGtag::XML_PATH_COOKIE_RESTRICTION => '0',
        ];
    }

    public function testTheOriginIsAddedToTheScriptAndConnectionSources(): void
    {
        $policies = $this->byId($this->collector()->collect());

        self::assertSame(['connect-src', 'script-src'], array_keys($policies));
        foreach ($policies as $policy) {
            self::assertSame([self::ORIGIN], $policy->getHostSources());
            self::assertFalse($policy->isNoneAllowed());
        }
    }

    public function testTheNoscriptFrameAddsTheOriginToTheFrameSources(): void
    {
        $this->config[GoogleGtag::XML_PATH_GTM_NOSCRIPT_IFRAME] = '1';

        $policies = $this->byId($this->collector()->collect());

        self::assertSame(['connect-src', 'frame-src', 'script-src'], array_keys($policies));
        self::assertSame([self::ORIGIN], $policies['frame-src']->getHostSources());
    }

    public function testTheFrameSourceIsLeftAloneWhileTheCookieRestrictionModeHidesTheFrame(): void
    {
        $this->config[GoogleGtag::XML_PATH_GTM_NOSCRIPT_IFRAME] = '1';
        $this->config[GoogleGtag::XML_PATH_COOKIE_RESTRICTION] = '1';

        self::assertSame(['connect-src', 'script-src'], array_keys($this->byId($this->collector()->collect())));
    }

    /**
     * @param array<string, string> $override
     */
    #[DataProvider('nothingToAdd')]
    public function testNothingIsAdded(array $override): void
    {
        $this->config = array_replace($this->config, $override);
        $existing = [new FetchPolicy('script-src', false, ['https://cdn.example.org'], [], true)];

        self::assertSame($existing, $this->collector()->collect($existing));
    }

    /**
     * @return array<string, array{array<string, string>}>
     */
    public static function nothingToAdd(): array
    {
        return [
            'container mode off' => [[GoogleGtag::XML_PATH_GTM_ENABLED => '0']],
            'invalid container id' => [[GoogleGtag::XML_PATH_GTM_CONTAINER_ID => 'gtm-abc']],
            'empty container id' => [[GoogleGtag::XML_PATH_GTM_CONTAINER_ID => '']],
            'empty origin' => [[GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN => '']],
            'Google origin' => [[GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN => 'https://www.googletagmanager.com']],
            'Google origin with a trailing slash' => [
                [GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN => 'https://www.googletagmanager.com/'],
            ],
            'invalid origin' => [[GoogleGtag::XML_PATH_GTM_SCRIPT_ORIGIN => 'http://gtm.example.com']],
        ];
    }

    public function testTheAdminPolicyIsNeverChanged(): void
    {
        $existing = [new FetchPolicy('script-src', false, ['https://cdn.example.org'])];

        self::assertSame($existing, $this->collector(Area::AREA_ADMINHTML)->collect($existing));
    }

    public function testTheOriginIsMergedWithThePoliciesOfTheOtherCollectors(): void
    {
        $this->config[GoogleGtag::XML_PATH_GTM_NOSCRIPT_IFRAME] = '1';
        $configured = new class implements \Magento\Csp\Api\PolicyCollectorInterface {
            /**
             * @param PolicyInterface[] $defaultPolicies
             * @return PolicyInterface[]
             */
            public function collect(array $defaultPolicies = []): array
            {
                $defaultPolicies[] = new FetchPolicy('script-src', false, ['https://cdn.example.org'], [], true, true);
                $defaultPolicies[] = new FetchPolicy('connect-src', false, [], [], true);

                return $defaultPolicies;
            }
        };

        $policies = $this->byId($this->composite([$configured, $this->collector()])->collect());

        self::assertSame(['https://cdn.example.org', self::ORIGIN], $policies['script-src']->getHostSources());
        self::assertTrue($policies['script-src']->isSelfAllowed());
        self::assertTrue($policies['script-src']->isInlineAllowed());
        self::assertSame([self::ORIGIN], $policies['connect-src']->getHostSources());
        self::assertTrue($policies['connect-src']->isSelfAllowed());
        self::assertSame([self::ORIGIN], $policies['frame-src']->getHostSources());
        self::assertFalse($policies['frame-src']->isNoneAllowed());
    }

    public function testTheOriginIsInThePolicyOfAResponseWhosePageWasNotRendered(): void
    {
        $nothingRendered = new DynamicCollector($this->merger());

        $policies = $this->byId($this->composite([$nothingRendered, $this->collector()])->collect());

        self::assertSame([self::ORIGIN], $policies['script-src']->getHostSources());
        self::assertSame([self::ORIGIN], $policies['connect-src']->getHostSources());
    }

    public function testAFailureIsLoggedAndTheCollectedPoliciesAreKept(): void
    {
        $state = $this->createStub(State::class);
        $state->method('getAreaCode')->willThrowException(new \RuntimeException('Area code is not set'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::logicalAnd(
            self::stringContains(CspPolicyCollector::class),
            self::stringContains('Area code is not set')
        ));
        $existing = [new FetchPolicy('script-src', false, ['https://cdn.example.org'])];

        self::assertSame($existing, (new CspPolicyCollector($state, $this->gtag(), $logger))->collect($existing));
    }

    private function collector(string $area = Area::AREA_FRONTEND): CspPolicyCollector
    {
        $state = $this->createStub(State::class);
        $state->method('getAreaCode')->willReturn($area);

        return new CspPolicyCollector($state, $this->gtag(), $this->createStub(LoggerInterface::class));
    }

    private function gtag(): GoogleGtag
    {
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('isSetFlag')->willReturnCallback(fn (string $path) => !empty($this->config[$path]));
        $scopeConfig->method('getValue')->willReturnCallback(fn (string $path) => $this->config[$path] ?? null);
        $website = $this->createStub(WebsiteInterface::class);
        $website->method('getId')->willReturn(1);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getWebsite')->willReturn($website);

        return new GoogleGtag(
            $scopeConfig,
            $storeManager,
            $this->createStub(ProductSummary::class),
            $this->createStub(LoggerInterface::class),
            $this->createStub(MapPriceGate::class)
        );
    }

    /**
     * Core's composite collector with core's fetch policy merger, as Magento_Csp wires it.
     *
     * @param \Magento\Csp\Api\PolicyCollectorInterface[] $collectors
     */
    private function composite(array $collectors): CompositePolicyCollector
    {
        return new CompositePolicyCollector($collectors, [$this->merger()]);
    }

    private function merger(): MergerInterface
    {
        return new FetchPolicyMerger();
    }

    /**
     * @param PolicyInterface[] $policies
     * @return array<string, FetchPolicy>
     */
    private function byId(array $policies): array
    {
        $byId = [];
        foreach ($policies as $policy) {
            self::assertInstanceOf(FetchPolicy::class, $policy);
            self::assertArrayNotHasKey($policy->getId(), $byId, 'one policy per directive');
            $byId[$policy->getId()] = $policy;
        }
        ksort($byId);

        return $byId;
    }
}
