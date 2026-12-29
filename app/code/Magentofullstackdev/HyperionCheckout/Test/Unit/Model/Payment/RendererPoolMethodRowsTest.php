<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCheckout\Test\Unit\Model\Payment;

use Magento\Framework\ObjectManagerInterface;
use Magento\Framework\Phrase;
use Magento\Framework\Phrase\RendererInterface;
use Magento\Quote\Api\Data\CartInterface;
use Magentofullstackdev\HyperionCheckout\Api\ExtensionOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\PaymentMethodOptionsProviderInterface;
use Magentofullstackdev\HyperionCheckout\Api\SkipExtensionException;
use Magentofullstackdev\HyperionCheckout\Model\Payment\RendererPool;
use PHPUnit\Framework\Attributes\DataProvider;

/**
 * What the renderer pool says about the row of a payment method: the
 * description and the logo of an entry, and the title, description, logo
 * and options an options provider gives to each method code of the entry.
 *
 * @covers \Magentofullstackdev\HyperionCheckout\Model\Payment\RendererPool
 */
class RendererPoolMethodRowsTest extends RendererPoolTestCase
{
    private const REDIRECT = ['method' => 'psp_a', 'type' => 'redirect', 'redirect_route' => 'psp/checkout/redirect'];
    private const ELEMENT = ['method' => 'psp_a', 'tag' => 'vendor-psp', 'module' => 'Vendor_Psp::js/card.js'];
    private const FAMILY = [
        'pattern' => 'psp_[a-z]+',
        'type' => 'redirect',
        'redirect_route' => 'psp/checkout/redirect',
        'options_provider' => 'Vendor\Provider',
    ];
    private const LOGO = 'Vendor_Psp::images/logo.svg';
    private const LOGO_URL = 'https://cdn.test/static/frontend/Vendor/theme/en_US/Vendor_Psp/images/logo.svg';

    /**
     * @return array<string, array{0: array<string, mixed>}>
     */
    public static function describedEntryProvider(): array
    {
        return [
            'a redirect entry' => [self::REDIRECT],
            'a redirect-before-order entry' => [['type' => 'redirect-before-order'] + self::REDIRECT],
            'a form entry' => [['method' => 'psp_a', 'type' => 'form', 'fields' => ['dob' => ['label' => 'Date of birth']]]],
        ];
    }

    /**
     * @param array<string, mixed> $item
     */
    #[DataProvider('describedEntryProvider')]
    public function testAnEntryEmitsItsTranslatedDescriptionAndItsLogoUrl(array $item): void
    {
        $renderer = Phrase::getRenderer();
        $translator = $this->createStub(RendererInterface::class);
        $translator->method('render')->willReturnCallback(
            static fn (array $source): string => ['Pay at the bank.' => 'Paga in banca.'][$source[0]] ?? $source[0]
        );
        Phrase::setRenderer($translator);
        try {
            $config = $this->pool(['entry' => ['description' => 'Pay at the bank.', 'logo' => self::LOGO] + $item])
                ->getRendererConfig(null, ['psp_a']);
        } finally {
            Phrase::setRenderer($renderer);
        }

        self::assertSame('Paga in banca.', $config['renderers'][0]['description']);
        self::assertSame(self::LOGO_URL, $config['renderers'][0]['logoUrl']);
        self::assertSame(['https://cdn.test'], $config['staticOrigins']);
        self::assertSame([], $this->logged);
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1: string}>
     */
    public static function refusedPresentationProvider(): array
    {
        return [
            'a description that is not text' => [['description' => ['Pay']] + self::REDIRECT, 'description'],
            'a description on an element entry' => [['description' => 'Pay'] + self::ELEMENT, 'description'],
            'a logo on an element entry that is a URL' => [
                ['logo' => 'https://psp.test/logo.svg'] + self::ELEMENT, 'logo',
            ],
            'a logo that is a URL' => [['logo' => 'https://psp.test/logo.svg'] + self::REDIRECT, 'logo'],
            'a logo that is not an image' => [['logo' => 'Vendor_Psp::js/logo.js'] + self::REDIRECT, 'logo'],
            'a logo that leaves its module' => [['logo' => 'Vendor_Psp::../logo.svg'] + self::REDIRECT, 'logo'],
            'a logo that does not resolve' => [['logo' => 'Broken_Psp::images/logo.svg'] + self::REDIRECT, 'logo'],
            'a logo on a foreign origin' => [['logo' => 'Foreign_Psp::images/logo.svg'] + self::REDIRECT, 'logo'],
        ];
    }

