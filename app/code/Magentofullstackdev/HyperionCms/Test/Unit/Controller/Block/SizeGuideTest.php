<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCms\Test\Unit\Controller\Block;

use Magento\Cms\Api\GetBlockByIdentifierInterface;
use Magento\Cms\Model\Block as CmsBlock;
use Magento\Cms\Model\Template\Filter;
use Magento\Cms\Model\Template\FilterProvider;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\Exception\NoSuchEntityException;
use Magento\Store\Api\Data\StoreInterface;
use Magento\Store\Model\StoreManagerInterface;
use Magentofullstackdev\HyperionCms\Controller\Block\SizeGuide;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * @covers \Magentofullstackdev\HyperionCms\Controller\Block\SizeGuide
 */
class SizeGuideTest extends TestCase
{
    private const STORE_ID = 2;

    public function testTheConfiguredBlockIsServedPublicAndTagged(): void
    {
        $lookup = $this->createMock(GetBlockByIdentifierInterface::class);
        $lookup->expects(self::once())->method('execute')->with('hyperion_size_guide', self::STORE_ID)
            ->willReturn($this->cmsBlock(true, '<table>{{sizes}}</table>'));

        $result = $this->controller(['lookup' => $lookup])->execute();

        self::assertSame(200, $this->statusOf($result));
        self::assertSame('<table>S M L</table>', $this->bodyOf($result));
        self::assertSame('cms_b_5,cms_b_hyperion_size_guide', $this->headerOf($result, 'X-Magento-Tags'));
        self::assertSame('public, max-age=3600, s-maxage=3600', $this->headerOf($result, 'Cache-Control'));
        self::assertSame('noindex', $this->headerOf($result, 'X-Robots-Tag'));
    }

    public function testAnIdentifierParameterNamingTheConfiguredBlockIsAccepted(): void
    {
        $result = $this->controller(['param' => 'hyperion_size_guide'])->execute();

        self::assertSame(200, $this->statusOf($result));
    }

    /**
     * @return array<string, array{array<string, mixed>}>
     */
    public static function notFoundProvider(): array
    {
        return [
            'another block named by the request' => [['param' => 'footer_links_block']],
            'an empty setting' => [['setting' => '']],
            'a disabled block' => [['active' => false]],
        ];
    }

    #[DataProvider('notFoundProvider')]
    public function testAnythingButTheConfiguredEnabledBlockIsNotFound(array $options): void
    {
        $result = $this->controller($options)->execute();

        self::assertSame(404, $this->statusOf($result));
        self::assertSame('', $this->bodyOf($result));
        self::assertStringStartsWith('private', (string) $this->headerOf($result, 'Cache-Control'));
        self::assertNull($this->headerOf($result, 'X-Magento-Tags'));
    }

    public function testAnotherBlockIsNeverLoaded(): void
    {
        $lookup = $this->createMock(GetBlockByIdentifierInterface::class);
        $lookup->expects(self::never())->method('execute');

        $result = $this->controller(['lookup' => $lookup, 'param' => 'footer_links_block'])->execute();

        self::assertSame(404, $this->statusOf($result));
    }

    public function testABlockMissingForTheStoreIsNotFound(): void
    {
        $lookup = $this->createStub(GetBlockByIdentifierInterface::class);
        $lookup->method('execute')->willThrowException(new NoSuchEntityException(__('missing')));

        $result = $this->controller(['lookup' => $lookup])->execute();

        self::assertSame(404, $this->statusOf($result));
    }

    public function testARenderingFailureIsLoggedAndPrivate(): void
    {
        $lookup = $this->createStub(GetBlockByIdentifierInterface::class);
        $lookup->method('execute')->willThrowException(new \RuntimeException('database gone'));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $result = $this->controller(['lookup' => $lookup, 'logger' => $logger])->execute();

        self::assertSame(500, $this->statusOf($result));
        self::assertStringStartsWith('private', (string) $this->headerOf($result, 'Cache-Control'));
    }

    private function cmsBlock(bool $active, string $content = '<p>Sizes</p>'): CmsBlock
    {
        $block = $this->createStub(CmsBlock::class);
        $block->method('isActive')->willReturn($active);
        $block->method('getId')->willReturn(5);
        $block->method('getContent')->willReturn($content);
        $block->method('getIdentities')->willReturn(['cms_b_5', 'cms_b_hyperion_size_guide']);

        return $block;
    }

    private function statusOf(Raw $result): int
    {
        $property = new \ReflectionProperty($result, 'httpResponseCode');

        return (int) $property->getValue($result);
    }

    private function bodyOf(Raw $result): string
    {
        $property = new \ReflectionProperty($result, 'contents');

        return (string) $property->getValue($result);
    }

    private function headerOf(Raw $result, string $name): ?string
    {
        $property = new \ReflectionProperty($result, 'headers');
        foreach ((array) $property->getValue($result) as $header) {
            if (strcasecmp((string) $header['name'], $name) === 0) {
                return (string) $header['value'];
            }
        }

        return null;
    }

    /**
     * @param array<string, mixed> $options lookup, logger, param, setting, active
     */
    private function controller(array $options = []): SizeGuide
    {
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturnCallback(static fn (): Raw => new Raw());
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $key) => $key === 'identifier' ? ($options['param'] ?? null) : null
        );
        $setting = array_key_exists('setting', $options) ? $options['setting'] : 'hyperion_size_guide';
        $scopeConfig = $this->createStub(ScopeConfigInterface::class);
        $scopeConfig->method('getValue')->willReturnCallback(
            static fn (string $path): ?string => $path === SizeGuide::XML_PATH_SIZE_GUIDE_BLOCK ? $setting : null
        );
        $store = $this->createStub(StoreInterface::class);
        $store->method('getId')->willReturn(self::STORE_ID);
        $storeManager = $this->createStub(StoreManagerInterface::class);
        $storeManager->method('getStore')->willReturn($store);
        $lookup = $options['lookup'] ?? null;
        if ($lookup === null) {
            $lookup = $this->createStub(GetBlockByIdentifierInterface::class);
            $lookup->method('execute')->willReturn($this->cmsBlock($options['active'] ?? true));
        }
        $filter = $this->createStub(Filter::class);
        $filter->method('setStoreId')->willReturnSelf();
        $filter->method('filter')->willReturnCallback(
            static fn (string $value): string => str_replace('{{sizes}}', 'S M L', $value)
        );
        $filterProvider = $this->createStub(FilterProvider::class);
        $filterProvider->method('getBlockFilter')->willReturn($filter);

        return new SizeGuide(
            $rawFactory,
            new CacheHeaders(new DegradedResponse()),
            $request,
            $scopeConfig,
            $storeManager,
            $lookup,
            $filterProvider,
            $options['logger'] ?? $this->createStub(LoggerInterface::class)
        );
    }
}
