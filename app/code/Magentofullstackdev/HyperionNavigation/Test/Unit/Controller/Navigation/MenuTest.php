<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionNavigation\Test\Unit\Controller\Navigation;

use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\Raw;
use Magento\Framework\Controller\Result\RawFactory;
use Magento\Framework\View\LayoutInterface;
use Magentofullstackdev\HyperionCore\Model\Cache\DegradedResponse;
use Magentofullstackdev\HyperionCore\Model\CacheHeaders;
use Magentofullstackdev\HyperionCore\Model\Htmx\FragmentLayoutFactory;
use Magentofullstackdev\HyperionNavigation\Block\Topmenu;
use Magentofullstackdev\HyperionNavigation\Controller\Navigation\Menu;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * The navigation fragment: the device comes from the address (desktop when it names none),
 * only the two known devices are served, anything else is a private 404.
 *
 * @covers \Magentofullstackdev\HyperionNavigation\Controller\Navigation\Menu
 */
class MenuTest extends TestCase
{
    /**
     * @return array<string, array{string|null, string}>
     */
    public static function deviceProvider(): array
    {
        return [
            'no device in the address' => [null, 'desktop'],
            'the desktop menu' => ['desktop', 'desktop'],
            'the drawer menu' => ['mobile', 'mobile'],
        ];
    }

    #[DataProvider('deviceProvider')]
    public function testTheMenuOfTheDeviceIsServedPublicAndTagged(?string $param, string $device): void
    {
        $block = $this->createMock(Topmenu::class);
        $block->expects(self::once())->method('setData')->with('device', $device)->willReturnSelf();
        $block->expects(self::once())->method('toHtml')->willReturn('<ul data-hyperion-topmenu></ul>');
        $block->expects(self::once())->method('getIdentities')->willReturn(['cat_c', 'cat_c_3']);
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::once())->method('get')->with('hyperion_navigation_menu')
            ->willReturn($this->layoutWith($block));

        $result = $this->controller($layouts, $param)->execute();

        self::assertSame(200, $this->statusOf($result));
        self::assertSame('<ul data-hyperion-topmenu></ul>', $this->bodyOf($result));
        self::assertSame('cat_c,cat_c_3', $this->headerOf($result, 'X-Magento-Tags'));
        self::assertSame('public, max-age=3600, s-maxage=3600', $this->headerOf($result, 'Cache-Control'));
    }

    /**
     * @return array<string, array{mixed}>
     */
    public static function invalidDeviceProvider(): array
    {
        return [
            'an unknown device' => ['tablet'],
            'another spelling' => ['Mobile'],
            'an empty value' => [''],
            'a list' => [['mobile']],
            'markup' => ['<script>'],
        ];
    }

    #[DataProvider('invalidDeviceProvider')]
    public function testAnyOtherDeviceIsAPrivateNotFoundAndRendersNothing(mixed $param): void
    {
        $layouts = $this->createMock(FragmentLayoutFactory::class);
        $layouts->expects(self::never())->method('get');

        $result = $this->controller($layouts, $param)->execute();

        self::assertSame(404, $this->statusOf($result));
        self::assertSame('', $this->bodyOf($result));
        self::assertStringStartsWith('private', (string) $this->headerOf($result, 'Cache-Control'));
        self::assertNull($this->headerOf($result, 'X-Magento-Tags'));
    }

    public function testARenderingFailureIsLoggedAndPrivate(): void
    {
        $block = $this->createMock(Topmenu::class);
        $block->expects(self::once())->method('setData')->willReturnSelf();
        $block->expects(self::once())->method('toHtml')->willThrowException(new \RuntimeException('broken'));
        $layouts = $this->createStub(FragmentLayoutFactory::class);
        $layouts->method('get')->willReturn($this->layoutWith($block));
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error');

        $result = $this->controller($layouts, 'mobile', $logger)->execute();

        self::assertSame(500, $this->statusOf($result));
        self::assertStringStartsWith('private', (string) $this->headerOf($result, 'Cache-Control'));
    }

    private function layoutWith(Topmenu $block): LayoutInterface
    {
        $layout = $this->createStub(LayoutInterface::class);
        $layout->method('getBlock')->willReturnCallback(
            static fn (string $name) => $name === 'hyperion.navigation.menu' ? $block : false
        );

        return $layout;
    }

    /**
     * The controller with its collaborators, matched to the constructor by parameter name.
     */
    private function controller(
        FragmentLayoutFactory $layouts,
        mixed $device,
        ?LoggerInterface $logger = null
    ): Menu {
        $rawFactory = $this->createStub(RawFactory::class);
        $rawFactory->method('create')->willReturnCallback(static fn (): Raw => new Raw());
        $request = $this->createStub(RequestInterface::class);
        $request->method('getParam')->willReturnCallback(
            static fn (string $key, mixed $default = null): mixed => $key === 'device' ? $device : $default
        );

        $own = [
            'fragmentLayoutFactory' => $layouts,
            'rawFactory' => $rawFactory,
            'cacheHeaders' => new CacheHeaders(new DegradedResponse()),
            'request' => $request,
            'logger' => $logger ?? $this->createStub(LoggerInterface::class),
        ];
        $arguments = [];
        foreach ((new \ReflectionClass(Menu::class))->getConstructor()?->getParameters() ?? [] as $parameter) {
            if (!array_key_exists($parameter->getName(), $own)) {
                self::fail(sprintf('No argument for the controller parameter $%s.', $parameter->getName()));
            }
            $arguments[$parameter->getName()] = $own[$parameter->getName()];
        }

        return new Menu(...$arguments);
    }

    private function statusOf(Raw $result): int
    {
        return (int) (new \ReflectionProperty($result, 'httpResponseCode'))->getValue($result);
    }

    private function bodyOf(Raw $result): string
    {
        return (string) (new \ReflectionProperty($result, 'contents'))->getValue($result);
    }

    private function headerOf(Raw $result, string $name): ?string
    {
        foreach ((array) (new \ReflectionProperty($result, 'headers'))->getValue($result) as $header) {
            if (strcasecmp((string) $header['name'], $name) === 0) {
                return (string) $header['value'];
            }
        }

        return null;
    }
}