    /**
     * @param array<string, mixed> $item
     */
    #[DataProvider('refusedPresentationProvider')]
    public function testARefusedDescriptionOrLogoIsLoggedOnceAndTheEntryStays(array $item, string $key): void
    {
        $pool = $this->pool(['entry' => $item]);
        $config = $pool->getRendererConfig(null, ['psp_a']);
        $pool->getRendererConfig(null, ['psp_a']);

        self::assertSame(['entry'], array_column($config['renderers'], 'id'));
        self::assertNull($config['renderers'][0]['description']);
        self::assertNull($config['renderers'][0]['logoUrl']);
        self::assertCount(1, $this->logged);
        self::assertStringContainsString('"' . $key . '" is invalid', $this->loggedAt('error')[0]);
    }

    public function testAnElementEntryEmitsItsLogoUrlAndStillNoDescription(): void
    {
        $config = $this->pool(['entry' => ['logo' => self::LOGO] + self::ELEMENT])
            ->getRendererConfig(null, ['psp_a']);

        self::assertSame(self::LOGO_URL, $config['renderers'][0]['logoUrl']);
        self::assertNull($config['renderers'][0]['description']);
        self::assertSame([], $this->logged);
    }

    public function testAnEmptyDescriptionOrLogoIsAbsent(): void
    {
        $renderer = $this->pool(['entry' => ['description' => ' ', 'logo' => ''] + self::ELEMENT])
            ->getRendererConfig(null, ['psp_a'])['renderers'][0];

        self::assertNull($renderer['description']);
        self::assertNull($renderer['logoUrl']);
        self::assertSame([], $this->logged);
    }

    public function testEachOfferedCodeOfAFamilyIsAskedOnceAndKeepsOnlyWhatItWasGiven(): void
    {
        $provider = $this->createMock(PaymentMethodOptionsProviderInterface::class);
        $provider->expects(self::exactly(3))->method('getMethodOptions')->willReturnCallback(
            static fn (CartInterface $quote, string $code): array => [
                'psp_a' => [
                    'title' => 'Bank A',
                    'description' => 'Pay at bank A.',
                    'logo' => self::LOGO,
                    'options' => ['issuer' => 'a'],
                ],
                'psp_b' => ['title' => 'Bank B', 'description' => '', 'options' => []],
                'psp_c' => [],
            ][$code]
        );
        $config = $this->pool([
            'family' => self::FAMILY,
            'exact' => ['method' => 'psp_exact'] + self::REDIRECT,
        ], $this->serving($provider))->getRendererConfig(
            $this->createStub(CartInterface::class),
            ['psp_a', 'psp_exact', 'psp_b', 'checkmo', 'psp_c', 'psp_a']
        );
        $renderers = array_column($config['renderers'], null, 'id');

        self::assertEquals([
            'psp_a' => [
                'title' => 'Bank A',
                'description' => 'Pay at bank A.',
                'logoUrl' => self::LOGO_URL,
                'options' => ['issuer' => 'a'],
            ],
            'psp_b' => ['title' => 'Bank B', 'options' => new \stdClass()],
        ], $renderers['family']['methods']);
        self::assertSame([], $renderers['family']['withheld']);
        self::assertEquals(new \stdClass(), $renderers['family']['options'], 'the options of the entry are its own');
        self::assertEquals(new \stdClass(), $renderers['exact']['methods']);
        self::assertSame(['https://cdn.test'], $config['staticOrigins']);
        self::assertSame([], $this->loggedAt('error'));
    }

