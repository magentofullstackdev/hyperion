<?php
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Sergiu Ro -- magentofullstackdev
declare(strict_types=1);

namespace Magentofullstackdev\HyperionCore\Test\Unit\Plugin\Email\Model;

use Magento\Email\Model\AbstractTemplate;
use Magento\Email\Model\Template\Filter;
use Magento\Framework\View\Design\ThemeInterface;
use Magentofullstackdev\HyperionCore\Model\Email\DocumentSemantics;
use Magentofullstackdev\HyperionCore\Plugin\Email\Model\AbstractTemplatePlugin;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

class AbstractTemplatePluginTest extends TestCase
{
    private const EMAIL = "<!DOCTYPE html>\n<html xmlns=\"http://www.w3.org/1999/xhtml\">\n<body>"
        . '<table class="wrapper" width="100%"><tr><td>Ciao</td></tr></table>'
        . "</body>\n</html>";

    private function plugin(?LoggerInterface $logger = null): AbstractTemplatePlugin
    {
        return new AbstractTemplatePlugin(
            new DocumentSemantics(['wrapper' => 'wrapper'], ['email-intro' => 'email-intro']),
            $logger ?? $this->createStub(LoggerInterface::class),
            ['hyperion' => 'Magentofullstackdev/hyperion']
        );
    }

    /**
     * A theme whose chain, from the root parent down to the theme itself, has these paths.
     *
     * @param string ...$paths
     * @return ThemeInterface
     */
    private function theme(string ...$paths): ThemeInterface
    {
        $chain = [];
        foreach ($paths as $path) {
            $theme = $this->createStub(ThemeInterface::class);
            $theme->method('getThemePath')->willReturn($path);
            $chain[] = $theme;
        }
        $theme = $this->createStub(ThemeInterface::class);
        $theme->method('getInheritedThemes')->willReturn($chain);

        return $theme;
    }

    /**
     * A template that rendered with these design parameters.
     *
     * @param array<string, mixed> $design
     * @param bool $plain
     * @param bool $child
     * @return AbstractTemplate
     */
    private function template(array $design, bool $plain = false, bool $child = false): AbstractTemplate
    {
        $filter = $this->createStub(Filter::class);
        $filter->method('getDesignParams')->willReturn($design);
        $template = $this->createStub(AbstractTemplate::class);
        $template->method('isPlain')->willReturn($plain);
        $template->method('isChildTemplate')->willReturn($child);
        $template->method('getTemplateFilter')->willReturn($filter);

        return $template;
    }

    public function testEmailOfAStoreInItalianGetsTheItalianLanguage(): void
    {
        $template = $this->template([
            'area' => 'frontend',
            'themeModel' => $this->theme('Magentofullstackdev/hyperion'),
            'locale' => 'it_IT',
        ]);

        self::assertSame(
            "<!DOCTYPE html>\n<html lang=\"it\" xmlns=\"http://www.w3.org/1999/xhtml\">\n<body>"
            . '<table role="presentation" class="wrapper" width="100%"><tr><td>Ciao</td></tr></table>'
            . "</body>\n</html>",
            $this->plugin()->afterGetProcessedTemplate($template, self::EMAIL)
        );
    }

    /**
     * @return array<string, array{0: string, 1: string}>
     */
    public static function locales(): array
    {
        return [
            'language and region' => ['en_US', '<html lang="en" '],
            'language, script and region' => ['zh_Hans_CN', '<html lang="zh" '],
            'language only' => ['de', '<html lang="de" '],
            'no locale' => ['', '<html xmlns='],
            'not a language subtag' => ['x-1_YY', '<html xmlns='],
        ];
    }

    #[DataProvider('locales')]
    public function testTheLanguageIsTheLanguageSubtagOfTheRenderedLocale(string $locale, string $root): void
    {
        $template = $this->template([
            'themeModel' => $this->theme('Magentofullstackdev/hyperion'),
            'locale' => $locale,
        ]);

        self::assertStringContainsString($root, $this->plugin()->afterGetProcessedTemplate($template, self::EMAIL));
    }

    public function testEmailOfAStoreOnAChildThemeOfHyperionIsChanged(): void
    {
        $template = $this->template([
            'themeModel' => $this->theme('Magentofullstackdev/hyperion', 'Vendor/child'),
            'locale' => 'fr_FR',
        ]);

        self::assertStringContainsString(
            '<html lang="fr" ',
            $this->plugin()->afterGetProcessedTemplate($template, self::EMAIL)
        );
    }

    public function testEmailOfAStoreOutsideTheHyperionThemeIsByteIdentical(): void
    {
        $template = $this->template([
            'themeModel' => $this->theme('Magento/blank', 'Magento/luma'),
            'locale' => 'it_IT',
        ]);

        self::assertSame(self::EMAIL, $this->plugin()->afterGetProcessedTemplate($template, self::EMAIL));
    }

    public function testPlainTextEmailIsUntouched(): void
    {
        $template = $this->template(
            ['themeModel' => $this->theme('Magentofullstackdev/hyperion'), 'locale' => 'it_IT'],
            true
        );

        self::assertSame(self::EMAIL, $this->plugin()->afterGetProcessedTemplate($template, self::EMAIL));
    }

    public function testIncludedTemplateIsLeftToTheEmailThatIncludesIt(): void
    {
        $template = $this->template(
            ['themeModel' => $this->theme('Magentofullstackdev/hyperion'), 'locale' => 'it_IT'],
            false,
            true
        );

        self::assertSame(self::EMAIL, $this->plugin()->afterGetProcessedTemplate($template, self::EMAIL));
    }

    public function testEmailRenderedWithoutDesignParametersIsUntouched(): void
    {
        self::assertSame(self::EMAIL, $this->plugin()->afterGetProcessedTemplate($this->template([]), self::EMAIL));
    }

    public function testFailureIsLoggedAndTheEmailIsSentUnchanged(): void
    {
        $filter = $this->createStub(Filter::class);
        $filter->method('getDesignParams')->willThrowException(new \RuntimeException('broken filter'));
        $template = $this->createStub(AbstractTemplate::class);
        $template->method('getTemplateFilter')->willReturn($filter);
        $logger = $this->createMock(LoggerInterface::class);
        $logger->expects(self::once())->method('error')->with(self::stringContains('broken filter'));

        self::assertSame(self::EMAIL, $this->plugin($logger)->afterGetProcessedTemplate($template, self::EMAIL));
    }
}