    public function testAnEntryWithAMethodIsAskedForThatCode(): void
    {
        $provider = $this->createStub(PaymentMethodOptionsProviderInterface::class);
        $provider->method('getMethodOptions')->willReturn(['title' => 'Bank A']);
        $renderer = $this->pool(
            ['entry' => ['options_provider' => 'Vendor\Provider'] + self::REDIRECT],
            $this->serving($provider)
        )->getRendererConfig($this->createStub(CartInterface::class), ['psp_a'])['renderers'][0];

        self::assertSame(['psp_a' => ['title' => 'Bank A']], $renderer['methods']);
    }

    public function testASkippedOrFailingCodeIsWithheldAndTheOthersStay(): void
    {
        $provider = $this->createStub(PaymentMethodOptionsProviderInterface::class);
        $provider->method('getMethodOptions')->willReturnCallback(
            static fn (CartInterface $quote, string $code): array => match ($code) {
                'psp_a' => ['title' => 'Bank A'],
                'psp_b' => throw new SkipExtensionException('not in this country'),
                default => throw new \TypeError('broken provider'),
            }
        );
        $config = $this->pool(['family' => self::FAMILY], $this->serving($provider))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a', 'psp_b', 'psp_c']);

        self::assertSame(['psp_a' => ['title' => 'Bank A']], $config['renderers'][0]['methods']);
        self::assertSame(['psp_b', 'psp_c'], $config['renderers'][0]['withheld']);
        self::assertCount(1, $this->logged, 'a skipped code is not logged');
        self::assertStringContainsString('"psp_c" is withheld', $this->loggedAt('error')[0]);
        self::assertStringContainsString('broken provider', $this->loggedAt('error')[0]);
    }

    public function testAProviderOfTheEntryOptionsOnlyKeepsItsMeaning(): void
    {
        $provider = $this->createStub(ExtensionOptionsProviderInterface::class);
        $provider->method('getOptions')->willReturn(['brand' => 'Live']);
        $renderer = $this->pool(['family' => ['options' => ['brand' => 'Static', 'kept' => 1]] + self::FAMILY], $this->serving($provider))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a'])['renderers'][0];

        self::assertSame(['brand' => 'Live', 'kept' => 1], $renderer['options']);
        self::assertEquals(new \stdClass(), $renderer['methods']);
        self::assertSame([], $renderer['withheld']);
    }

    public function testAProviderMayGiveTheOptionsOfTheEntryAndOfEachCode(): void
    {
        $renderer = $this->pool(['family' => self::FAMILY], $this->serving($this->bothProvider(false)))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a'])['renderers'][0];

        self::assertSame(['brand' => 'Live'], $renderer['options']);
        self::assertSame(['psp_a' => ['options' => ['code' => 'psp_a']]], $renderer['methods']);
    }

    public function testASkipOfTheEntryOptionsStillDropsTheWholeEntry(): void
    {
        $config = $this->pool(['family' => self::FAMILY], $this->serving($this->bothProvider(true)))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a']);

        self::assertSame([], $config['renderers']);
        self::assertSame([], $this->logged);
    }

    /**
     * @return array<string, array{0: array<string, mixed>, 1: string}>
     */
    public static function refusedMethodValueProvider(): array
    {
        return [
            'a title that is not text' => [['title' => 7], 'methods.psp_a.title'],
            'a title that is not valid UTF-8' => [['title' => "Bank \xE9"], 'methods.psp_a.title'],
            'a description that is not text' => [['description' => ['Pay']], 'methods.psp_a.description'],
            'a logo that is not text' => [['logo' => true], 'methods.psp_a.logo'],
            'a logo that is a URL' => [['logo' => 'https://psp.test/logo.svg'], 'methods.psp_a.logo'],
            'a logo on a foreign origin' => [['logo' => 'Foreign_Psp::images/logo.svg'], 'methods.psp_a.logo'],
            'options that are not an array' => [['options' => 'issuer'], 'methods.psp_a.options'],
            'options that are not JSON serializable' => [['options' => ['rate' => NAN]], 'methods.psp_a.options'],
        ];
    }

    /**
     * @param array<string, mixed> $value
     */
    #[DataProvider('refusedMethodValueProvider')]
    public function testARefusedValueOfACodeIsLoggedAndItsOtherKeysStay(array $value, string $named): void
    {
        $provider = $this->createStub(PaymentMethodOptionsProviderInterface::class);
        $provider->method('getMethodOptions')->willReturn($value + ['title' => 'Bank A', 'options' => ['issuer' => 'a']]);
        $renderer = $this->pool(['family' => self::FAMILY], $this->serving($provider))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a'])['renderers'][0];

        self::assertSame(
            array_diff_key(['title' => 'Bank A', 'options' => ['issuer' => 'a']], $value),
            $renderer['methods']['psp_a']
        );
        self::assertSame([], $renderer['withheld']);
        self::assertCount(1, $this->logged);
        self::assertStringContainsString('"' . $named . '"', $this->loggedAt('error')[0]);
    }

    public function testAnUnknownKeyOfACodeIsIgnoredWithANotice(): void
    {
        $provider = $this->createStub(PaymentMethodOptionsProviderInterface::class);
        $provider->method('getMethodOptions')->willReturn(['title' => 'Bank A', 'icon' => 'bank']);
        $renderer = $this->pool(['family' => self::FAMILY], $this->serving($provider))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a'])['renderers'][0];

        self::assertSame(['psp_a' => ['title' => 'Bank A']], $renderer['methods']);
        self::assertCount(1, $this->logged);
        self::assertStringContainsString('"icon"', $this->loggedAt('notice')[0]);
    }

    public function testACodeOfAnElementEntryTakesATitleALogoAndOptionsButNoDescription(): void
    {
        $provider = $this->createStub(PaymentMethodOptionsProviderInterface::class);
        $provider->method('getMethodOptions')->willReturn([
            'title' => 'Bank A',
            'description' => 'Pay at bank A.',
            'logo' => self::LOGO,
            'options' => ['issuer' => 'a'],
        ]);
        $renderer = $this->pool(
            ['entry' => ['options_provider' => 'Vendor\Provider'] + self::ELEMENT],
            $this->serving($provider)
        )->getRendererConfig($this->createStub(CartInterface::class), ['psp_a'])['renderers'][0];

        self::assertSame(
            ['psp_a' => ['title' => 'Bank A', 'logoUrl' => self::LOGO_URL, 'options' => ['issuer' => 'a']]],
            $renderer['methods']
        );
        self::assertSame([], $this->loggedAt('error'));
        self::assertCount(1, $this->loggedAt('notice'));
        self::assertStringContainsString('"methods.psp_a.description" is ignored', $this->loggedAt('notice')[0]);
    }

    public function testAClassThatIsNeitherProviderDropsTheEntry(): void
    {
        $config = $this->pool(['family' => self::FAMILY], $this->serving(new \stdClass()))
            ->getRendererConfig($this->createStub(CartInterface::class), ['psp_a']);

        self::assertSame([], $config['renderers']);
        self::assertStringContainsString('"family" dropped', $this->loggedAt('error')[0]);
        self::assertStringContainsString(PaymentMethodOptionsProviderInterface::class, $this->loggedAt('error')[0]);
    }

    private function serving(object $provider): ObjectManagerInterface
    {
        $objectManager = $this->createStub(ObjectManagerInterface::class);
        $objectManager->method('get')->willReturn($provider);
        return $objectManager;
    }

    private function bothProvider(bool $skipsTheEntry): object
    {
        return new class ($skipsTheEntry) implements
            ExtensionOptionsProviderInterface,
            PaymentMethodOptionsProviderInterface
        {
            public function __construct(private readonly bool $skipsTheEntry)
            {
            }

            public function getOptions(CartInterface $quote): array
            {
                return $this->skipsTheEntry
                    ? throw new SkipExtensionException('switched off')
                    : ['brand' => 'Live'];
            }

            public function getMethodOptions(CartInterface $quote, string $methodCode): array
            {
                return ['options' => ['code' => $methodCode]];
            }
        };
    }
}
